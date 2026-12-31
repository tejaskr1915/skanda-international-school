const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const {
  portalAuthMiddleware,
  requireRole,
  getCurrentAcademicYearId
} = require('../middleware/rbac');

router.use(portalAuthMiddleware);

/**
 * Helper to resolve StudentProfile for STUDENT or PARENT (via ?studentId=...)
 */
async function resolveTargetStudent(req) {
  const user = req.portalUser;
  const studentInclude = {
    user: { select: { fullName: true, email: true, mobile: true } },
    branch: true,
    parentLinks: {
      include: {
        parent: {
          include: {
            user: { select: { fullName: true, email: true, mobile: true } }
          }
        }
      }
    }
  };
  if (user.role === 'STUDENT') {
    let student = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      include: studentInclude
    });
    if (!student && user.branchId) {
      const candidates = await prisma.studentProfile.findMany({
        where: { branchId: user.branchId },
        include: studentInclude
      });
      const userEmail = String(user.email || '').trim().toLowerCase();
      const userName = String(user.fullName || '').trim().toLowerCase();
      const userPhone = String(user.mobile || '').replace(/\D/g, '').slice(-10);
      const matched = candidates.find((c) => {
        const cEmail = String(c.user?.email || '').trim().toLowerCase();
        const cName = String(c.user?.fullName || '').trim().toLowerCase();
        const cPhone = String(c.user?.mobile || c.parentLinks?.[0]?.parent?.user?.mobile || '').replace(/\D/g, '').slice(-10);
        return (userEmail && cEmail === userEmail) || (userName && cName === userName && userPhone && cPhone === userPhone);
      });
      if (matched) {
        await prisma.studentProfile.update({
          where: { id: matched.id },
          data: { userId: user.id }
        }).catch(() => {});
        student = await prisma.studentProfile.findUnique({
          where: { id: matched.id },
          include: studentInclude
        });
      }
    }
    return student;
  }
  if (user.role === 'PARENT') {
    const parentProfile = await prisma.parentProfile.findUnique({
      where: { userId: user.id },
      include: {
        children: {
          include: {
            student: {
              include: studentInclude
            }
          }
        }
      }
    });
    if (!parentProfile || parentProfile.children.length === 0) return null;
    const requestedStudentId = req.query.studentId || req.body?.studentId;
    const matched = requestedStudentId
      ? parentProfile.children.find((c) => c.studentId === requestedStudentId)
      : parentProfile.children[0];
    return matched ? matched.student : parentProfile.children[0].student;
  }
  return null;
}

/**
 * GET /api/portal/student-view
 * Unified Student & Parent Dashboard Data (supports multi-child ?studentId=...)
 */
router.get('/student-view', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const student = await resolveTargetStudent(req);
    if (!student) {
      return res.status(404).json({ success: false, message: 'No student profile linked to this account.' });
    }

    const [attendance, timetable, assignments, submissions, examMarks, hallTickets, invoices, cms, leaves, branchSubjects, ayRecord] =
      await Promise.all([
        prisma.attendanceRecord.findMany({ where: { branchId: student.branchId, studentId: student.id }, orderBy: { date: 'desc' } }),
        prisma.timetableSlot.findMany({ where: { branchId: student.branchId, classOrCourse: student.classOrCourse }, orderBy: { periodNo: 'asc' } }),
        prisma.assignment.findMany({ where: { branchId: student.branchId, classOrCourse: student.classOrCourse }, orderBy: { createdAt: 'desc' } }),
        prisma.assignmentSubmission.findMany({ where: { branchId: student.branchId, studentId: student.id } }),
        prisma.examMark.findMany({
          where: { branchId: student.branchId, studentId: student.id },
          include: { exam: true }
        }),
        prisma.hallTicket.findMany({
          where: { branchId: student.branchId, studentId: student.id },
          include: { exam: true }
        }),
        prisma.feeInvoice.findMany({
          where: { branchId: student.branchId, studentId: student.id },
          include: { transactions: true }
        }),
        prisma.cmsContent.findMany({ where: { branchId: student.branchId, isActive: true }, orderBy: { updatedAt: 'desc' } }),
        prisma.leaveRequest.findMany({ where: { branchId: student.branchId, requesterUserId: student.userId }, orderBy: { createdAt: 'desc' } }),
        prisma.branchSubject.findMany({
          where: { branchId: student.branchId, gradeOrCourse: student.classOrCourse },
          orderBy: { name: 'asc' }
        }),
        student.academicYearId
          ? prisma.academicYear.findUnique({ where: { id: student.academicYearId } }).catch(() => null)
          : Promise.resolve(null)
      ]);

    const totalClasses = attendance.length;
    const presentCount = attendance.filter((a) => a.status === 'PRESENT').length;
    const attendancePct = totalClasses > 0 ? Math.round((presentCount / totalClasses) * 100) : 100;
    const isShortageAlert = student.institutionType === 'COLLEGE' && attendancePct < 75;

    const submissionMap = Object.fromEntries(submissions.map((s) => [s.assignmentId, s]));
    const primaryParent = student.parentLinks?.[0]?.parent;
    const parentMobile = primaryParent?.user?.mobile || primaryParent?.phone || '';
    const parentEmail = primaryParent?.user?.email || '';
    const studentMobile = student.user?.mobile || parentMobile || '';

    const filteredCms = (cms || []).filter((item) => {
      if (String(item.category || '').toUpperCase() !== 'NOTICE') return true;
      const aud = String(item.targetAudience || 'All').trim();
      if (aud === 'Teachers') return false;
      if (req.portalUser?.role === 'STUDENT' && aud === 'Parents') return false;
      if (req.portalUser?.role === 'PARENT' && aud === 'Students') return false;
      if (aud === 'Particular Student') {
        return Boolean(item.targetStudentId && item.targetStudentId === student.id);
      }
      if (item.targetClass && item.targetClass !== 'ALL' && item.targetClass !== student.classOrCourse) {
        return false;
      }
      if (item.targetSection && item.targetSection !== 'ALL' && item.targetSection !== student.section) {
        return false;
      }
      return true;
    });

    return res.json({
      success: true,
      student: {
        id: student.id,
        fullName: (student.user?.fullName || '').trim(),
        email: student.user?.email || '',
        mobile: studentMobile,
        admissionNo: student.admissionNo,
        rollNumber: student.rollNumber,
        classOrCourse: student.classOrCourse,
        section: student.section,
        institutionType: student.institutionType,
        boardOrDept: student.boardOrDept,
        academicYear: ayRecord?.name || student.branch?.activeAcademicYear || '',
        dob: student.dob || '',
        gender: student.gender || '',
        bloodGroup: student.bloodGroup || '',
        address: student.address || '',
        fatherName: student.fatherName || '',
        motherName: student.motherName || '',
        parentMobile,
        parentEmail,
        hasGovernmentId: Boolean(student.aadhaarNumber),
        aadhaarVerified: Boolean(student.aadhaarNumber),
        transportOpted: Boolean(student.transportOpted),
        hostelOpted: Boolean(student.hostelOpted),
        libraryOpted: student.libraryOpted !== false,
        attendanceMode: student.branch?.operationalConfig?.attendanceMode || 'DAILY',
        subjects: branchSubjects.map((s) => s.name),
        branch: student.branch
      },
      attendance: {
        records: attendance,
        totalClasses,
        presentCount,
        attendancePct,
        isShortageAlert
      },
      timetable,
      assignments: assignments.map((a) => ({
        ...a,
        submission: submissionMap[a.id] || null
      })),
      examMarks: examMarks.filter((m) => m.exam?.isPublished),
      hallTickets,
      invoices,
      cms: filteredCms,
      leaves
    });
  } catch (error) {
    console.error('Student view error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load student dashboard.' });
  }
});

