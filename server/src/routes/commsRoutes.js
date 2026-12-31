const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { portalAuthMiddleware, requireRole, resolveBranchId } = require('../middleware/rbac');
const { sendGroupWhatsAppMessage } = require('../services/whatsappService');

router.use(portalAuthMiddleware);

function parseTimeToMinutes(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const mer = ampmMatch[3];
    if (h === 12) h = mer === 'AM' ? 0 : 12;
    else if (mer === 'PM') h += 12;
    return h * 60 + m;
  }
  const [h, m] = s.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
  return h * 60 + m;
}

function formatMinutesToHHMM(totalMins) {
  const h = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const m = String(totalMins % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function normalizeTimeToHHMM(raw) {
  const mins = parseTimeToMinutes(raw);
  if (Number.isNaN(mins)) return String(raw || '').trim();
  return formatMinutesToHHMM(mins);
}

function formatHHMMTo12h(raw) {
  const mins = parseTimeToMinutes(raw);
  if (Number.isNaN(mins)) return String(raw || '');
  const h24 = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, '0');
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${m} ${mer}`;
}

function generateTimeSlots(startTime, endTime, durationMinutes) {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);
  const step = Number(durationMinutes) || 10;
  if (Number.isNaN(startMins) || Number.isNaN(endMins) || endMins <= startMins || step < 5) {
    return [];
  }
  const slots = [];
  const seen = new Set();
  for (let t = startMins; t + step <= endMins; t += step) {
    const sStr = formatMinutesToHHMM(t);
    const eStr = formatMinutesToHHMM(t + step);
    const key = `${sStr}-${eStr}`;
    if (!seen.has(key)) {
      seen.add(key);
      slots.push({ startTime: sStr, endTime: eStr });
    }
  }
  return slots;
}

function extractPlaceholders(body) {
  const matches = String(body || '').match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map((m) => m.replace(/\{\{|\}\}/g, '')))];
}

async function enrichPtmEvents(events) {
  if (!Array.isArray(events) || events.length === 0) return [];
  const teacherIds = [...new Set(events.map((e) => e.teacherUserId).filter(Boolean))];
  const eventIds = events.map((e) => e.id).filter(Boolean);

  // Fetch attendances if not already included on the event objects
  const missingAttEventIds = events.filter((e) => !Array.isArray(e.attendances)).map((e) => e.id);
  const fetchedAttendances = missingAttEventIds.length > 0
    ? await prisma.pTMAttendance.findMany({ where: { eventId: { in: missingAttEventIds } } })
    : [];
  const attByEventId = {};
  for (const a of fetchedAttendances) {
    if (!attByEventId[a.eventId]) attByEventId[a.eventId] = [];
    attByEventId[a.eventId].push(a);
  }

  const studentIds = [
    ...new Set([
      ...events
        .flatMap((e) => (Array.isArray(e.slots) ? e.slots : []))
        .map((s) => s.studentId)
        .filter(Boolean),
      ...events
        .flatMap((e) => (Array.isArray(e.attendances) ? e.attendances : attByEventId[e.id] || []))
        .map((a) => a.studentId)
        .filter(Boolean)
    ])
  ];

  const [teachers, students] = await Promise.all([
    teacherIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: teacherIds } },
          select: { id: true, fullName: true, email: true, department: true, staffId: true }
        })
      : Promise.resolve([]),
    studentIds.length > 0
      ? prisma.studentProfile.findMany({
          where: { id: { in: studentIds } },
          select: {
            id: true,
            admissionNo: true,
            rollNumber: true,
            classOrCourse: true,
            section: true,
            user: { select: { id: true, fullName: true, mobile: true } }
          }
        })
      : Promise.resolve([])
  ]);

  const teacherMap = Object.fromEntries(
    teachers.map((t) => [t.id, { ...t, staffCode: t.staffId || null }])
  );
  const studentMap = Object.fromEntries(
    students.map((st) => [
      st.id,
      {
        id: st.id,
        fullName: st.user?.fullName || 'Student',
        admissionNo: st.admissionNo,
        admissionNumber: st.admissionNo,
        rollNumber: st.rollNumber,
        classOrCourse: st.classOrCourse,
        section: st.section,
        phone: st.user?.mobile || ''
      }
    ])
  );

  return events.map((e) => {
    const evStartMins = parseTimeToMinutes(e.startTime);
    const evEndMins = parseTimeToMinutes(e.endTime);
    const evStep = Number(e.slotMinutes) || 10;
    const isMultiSlotWindow = !Number.isNaN(evStartMins) && !Number.isNaN(evEndMins) && (evEndMins - evStartMins) > evStep;

    const rawSlots = (Array.isArray(e.slots) ? e.slots : []).filter((sl) => {
      if (sl.status === 'CANCELLED') return false;
      const slStart = parseTimeToMinutes(sl.startTime);
      const slEnd = parseTimeToMinutes(sl.endTime);
      // Filter out legacy full-window container slot when shorter sub-slots exist
      if (isMultiSlotWindow && slStart === evStartMins && slEnd === evEndMins) {
        return false;
      }
      return true;
    });

    // Deduplicate by startTime-endTime (prefer occupied/non-AVAILABLE over AVAILABLE)
    const slotByKey = new Map();
    for (const sl of rawSlots) {
      const key = `${sl.startTime}-${sl.endTime}`;
      const existing = slotByKey.get(key);
      if (!existing || (existing.status === 'AVAILABLE' && sl.status !== 'AVAILABLE')) {
        slotByKey.set(key, sl);
      }
    }
    const dedupedSlots = Array.from(slotByKey.values()).sort((a, b) =>
      String(a.startTime).localeCompare(String(b.startTime))
    );

    const rawAtt = Array.isArray(e.attendances) ? e.attendances : attByEventId[e.id] || [];
    const attendanceRecords = rawAtt.map((a) => ({
      ...a,
      student: a.studentId ? studentMap[a.studentId] || null : null
    }));

    const attendeesBySlotId = new Map();
    for (const att of attendanceRecords) {
      if (att.slotId && att.attendanceStatus === 'ATTENDED' && att.student) {
        if (!attendeesBySlotId.has(att.slotId)) attendeesBySlotId.set(att.slotId, []);
        attendeesBySlotId.get(att.slotId).push({
          studentId: att.student.id,
          fullName: att.student.fullName,
          admissionNumber: att.student.admissionNo,
          classOrCourse: att.student.classOrCourse,
          section: att.student.section,
          attendanceStatus: att.attendanceStatus,
          teacherFeedback: att.teacherFeedback || null
        });
      }
    }

    const enrichedSlots = dedupedSlots.map((sl) => {
      const stu = sl.studentId ? studentMap[sl.studentId] || null : null;
      const list = [...(attendeesBySlotId.get(sl.id) || [])];
      if (
        stu &&
        (sl.status === 'ATTENDED' || sl.attendanceStatus === 'ATTENDED') &&
        !list.some((x) => x.studentId === stu.id)
      ) {
        list.push({
          studentId: stu.id,
          fullName: stu.fullName,
          admissionNumber: stu.admissionNo,
          classOrCourse: stu.classOrCourse,
          section: stu.section,
          attendanceStatus: 'ATTENDED',
          teacherFeedback: sl.teacherFeedback || null
        });
      }
      return {
        ...sl,
        student: stu,
        studentName: stu?.fullName || null,
        admissionNumber: stu?.admissionNo || null,
        classOrCourse: stu?.classOrCourse || null,
        section: stu?.section || null,
        attendees: list,
        attendedCount: list.length
      };
    });

    const totalSlots = enrichedSlots.length;
    const slotsUsed = enrichedSlots.filter(
      (s) => s.attendees.length > 0 || s.status === 'BOOKED' || s.status === 'ATTENDED'
    ).length;
    const availableCount = enrichedSlots.filter(
      (s) => s.status === 'AVAILABLE' && s.attendees.length === 0
    ).length;
    const attendedCount = attendanceRecords.filter((a) => a.attendanceStatus === 'ATTENDED').length;
    const missedCount = attendanceRecords.filter((a) => a.attendanceStatus === 'MISSED').length;

    return {
      ...e,
      teacher: teacherMap[e.teacherUserId] || null,
      slots: enrichedSlots,
      attendanceRecords,
      totalSlots,
      slotsUsed,
      bookedCount: slotsUsed,
      availableCount,
      attendedCount,
      missedCount
    };
  });
}

async function syncPtmNoticeAndNotifications(event, teacherName) {
  try {
    const start12 = formatHHMMTo12h(event.startTime);
    const end12 = formatHHMMTo12h(event.endTime);
    const modeLabel = event.meetingMode === 'ONLINE' ? 'Online' : 'In-Person';
    const noticeTitle = `PTM Scheduled: ${event.title} (${event.eventDate})`;
    const noticeBody = `${event.title} is scheduled on ${event.eventDate} from ${start12} to ${end12} with ${teacherName || 'Class Teacher'} (${modeLabel}). Please open the PTM section to book your 10-minute slot.`;

    let linkedNoticeId = event.linkedNoticeId || null;
    if (linkedNoticeId) {
      await prisma.cmsContent
        .update({
          where: { id: linkedNoticeId },
          data: {
            title: noticeTitle.slice(0, 250),
            body: noticeBody,
            targetAudience: 'Parents',
            targetClass: event.targetClass || 'ALL',
            targetSection: event.targetSection || 'ALL',
            targetStudentId: event.targetStudentId || null,
            isActive: true
          }
        })
        .catch(() => {
          linkedNoticeId = null;
        });
    }

    if (!linkedNoticeId) {
      const createdNotice = await prisma.cmsContent.create({
        data: {
          branchId: event.branchId,
          title: noticeTitle.slice(0, 250),
          body: noticeBody,
          category: 'NOTICE',
          targetAudience: 'Parents',
          targetClass: event.targetClass || 'ALL',
          targetSection: event.targetSection || 'ALL',
          targetStudentId: event.targetStudentId || null,
          isActive: true
        }
      });
      linkedNoticeId = createdNotice.id;
      await prisma.pTMEvent.update({
        where: { id: event.id },
        data: { linkedNoticeId }
      });
    }

    const studentWhere = {
      branchId: event.branchId,
      ...(event.targetStudentId ? { id: event.targetStudentId } : {}),
      ...(event.targetClass && event.targetClass !== 'ALL' ? { classOrCourse: event.targetClass } : {}),
      ...(event.targetSection && event.targetSection !== 'ALL' ? { section: event.targetSection } : {})
    };
    const matchingStudents = await prisma.studentProfile.findMany({
      where: studentWhere,
      select: {
        userId: true,
        parentLinks: { select: { parent: { select: { userId: true } } } }
      }
    });

    const recipientUserIds = new Set();
    for (const st of matchingStudents) {
      if (st.userId) recipientUserIds.add(st.userId);
      for (const link of st.parentLinks || []) {
        if (link.parent?.userId) recipientUserIds.add(link.parent.userId);
      }
    }

    const notifRows = [...recipientUserIds].map((uid) => ({
      branchId: event.branchId,
      userId: uid,
      title: noticeTitle.slice(0, 250),
      message: noticeBody,
      category: 'PTM',
      targetTab: 'PTM'
    }));
    if (notifRows.length > 0) {
      await prisma.notification.createMany({ data: notifRows });
    }
  } catch (err) {
    console.error('[PTM syncNotice] error:', err.message);
  }
}

async function resolveCallerStudentIds(portalUser) {
  if (!portalUser) return [];
  if (portalUser.role === 'STUDENT') {
    const st = await prisma.studentProfile.findFirst({
      where: { userId: portalUser.id },
      select: { id: true }
    });
    return st ? [st.id] : [];
  }
  if (portalUser.role === 'PARENT') {
    const parent = await prisma.parentProfile.findFirst({
      where: { userId: portalUser.id },
      select: {
        studentLinks: { select: { studentId: true } }
      }
    });
    return (parent?.studentLinks || []).map((l) => l.studentId).filter(Boolean);
  }
  return [];
}

// ----------------------------------------------------------------------------
// SMART PTM SLOT BOOKER
// ----------------------------------------------------------------------------

async function handleGetPtmEvents(req, res) {
  try {
    res.set('Cache-Control', 'no-store');
    const branchId = req.portalUser.branchId || (await resolveBranchId(req));
    const events = await prisma.pTMEvent.findMany({
      where: { branchId },
      include: { slots: { orderBy: { startTime: 'asc' } }, attendances: true },
      orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }]
    });

    const enriched = await enrichPtmEvents(events);
    res.json({
      success: true,
      events: enriched
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

router.get('/ptm/events', handleGetPtmEvents);

async function handleCreatePtmEvent(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const {
      title,
      eventDate,
      startTime,
      endTime,
      slotMinutes,
      meetingMode,
      meetingLink,
      targetClass,
      targetSection,
      targetStudentId,
      teacherUserId
    } = req.body || {};

    if (!title || !eventDate || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'title, eventDate, startTime, and endTime are required.' });
    }

    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    const step = Number(slotMinutes) || 10;
    if (Number.isNaN(startMins) || Number.isNaN(endMins) || endMins <= startMins || step < 5) {
      return res.status(400).json({ success: false, message: 'End Time must be strictly after Start Time (min 5-minute slot).' });
    }

    const normStart = formatMinutesToHHMM(startMins);
    const normEnd = formatMinutesToHHMM(endMins);

    let resolvedTeacherId = req.portalUser.id;
    if (teacherUserId) {
      const tUser = await prisma.user.findFirst({
        where: { id: String(teacherUserId), branchId },
        select: { id: true }
      });
      if (tUser) resolvedTeacherId = tUser.id;
    }

    const generatedSlots = generateTimeSlots(normStart, normEnd, step).map((s) => ({
      branchId,
      startTime: s.startTime,
      endTime: s.endTime,
      status: 'AVAILABLE',
      studentId: null
    }));

    if (generatedSlots.length === 0) {
      return res.status(400).json({ success: false, message: 'Availability window is too short for a slot.' });
    }

    const event = await prisma.pTMEvent.create({
      data: {
        branchId,
        teacherUserId: resolvedTeacherId,
        title: String(title).trim(),
        targetClass: String(targetClass || 'ALL').trim() || 'ALL',
        targetSection: String(targetSection || 'ALL').trim() || 'ALL',
        targetStudentId: targetStudentId || null,
        eventDate: String(eventDate).trim(),
        startTime: normStart,
        endTime: normEnd,
        slotMinutes: step,
        meetingMode: meetingMode || 'IN_PERSON',
        meetingLink: meetingLink?.trim() || null,
        slots: { create: generatedSlots }
      },
      include: { slots: { orderBy: { startTime: 'asc' } } }
    });

    const [enriched] = await enrichPtmEvents([event]);
    await syncPtmNoticeAndNotifications(event, enriched?.teacher?.fullName || req.portalUser.fullName);

    res.status(201).json({ success: true, event: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

async function handleUpdatePtmEvent(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.pTMEvent.findFirst({
      where: { id: req.params.id, branchId },
      include: { slots: { orderBy: { startTime: 'asc' } } }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'PTM Event not found in this branch.' });

    const {
      title,
      eventDate,
      startTime,
      endTime,
      slotMinutes,
      meetingMode,
      meetingLink,
      targetClass,
      targetSection,
      targetStudentId,
      teacherUserId
    } = req.body || {};

    if (!title || !eventDate || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'title, eventDate, startTime, and endTime are required.' });
    }

    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    const step = Number(slotMinutes) || existing.slotMinutes || 10;
    if (Number.isNaN(startMins) || Number.isNaN(endMins) || endMins <= startMins || step < 5) {
      return res.status(400).json({ success: false, message: 'End Time must be strictly after Start Time.' });
    }

    const normStart = formatMinutesToHHMM(startMins);
    const normEnd = formatMinutesToHHMM(endMins);

    let resolvedTeacherId = existing.teacherUserId;
    if (teacherUserId) {
      const tUser = await prisma.user.findFirst({
        where: { id: String(teacherUserId), branchId },
        select: { id: true }
      });
      if (tUser) resolvedTeacherId = tUser.id;
    }

    const updatedEvent = await prisma.$transaction(async (tx) => {
      const ev = await tx.pTMEvent.update({
        where: { id: existing.id },
        data: {
          title: String(title).trim(),
          targetClass: targetClass !== undefined ? (String(targetClass).trim() || 'ALL') : existing.targetClass,
          targetSection: targetSection !== undefined ? (String(targetSection).trim() || 'ALL') : existing.targetSection,
          targetStudentId: targetStudentId !== undefined ? (targetStudentId || null) : existing.targetStudentId,
          teacherUserId: resolvedTeacherId,
          eventDate: String(eventDate).trim(),
          startTime: normStart,
          endTime: normEnd,
          slotMinutes: step,
          meetingMode: meetingMode || existing.meetingMode,
          meetingLink: meetingLink !== undefined ? (meetingLink?.trim() || null) : existing.meetingLink
        }
      });

      const desiredSlots = generateTimeSlots(normStart, normEnd, step);
      const desiredKeySet = new Set(desiredSlots.map((d) => `${d.startTime}-${d.endTime}`));

      const existingSlots = existing.slots || [];
      const preservedByKey = new Map();
      const preservedIds = new Set();

      for (const oldSlot of existingSlots) {
        const key = `${oldSlot.startTime}-${oldSlot.endTime}`;
        if (desiredKeySet.has(key) && oldSlot.status !== 'CANCELLED' && !preservedByKey.has(key)) {
          preservedByKey.set(key, oldSlot);
          preservedIds.add(oldSlot.id);
        }
      }

      const toDeleteIds = existingSlots
        .filter((s) => !preservedIds.has(s.id))
        .map((s) => s.id);
      if (toDeleteIds.length > 0) {
        await tx.pTMSlot.deleteMany({ where: { id: { in: toDeleteIds } } });
      }

      const toCreate = desiredSlots
        .filter((d) => !preservedByKey.has(`${d.startTime}-${d.endTime}`))
        .map((d) => ({
          eventId: existing.id,
          branchId,
          startTime: d.startTime,
          endTime: d.endTime,
          status: 'AVAILABLE',
          studentId: null
        }));
      if (toCreate.length > 0) {
        await tx.pTMSlot.createMany({ data: toCreate });
      }

      return tx.pTMEvent.findUnique({
        where: { id: ev.id },
        include: { slots: { orderBy: { startTime: 'asc' } }, attendances: true }
      });
    });

    const [enriched] = await enrichPtmEvents([updatedEvent]);
    await syncPtmNoticeAndNotifications(updatedEvent, enriched?.teacher?.fullName || req.portalUser.fullName);

    res.json({ success: true, event: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/ptm/events', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'), handleCreatePtmEvent);
router.put('/ptm/events/:id', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'), handleUpdatePtmEvent);

// Edit-mode slot management (toggle AVAILABLE <-> BLOCKED, assign/unassign student)
router.patch('/ptm/slots/:slotId', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.pTMSlot.findFirst({ where: { id: req.params.slotId, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'PTM slot not found.' });

    const { status, studentId, notes, attendanceStatus } = req.body || {};
    const nextData = {};

    if (studentId !== undefined) {
      if (studentId) {
        nextData.studentId = String(studentId);
        nextData.status = 'BOOKED';
        nextData.bookedAt = existing.bookedAt || new Date();
      } else {
        nextData.studentId = null;
        nextData.bookedByParentUserId = null;
        nextData.bookedAt = null;
        nextData.status = status === 'BLOCKED' ? 'BLOCKED' : 'AVAILABLE';
      }
    } else if (status && ['AVAILABLE', 'BLOCKED', 'BOOKED'].includes(String(status))) {
      nextData.status = String(status);
      if (status === 'AVAILABLE' || status === 'BLOCKED') {
        nextData.studentId = null;
        nextData.bookedByParentUserId = null;
        nextData.bookedAt = null;
      }
    }

    if (notes !== undefined) nextData.notes = notes ? String(notes).trim() : null;
    if (attendanceStatus && ['SCHEDULED', 'ATTENDED', 'MISSED', 'RESCHEDULED'].includes(String(attendanceStatus))) {
      nextData.attendanceStatus = String(attendanceStatus);
    }

    const updated = await prisma.pTMSlot.update({
      where: { id: existing.id },
      data: nextData
    });

    res.json({ success: true, slot: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * Atomic PTM Slot Booking with Single-Slot-Per-Child Guard
 */
router.post('/ptm/slots/:slotId/book', requireRole('PARENT', 'STUDENT', 'ADMIN', 'BRANCH_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const { studentId, notes, swapFromSlotId } = req.body || {};
    const targetSlot = await prisma.pTMSlot.findUnique({ where: { id: req.params.slotId } });
    if (!targetSlot) {
      return res.status(404).json({ success: false, message: 'PTM slot not found.' });
    }

    let effectiveStudentId = studentId || null;
    if ((req.portalUser.role === 'PARENT' || req.portalUser.role === 'STUDENT') && !effectiveStudentId) {
      const myIds = await resolveCallerStudentIds(req.portalUser);
      if (myIds.length > 0) effectiveStudentId = myIds[0];
    }

    // Single-slot-per-child guard for Parent/Student
    if (req.portalUser.role === 'PARENT' || req.portalUser.role === 'STUDENT') {
      const existingBooking = await prisma.pTMSlot.findFirst({
        where: {
          eventId: targetSlot.eventId,
          status: 'BOOKED',
          id: { not: swapFromSlotId || '' },
          ...(effectiveStudentId
            ? { studentId: effectiveStudentId }
            : { bookedByParentUserId: req.portalUser.id })
        }
      });
      if (existingBooking) {
        return res.status(409).json({
          success: false,
          message: 'You already have a booked 10-minute slot for this PTM. Use "Change Slot" to switch to another open slot.'
        });
      }
    }

    const bookedSlot = await prisma.$transaction(async (tx) => {
      if (swapFromSlotId) {
        await tx.pTMSlot.updateMany({
          where: {
            id: String(swapFromSlotId),
            eventId: targetSlot.eventId,
            status: 'BOOKED'
          },
          data: {
            status: 'AVAILABLE',
            bookedByParentUserId: null,
            studentId: null,
            bookedAt: null
          }
        });
      }

      const result = await tx.pTMSlot.updateMany({
        where: { id: req.params.slotId, status: 'AVAILABLE' },
        data: {
          status: 'BOOKED',
          bookedByParentUserId: req.portalUser.id,
          studentId: effectiveStudentId,
          notes: notes?.trim() || null,
          bookedAt: new Date(),
          attendanceStatus: 'SCHEDULED'
        }
      });

      if (result.count === 0) return null;
      return tx.pTMSlot.findUnique({ where: { id: req.params.slotId } });
    });

    if (!bookedSlot) {
      return res.status(409).json({
        success: false,
        message: 'This 10-minute PTM slot was just booked by another parent or is unavailable.'
      });
    }

    res.json({ success: true, slot: bookedSlot });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/ptm/slots/:slotId/cancel', async (req, res) => {
  try {
    const slot = await prisma.pTMSlot.update({
      where: { id: req.params.slotId },
      data: { status: 'AVAILABLE', bookedByParentUserId: null, studentId: null, bookedAt: null }
    });
    res.json({ success: true, slot });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Attendance & Teacher Feedback handler (supports single studentId or batch studentIds[])
async function handlePtmAttendance(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const { ptmId } = req.params;
    const { studentId, studentIds, slotId, attendanceStatus, teacherFeedback } = req.body || {};

    if (!['SCHEDULED', 'ATTENDED', 'MISSED', 'RESCHEDULED'].includes(String(attendanceStatus || ''))) {
      return res.status(400).json({ success: false, message: 'Invalid attendanceStatus.' });
    }
    const targetStudentIds = Array.isArray(studentIds) && studentIds.length > 0
      ? [...new Set(studentIds.map(String).filter(Boolean))]
      : studentId
        ? [String(studentId)]
        : [];

    if (targetStudentIds.length === 0) {
      return res.status(400).json({ success: false, message: 'studentId or studentIds is required.' });
    }

    const event = await prisma.pTMEvent.findFirst({ where: { id: ptmId, branchId } });
    if (!event) return res.status(404).json({ success: false, message: 'PTM Event not found.' });

    const feedbackVal = teacherFeedback !== undefined ? (String(teacherFeedback).trim() || null) : undefined;

    await prisma.$transaction(async (tx) => {
      if (attendanceStatus === 'ATTENDED') {
        let targetSlot = null;
        if (slotId) {
          targetSlot = await tx.pTMSlot.findFirst({
            where: { id: String(slotId), eventId: event.id, status: { not: 'CANCELLED' } }
          });
        } else if (targetStudentIds.length === 1) {
          const existingAtt = await tx.pTMAttendance.findUnique({
            where: { eventId_studentId: { eventId: event.id, studentId: targetStudentIds[0] } }
          });
          if (existingAtt?.slotId) {
            targetSlot = await tx.pTMSlot.findFirst({
              where: { id: existingAtt.slotId, eventId: event.id, status: { not: 'CANCELLED' } }
            });
          } else {
            targetSlot = await tx.pTMSlot.findFirst({
              where: { eventId: event.id, studentId: targetStudentIds[0], status: { not: 'CANCELLED' } }
            });
          }
        }

        if (!targetSlot) {
          const err = new Error('Select the time slot for this student to mark Attended.');
          err.statusCode = 400;
          throw err;
        }

        // Multi-student slot attendance: multiple students can share targetSlot.id
        for (const sid of targetStudentIds) {
          await tx.pTMAttendance.upsert({
            where: { eventId_studentId: { eventId: event.id, studentId: sid } },
            create: {
              eventId: event.id,
              branchId,
              studentId: sid,
              slotId: targetSlot.id,
              attendanceStatus: 'ATTENDED',
              teacherFeedback: feedbackVal ?? null
            },
            update: {
              slotId: targetSlot.id,
              attendanceStatus: 'ATTENDED',
              ...(feedbackVal !== undefined ? { teacherFeedback: feedbackVal } : {})
            }
          });
        }

        await tx.pTMSlot.update({
          where: { id: targetSlot.id },
          data: {
            studentId: targetSlot.studentId || targetStudentIds[0],
            status: 'ATTENDED',
            attendanceStatus: 'ATTENDED',
            bookedAt: targetSlot.bookedAt || new Date()
          }
        });
      } else if (attendanceStatus === 'MISSED') {
        for (const sid of targetStudentIds) {
          const prevAtt = await tx.pTMAttendance.findUnique({
            where: { eventId_studentId: { eventId: event.id, studentId: sid } }
          });
          const prevSlotId = prevAtt?.slotId || null;

          await tx.pTMAttendance.upsert({
            where: { eventId_studentId: { eventId: event.id, studentId: sid } },
            create: {
              eventId: event.id,
              branchId,
              studentId: sid,
              slotId: null,
              attendanceStatus: 'MISSED',
              teacherFeedback: feedbackVal ?? null
            },
            update: {
              slotId: null,
              attendanceStatus: 'MISSED',
              ...(feedbackVal !== undefined ? { teacherFeedback: feedbackVal } : {})
            }
          });

          // Check if any OTHER students still attend that slot
          if (prevSlotId) {
            const remaining = await tx.pTMAttendance.findMany({
              where: { eventId: event.id, slotId: prevSlotId, attendanceStatus: 'ATTENDED' }
            });
            if (remaining.length === 0) {
              await tx.pTMSlot.updateMany({
                where: { id: prevSlotId, eventId: event.id },
                data: {
                  studentId: null,
                  bookedByParentUserId: null,
                  bookedAt: null,
                  status: 'AVAILABLE',
                  attendanceStatus: 'SCHEDULED',
                  teacherFeedback: null
                }
              });
            } else {
              await tx.pTMSlot.updateMany({
                where: { id: prevSlotId, studentId: sid },
                data: { studentId: remaining[0].studentId }
              });
            }
          }

          await tx.pTMSlot.updateMany({
            where: { eventId: event.id, studentId: sid, id: { not: prevSlotId || '' } },
            data: {
              studentId: null,
              bookedByParentUserId: null,
              bookedAt: null,
              status: 'AVAILABLE',
              attendanceStatus: 'SCHEDULED',
              teacherFeedback: null
            }
          });
        }
      } else {
        for (const sid of targetStudentIds) {
          await tx.pTMAttendance.upsert({
            where: { eventId_studentId: { eventId: event.id, studentId: sid } },
            create: {
              eventId: event.id,
              branchId,
              studentId: sid,
              slotId: slotId ? String(slotId) : null,
              attendanceStatus: String(attendanceStatus),
              teacherFeedback: feedbackVal ?? null
            },
            update: {
              attendanceStatus: String(attendanceStatus),
              ...(feedbackVal !== undefined ? { teacherFeedback: feedbackVal } : {})
            }
          });
        }
      }
    });

    const refreshed = await prisma.pTMEvent.findUnique({
      where: { id: event.id },
      include: { slots: { orderBy: { startTime: 'asc' } }, attendances: true }
    });
    const [enriched] = await enrichPtmEvents([refreshed]);
    res.json({ success: true, event: enriched });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

// Notify Missed PTM (single or bulk)
async function handleNotifyMissedPtm(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const { ptmId } = req.params;
    const { studentId, studentIds, message, teacherFeedback, suggestedFollowUpDate } = req.body || {};

    const targetIds = Array.isArray(studentIds) && studentIds.length > 0
      ? studentIds.map(String)
      : studentId
        ? [String(studentId)]
        : [];

    if (targetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one student to notify.' });
    }

    const event = await prisma.pTMEvent.findFirst({ where: { id: ptmId, branchId } });
    if (!event) return res.status(404).json({ success: false, message: 'PTM Event not found.' });

    const teacherUser = await prisma.user.findUnique({
      where: { id: event.teacherUserId },
      select: { fullName: true }
    });
    const teacherName = teacherUser?.fullName || req.portalUser.fullName || 'Class Teacher';

    const students = await prisma.studentProfile.findMany({
      where: { id: { in: targetIds }, branchId },
      include: {
        user: { select: { id: true, fullName: true } },
        parentLinks: { include: { parent: { select: { userId: true } } } }
      }
    });

    const now = new Date();
    const start12 = formatHHMMTo12h(event.startTime);
    const end12 = formatHHMMTo12h(event.endTime);

    for (const st of students) {
      const studentName = st.user?.fullName || 'Student';
      const classLabel = `${st.classOrCourse || ''}${st.section ? ` - ${st.section}` : ''}`.trim() || 'Class';
      const fbText = teacherFeedback && String(teacherFeedback).trim() ? ` Feedback: ${String(teacherFeedback).trim()}.` : '';
      const finalMsg = (message && String(message).trim())
        ? String(message).trim()
        : `Dear Parent, you missed today's PTM (${event.title}) for ${studentName} (${classLabel}) on ${event.eventDate} (${start12} – ${end12} IST).${fbText} Please connect with the class teacher or request a follow-up slot. Regards, ${teacherName} (Class Teacher).`;

      await prisma.$transaction(async (tx) => {
        // Release any slot held by this student
        await tx.pTMSlot.updateMany({
          where: { eventId: event.id, studentId: st.id },
          data: {
            studentId: null,
            bookedByParentUserId: null,
            bookedAt: null,
            status: 'AVAILABLE',
            attendanceStatus: 'SCHEDULED',
            teacherFeedback: null
          }
        });

        await tx.pTMAttendance.upsert({
          where: { eventId_studentId: { eventId: event.id, studentId: st.id } },
          create: {
            eventId: event.id,
            branchId,
            studentId: st.id,
            slotId: null,
            attendanceStatus: 'MISSED',
            teacherFeedback: teacherFeedback ? String(teacherFeedback).trim() : null,
            missedNoticeSentAt: now,
            followUpRequestedDate: suggestedFollowUpDate ? String(suggestedFollowUpDate).trim() : null
          },
          update: {
            slotId: null,
            attendanceStatus: 'MISSED',
            ...(teacherFeedback !== undefined ? { teacherFeedback: String(teacherFeedback).trim() || null } : {}),
            missedNoticeSentAt: now,
            ...(suggestedFollowUpDate ? { followUpRequestedDate: String(suggestedFollowUpDate).trim() } : {})
          }
        });
      });

      await prisma.cmsContent.create({
        data: {
          branchId,
          title: `Missed PTM: ${event.title} (${event.eventDate})`.slice(0, 250),
          body: finalMsg,
          category: 'NOTICE',
          targetAudience: 'Particular Student',
          targetClass: st.classOrCourse || 'ALL',
          targetSection: st.section || 'ALL',
          targetStudentId: st.id,
          isActive: true
        }
      });

      const recipientIds = new Set();
      if (st.userId) recipientIds.add(st.userId);
      for (const link of st.parentLinks || []) {
        if (link.parent?.userId) recipientIds.add(link.parent.userId);
      }
      if (recipientIds.size > 0) {
        await prisma.notification.createMany({
          data: [...recipientIds].map((uid) => ({
            branchId,
            userId: uid,
            title: `Missed PTM: ${event.title} (${studentName})`.slice(0, 250),
            message: finalMsg,
            category: 'PTM_MISSED',
            targetTab: 'PTM'
          }))
        });
      }

      sendGroupWhatsAppMessage(finalMsg, { type: 'PTM_MISSED', studentId: st.id, eventId: event.id }).catch(() => {});
    }

    const refreshed = await prisma.pTMEvent.findUnique({
      where: { id: event.id },
      include: { slots: { orderBy: { startTime: 'asc' } }, attendances: true }
    });
    const [enriched] = await enrichPtmEvents([refreshed]);

    res.json({
      success: true,
      notifiedCount: students.length,
      missedNoticeSentAt: now.toISOString(),
      event: enriched
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// Parent Request Follow-Up Slot handler
async function handleParentRequestFollowUp(req, res) {
  try {
    const { ptmId } = req.params;
    const { studentId, preferredDate, note } = req.body || {};

    let effectiveStudentId = studentId || null;
    if (!effectiveStudentId) {
      const myIds = await resolveCallerStudentIds(req.portalUser);
      if (myIds.length > 0) effectiveStudentId = myIds[0];
    }
    if (!effectiveStudentId) {
      return res.status(400).json({ success: false, message: 'Student ID is required.' });
    }

    const event = await prisma.pTMEvent.findUnique({ where: { id: ptmId } });
    if (!event) return res.status(404).json({ success: false, message: 'PTM Event not found.' });

    const updated = await prisma.pTMAttendance.upsert({
      where: { eventId_studentId: { eventId: event.id, studentId: String(effectiveStudentId) } },
      create: {
        eventId: event.id,
        branchId: event.branchId,
        studentId: String(effectiveStudentId),
        attendanceStatus: 'RESCHEDULED',
        followUpRequestedDate: preferredDate ? String(preferredDate).trim() : null,
        parentAckNote: note ? String(note).trim() : null
      },
      update: {
        attendanceStatus: 'RESCHEDULED',
        followUpRequestedDate: preferredDate ? String(preferredDate).trim() : null,
        parentAckNote: note ? String(note).trim() : null
      }
    });

    const student = await prisma.studentProfile.findUnique({
      where: { id: String(effectiveStudentId) },
      include: { user: { select: { fullName: true } } }
    });
    const studentName = student?.user?.fullName || 'Student';

    const admins = await prisma.user.findMany({
      where: {
        branchId: event.branchId,
        role: { in: ['ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL'] },
        isActive: true
      },
      select: { id: true }
    });
    const notifyIds = new Set([event.teacherUserId, ...admins.map((a) => a.id)].filter(Boolean));
    if (notifyIds.size > 0) {
      await prisma.notification.createMany({
        data: [...notifyIds].map((uid) => ({
          branchId: event.branchId,
          userId: uid,
          title: `PTM Follow-Up Requested: ${studentName}`.slice(0, 250),
          message: `Parent requested a follow-up for ${event.title}${preferredDate ? ` on ${preferredDate}` : ''}${note ? `. Note: ${note}` : ''}`,
          category: 'PTM',
          targetTab: 'PTM'
        }))
      });
    }

    res.json({ success: true, slot: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

router.patch('/ptm/:ptmId/attendance', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'), handlePtmAttendance);
router.post('/ptm/:ptmId/notify-missed', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'), handleNotifyMissedPtm);
router.post('/ptm/:ptmId/request-followup', requireRole('PARENT', 'STUDENT'), handleParentRequestFollowUp);

// ----------------------------------------------------------------------------
// DLT-COMPLIANT BULK SMS & WHATSAPP AUTOMATION
// ----------------------------------------------------------------------------

router.get('/dlt-templates', requireRole('SUPER_ADMIN', 'ADMIN', 'TEACHER', 'TRANSPORT_MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const templates = await prisma.dltTemplate.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, templates });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/dlt-templates', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { templateId, senderId, channel, eventTrigger, bodyWithPlaceholders } = req.body;
    if (!templateId || !senderId || !channel || !eventTrigger || !bodyWithPlaceholders) {
      return res.status(400).json({ success: false, message: 'All DLT template fields are required.' });
    }

    const template = await prisma.dltTemplate.create({
      data: {
        branchId,
        templateId: templateId.trim().toUpperCase(),
        senderId: senderId.trim().toUpperCase(),
        channel,
        eventTrigger,
        bodyWithPlaceholders: bodyWithPlaceholders.trim()
      }
    });
    res.status(201).json({ success: true, template });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'DLT Template ID already exists in this branch.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/dlt-templates/:id', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.dltTemplate.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'DLT template not found in this branch.' });
    const { templateId, senderId, channel, eventTrigger, bodyWithPlaceholders, isActive } = req.body || {};
    if (!templateId || !senderId || !channel || !eventTrigger || !bodyWithPlaceholders) {
      return res.status(400).json({ success: false, message: 'All DLT template fields are required.' });
    }
    const template = await prisma.dltTemplate.update({
      where: { id: existing.id },
      data: {
        templateId: String(templateId).trim().toUpperCase(),
        senderId: String(senderId).trim().toUpperCase(),
        channel,
        eventTrigger,
        bodyWithPlaceholders: String(bodyWithPlaceholders).trim(),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {})
      }
    });
    res.json({ success: true, template });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'DLT Template ID already exists in this branch.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/dlt-templates/:id', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.dltTemplate.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Template not found.' });
    await prisma.dltTemplate.delete({ where: { id: existing.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/campaigns/send', requireRole('SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'TRANSPORT_MANAGER'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { templateId, targetAudience, customPhones, variables = {} } = req.body;
    if (!templateId) return res.status(400).json({ success: false, message: 'templateId is required.' });

    const template = await prisma.dltTemplate.findFirst({
      where: { branchId, OR: [{ id: templateId }, { templateId }] }
    });
    if (!template) return res.status(404).json({ success: false, message: 'DLT Template not found in branch.' });

    const requiredVars = extractPlaceholders(template.bodyWithPlaceholders);
    const missingVariables = requiredVars.filter((v) => variables[v] === undefined || String(variables[v]).trim() === '');
    if (missingVariables.length > 0) {
      return res.status(400).json({
        success: false,
        message: `DLT Validation Failed: Missing required template variable(s): ${missingVariables.join(', ')}`,
        missingVariables
      });
    }

    let phones = [];
    if (targetAudience === 'CUSTOM' && Array.isArray(customPhones) && customPhones.length > 0) {
      phones = customPhones.map((p) => String(p).trim()).filter(Boolean);
    } else {
      const parents = await prisma.user.findMany({
        where: { branchId, role: 'PARENT', mobile: { not: null } },
        select: { mobile: true }
      });
      phones = parents.map((p) => p.mobile).filter(Boolean);
    }

    if (phones.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid recipient phone numbers found.' });
    }

    let renderedBody = template.bodyWithPlaceholders;
    for (const key of requiredVars) {
      renderedBody = renderedBody.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(variables[key]));
    }

    const logRecords = await Promise.all(
      phones.map((recipientPhone) =>
        prisma.campaignDispatchLog.create({
          data: {
            branchId,
            templateId: template.templateId,
            channel: template.channel,
            eventTrigger: template.eventTrigger,
            recipientPhone,
            renderedBody,
            status: 'SENT'
          }
        })
      )
    );

    console.log(`[DLT ${template.channel} DISPATCH] Template: ${template.templateId} (${template.senderId}) -> ${phones.length} recipient(s)`);
    res.json({ success: true, dispatchedCount: logRecords.length, renderedBody, logs: logRecords });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/logs', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const logs = await prisma.campaignDispatchLog.findMany({
      where: { branchId },
      orderBy: { dispatchedAt: 'desc' },
      take: 40
    });
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.ptmHandlers = {
  handleGetPtmEvents,
  handleCreatePtmEvent,
  handleUpdatePtmEvent,
  handlePtmAttendance,
  handleNotifyMissedPtm,
  handleParentRequestFollowUp,
  enrichPtmEvents,
  syncPtmNoticeAndNotifications
};

module.exports = router;