/**
 * POST /api/portal/assignments/:id/submit
 */
router.post('/assignments/:id/submit', requireRole('STUDENT'), async (req, res) => {
  try {
    const student = await resolveTargetStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student profile not found.' });
    const { content } = req.body || {};
    if (!content || !content.trim()) return res.status(400).json({ success: false, message: 'Submission content is required.' });

    const submission = await prisma.assignmentSubmission.create({
      data: {
        assignmentId: req.params.id,
        studentId: student.id,
        branchId: student.branchId,
        content: content.trim()
      }
    });
    return res.status(201).json({ success: true, submission });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to submit assignment.' });
  }
});

/**
 * POST /api/portal/fees/:invoiceId/pay
 * Priority allocation for Student/Parent online payment: fines -> tuition -> transport
 */
router.post('/fees/:invoiceId/pay', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  try {
    const payAmount = Number(req.body?.amount) || 0;
    if (payAmount <= 0) return res.status(400).json({ success: false, message: 'Payment amount must be > 0.' });

    const inv = await prisma.feeInvoice.findUnique({ where: { id: req.params.invoiceId } });
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    let remaining = payAmount;
    const allocatedToFines = Math.min(remaining, inv.finesDue);
    remaining -= allocatedToFines;
    const allocatedToTuition = Math.min(remaining, inv.tuitionDue);
    remaining -= allocatedToTuition;
    const allocatedToTransport = Math.min(remaining, inv.transportDue);
    remaining -= allocatedToTransport;

    const newFines = inv.finesDue - allocatedToFines;
    const newTuition = inv.tuitionDue - allocatedToTuition;
    const newTransport = inv.transportDue - allocatedToTransport;
    const newStatus = newFines + newTuition + newTransport === 0 ? 'PAID' : 'PARTIAL';

    const tx = await prisma.feeTransaction.create({
      data: {
        invoiceId: inv.id,
        branchId: inv.branchId,
        amount: payAmount,
        allocatedToFines,
        allocatedToTuition,
        allocatedToTransport,
        paymentMethod: 'ONLINE_UPI',
        receiptNo: `RCP-${Date.now().toString().slice(-6)}`
      }
    });

    const updated = await prisma.feeInvoice.update({
      where: { id: inv.id },
      data: {
        finesDue: newFines,
        tuitionDue: newTuition,
        transportDue: newTransport,
        totalPaid: inv.totalPaid + payAmount,
        status: newStatus
      }
    });

    return res.json({ success: true, invoice: updated, transaction: tx });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to process fee payment.' });
  }
});

/**
 * POST /api/portal/leaves
 * Submit LeaveRequest (STUDENT or TEACHER)
 */
router.post('/leaves', requireRole('STUDENT', 'PARENT', 'TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { fromDate, toDate, reason } = req.body || {};
    if (!fromDate || !toDate || !reason) {
      return res.status(400).json({ success: false, message: 'fromDate, toDate, and reason are required.' });
    }

    const leave = await prisma.leaveRequest.create({
      data: {
        branchId,
        academicYearId,
        requesterUserId: user.id,
        requesterType: user.role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
        fromDate,
        toDate,
        reason: reason.trim()
      }
    });
    return res.status(201).json({ success: true, leave });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
  }
});

/**
 * GET /api/portal/teacher-view
 */
router.get('/teacher-view', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;

    const [
      branchCfg,
      students,
      timetable,
      assignments,
      exams,
      examMarks,
      leaves,
      attendanceRows,
      studyDocs,
      ptmEvents,
      messages
    ] = await Promise.all([
      prisma.branch.findUnique({
        where: { id: branchId },
        include: { gradesOrCourses: true, subjects: true }
      }),
      prisma.studentProfile.findMany({
        where: { branchId },
        include: {
          user: { select: { fullName: true, email: true, mobile: true } },
          parentLinks: { include: { parent: { include: { user: { select: { fullName: true, mobile: true, email: true } } } } } }
        },
        orderBy: { rollNumber: 'asc' }
      }),
      prisma.timetableSlot.findMany({ where: { branchId, teacherUserId: user.id }, orderBy: { periodNo: 'asc' } }),
      prisma.assignment.findMany({
        where: { branchId, teacherUserId: user.id },
        include: { submissions: true },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.exam.findMany({ where: { branchId }, orderBy: { createdAt: 'desc' } }),
      prisma.examMark.findMany({ where: { branchId }, include: { exam: true }, orderBy: { id: 'desc' }, take: 100 }),
      prisma.leaveRequest.findMany({ where: { branchId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      prisma.attendanceRecord.findMany({ where: { branchId }, orderBy: { date: 'desc' }, take: 500 }),
      prisma.cmsContent.findMany({ where: { branchId, category: 'STUDY_MATERIAL', isActive: true }, orderBy: { updatedAt: 'desc' } }),
      prisma.pTMEvent.findMany({ where: { branchId, teacherUserId: user.id }, include: { slots: true }, orderBy: { createdAt: 'desc' } }),
      prisma.messageThread.findMany({ where: { branchId, senderId: user.id }, orderBy: { createdAt: 'desc' }, take: 40 })
    ]);

    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const attStatsByStudent = {};
    const historyMap = {};
    for (const r of attendanceRows) {
      if (!attStatsByStudent[r.studentId]) attStatsByStudent[r.studentId] = { total: 0, present: 0 };
      attStatsByStudent[r.studentId].total++;
      if (r.status === 'PRESENT') attStatsByStudent[r.studentId].present++;

      const st = studentMap[r.studentId];
      const cls = st ? `${st.classOrCourse} - ${st.section || 'A'}` : 'All Classes';
      const key = `${r.date}__${cls}`;
      if (!historyMap[key]) historyMap[key] = { date: r.date, className: cls, present: 0, absent: 0, late: 0, total: 0 };
      historyMap[key].total++;
      if (r.status === 'PRESENT') historyMap[key].present++;
      else if (r.status === 'ABSENT') historyMap[key].absent++;
      else historyMap[key].late++;
    }

    const studyMaterials = studyDocs.map((doc) => {
      let meta = {};
      try { meta = JSON.parse(doc.body || '{}'); } catch {}
      return { id: doc.id, title: doc.title, updatedAt: doc.updatedAt, ...meta };
    });

    const isClassTeacher = true;
    const assignedClass = timetable[0]?.classOrCourse || branchCfg?.gradesOrCourses?.[0]?.name || 'Grade 10';
    const assignedSection = timetable[0]?.section || 'A';

    return res.json({
      success: true,
      teacher: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        department: user.department,
        branch: user.branch,
        isClassTeacher,
        assignedClass,
        assignedSection
      },
      branchConfig: {
        gradesOrCourses: branchCfg?.gradesOrCourses || [],
        subjects: branchCfg?.subjects || []
      },
      students: students.map((s) => {
        const stAtt = attStatsByStudent[s.id];
        const attPct = stAtt && stAtt.total > 0 ? Math.round((stAtt.present / stAtt.total) * 100) : 100;
        const parent = s.parentLinks?.[0]?.parent?.user;
        return {
          id: s.id,
          userId: s.userId,
          fullName: s.user.fullName,
          email: s.user.email,
          mobile: s.user.mobile,
          admissionNo: s.admissionNo,
          rollNumber: s.rollNumber,
          classOrCourse: s.classOrCourse,
          section: s.section || 'A',
          institutionType: s.institutionType,
          boardOrDept: s.boardOrDept,
          hostelOpted: s.hostelOpted,
          transportOpted: s.transportOpted,
          libraryOpted: s.libraryOpted,
          attendancePct: attPct,
          parentName: parent?.fullName || 'Parent / Guardian',
          parentMobile: parent?.mobile || s.user.mobile || 'N/A',
          parentEmail: parent?.email || 'N/A'
        };
      }),
      timetable,
      assignments,
      exams,
      examMarks: examMarks.map((m) => ({
        ...m,
        studentName: studentMap[m.studentId]?.user?.fullName || 'Student',
        classOrCourse: studentMap[m.studentId]?.classOrCourse || ''
      })),
      attendanceHistory: Object.values(historyMap).sort((a, b) => String(b.date).localeCompare(String(a.date))),
      studyMaterials,
      ptmEvents,
      messages,
      leaves
    });
  } catch (error) {
    console.error('Teacher view error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load teacher dashboard.' });
  }
});

function normalizeIsoDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return new Date().toISOString().split('T')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return s.slice(0, 10);
}

/**
 * GET /api/portal/teacher/attendance
 */
router.get('/teacher/attendance', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const targetClass = req.query.className || req.query.classOrCourse || '';
    const targetSection = req.query.section || '';
    const targetDate = req.query.date ? normalizeIsoDate(req.query.date) : '';

    const [students, rows] = await Promise.all([
      prisma.studentProfile.findMany({ where: { branchId }, select: { id: true, classOrCourse: true, section: true } }),
      prisma.attendanceRecord.findMany({ where: { branchId }, orderBy: { date: 'desc' }, take: 1000 })
    ]);
    const stMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const historyMap = {};
    for (const r of rows) {
      const st = stMap[r.studentId];
      const cls = st ? `${st.classOrCourse} - ${st.section || 'A'}` : 'All Classes';
      const key = `${r.date}__${cls}`;
      if (!historyMap[key]) historyMap[key] = { date: r.date, className: cls, present: 0, absent: 0, late: 0, total: 0 };
      historyMap[key].total++;
      if (r.status === 'PRESENT') historyMap[key].present++;
      else if (r.status === 'ABSENT') historyMap[key].absent++;
      else historyMap[key].late++;
    }

    const filteredRecords = rows.filter((r) => {
      if (targetDate && r.date !== targetDate) return false;
      const st = stMap[r.studentId];
      if (targetClass && st && st.classOrCourse !== targetClass) return false;
      if (targetSection && targetSection !== 'All' && st && (st.section || 'A') !== targetSection) return false;
      return true;
    });

    return res.json({
      success: true,
      records: filteredRecords,
      history: Object.values(historyMap).sort((a, b) => String(b.date).localeCompare(String(a.date)))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load attendance history.' });
  }
});

/**
 * POST /api/portal/teacher/attendance/sync (and /teacher/attendance alias)
 */
async function handleTeacherAttendanceSync(req, res) {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { entries, date } = req.body || {};
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, message: 'Attendance entries array is required.' });
    }

    const synced = [];
    for (const entry of entries) {
      const entryDate = normalizeIsoDate(entry.date || date);
      const normStatus = ['PRESENT', 'ABSENT', 'LATE'].includes(String(entry.status || '').toUpperCase())
        ? String(entry.status).toUpperCase()
        : 'PRESENT';
      await prisma.attendanceRecord.deleteMany({
        where: { branchId, studentId: entry.studentId, date: entryDate }
      });
      const rec = await prisma.attendanceRecord.create({
        data: {
          branchId,
          academicYearId,
          studentId: entry.studentId,
          date: entryDate,
          status: normStatus,
          markedByUserId: user.id,
          offlineCapturedAt: entry.offlineCapturedAt ? new Date(entry.offlineCapturedAt) : new Date(),
          syncedAt: new Date()
        }
      });
      synced.push(rec);
    }

    return res.json({ success: true, syncedCount: synced.length, records: synced });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to sync attendance records.' });
  }
}

router.post('/teacher/attendance/sync', requireRole('TEACHER'), handleTeacherAttendanceSync);
router.post('/teacher/attendance', requireRole('TEACHER'), handleTeacherAttendanceSync);

/**
 * POST /api/portal/teacher/timetable (Class Teacher Timetable Builder)
 */
router.post('/teacher/timetable', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { classOrCourse, section = 'A', slots = [] } = req.body || {};
    if (!classOrCourse) return res.status(400).json({ success: false, message: 'classOrCourse is required.' });

    await prisma.$transaction(async (tx) => {
      await tx.timetableSlot.deleteMany({ where: { branchId, classOrCourse, section } });
      for (const sl of slots) {
        if (sl.dayOfWeek && sl.periodNo && sl.subject) {
          await tx.timetableSlot.create({
            data: {
              branchId,
              academicYearId,
              classOrCourse,
              section,
              dayOfWeek: sl.dayOfWeek,
              periodNo: Number(sl.periodNo),
              timeRange: sl.timeRange || '09:00 - 09:45',
              subject: String(sl.subject).trim(),
              teacherUserId: sl.teacherUserId || user.id
            }
          });
        }
      }
    });
    return res.json({ success: true, message: `Class timetable saved for ${classOrCourse} - ${section}.` });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to save class timetable.' });
  }
});

/**
 * POST /api/portal/teacher/assignments
 */
router.post('/teacher/assignments', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { classOrCourse, section = 'A', subject, title, description, dueDate, maxMarks = 20, attachmentUrl = '', isDraft = false } = req.body || {};
    if (!classOrCourse || !subject || !title) {
      return res.status(400).json({ success: false, message: 'classOrCourse, subject, and title are required.' });
    }
    const packedDesc = JSON.stringify({
      text: description || '',
      section: section || 'A',
      maxMarks: Number(maxMarks) || 20,
      attachmentUrl: attachmentUrl || '',
      isDraft: Boolean(isDraft)
    });
    const assignment = await prisma.assignment.create({
      data: {
        branchId,
        academicYearId,
        classOrCourse,
        subject,
        title: title.trim(),
        description: packedDesc,
        dueDate: dueDate || '2026-12-10',
        teacherUserId: user.id
      }
    });
    return res.status(201).json({ success: true, assignment });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to post assignment.' });
  }
});

/**
 * GET /api/portal/teacher/assignments/:id/submissions
 */
router.get('/teacher/assignments/:id/submissions', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const assignment = await prisma.assignment.findFirst({ where: { id: req.params.id, branchId } });
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found.' });

    const [classStudents, submissions] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { branchId, classOrCourse: assignment.classOrCourse },
        include: { user: { select: { fullName: true } } },
        orderBy: { rollNumber: 'asc' }
      }),
      prisma.assignmentSubmission.findMany({ where: { assignmentId: assignment.id, branchId } })
    ]);
    const subMap = Object.fromEntries(submissions.map((s) => [s.studentId, s]));

    const rows = classStudents.map((st) => {
      const sub = subMap[st.id];
      const status = sub ? (sub.marks !== null && sub.marks !== undefined ? 'GRADED' : 'SUBMITTED') : 'PENDING';
      return {
        studentId: st.id,
        rollNumber: st.rollNumber,
        studentName: st.user?.fullName || 'Student',
        section: st.section || 'A',
        submissionId: sub?.id || null,
        status,
        content: sub?.content || '',
        marks: sub?.marks ?? null,
        feedback: sub?.feedback || '',
        submittedAt: sub?.submittedAt || null
      };
    });

    return res.json({ success: true, assignment, submissions: rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load assignment submissions.' });
  }
});

/**
 * POST /api/portal/teacher/assignments/:assignmentId/grade
 */
router.post('/teacher/assignments/:assignmentId/grade', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const assignmentId = req.params.assignmentId;
    const { studentId, marks, feedback } = req.body || {};
    if (!studentId || marks === undefined || marks === '') {
      return res.status(400).json({ success: false, message: 'studentId and marks are required.' });
    }
    const existing = await prisma.assignmentSubmission.findFirst({ where: { assignmentId, studentId, branchId } });
    const saved = existing
      ? await prisma.assignmentSubmission.update({
          where: { id: existing.id },
          data: { marks: Number(marks) || 0, feedback: feedback || '' }
        })
      : await prisma.assignmentSubmission.create({
          data: {
            assignmentId,
            studentId,
            branchId,
            content: 'Graded by teacher',
            marks: Number(marks) || 0,
            feedback: feedback || ''
          }
        });
    return res.json({ success: true, submission: { ...saved, status: 'GRADED', gradedAt: new Date().toISOString() } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to save assignment grade.' });
  }
});

/**
 * POST /api/portal/teacher/submissions/:id/grade
 */
router.post('/teacher/submissions/:id/grade', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const { marks, feedback, assignmentId, studentId } = req.body || {};
    let updated;
    if (req.params.id === 'new' && assignmentId && studentId) {
      const existing = await prisma.assignmentSubmission.findFirst({ where: { assignmentId, studentId, branchId } });
      if (existing) {
        updated = await prisma.assignmentSubmission.update({
          where: { id: existing.id },
          data: { marks: Number(marks) || 0, feedback: feedback || '' }
        });
      } else {
        updated = await prisma.assignmentSubmission.create({
          data: { assignmentId, studentId, branchId, content: 'Graded offline/in-class', marks: Number(marks) || 0, feedback: feedback || '' }
        });
      }
    } else {
      updated = await prisma.assignmentSubmission.update({
        where: { id: req.params.id },
        data: { marks: Number(marks) || 0, feedback: feedback || '' }
      });
    }
    return res.json({ success: true, submission: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to grade submission.' });
  }
});

/**
 * GET /api/portal/teacher/marks & POST /api/portal/teacher/marks
 */
router.get('/teacher/marks', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const { examId, subject, classOrCourse } = req.query;
    const [marks, students] = await Promise.all([
      prisma.examMark.findMany({
        where: {
          branchId,
          ...(examId ? { examId: String(examId) } : {}),
          ...(subject ? { subject: String(subject) } : {})
        },
        include: { exam: true },
        orderBy: { id: 'desc' }
      }),
      prisma.studentProfile.findMany({
        where: { branchId, ...(classOrCourse ? { classOrCourse: String(classOrCourse) } : {}) },
        include: { user: { select: { fullName: true } } }
      })
    ]);
    const stMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const filtered = classOrCourse ? marks.filter((m) => Boolean(stMap[m.studentId])) : marks;
    return res.json({
      success: true,
      marks: filtered.map((m) => {
        const pct = m.maxMarks > 0 ? Math.round((m.marksObtained / m.maxMarks) * 100) : 0;
        return {
          ...m,
          studentName: stMap[m.studentId]?.user?.fullName || 'Student',
          rollNumber: stMap[m.studentId]?.rollNumber || '',
          classOrCourse: stMap[m.studentId]?.classOrCourse || '',
          percentage: pct,
          result: pct >= 35 ? 'PASS' : 'FAIL'
        };
      })
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load marks.' });
  }
});

router.post('/teacher/marks', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const { examId, studentId, subject, marksObtained, maxMarks = 100, entries, status = 'SUBMITTED', classOrCourse } = req.body || {};

    let targetExamId = examId;
    if (!targetExamId) {
      const existingExam = await prisma.exam.findFirst({ where: { branchId }, orderBy: { createdAt: 'desc' } });
      if (existingExam) {
        targetExamId = existingExam.id;
      } else {
        const ayId = await getCurrentAcademicYearId(branchId);
        const createdExam = await prisma.exam.create({
          data: {
            branchId,
            academicYearId: ayId,
            name: 'Term 1 Assessment',
            classOrCourse: classOrCourse || 'Grade 10',
            examDate: new Date().toISOString().slice(0, 10),
            isPublished: status === 'SUBMITTED'
          }
        });
        targetExamId = createdExam.id;
      }
    }

    const computeGrade = (score, max) => {
      const pct = max > 0 ? (score / max) * 100 : 0;
      if (pct >= 90) return 'A+';
      if (pct >= 80) return 'A';
      if (pct >= 70) return 'B';
      if (pct >= 55) return 'C';
      if (pct >= 35) return 'D';
      return 'F';
    };

    if (Array.isArray(entries) && entries.length > 0) {
      const saved = [];
      for (const e of entries) {
        if (!e.studentId || e.marksObtained === undefined || e.marksObtained === '') continue;
        const score = Number(e.marksObtained);
        const max = Number(maxMarks) || 100;
        const grade = computeGrade(score, max);
        await prisma.examMark.deleteMany({
          where: { examId: targetExamId, branchId, studentId: e.studentId, subject: subject || 'Mathematics' }
        });
        const m = await prisma.examMark.create({
          data: {
            examId: targetExamId,
            branchId,
            studentId: e.studentId,
            subject: subject || 'Mathematics',
            marksObtained: score,
            maxMarks: max,
            grade
          }
        });
        saved.push({ ...m, status, percentage: Math.round((score / max) * 100), result: (score / max) * 100 >= 35 ? 'PASS' : 'FAIL' });
      }
      return res.status(201).json({ success: true, savedCount: saved.length, marks: saved, status });
    }

    if (!studentId || !subject || marksObtained === undefined) {
      return res.status(400).json({ success: false, message: 'studentId, subject, and marksObtained are required.' });
    }
    const score = Number(marksObtained);
    const max = Number(maxMarks) || 100;
    const grade = computeGrade(score, max);
    const mark = await prisma.examMark.create({
      data: { examId: targetExamId, branchId, studentId, subject, marksObtained: score, maxMarks: max, grade }
    });
    return res.status(201).json({ success: true, mark });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to enter exam marks.' });
  }
});

/**
 * PUT /api/portal/teacher/assignments/:id
 */
router.put('/teacher/assignments/:id', requireRole('TEACHER'), async (req, res) => {
  try {
    const { title, description, subject, dueDate, classOrCourse, section = 'A', maxMarks = 20, attachmentUrl = '' } = req.body || {};
    const updateData = {};
    if (title !== undefined) updateData.title = title.trim();
    if (subject !== undefined) updateData.subject = subject;
    if (dueDate !== undefined) updateData.dueDate = dueDate;
    if (classOrCourse !== undefined) updateData.classOrCourse = classOrCourse;
    if (description !== undefined) {
      updateData.description = JSON.stringify({
        text: description.trim(),
        section,
        maxMarks: Number(maxMarks) || 20,
        attachmentUrl
      });
    }
    const assignment = await prisma.assignment.update({ where: { id: req.params.id }, data: updateData });
    return res.json({ success: true, assignment });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update assignment.' });
  }
});

/**
 * Study Material CRUD (/teacher/study-materials & /student/study-materials)
 */
router.get('/teacher/study-materials', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const docs = await prisma.cmsContent.findMany({
      where: { branchId, category: 'STUDY_MATERIAL', isActive: true },
      orderBy: { updatedAt: 'desc' }
    });
    const materials = docs.map((d) => {
      let meta = {};
      try { meta = JSON.parse(d.body || '{}'); } catch {}
      return { id: d.id, title: d.title, updatedAt: d.updatedAt, ...meta };
    });
    return res.json({ success: true, materials });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load study materials.' });
  }
});

router.post('/teacher/study-materials', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const { title, classOrCourse, section = 'All', subject, chapter = '', materialType = 'PDF', urlOrFile = '', description = '' } = req.body || {};
    if (!title || !classOrCourse || !subject) {
      return res.status(400).json({ success: false, message: 'Title, Class/Grade, and Subject are required.' });
    }
    const created = await prisma.cmsContent.create({
      data: {
        branchId: user.branchId,
        title: title.trim(),
        category: 'STUDY_MATERIAL',
        isActive: true,
        body: JSON.stringify({
          classOrCourse,
          section,
          subject,
          chapter,
          materialType,
          urlOrFile,
          description,
          teacherUserId: user.id,
          teacherName: user.fullName
        })
      }
    });
    return res.status(201).json({ success: true, material: { id: created.id, title: created.title, classOrCourse, section, subject, chapter, materialType, urlOrFile, description } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to create study material.' });
  }
});

router.put('/teacher/study-materials/:id', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const { title, classOrCourse, section = 'All', subject, chapter = '', materialType = 'PDF', urlOrFile = '', description = '' } = req.body || {};
    const updated = await prisma.cmsContent.update({
      where: { id: req.params.id },
      data: {
        ...(title ? { title: title.trim() } : {}),
        body: JSON.stringify({
          classOrCourse,
          section,
          subject,
          chapter,
          materialType,
          urlOrFile,
          description,
          teacherUserId: user.id,
          teacherName: user.fullName
        })
      }
    });
    return res.json({ success: true, material: { id: updated.id, title: updated.title, classOrCourse, section, subject, chapter, materialType, urlOrFile, description } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update study material.' });
  }
});

router.delete('/teacher/study-materials/:id', requireRole('TEACHER'), async (req, res) => {
  try {
    await prisma.cmsContent.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Study material deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to delete study material.' });
  }
});

router.get('/student/study-materials', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  try {
    const student = await resolveTargetStudent(req);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' });
    const docs = await prisma.cmsContent.findMany({
      where: { branchId: student.branchId, category: 'STUDY_MATERIAL', isActive: true },
      orderBy: { updatedAt: 'desc' }
    });
    const materials = docs
      .map((d) => {
        let meta = {};
        try { meta = JSON.parse(d.body || '{}'); } catch {}
        return { id: d.id, title: d.title, updatedAt: d.updatedAt, ...meta };
      })
      .filter(
        (m) =>
          m.classOrCourse === student.classOrCourse &&
          (!m.section || m.section === 'All' || m.section === (student.section || 'A'))
      );
    return res.json({ success: true, materials });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load student study materials.' });
  }
});

/**
 * POST /api/portal/teacher/ai/question-paper
 */
router.post('/teacher/ai/question-paper', requireRole('TEACHER'), async (req, res) => {
  try {
    const {
      classOrCourse = 'Grade 10',
      subject = 'Mathematics',
      topics = 'Core Curriculum Topics',
      examTitle = 'Model Assessment Paper',
      totalMarks = 80,
      durationMins = 120,
      rememberPct = 20,
      understandPct = 30,
      applyPct = 30,
      analyzePct = 20
    } = req.body || {};

    const r = Number(rememberPct) || 0;
    const u = Number(understandPct) || 0;
    const a = Number(applyPct) || 0;
    const n = Number(analyzePct) || 0;
    if (r + u + a + n !== 100) {
      return res.status(400).json({ success: false, message: "Bloom's Taxonomy percentages must sum to exactly 100%." });
    }

    const tot = Math.max(10, Number(totalMarks) || 80);
    const mR = Math.round((tot * r) / 100);
    const mU = Math.round((tot * u) / 100);
    const mA = Math.round((tot * a) / 100);
    const mN = Math.max(0, tot - mR - mU - mA);

    const paperText =
      `SKANDA INTERNATIONAL SCHOOL\n` +
      `${examTitle.toUpperCase()} — ${classOrCourse.toUpperCase()} (${subject.toUpperCase()})\n` +
      `Time Allowed: ${durationMins} Minutes | Maximum Marks: ${tot}\n` +
      `Syllabus Topics: ${topics}\n` +
      `Bloom's Weightage: Remember ${r}% (${mR}M) | Understand ${u}% (${mU}M) | Apply ${a}% (${mA}M) | Analyze ${n}% (${mN}M)\n` +
      `====================================================================\n\n` +
      `SECTION A — REMEMBER (${mR} Marks)\n` +
      `Q1. Define key principles and fundamental terminology from "${topics}". [${Math.max(1, Math.floor(mR / 2))}M]\n` +
      `Q2. List core formulas/definitions covered in ${subject} (${topics}). [${Math.max(1, mR - Math.floor(mR / 2))}M]\n\n` +
      `SECTION B — UNDERSTAND (${mU} Marks)\n` +
      `Q3. Explain with a labelled diagram or structured example how "${topics}" works in practice. [${Math.max(1, Math.floor(mU / 2))}M]\n` +
      `Q4. Differentiate between the primary concepts introduced in "${topics}". [${Math.max(1, mU - Math.floor(mU / 2))}M]\n\n` +
      `SECTION C — APPLY (${mA} Marks)\n` +
      `Q5. Solve a structured real-world problem based on "${topics}" showing all intermediate steps. [${Math.max(1, Math.floor(mA / 2))}M]\n` +
      `Q6. Apply ${subject} rules to compute the expected outcome for the given scenario. [${Math.max(1, mA - Math.floor(mA / 2))}M]\n\n` +
      `SECTION D — ANALYZE & EVALUATE (${mN} Marks)\n` +
      `Q7. Case Study: Critically evaluate errors in a sample solution on "${topics}" and formulate the corrected proof. [${mN}M]`;

    const rubricText =
      `ANSWER KEY & MARKING RUBRIC — ${subject} (${classOrCourse})\n` +
      `Total Marks: ${tot}\n` +
      `--------------------------------------------------------------------\n` +
      `• Section A (${mR}M): Full marks for accurate definitions, units, and exact recall.\n` +
      `• Section B (${mU}M): 50% for conceptual explanation + 50% for diagram/example clarity.\n` +
      `• Section C (${mA}M): Step-marking: Formula (25%), Substitution (25%), Calculation & Final Unit (50%).\n` +
      `• Section D (${mN}M): Analytical reasoning (40%), error identification (30%), justified conclusion (30%).`;

    return res.json({ success: true, paperText, rubricText });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to generate question paper.' });
  }
});

/**
 * Teacher Messages (Group Class or Individual Student)
 */
router.get('/teacher/messages', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const messages = await prisma.messageThread.findMany({
      where: { branchId: user.branchId, senderId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    return res.json({ success: true, messages });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load messages.' });
  }
});

router.post('/teacher/messages', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { mode = 'GROUP', classOrCourse, section = 'A', recipientStudentId, subject, body } = req.body || {};
    if (!subject || !body) {
      return res.status(400).json({ success: false, message: 'Subject and message body are required.' });
    }

    let recipientName = `${classOrCourse} - Sec ${section} (Class Group)`;
    let targetStudents = [];
    if (mode === 'INDIVIDUAL' && recipientStudentId) {
      const st = await prisma.studentProfile.findFirst({
        where: { id: recipientStudentId, branchId },
        include: { user: { select: { id: true, fullName: true } } }
      });
      if (st) {
        recipientName = `${st.user?.fullName || 'Student'} (${st.classOrCourse} - ${st.section})`;
        targetStudents = [st];
      }
    } else if (classOrCourse) {
      targetStudents = await prisma.studentProfile.findMany({
        where: { branchId, classOrCourse, ...(section && section !== 'All' ? { section } : {}) },
        include: { user: { select: { id: true, fullName: true } } }
      });
    }

    const thread = await prisma.messageThread.create({
      data: {
        branchId,
        academicYearId,
        senderId: user.id,
        senderName: user.fullName,
        senderRole: user.role,
        recipientId: mode === 'INDIVIDUAL' ? targetStudents[0]?.userId || null : null,
        recipientName,
        subject: subject.trim(),
        body: body.trim()
      }
    });

    for (const st of targetStudents) {
      if (st.userId) {
        await prisma.notification.create({
          data: {
            branchId,
            userId: st.userId,
            title: `Message from ${user.fullName}: ${subject.trim()}`,
            message: body.trim().slice(0, 240),
            category: 'TEACHER_MESSAGE',
            targetTab: 'Messages'
          }
        });
      }
    }

    return res.status(201).json({ success: true, thread, deliveredCount: targetStudents.length });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
});

/**
 * Teacher PTM (Target Entire Class Group or Specific Student)
 */
router.get('/teacher/ptm', requireRole('TEACHER'), async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const user = req.portalUser;
    const events = await prisma.pTMEvent.findMany({
      where: { branchId: user.branchId, teacherUserId: user.id },
      include: { slots: { orderBy: { startTime: 'asc' } } },
      orderBy: { createdAt: 'desc' }
    });
    const { enrichPtmEvents } = require('./commsRoutes').ptmHandlers;
    const enriched = await enrichPtmEvents(events);
    return res.json({ success: true, events: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load PTM events.' });
  }
});

router.post('/teacher/ptm', requireRole('TEACHER'), async (req, res) => {
  try {
    const user = req.portalUser;
    const branchId = user.branchId;
    const {
      targetAudience = 'CLASS',
      classOrCourse = 'Grade 10',
      section = 'A',
      studentId,
      eventDate,
      startTime = '10:00',
      endTime = '11:00',
      meetingMode = 'IN_PERSON',
      meetingLink,
      agenda = 'Academic Progress Review'
    } = req.body || {};

    let title = `PTM: ${classOrCourse}${section && section !== 'All' ? ` - Sec ${section}` : ''} (${agenda})`;
    if (targetAudience === 'STUDENT' && studentId) {
      const st = await prisma.studentProfile.findFirst({
        where: { id: studentId, branchId },
        include: { user: { select: { id: true, fullName: true } } }
      });
      if (st) {
        title = `PTM: ${st.user?.fullName} (${st.classOrCourse}) — ${agenda}`;
      }
    }

    const toMins = (raw) => {
      const s = String(raw || '').trim().toUpperCase();
      const ampm = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
      if (ampm) {
        let h = Number(ampm[1]);
        const m = Number(ampm[2]);
        if (ampm[3] === 'PM' && h !== 12) h += 12;
        if (ampm[3] === 'AM' && h === 12) h = 0;
        return h * 60 + m;
      }
      const [h, m] = s.split(':').map(Number);
      return h * 60 + m;
    };
    const fmt = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    const sMins = toMins(startTime);
    const eMins = toMins(endTime);
    if (Number.isNaN(sMins) || Number.isNaN(eMins) || eMins <= sMins) {
      return res.status(400).json({ success: false, message: 'End Time must be strictly after Start Time.' });
    }
    const generatedSlots = [];
    for (let t = sMins; t + 10 <= eMins; t += 10) {
      generatedSlots.push({ branchId, startTime: fmt(t), endTime: fmt(t + 10), status: 'AVAILABLE' });
    }

    const event = await prisma.pTMEvent.create({
      data: {
        branchId,
        teacherUserId: user.id,
        title: title.slice(0, 195),
        targetClass: classOrCourse || 'ALL',
        targetSection: section && section !== 'All' ? section : 'ALL',
        targetStudentId: targetAudience === 'STUDENT' && studentId ? studentId : null,
        eventDate: eventDate || new Date().toISOString().slice(0, 10),
        startTime: fmt(sMins),
        endTime: fmt(eMins),
        slotMinutes: 10,
        meetingMode,
        meetingLink: meetingLink?.trim() || null,
        slots: { create: generatedSlots }
      },
      include: { slots: { orderBy: { startTime: 'asc' } } }
    });

    const { enrichPtmEvents, syncPtmNoticeAndNotifications } = require('./commsRoutes').ptmHandlers;
    const [enriched] = await enrichPtmEvents([event]);
    await syncPtmNoticeAndNotifications(event, user.fullName || 'Class Teacher');

    return res.status(201).json({ success: true, event: enriched, notifiedCount: generatedSlots.length });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to schedule PTM.' });
  }
});

/**
 * GET /api/portal/teacher/reports
 */
router.get('/teacher/reports', requireRole('TEACHER'), async (req, res) => {
  try {
    const branchId = req.portalUser.branchId;
    const { classOrCourse, section, fromDate, toDate } = req.query;

    const studentWhere = {
      branchId,
      ...(classOrCourse && classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}),
      ...(section && section !== 'All' ? { section: String(section) } : {})
    };

    const [students, attRows, assignments, submissions, marks] = await Promise.all([
      prisma.studentProfile.findMany({ where: studentWhere, include: { user: { select: { fullName: true } } } }),
      prisma.attendanceRecord.findMany({
        where: {
          branchId,
          ...(fromDate ? { date: { gte: normalizeIsoDate(fromDate) } } : {}),
          ...(toDate ? { date: { lte: normalizeIsoDate(toDate) } } : {})
        }
      }),
      prisma.assignment.findMany({ where: { branchId, ...(classOrCourse && classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}) } }),
      prisma.assignmentSubmission.findMany({ where: { branchId } }),
      prisma.examMark.findMany({ where: { branchId } })
    ]);

    const stSet = new Set(students.map((s) => s.id));
    const filteredAtt = attRows.filter((a) => stSet.has(a.studentId));
    const presentCount = filteredAtt.filter((a) => a.status === 'PRESENT').length;
    const attendancePct = filteredAtt.length > 0 ? Math.round((presentCount / filteredAtt.length) * 100) : 100;

    const totalExpectedSubs = students.length * assignments.length;
    const filteredSubs = submissions.filter((s) => stSet.has(s.studentId));
    const assignmentCompletionPct = totalExpectedSubs > 0 ? Math.min(100, Math.round((filteredSubs.length / totalExpectedSubs) * 100)) : 0;

    const filteredMarks = marks.filter((m) => stSet.has(m.studentId));
    const passCount = filteredMarks.filter((m) => (m.maxMarks > 0 ? (m.marksObtained / m.maxMarks) * 100 >= 35 : true)).length;
    const failCount = filteredMarks.length - passCount;

    const atRiskStudents = students
      .map((st) => {
        const stAtt = filteredAtt.filter((a) => a.studentId === st.id);
        const stPct = stAtt.length > 0 ? Math.round((stAtt.filter((a) => a.status === 'PRESENT').length / stAtt.length) * 100) : 100;
        const hasFail = filteredMarks.some((m) => m.studentId === st.id && m.maxMarks > 0 && (m.marksObtained / m.maxMarks) * 100 < 35);
        return {
          id: st.id,
          fullName: st.user?.fullName || 'Student',
          rollNumber: st.rollNumber,
          classOrCourse: st.classOrCourse,
          section: st.section || 'A',
          attendancePct: stPct,
          hasFail
        };
      })
      .filter((st) => st.attendancePct < 75 || st.hasFail);

    return res.json({
      success: true,
      summary: {
        studentCount: students.length,
        attendancePct,
        assignmentCompletionPct,
        passCount,
        failCount
      },
      atRiskStudents
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to generate teacher reports.' });
  }
});

/**
 * PUT /api/portal/teacher/profile & PUT /api/portal/teacher/change-password
 */
router.put('/teacher/profile', requireRole('TEACHER'), async (req, res) => {
  try {
    const { fullName, mobile, department } = req.body || {};
    const updated = await prisma.user.update({
      where: { id: req.portalUser.id },
      data: {
        ...(fullName ? { fullName: String(fullName).trim() } : {}),
        ...(mobile !== undefined ? { mobile: String(mobile).trim() } : {}),
        ...(department !== undefined ? { department: String(department).trim() } : {})
      }
    });
    const { passwordHash: _, ...rest } = updated;
    return res.json({ success: true, user: rest });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update teacher profile.' });
  }
});

router.put('/teacher/change-password', requireRole('TEACHER'), async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: 'Current password and new password (min 6 chars) are required.' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.portalUser.id } });
    const match = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }
    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to change password.' });
  }
});

/**
 * PUT /api/portal/student/leaves/:id
 */
router.put('/student/leaves/:id', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  try {
    const { fromDate, toDate, reason } = req.body || {};
    const leave = await prisma.leaveRequest.update({
      where: { id: req.params.id },
      data: {
        ...(fromDate !== undefined ? { fromDate } : {}),
        ...(toDate !== undefined ? { toDate } : {}),
        ...(reason !== undefined ? { reason: reason.trim() } : {})
      }
    });
    return res.json({ success: true, leave });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update leave request.' });
  }
});

/**
 * PUT /api/portal/student/profile
 */
router.put('/student/profile', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  try {
    const { fullName, mobile } = req.body || {};
    const updated = await prisma.user.update({
      where: { id: req.portalUser.id },
      data: {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(mobile ? { mobile: mobile.trim() } : {})
      }
    });
    const { passwordHash: _, ...rest } = updated;
    return res.json({ success: true, user: rest });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
});

/**
 * DELETE /api/portal/teacher/assignments/:id (Blocked if submissions exist)
 */
router.delete('/teacher/assignments/:id', requireRole('TEACHER'), async (req, res) => {
  try {
    const subs = await prisma.assignmentSubmission.count({ where: { assignmentId: req.params.id } });
    if (subs > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete assignment because student submissions already exist.'
      });
    }
    await prisma.assignment.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Assignment deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete assignment because records depend on it.' });
  }
});

/**
 * DELETE /api/portal/student/leaves/:id (Only while PENDING)
 */
router.delete('/student/leaves/:id', requireRole('STUDENT', 'PARENT'), async (req, res) => {
  try {
    const leave = await prisma.leaveRequest.findUnique({ where: { id: req.params.id } });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave request not found.' });
    if (leave.status !== 'PENDING') {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete leave request after it has been approved or rejected.'
      });
    }
    await prisma.leaveRequest.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Pending leave request cancelled.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to cancel leave request.' });
  }
});

module.exports = router;
