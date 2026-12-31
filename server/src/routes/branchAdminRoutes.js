const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../db');
const { assertClassIntakeCapacity } = require('../utils/intakeValidation');
const { validateExamSchedule } = require('../utils/examValidation');
const { verifyPincodeForLocation } = require('../utils/pincodeValidator');
const {
  validateIndianPhone,
  validateStrongPassword,
  normalizeAadhaarDigits,
  INDIAN_PHONE_ERROR,
  STRONG_PASSWORD_ERROR
} = require('../utils/validators');
const {
  portalAuthMiddleware,
  requireRole,
  requireModulePermission,
  enforceBranchScope,
  resolveBranchId,
  getCurrentAcademicYearId
} = require('../middleware/rbac');

router.use(portalAuthMiddleware);
router.use(
  requireRole(
    'SUPER_ADMIN',
    'ADMIN',
    'BRANCH_ADMIN',
    'ACCOUNTANT',
    'ADMISSION_OFFICER',
    'EXAM_CONTROLLER',
    'LIBRARIAN',
    'TRANSPORT_MANAGER',
    'HOSTEL_WARDEN'
  )
);
router.use(enforceBranchScope);

/**
 * GET /api/branch-admin/kpis
 * Executive Campus KPI Dashboard scoped to assigned branchId
 */
router.get('/kpis', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });

    const [
      branch,
      totalStudents,
      pendingApplications,
      attendanceRecords,
      invoices,
      pendingTeacherLeaves,
      recentApplications
    ] = await Promise.all([
      prisma.branch.findUnique({ where: { id: branchId } }),
      prisma.studentProfile.count({ where: { branchId } }),
      prisma.application.count({
        where: {
          OR: [{ branchId }, { branchId: null }],
          status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED'] }
        }
      }),
      prisma.attendanceRecord.findMany({ where: { branchId } }),
      prisma.feeInvoice.findMany({ where: { branchId } }),
      prisma.leaveRequest.count({ where: { branchId, requesterType: 'TEACHER', status: 'PENDING' } }),
      prisma.application.findMany({
        where: { OR: [{ branchId }, { branchId: null }] },
        include: { applicantUser: { select: { fullName: true, mobile: true, email: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 5
      })
    ]);

    const presentCount = attendanceRecords.filter((a) => a.status === 'PRESENT').length;
    const attendancePct = attendanceRecords.length > 0 ? Math.round((presentCount / attendanceRecords.length) * 100) : 96;

    let feeCollected = 0;
    let feeDues = 0;
    for (const inv of invoices) {
      feeCollected += inv.totalPaid;
      feeDues += inv.finesDue + inv.tuitionDue + inv.transportDue;
    }

    return res.json({
      success: true,
      branch,
      kpis: {
        totalStudents,
        attendancePct,
        pendingApplications,
        feeCollected,
        feeDues,
        pendingTeacherLeaves
      },
      recentApplications
    });
  } catch (error) {
    console.error('Branch KPIs error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load KPIs.' });
  }
});

/**
 * GET /api/branch-admin/applications
 */
router.get('/applications', requireModulePermission('admissions', 'read'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const applications = await prisma.application.findMany({
      where: {
        OR: [{ branchId }, { branchId: null }],
        status: { not: 'DRAFT' }
      },
      include: {
        applicantUser: { select: { fullName: true, mobile: true, email: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, applications });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load applications.' });
  }
});

/**
 * PATCH /api/branch-admin/applications/:id/status
 */
const VALID_APP_TRANSITIONS = {
  DRAFT: ['SUBMITTED', 'UNDER_REVIEW', 'REJECTED'],
  SUBMITTED: ['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'],
  UNDER_REVIEW: ['SHORTLISTED', 'ACCEPTED', 'REJECTED'],
  SHORTLISTED: ['ACCEPTED', 'REJECTED', 'UNDER_REVIEW'],
  ACCEPTED: ['REJECTED', 'ENROLLED'],
  REJECTED: ['UNDER_REVIEW'],
  ENROLLED: []
};

router.patch('/applications/:id/status', requireModulePermission('admissions', 'update'), async (req, res) => {
  try {
    const { status } = req.body || {};
    const allowed = ['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status update.' });
    }
    const branchId = await resolveBranchId(req);
    const existing = await prisma.application.findFirst({
      where: { id: req.params.id, OR: [{ branchId }, { branchId: null }] }
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Application not found in this branch.' });
    }
    if (existing.status !== status) {
      const nextAllowed = VALID_APP_TRANSITIONS[existing.status] || [];
      if (!nextAllowed.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from ${existing.status} to ${status}.`
        });
      }
    }
    const updated = await prisma.application.update({
      where: { id: req.params.id },
      data: { status, branchId: branchId || undefined },
      include: { applicantUser: { select: { fullName: true, mobile: true, email: true } } }
    });
    await logBranchAudit(branchId, req, 'ADMISSIONS', `Transitioned application ${updated.applicationNo}: ${existing.status} -> ${status}`);
    return res.json({ success: true, application: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update application status.' });
  }
});

/**
 * POST /api/branch-admin/applications/:id/convert
 * One-Click Convert to Student:
 * - Provisions separate Student and Parent login accounts
 * - Assigns rollNumber & section
 * - Generates initial FeeInvoice
 * - Forwards opted Hostel / Transport / Library requests
 */
router.post('/applications/:id/convert', requireModulePermission('admissions', 'create'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const academicYearId = await getCurrentAcademicYearId(branchId);
    if (!branchId || !academicYearId) {
      return res.status(400).json({ success: false, message: 'Active branch and academic year required.' });
    }

    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { applicantUser: true }
    });
    if (!app) return res.status(404).json({ success: false, message: 'Application not found.' });
    if (app.convertedStudentId || app.status === 'ENROLLED') {
      return res.status(409).json({ success: false, message: 'Application is already converted to an enrolled student.' });
    }

    const studentDetails = app.studentDetails || {};
    const parentDetails = app.parentDetails || {};
    const facilities = app.facilities || {};

    const studentFullName =
      studentDetails.firstName && studentDetails.lastName
        ? `${studentDetails.firstName} ${studentDetails.lastName}`
        : studentDetails.fullName || app.applicantUser.fullName;

    const parentFullName = parentDetails.fatherName || parentDetails.motherName || parentDetails.guardianName || `Parent of ${studentFullName}`;
    const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

    const uniqueSuffix = Date.now().toString().slice(-5);
    const studentEmail = `student.${app.applicationNo.toLowerCase().replace(/[^a-z0-9]/g, '')}.${uniqueSuffix}@skanda.edu.in`;
    const parentEmail =
      parentDetails.email && parentDetails.email !== app.applicantUser.email
        ? parentDetails.email.toLowerCase()
        : `parent.${app.applicationNo.toLowerCase().replace(/[^a-z0-9]/g, '')}.${uniqueSuffix}@skanda.edu.in`;

    const result = await prisma.$transaction(async (tx) => {
      const lockedApp = await tx.application.findUnique({ where: { id: app.id } });
      if (!lockedApp || lockedApp.convertedStudentId || lockedApp.status === 'ENROLLED') {
        const dupErr = new Error('Application is already converted to an enrolled student.');
        dupErr.statusCode = 409;
        throw dupErr;
      }
      await assertClassIntakeCapacity(tx, branchId, app.classOrCourse || 'Grade 6', app.section || 'A');

      // 1. Provision Student User + Profile
      const studentUser = await tx.user.create({
        data: {
          branchId,
          fullName: studentFullName,
          email: studentEmail,
          mobile: app.applicantUser.mobile,
          passwordHash: defaultPasswordHash,
          mustChangePassword: true,
          role: 'STUDENT'
        }
      });

      const [studentCount, globalStudentCount] = await Promise.all([
        tx.studentProfile.count({ where: { branchId } }),
        tx.studentProfile.count()
      ]);
      const rollNumber = `${(app.classOrCourse || 'G1').replace(/\s+/g, '').slice(0, 4).toUpperCase()}-${String(studentCount + 1).padStart(2, '0')}`;
      const admissionNo = `SKD-ADM-${new Date().getFullYear()}-${String(globalStudentCount + 1).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;

      const studentProfile = await tx.studentProfile.create({
        data: {
          userId: studentUser.id,
          branchId,
          academicYearId,
          admissionNo,
          rollNumber,
          classOrCourse: app.classOrCourse || 'Grade 6',
          section: req.body?.section || 'A',
          institutionType: app.institutionType || 'SCHOOL',
          boardOrDept: app.boardOrUniversity || app.specializationOrStream || app.board || 'CBSE',
          dob: studentDetails.dob || null,
          gender: studentDetails.gender || null,
          aadhaarNumber: app.aadhaarNumber || studentDetails.aadhaarNumber || null,
          bloodGroup: studentDetails.bloodGroup || null,
          address: studentDetails.address || null,
          fatherName: parentDetails.fatherName || null,
          motherName: parentDetails.motherName || null,
          admissionType: app.admissionType || 'FRESH',
          stateUt: app.stateUt || null,
          regionalLanguage: app.regionalLanguage || null,
          programmeCode: app.programmeCode || null,
          boardOrUniversity: app.boardOrUniversity || app.board || null,
          streamOrSpecialization: app.streamOrSpecialization || app.specializationOrStream || null,
          subjectCombination: app.subjectCombination || null,
          coreSubjectsJson: app.coreSubjectsJson || app.selectedSubjects || null,
          secondLanguage: app.secondLanguage || null,
          additionalSubject: app.additionalSubject || null,
          customSubjectText: app.customSubjectText || null,
          mediumOfInstruction: app.mediumOfInstruction || null,
          previousInstitution: app.previousInstitution || null,
          previousBoardOrUniversity: app.previousBoardOrUniversity || null,
          previousClassOrCourse: app.previousClassOrCourse || null,
          previousAcademicYear: app.previousAcademicYear || null,
          lateralEntryDetailsJson: app.lateralEntryDetailsJson || null,
          hostelOpted: !!facilities?.hostel?.opted,
          transportOpted: !!facilities?.transport?.opted,
          libraryOpted: facilities?.library !== false
        }
      });

      // 2. Provision Parent User + Profile + Link (reuse if parent email already exists)
      let parentUser = await tx.user.findUnique({ where: { email: parentEmail } });
      if (!parentUser) {
        parentUser = await tx.user.create({
          data: {
            branchId,
            fullName: parentFullName,
            email: parentEmail,
            mobile: parentDetails.mobile || app.applicantUser.mobile,
            passwordHash: defaultPasswordHash,
            mustChangePassword: true,
            role: 'PARENT'
          }
        });
      }

      let parentProfile = await tx.parentProfile.findUnique({ where: { userId: parentUser.id } });
      if (!parentProfile) {
        parentProfile = await tx.parentProfile.create({
          data: {
            userId: parentUser.id,
            branchId,
            phone: parentDetails.mobile || app.applicantUser.mobile
          }
        });
      }

      await tx.parentStudentLink.create({
        data: { parentId: parentProfile.id, studentId: studentProfile.id, relation: 'Guardian' }
      });

      // 3. Generate Initial FeeInvoice from BranchFeeStructure
      const feeStruct = await tx.branchFeeStructure.findFirst({
        where: { branchId, gradeOrCourse: app.classOrCourse || 'Grade 10' }
      });
      const tuitionDue = feeStruct ? feeStruct.tuitionFee : app.institutionType === 'COLLEGE' ? 145000 : 85000;
      const transportDue = facilities?.transport?.opted ? (feeStruct?.transportFee || 18000) : 0;

      const invoice = await tx.feeInvoice.create({
        data: {
          branchId,
          academicYearId,
          studentId: studentProfile.id,
          invoiceNo: `INV-${uniqueSuffix}-${studentCount + 1}`,
          finesDue: 0,
          tuitionDue,
          transportDue,
          status: 'PENDING'
        }
      });

      // 4. Mark Application as ENROLLED
      const updatedApp = await tx.application.update({
        where: { id: app.id },
        data: {
          status: 'ENROLLED',
          branchId,
          academicYearId,
          convertedStudentId: studentProfile.id
        },
        include: { applicantUser: { select: { fullName: true, mobile: true, email: true } } }
      });

      return { studentProfile, invoice, updatedApp, rollNumber, admissionNo };
    });

    await logBranchAudit(branchId, req, 'ADMISSIONS', `Converted ${app.applicationNo} to student ${result.admissionNo}`);

    return res.json({
      success: true,
      message: `Converted ${studentFullName} to Enrolled Student (${result.rollNumber})`,
      application: result.updatedApp,
      provisioned: {
        studentEmail,
        parentEmail,
        mustChangePassword: true,
        rollNumber: result.rollNumber,
        section: result.studentProfile.section,
        admissionNo: result.admissionNo,
        invoiceNo: result.invoice.invoiceNo,
        forwardedServices: {
          hostel: result.studentProfile.hostelOpted,
          transport: result.studentProfile.transportOpted,
          library: result.studentProfile.libraryOpted
        }
      }
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({ success: false, message: error.message });
    }
    console.error('Convert to student error:', error);
    return res.status(500).json({ success: false, message: 'Failed to convert application to student.' });
  }
});

/**
 * GET /api/branch-admin/attendance & PUT /api/branch-admin/attendance/:id (Override)
 */
router.get('/attendance', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { date, classOrCourse, section, status } = req.query || {};
    const targetDate = date ? String(date).trim() : new Date().toISOString().slice(0, 10);

    const students = await prisma.studentProfile.findMany({
      where: {
        branchId,
        ...(classOrCourse && classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}),
        ...(section && section !== 'ALL' ? { section: String(section) } : {})
      },
      include: {
        user: { select: { fullName: true, mobile: true, email: true } },
        parentLinks: { include: { parent: { include: { user: { select: { fullName: true, mobile: true } } } } } }
      },
      orderBy: [{ classOrCourse: 'asc' }, { section: 'asc' }, { rollNumber: 'asc' }]
    });

    const dateRecords = await prisma.attendanceRecord.findMany({
      where: { branchId, date: targetDate }
    });
    const recordByStudent = Object.fromEntries(dateRecords.map((r) => [r.studentId, r]));

    // Build daily roster (including UNMARKED students)
    let roster = students.map((s) => {
      const rec = recordByStudent[s.id];
      const parentPhone = s.parentLinks?.[0]?.parent?.mobile || s.parentLinks?.[0]?.parent?.user?.mobile || s.user?.mobile || '';
      return {
        id: rec?.id || null,
        studentId: s.id,
        studentName: s.user?.fullName || 'Student',
        rollNumber: s.rollNumber || '-',
        admissionNo: s.admissionNo,
        classOrCourse: s.classOrCourse || '-',
        section: s.section || 'A',
        date: targetDate,
        status: rec?.status || 'UNMARKED',
        remarks: rec?.remarks || '',
        parentPhone,
        syncedAt: rec?.syncedAt || null
      };
    });

    const kpis = {
      totalEnrolled: roster.length,
      presentCount: roster.filter((r) => r.status === 'PRESENT').length,
      absentCount: roster.filter((r) => r.status === 'ABSENT').length,
      lateCount: roster.filter((r) => r.status === 'LATE').length,
      unmarkedCount: roster.filter((r) => r.status === 'UNMARKED').length,
      attendancePct:
        roster.filter((r) => r.status !== 'UNMARKED').length > 0
          ? Math.round(
              ((roster.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length) /
                roster.filter((r) => r.status !== 'UNMARKED').length) *
                100
            )
          : 0
    };

    // Class-wise summary
    const classMap = {};
    for (const r of roster) {
      const key = `${r.classOrCourse}::${r.section}`;
      if (!classMap[key]) {
        classMap[key] = { classOrCourse: r.classOrCourse, section: r.section, total: 0, present: 0, absent: 0, late: 0, unmarked: 0 };
      }
      classMap[key].total += 1;
      if (r.status === 'PRESENT') classMap[key].present += 1;
      else if (r.status === 'ABSENT') classMap[key].absent += 1;
      else if (r.status === 'LATE') classMap[key].late += 1;
      else classMap[key].unmarked += 1;
    }

    if (status && status !== 'ALL') {
      roster = roster.filter((r) => r.status === String(status).toUpperCase());
    }

    // Low attendance shortage (< 75%) across all historical attendance records in branch
    const allBranchAttendance = await prisma.attendanceRecord.findMany({
      where: { branchId },
      select: { studentId: true, status: true }
    });
    const statsByStudent = {};
    for (const rec of allBranchAttendance) {
      if (!statsByStudent[rec.studentId]) statsByStudent[rec.studentId] = { total: 0, attended: 0 };
      statsByStudent[rec.studentId].total += 1;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') statsByStudent[rec.studentId].attended += 1;
    }

    const lowAttendance = students
      .map((s) => {
        const st = statsByStudent[s.id];
        if (!st || st.total === 0) return null;
        const pct = Math.round((st.attended / st.total) * 100);
        if (pct >= 75) return null;
        const parentPhone = s.parentLinks?.[0]?.parent?.mobile || s.parentLinks?.[0]?.parent?.user?.mobile || s.user?.mobile || '';
        return {
          studentId: s.id,
          studentName: s.user?.fullName || 'Student',
          rollNumber: s.rollNumber,
          classOrCourse: s.classOrCourse,
          section: s.section,
          attendedDays: st.attended,
          totalDays: st.total,
          percentage: pct,
          parentPhone
        };
      })
      .filter(Boolean);

    return res.json({
      success: true,
      date: targetDate,
      kpis,
      classSummary: Object.values(classMap),
      records: roster,
      lowAttendance
    });
  } catch (error) {
    console.error('Load attendance error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load attendance.' });
  }
});

router.post('/attendance/override', requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No active branch resolved.' });
    const academicYearId = await getCurrentAcademicYearId(branchId);
    if (!academicYearId) return res.status(400).json({ success: false, message: 'No active academic year found for this branch.' });

    const { studentId, date, status, reason } = req.body || {};
    const cleanStatus = String(status || '').trim().toUpperCase();
    if (!studentId || !['PRESENT', 'ABSENT', 'LATE'].includes(cleanStatus)) {
      return res.status(400).json({ success: false, message: 'studentId and valid status (PRESENT, ABSENT, LATE) are required.' });
    }

    const student = await prisma.studentProfile.findFirst({
      where: { id: String(studentId), branchId },
      select: { id: true }
    });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found in this branch.' });
    }

    const safeReason = typeof reason === 'string' && reason.trim()
      ? reason.trim()
      : 'Updated by Branch Admin';
    const targetDate = date ? String(date).trim().slice(0, 10) : new Date().toISOString().slice(0, 10);

    const existing = await prisma.attendanceRecord.findFirst({
      where: { branchId, studentId: student.id, date: targetDate }
    });

    const record = existing
      ? await prisma.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            status: cleanStatus,
            markedByUserId: req.portalUser?.id || null,
            syncedAt: new Date()
          }
        })
      : await prisma.attendanceRecord.create({
          data: {
            branchId,
            academicYearId,
            studentId: student.id,
            date: targetDate,
            status: cleanStatus,
            markedByUserId: req.portalUser?.id || null,
            syncedAt: new Date()
          }
        });

    if (prisma.auditLog) {
      await prisma.auditLog.create({
        data: {
          branchId,
          actorId: req.portalUser?.id || 'ADMIN',
          actorName: req.portalUser?.fullName || 'Branch Admin',
          actorRole: req.portalUser?.role || 'ADMIN',
          action: `Attendance override for student ${student.id} on ${targetDate} -> ${cleanStatus}. Reason: ${safeReason}`,
          module: 'ATTENDANCE',
          status: 'UPDATED'
        }
      }).catch(() => {});
    }

    return res.json({ success: true, record, reason: safeReason });
  } catch (error) {
    console.error('Attendance override error:', error);
    return res.status(500).json({ success: false, message: error?.message || 'Failed to override attendance.' });
  }
});

router.post('/attendance/alert-shortage', async (req, res) => {
  try {
    const { studentName, classOrCourse, percentage, parentPhone } = req.body || {};
    if (!parentPhone) {
      return res.status(400).json({ success: false, message: 'Parent phone number not available for this student.' });
    }
    const { sendDirectWhatsAppMessage } = require('../services/whatsappService');
    const msg = `⚠️ *Attendance Shortage Alert*\nDear Parent, ${studentName} (${classOrCourse}) currently has *${percentage}%* attendance, which is below the mandatory 75% threshold. Please ensure regular attendance.\n- Skanda International School`;
    const waRes = await sendDirectWhatsAppMessage(parentPhone, msg).catch((e) => ({ ok: false, error: e.message }));
    return res.json({ success: true, delivered: Boolean(waRes?.ok || waRes?.sent), message: `WhatsApp shortage alert dispatched for ${studentName}.` });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to send shortage alert.' });
  }
});

router.put('/attendance/:id', async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['PRESENT', 'ABSENT', 'LATE'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid attendance status.' });
    }
    const updated = await prisma.attendanceRecord.update({
      where: { id: req.params.id },
      data: { status, syncedAt: new Date() }
    });
    return res.json({ success: true, record: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to override attendance.' });
  }
});

/**
 * GET /api/branch-admin/leaves & Auto-Substitution Recommendations & Approve
 */
router.get('/leaves', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const leaves = await prisma.leaveRequest.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' }
    });
    const users = await prisma.user.findMany({ where: { branchId }, select: { id: true, fullName: true, role: true } });
    const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
    return res.json({
      success: true,
      leaves: leaves.map((l) => ({
        ...l,
        requesterName: userMap[l.requesterUserId]?.fullName || 'Staff/Student'
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load leave requests.' });
  }
});

router.get('/leaves/:id/substitute-recommendations', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const leave = await prisma.leaveRequest.findUnique({ where: { id: req.params.id } });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave request not found.' });

    const [slots, teachers] = await Promise.all([
      prisma.timetableSlot.findMany({ where: { branchId, teacherUserId: leave.requesterUserId } }),
      prisma.user.findMany({
        where: { branchId, role: 'TEACHER', id: { not: leave.requesterUserId }, isActive: true },
        select: { id: true, fullName: true, department: true }
      })
    ]);

    return res.json({
      success: true,
      affectedSlots: slots,
      recommendedTeachers: teachers
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to compute substitution recommendations.' });
  }
});

router.put('/leaves/:id', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.leaveRequest.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Leave request not found in this branch.' });
    const { fromDate, toDate, reason, status } = req.body || {};
    if (!fromDate || !toDate || !reason) {
      return res.status(400).json({ success: false, message: 'fromDate, toDate, and reason are required.' });
    }
    const updated = await prisma.leaveRequest.update({
      where: { id: existing.id },
      data: {
        fromDate: String(fromDate).trim(),
        toDate: String(toDate).trim(),
        reason: String(reason).trim(),
        status: ['PENDING', 'APPROVED', 'REJECTED'].includes(String(status).toUpperCase())
          ? String(status).toUpperCase()
          : existing.status
      }
    });
    await logBranchAudit(branchId, req, 'LEAVES', `Updated leave ${existing.id} (${updated.status})`);
    return res.json({ success: true, leave: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update leave request.' });
  }
});

router.post('/leaves/:id/approve', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { status, substituteTeacherId } = req.body || {};

    const leave = await prisma.leaveRequest.update({
      where: { id: req.params.id },
      data: { status: status || 'APPROVED' }
    });

    if (leave.status === 'APPROVED' && substituteTeacherId && leave.requesterType === 'TEACHER') {
      const slots = await prisma.timetableSlot.findMany({
        where: { branchId, teacherUserId: leave.requesterUserId }
      });
      for (const slot of slots) {
        await prisma.teacherSubstitution.create({
          data: {
            branchId,
            academicYearId,
            leaveRequestId: leave.id,
            timetableSlotId: slot.id,
            originalTeacherId: leave.requesterUserId,
            substituteTeacherId,
            date: leave.fromDate
          }
        });
      }
    }

    return res.json({ success: true, leave });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to process leave request.' });
  }
});

/**
 * Exams Lock / Publish & QR Hall Tickets
 */
router.get('/exams', requireModulePermission('exams', 'read'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const exams = await prisma.exam.findMany({
      where: { branchId },
      include: { _count: { select: { marks: true, hallTickets: true } } },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, exams });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load exams.' });
  }
});

router.post('/exams', requireModulePermission('exams', 'create'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const {
      name,
      examType,
      examCategory,
      maxPapersPerDay,
      academicYear,
      classOrCourse,
      section,
      startDate,
      endDate,
      examDate,
      minPassingPct,
      papers
    } = req.body || {};

    if (!name || !String(name).trim() || !classOrCourse || !String(classOrCourse).trim()) {
      return res.status(400).json({ success: false, message: 'Exam Name and Target Class / Grade are required.' });
    }
    const resolvedStart = startDate || examDate;
    const resolvedEnd = endDate || resolvedStart;
    if (!resolvedStart) {
      return res.status(400).json({ success: false, message: 'Exam Start Date is required.' });
    }
    if (!Array.isArray(papers) || papers.length === 0) {
      return res.status(400).json({ success: false, message: 'At least 1 Subject Paper schedule is required.' });
    }

    const existingExams = await prisma.exam.findMany({
      where: { branchId, classOrCourse: String(classOrCourse).trim() }
    });
    const schedCheck = validateExamSchedule({
      classOrCourse: String(classOrCourse).trim(),
      section: section || 'All Sections',
      examType: examType || examCategory,
      examCategory: examCategory || examType,
      maxPapersPerDay,
      papers,
      existingExams
    });
    if (!schedCheck.valid) {
      return res.status(400).json({ success: false, message: schedCheck.message });
    }

    const exam = await prisma.exam.create({
      data: {
        branchId,
        academicYearId,
        name: String(name).trim(),
        examType: examType || examCategory || 'Mid-Term',
        examCategory: examCategory || examType || 'Mid-Term',
        maxPapersPerDay: schedCheck.dailyCap,
        academicYear: academicYear || '2026-2027',
        classOrCourse: String(classOrCourse).trim(),
        section: section || 'All Sections',
        examDate: String(resolvedStart).trim(),
        startDate: String(resolvedStart).trim(),
        endDate: String(resolvedEnd).trim(),
        minPassingPct: Number(minPassingPct) || 35,
        papers: schedCheck.normalizedPapers,
        isLocked: false,
        isPublished: false
      },
      include: { _count: { select: { marks: true, hallTickets: true } } }
    });
    return res.status(201).json({ success: true, exam });
  } catch (error) {
    console.error('Create exam error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create exam.' });
  }
});

router.post('/exams/:id/publish', requireModulePermission('exams', 'update'), async (req, res) => {
  try {
    const exam = await prisma.exam.update({
      where: { id: req.params.id },
      data: { isLocked: true, isPublished: true }
    });
    return res.json({ success: true, exam });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to lock and publish exam results.' });
  }
});

router.post('/exams/:id/hall-tickets', requireModulePermission('exams', 'create'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found.' });

    const students = await prisma.studentProfile.findMany({ where: { branchId, classOrCourse: exam.classOrCourse } });
    const issued = [];
    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      const existing = await prisma.hallTicket.findFirst({ where: { examId: exam.id, studentId: s.id } });
      if (!existing) {
        const token = crypto.createHash('sha256').update(`${exam.id}:${s.id}:${Date.now()}`).digest('hex').slice(0, 20).toUpperCase();
        const ht = await prisma.hallTicket.create({
          data: {
            examId: exam.id,
            branchId,
            studentId: s.id,
            qrToken: `SKD-QR-${token}`,
            seatNumber: `HALL-${s.section}-${i + 10}`
          }
        });
        issued.push(ht);
      }
    }
    return res.json({ success: true, issuedCount: issued.length });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to generate QR Hall Tickets.' });
  }
});

/**
 * Fees & Priority Allocation (fines -> tuition -> transport) & Scholarships
 */
router.get('/fees', requireModulePermission('fees', 'read'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const [invoices, students] = await Promise.all([
      prisma.feeInvoice.findMany({ where: { branchId }, include: { transactions: true }, orderBy: { createdAt: 'desc' } }),
      prisma.studentProfile.findMany({ where: { branchId }, include: { user: { select: { fullName: true } } } })
    ]);
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    return res.json({
      success: true,
      invoices: invoices.map((inv) => ({
        ...inv,
        studentName: studentMap[inv.studentId]?.user?.fullName || 'Student',
        rollNumber: studentMap[inv.studentId]?.rollNumber || '-',
        classOrCourse: studentMap[inv.studentId]?.classOrCourse || '-'
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load fee invoices.' });
  }
});

router.post('/fees/:invoiceId/scholarship', requireModulePermission('fees', 'update'), async (req, res) => {
  try {
    const amount = Number(req.body?.scholarshipDiscount) || 0;
    const inv = await prisma.feeInvoice.findUnique({ where: { id: req.params.invoiceId } });
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    const newTuition = Math.max(0, inv.tuitionDue - amount);
    const updated = await prisma.feeInvoice.update({
      where: { id: inv.id },
      data: {
        tuitionDue: newTuition,
        scholarshipDiscount: inv.scholarshipDiscount + amount
      }
    });
    return res.json({ success: true, invoice: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to apply scholarship.' });
  }
});

router.post('/fees/:invoiceId/pay', requireModulePermission('fees', 'update'), async (req, res) => {
  try {
    const payAmount = Number(req.body?.amount) || 0;
    if (payAmount <= 0) return res.status(400).json({ success: false, message: 'Payment amount must be greater than 0.' });

    const inv = await prisma.feeInvoice.findUnique({ where: { id: req.params.invoiceId } });
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    // Strict Priority Allocation: 1. Fines -> 2. Tuition -> 3. Transport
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
        paymentMethod: req.body?.paymentMethod || 'ONLINE_UPI',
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
    return res.status(500).json({ success: false, message: 'Failed to record payment.' });
  }
});

/**
 * Branch CMS Announcements & Banners
 */
router.get('/cms', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const contents = await prisma.cmsContent.findMany({ where: { branchId }, orderBy: { updatedAt: 'desc' } });
    return res.json({ success: true, contents });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load CMS contents.' });
  }
});

router.post('/cms', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { title, body, category } = req.body || {};
    if (!title || !body) return res.status(400).json({ success: false, message: 'Title and body are required.' });
    const item = await prisma.cmsContent.create({
      data: { branchId, title: title.trim(), body: body.trim(), category: category || 'ANNOUNCEMENT' }
    });
    return res.status(201).json({ success: true, item });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to publish CMS banner.' });
  }
});

/**
 * PUT /api/branch-admin/cms/:id
 */
router.put('/cms/:id', async (req, res) => {
  try {
    const { title, body, category, isPublished } = req.body || {};
    const item = await prisma.cmsContent.update({
      where: { id: req.params.id },
      data: {
        ...(title !== undefined ? { title: title.trim() } : {}),
        ...(body !== undefined ? { body: body.trim() } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(isPublished !== undefined ? { isPublished: !!isPublished } : {})
      }
    });
    return res.json({ success: true, item });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update CMS item.' });
  }
});

/**
 * Helper to log Branch Admin edits in AuditLog
 */
async function logBranchAudit(branchId, req, moduleName, actionText) {
  try {
    if (!prisma.auditLog) return;
    await prisma.auditLog.create({
      data: {
        branchId,
        actorId: req.portalUser?.id || 'ADMIN',
        actorName: req.portalUser?.fullName || 'Branch Admin',
        actorRole: req.portalUser?.role || 'ADMIN',
        action: actionText,
        module: moduleName,
        status: 'UPDATED'
      }
    });
  } catch {
    // Non-blocking audit log
  }
}

/**
 * PUT /api/branch-admin/applications/:id
 */
router.put('/applications/:id', requireModulePermission('admissions', 'update'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.application.findFirst({ where: { id: req.params.id, OR: [{ branchId }, { branchId: null }] } });
    if (!existing) return res.status(404).json({ success: false, message: 'Application not found in this branch.' });

    const {
      classOrCourse,
      course,
      board,
      mode,
      attendanceMode,
      specializationOrStream,
      competitiveExams,
      aadhaarNumber,
      hostelRequired,
      transportRequired,
      status,
      studentDetails,
      parentDetails,
      previousEducation,
      facilities
    } = req.body || {};

    const cleanAadhaar = aadhaarNumber !== undefined
      ? String(aadhaarNumber).replace(/\D/g, '')
      : (studentDetails?.aadhaarNumber ? String(studentDetails.aadhaarNumber).replace(/\D/g, '') : undefined);

    if (cleanAadhaar !== undefined && cleanAadhaar.length > 0 && !/^\d{12}$/.test(cleanAadhaar)) {
      return res.status(400).json({ success: false, message: 'Aadhaar Number must be 12 digits.' });
    }

    const app = await prisma.application.update({
      where: { id: req.params.id },
      data: {
        ...(classOrCourse !== undefined ? { classOrCourse } : {}),
        ...(course !== undefined ? { course } : {}),
        ...(board !== undefined ? { board } : {}),
        ...(mode !== undefined ? { mode } : {}),
        ...(attendanceMode !== undefined ? { attendanceMode } : {}),
        ...(specializationOrStream !== undefined ? { specializationOrStream } : {}),
        ...(competitiveExams !== undefined ? { competitiveExams } : {}),
        ...(cleanAadhaar !== undefined ? { aadhaarNumber: cleanAadhaar } : {}),
        ...(hostelRequired !== undefined ? { hostelRequired: Boolean(hostelRequired) } : {}),
        ...(transportRequired !== undefined ? { transportRequired: Boolean(transportRequired) } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(studentDetails !== undefined ? { studentDetails } : {}),
        ...(parentDetails !== undefined ? { parentDetails } : {}),
        ...(previousEducation !== undefined ? { previousEducation } : {}),
        ...(facilities !== undefined ? { facilities } : {})
      },
      include: { applicantUser: { select: { fullName: true, mobile: true, email: true } } }
    });
    await logBranchAudit(branchId, req, 'ADMISSIONS', `Updated application ${app.applicationNo}`);
    return res.json({ success: true, application: app });
  } catch (error) {
    console.error('Update application error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update application.' });
  }
});

/**
 * PUT /api/branch-admin/students/:id
 */
router.put('/students/:id', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.studentProfile.findFirst({
      where: { id: req.params.id, branchId },
      include: { user: true, parentLinks: { include: { parent: { include: { user: true } } } } }
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Student not found in this branch.' });

    const {
      fullName,
      admissionNo,
      rollNumber,
      dob,
      gender,
      aadhaarNumber,
      bloodGroup,
      address,
      state,
      district,
      city,
      pincode,
      classOrCourse,
      section,
      fatherName,
      motherName,
      parentMobile,
      parentEmail,
      promotionStatus,
      hostelOpted,
      transportOpted,
      transportDestination,
      studentPassword,
      parentPassword
    } = req.body || {};

    const cleanAadhaar = aadhaarNumber !== undefined ? normalizeAadhaarDigits(aadhaarNumber) : undefined;
    if (cleanAadhaar !== undefined && cleanAadhaar.length > 0 && !/^\d{12}$/.test(cleanAadhaar)) {
      return res.status(400).json({ success: false, message: 'Aadhaar Number must be 12 digits.' });
    }
    if (parentMobile !== undefined && String(parentMobile).trim() !== '' && !validateIndianPhone(parentMobile).valid) {
      return res.status(400).json({ success: false, message: INDIAN_PHONE_ERROR });
    }
    if (studentPassword && String(studentPassword).trim() !== '' && !validateStrongPassword(studentPassword).valid) {
      return res.status(400).json({ success: false, message: `Student Password: ${STRONG_PASSWORD_ERROR}` });
    }
    if (parentPassword && String(parentPassword).trim() !== '' && !validateStrongPassword(parentPassword).valid) {
      return res.status(400).json({ success: false, message: `Parent Password: ${STRONG_PASSWORD_ERROR}` });
    }
    if (pincode !== undefined && String(pincode || '').trim() !== '') {
      const pinCheck = await verifyPincodeForLocation({
        pincode,
        state: state !== undefined ? state : existing.state,
        district: district !== undefined ? district : existing.district,
        city: city !== undefined ? city : existing.city
      });
      if (!pinCheck.valid) {
        return res.status(400).json({ success: false, message: pinCheck.message });
      }
    }

    const student = await prisma.studentProfile.update({
      where: { id: req.params.id },
      data: {
        ...(admissionNo !== undefined ? { admissionNo: String(admissionNo).trim() } : {}),
        ...(rollNumber !== undefined ? { rollNumber: String(rollNumber).trim() } : {}),
        ...(dob !== undefined ? { dob: String(dob).trim() } : {}),
        ...(gender !== undefined ? { gender: String(gender).trim() } : {}),
        ...(cleanAadhaar !== undefined ? { aadhaarNumber: cleanAadhaar } : {}),
        ...(bloodGroup !== undefined ? { bloodGroup: bloodGroup ? String(bloodGroup).trim() : null } : {}),
        ...(address !== undefined ? { address: address ? String(address).trim() : null } : {}),
        ...(state !== undefined ? { state: state ? String(state).trim() : null } : {}),
        ...(district !== undefined ? { district: district ? String(district).trim() : null } : {}),
        ...(city !== undefined ? { city: city ? String(city).trim() : null } : {}),
        ...(pincode !== undefined ? { pincode: pincode ? String(pincode).replace(/\D/g, '').slice(0, 6) : null } : {}),
        ...(classOrCourse !== undefined ? { classOrCourse: String(classOrCourse).trim() } : {}),
        ...(section !== undefined ? { section: String(section).trim() } : {}),
        ...(fatherName !== undefined ? { fatherName: fatherName ? String(fatherName).trim() : null } : {}),
        ...(motherName !== undefined ? { motherName: motherName ? String(motherName).trim() : null } : {}),
        ...(promotionStatus !== undefined ? { promotionStatus } : {}),
        ...(hostelOpted !== undefined ? { hostelOpted: !!hostelOpted } : {}),
        ...(transportOpted !== undefined ? { transportOpted: !!transportOpted } : {}),
        ...(transportDestination !== undefined ? { transportDestination: transportDestination ? String(transportDestination).trim() : null } : {})
      },
      include: { user: true }
    });

    const userUpdate = {};
    if (fullName && String(fullName).trim()) userUpdate.fullName = String(fullName).trim();
    if (parentMobile && validateIndianPhone(parentMobile).valid) {
      userUpdate.mobile = validateIndianPhone(parentMobile).digits;
    }
    if (studentPassword && validateStrongPassword(studentPassword).valid) {
      userUpdate.passwordHash = await bcrypt.hash(String(studentPassword), 10);
      userUpdate.mustChangePassword = true;
    }
    if (Object.keys(userUpdate).length > 0) {
      await prisma.user.update({ where: { id: existing.userId }, data: userUpdate });
    }

    const parentUser = existing.parentLinks?.[0]?.parent?.user;
    if (parentUser) {
      const pUpdate = {};
      if (fatherName && String(fatherName).trim()) pUpdate.fullName = String(fatherName).trim();
      if (parentMobile && validateIndianPhone(parentMobile).valid) {
        pUpdate.mobile = validateIndianPhone(parentMobile).digits;
      }
      if (parentEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(parentEmail).trim())) {
        pUpdate.email = String(parentEmail).trim().toLowerCase();
      }
      if (parentPassword && validateStrongPassword(parentPassword).valid) {
        pUpdate.passwordHash = await bcrypt.hash(String(parentPassword), 10);
      }
      if (Object.keys(pUpdate).length > 0) {
        await prisma.user.update({ where: { id: parentUser.id }, data: pUpdate }).catch(() => {});
      }
    }

    await logBranchAudit(branchId, req, 'STUDENTS', `Updated student ${fullName || existing.user?.fullName} (${student.admissionNo})`);
    return res.json({ success: true, student });
  } catch (error) {
    console.error('Update student error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update student.' });
  }
});

/**
 * PUT /api/branch-admin/teachers/:id & PUT /api/branch-admin/users/:id
 */
async function updateStaffOrTeacherHandler(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Staff user not found.' });
    if (req.portalUser.role !== 'SUPER_ADMIN' && existing.branchId !== req.portalUser.branchId) {
      return res.status(403).json({ success: false, message: 'Cross-branch staff modification denied.' });
    }
    if (existing.branchId !== branchId && req.portalUser.role !== 'SUPER_ADMIN') {
      return res.status(404).json({ success: false, message: 'Staff user not found in this branch.' });
    }

    const {
      fullName,
      email,
      mobile,
      role,
      department,
      bloodGroup,
      experienceYears,
      qualification,
      joiningDate,
      monthlySalary,
      subjects,
      isClassTeacher,
      assignedClass,
      assignedSection,
      permissions,
      isActive,
      password
    } = req.body || {};
    const cleanMobile = mobile !== undefined ? String(mobile).replace(/\D/g, '') : undefined;
    if (cleanMobile !== undefined && cleanMobile.length > 0 && !validateIndianPhone(cleanMobile).valid) {
      return res.status(400).json({ success: false, message: INDIAN_PHONE_ERROR });
    }
    if (password && String(password).trim() !== '' && !validateStrongPassword(password).valid) {
      return res.status(400).json({ success: false, message: STRONG_PASSWORD_ERROR });
    }
    let parsedExpYears = undefined;
    if (experienceYears !== undefined && experienceYears !== null && String(experienceYears).trim() !== '') {
      const numExp = Number(experienceYears);
      if (!Number.isFinite(numExp) || numExp < 0 || numExp > 60) {
        return res.status(400).json({ success: false, message: 'Experience (Years) must be between 0 and 60.' });
      }
      parsedExpYears = Math.round(numExp);
    } else if (experienceYears === null || experienceYears === '') {
      parsedExpYears = null;
    }

    const prevPerms = existing.permissions && typeof existing.permissions === 'object' ? { ...existing.permissions } : {};
    const mergedPerms = permissions !== undefined && typeof permissions === 'object' ? { ...prevPerms, ...permissions } : { ...prevPerms };
    if (qualification !== undefined) mergedPerms.qualification = String(qualification).trim();
    if (joiningDate !== undefined) mergedPerms.joiningDate = String(joiningDate).trim();
    if (monthlySalary !== undefined) mergedPerms.monthlySalary = Number(monthlySalary) || 0;
    if (Array.isArray(subjects)) mergedPerms.subjects = subjects;
    if (isClassTeacher !== undefined) mergedPerms.isClassTeacher = Boolean(isClassTeacher);
    if (assignedClass !== undefined) mergedPerms.assignedClass = String(assignedClass).trim();
    if (assignedSection !== undefined) mergedPerms.assignedSection = String(assignedSection).trim();

    const data = {
      ...(fullName && String(fullName).trim() ? { fullName: String(fullName).trim() } : {}),
      ...(email && String(email).trim() ? { email: String(email).trim().toLowerCase() } : {}),
      ...(cleanMobile !== undefined ? { mobile: cleanMobile } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(department !== undefined ? { department: department ? String(department).trim() : null } : {}),
      ...(bloodGroup !== undefined ? { bloodGroup: bloodGroup ? String(bloodGroup).trim() : null } : {}),
      ...(parsedExpYears !== undefined ? { experienceYears: parsedExpYears } : {}),
      ...(Object.keys(mergedPerms).length > 0 || permissions !== undefined ? { permissions: mergedPerms } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {})
    };
    if (password && validateStrongPassword(password).valid) {
      data.passwordHash = await bcrypt.hash(String(password), 10);
      data.mustChangePassword = true;
    }

    const updated = await prisma.user.update({ where: { id: existing.id }, data });
    const { passwordHash: _, ...safeUser } = updated;
    await logBranchAudit(
      branchId,
      req,
      'STAFF',
      `Updated ${updated.role} ${updated.fullName} (Active: ${updated.isActive}, Role: ${updated.role})`
    );
    return res.json({ success: true, user: safeUser });
  } catch (error) {
    console.error('Update staff/teacher error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update staff account.' });
  }
}

async function createStaffOrTeacherHandler(req, res) {
  try {
    const callerRole = String(req.portalUser?.role || req.user?.role || '').trim().toUpperCase();
    const {
      fullName,
      email,
      mobile,
      phone,
      password,
      role = 'TEACHER',
      department,
      bloodGroup,
      experienceYears,
      qualification,
      joiningDate,
      monthlySalary,
      subjects,
      isClassTeacher,
      assignedClass,
      assignedSection,
      permissions
    } = req.body || {};

    const targetRole = String(role || 'TEACHER').trim().toUpperCase();
    const candidateBranchId =
      callerRole === 'SUPER_ADMIN'
        ? String(req.body?.branchId || req.headers['x-branch-id'] || req.query?.branchId || '').trim() || null
        : req.portalUser?.branchId || req.user?.branchId || null;

    let resolvedBranchId = null;
    if (!(targetRole === 'SUPER_ADMIN' && !candidateBranchId)) {
      if (!candidateBranchId) {
        return res.status(400).json({
          success: false,
          message: 'Selected branch was not found. Please save the branch before provisioning an admin.'
        });
      }
      const matchedBranch = await prisma.branch.findFirst({
        where: { OR: [{ id: candidateBranchId }, { code: candidateBranchId }] },
        select: { id: true }
      });
      if (!matchedBranch) {
        return res.status(400).json({
          success: false,
          message: 'Selected branch was not found. Please save the branch before provisioning an admin.'
        });
      }
      resolvedBranchId = matchedBranch.id;
    }

    const cleanName = String(fullName || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = String(mobile || phone || '').replace(/\D/g, '');
    if (cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Full Name is required (minimum 2 characters).' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Valid Official Email is required.' });
    }
    if (!validateIndianPhone(cleanMobile).valid) {
      return res.status(400).json({ success: false, message: INDIAN_PHONE_ERROR });
    }
    if (!password || !validateStrongPassword(password).valid) {
      return res.status(400).json({ success: false, message: STRONG_PASSWORD_ERROR });
    }
    let parsedExpYears = null;
    if (experienceYears !== undefined && experienceYears !== null && String(experienceYears).trim() !== '') {
      const numExp = Number(experienceYears);
      if (!Number.isFinite(numExp) || numExp < 0 || numExp > 60) {
        return res.status(400).json({ success: false, message: 'Experience (Years) must be between 0 and 60.' });
      }
      parsedExpYears = Math.round(numExp);
    }

    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ success: false, message: `An account with email ${cleanEmail} already exists.` });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const metaPerms = permissions && typeof permissions === 'object' ? { ...permissions } : {};
    if (qualification !== undefined) metaPerms.qualification = String(qualification).trim();
    if (joiningDate !== undefined) metaPerms.joiningDate = String(joiningDate).trim();
    if (monthlySalary !== undefined) metaPerms.monthlySalary = Number(monthlySalary) || 0;
    if (Array.isArray(subjects)) metaPerms.subjects = subjects;
    if (isClassTeacher !== undefined) metaPerms.isClassTeacher = Boolean(isClassTeacher);
    if (assignedClass !== undefined) metaPerms.assignedClass = String(assignedClass).trim();
    if (assignedSection !== undefined) metaPerms.assignedSection = String(assignedSection).trim();

    let generatedStaffId = null;
    if (resolvedBranchId && (targetRole === 'TEACHER' || targetRole === 'ADMIN' || targetRole === 'BRANCH_ADMIN')) {
      const br = await prisma.branch.findUnique({ where: { id: resolvedBranchId }, select: { code: true } });
      const bCode = String(br?.code || 'BR').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'BR';
      const staffCount = await prisma.user.count({ where: { branchId: resolvedBranchId, role: targetRole } });
      let seq = staffCount + 1;
      const prefix = targetRole === 'TEACHER' ? 'STF' : 'ADM';
      generatedStaffId = `${prefix}-${bCode}-${String(seq).padStart(3, '0')}`;
      while (await prisma.user.findFirst({ where: { staffId: generatedStaffId }, select: { id: true } })) {
        seq += 1;
        generatedStaffId = `${prefix}-${bCode}-${String(seq).padStart(3, '0')}`;
      }
    }

    const created = await prisma.user.create({
      data: {
        branchId: resolvedBranchId,
        staffId: generatedStaffId,
        fullName: cleanName,
        email: cleanEmail,
        mobile: cleanMobile,
        passwordHash,
        role: targetRole,
        department: department ? String(department).trim() : (Array.isArray(subjects) && subjects.length > 0 ? subjects.join(', ') : null),
        bloodGroup: bloodGroup ? String(bloodGroup).trim() : null,
        experienceYears: parsedExpYears,
        permissions: metaPerms,
        mustChangePassword: true,
        isActive: true,
        isArchived: false
      }
    });
    const { passwordHash: _, ...safeUser } = created;
    if (resolvedBranchId) {
      await logBranchAudit(resolvedBranchId, req, 'STAFF', `Provisioned ${created.role} ${created.fullName} (${created.email})`);
    }
    return res.status(201).json({ success: true, user: safeUser });
  } catch (error) {
    console.error('Create staff/teacher error:', error);
    if (error?.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or mobile number already exists.'
      });
    }
    if (error?.code === 'P2003') {
      return res.status(400).json({
        success: false,
        message: 'Invalid branch reference. Please verify the selected branch exists.'
      });
    }
    return res.status(500).json({ success: false, message: 'Failed to create staff account.' });
  }
}

router.get('/config', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });
    const [branch, syllabi, gradesOrCourses, subjects, feeStructures, academicYears] = await Promise.all([
      prisma.branch.findUnique({ where: { id: branchId } }),
      prisma.branchSyllabus.findMany({ where: { branchId } }),
      prisma.branchGradeOrCourse.findMany({ where: { branchId } }),
      prisma.branchSubject.findMany({ where: { branchId } }),
      prisma.branchFeeStructure.findMany({ where: { branchId } }),
      prisma.academicYear.findMany({ where: { branchId } })
    ]);
    if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });
    return res.json({
      success: true,
      config: { branch, syllabi, gradesOrCourses, subjects, feeStructures, academicYears }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branch academic config.' });
  }
});

router.get('/teachers', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });
    const branch = await prisma.branch.findUnique({ where: { id: branchId }, select: { code: true } });
    const bCode = String(branch?.code || 'BR').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'BR';
    const teachers = await prisma.user.findMany({
      where: { branchId, role: 'TEACHER' },
      select: {
        id: true,
        branchId: true,
        staffId: true,
        fullName: true,
        email: true,
        mobile: true,
        role: true,
        department: true,
        bloodGroup: true,
        experienceYears: true,
        permissions: true,
        isActive: true,
        isArchived: true,
        archivedAt: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    // Backfill staffId cleanly for legacy teacher rows so timetable & rosters always show Staff IDs
    let seq = teachers.length;
    for (const t of teachers) {
      if (!t.staffId) {
        seq += 1;
        let candidate = `STF-${bCode}-${String(seq).padStart(3, '0')}`;
        while (await prisma.user.findFirst({ where: { staffId: candidate }, select: { id: true } })) {
          seq += 1;
          candidate = `STF-${bCode}-${String(seq).padStart(3, '0')}`;
        }
        await prisma.user.update({ where: { id: t.id }, data: { staffId: candidate } }).catch(() => {});
        t.staffId = candidate;
      }
    }
    return res.json({ success: true, teachers, users: teachers });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branch teachers.' });
  }
});

router.patch('/teachers/:id/archive', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.branchId !== branchId || existing.role !== 'TEACHER') {
      return res.status(404).json({ success: false, message: 'Teacher not found in this branch.' });
    }
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { isArchived: true, archivedAt: new Date(), isActive: false },
      select: {
        id: true,
        branchId: true,
        staffId: true,
        fullName: true,
        email: true,
        mobile: true,
        role: true,
        department: true,
        bloodGroup: true,
        experienceYears: true,
        permissions: true,
        isActive: true,
        isArchived: true,
        archivedAt: true,
        createdAt: true
      }
    });
    await logBranchAudit(branchId, req, 'STAFF', `Archived teacher ${updated.fullName} (${updated.staffId || updated.email})`);
    return res.json({ success: true, teacher: updated, user: updated });
  } catch (error) {
    console.error('Archive teacher error:', error);
    return res.status(500).json({ success: false, message: 'Failed to archive teacher.' });
  }
});

router.patch('/teachers/:id/restore', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.branchId !== branchId || existing.role !== 'TEACHER') {
      return res.status(404).json({ success: false, message: 'Teacher not found in this branch.' });
    }
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { isArchived: false, archivedAt: null, isActive: true },
      select: {
        id: true,
        branchId: true,
        staffId: true,
        fullName: true,
        email: true,
        mobile: true,
        role: true,
        department: true,
        bloodGroup: true,
        experienceYears: true,
        permissions: true,
        isActive: true,
        isArchived: true,
        archivedAt: true,
        createdAt: true
      }
    });
    await logBranchAudit(branchId, req, 'STAFF', `Restored teacher ${updated.fullName} (${updated.staffId || updated.email})`);
    return res.json({ success: true, teacher: updated, user: updated });
  } catch (error) {
    console.error('Restore teacher error:', error);
    return res.status(500).json({ success: false, message: 'Failed to restore teacher.' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });
    const users = await prisma.user.findMany({
      where: {
        branchId,
        role: {
          notIn: ['STUDENT', 'PARENT', 'SUPER_ADMIN']
        }
      },
      select: {
        id: true,
        branchId: true,
        fullName: true,
        email: true,
        mobile: true,
        role: true,
        department: true,
        permissions: true,
        isActive: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, users });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branch staff accounts.' });
  }
});

router.post('/teachers', requireRole('SUPER_ADMIN', 'ADMIN'), createStaffOrTeacherHandler);
router.post('/users', requireRole('SUPER_ADMIN', 'ADMIN'), createStaffOrTeacherHandler);
router.put('/teachers/:id', requireRole('SUPER_ADMIN', 'ADMIN'), updateStaffOrTeacherHandler);
router.put('/users/:id', requireRole('SUPER_ADMIN', 'ADMIN'), updateStaffOrTeacherHandler);

/**
 * PUT /api/branch-admin/exams/:id
 */
router.put('/exams/:id', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.exam.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Exam not found in this branch.' });

    const {
      name,
      title,
      examType,
      examCategory,
      maxPapersPerDay,
      academicYear,
      classOrCourse,
      section,
      startDate,
      endDate,
      examDate,
      minPassingPct,
      papers,
      isPublished
    } = req.body || {};

    const resolvedName = name !== undefined ? String(name).trim() : title !== undefined ? String(title).trim() : undefined;
    const resolvedStart = startDate || examDate;
    const resolvedClass = classOrCourse !== undefined ? String(classOrCourse).trim() : existing.classOrCourse;
    const resolvedSec = section !== undefined ? section : existing.section;
    const resolvedExamType = examType !== undefined ? examType : (examCategory !== undefined ? examCategory : (existing.examType || existing.examCategory));

    let nextPapers = undefined;
    let nextDailyCap = undefined;
    if (Array.isArray(papers)) {
      const existingExams = await prisma.exam.findMany({
        where: { branchId, classOrCourse: resolvedClass }
      });
      const schedCheck = validateExamSchedule({
        classOrCourse: resolvedClass,
        section: resolvedSec,
        examType: resolvedExamType,
        examCategory: examCategory ?? existing.examCategory,
        maxPapersPerDay: maxPapersPerDay ?? existing.maxPapersPerDay,
        papers,
        existingExams,
        excludeExamId: existing.id
      });
      if (!schedCheck.valid) {
        return res.status(400).json({ success: false, message: schedCheck.message });
      }
      nextPapers = schedCheck.normalizedPapers;
      nextDailyCap = schedCheck.dailyCap;
    }

    const exam = await prisma.exam.update({
      where: { id: req.params.id },
      data: {
        ...(resolvedName ? { name: resolvedName } : {}),
        ...(examType !== undefined ? { examType } : {}),
        ...(examCategory !== undefined ? { examCategory } : {}),
        ...(nextDailyCap !== undefined ? { maxPapersPerDay: nextDailyCap } : maxPapersPerDay !== undefined ? { maxPapersPerDay: Number(maxPapersPerDay) || 1 } : {}),
        ...(academicYear !== undefined ? { academicYear } : {}),
        ...(classOrCourse !== undefined ? { classOrCourse: String(classOrCourse).trim() } : {}),
        ...(section !== undefined ? { section } : {}),
        ...(resolvedStart !== undefined ? { startDate: String(resolvedStart).trim(), examDate: String(resolvedStart).trim() } : {}),
        ...(endDate !== undefined ? { endDate: String(endDate).trim() } : {}),
        ...(minPassingPct !== undefined ? { minPassingPct: Number(minPassingPct) || 35 } : {}),
        ...(nextPapers !== undefined ? { papers: nextPapers } : {}),
        ...(isPublished !== undefined ? { isPublished: !!isPublished } : {})
      },
      include: { _count: { select: { marks: true, hallTickets: true } } }
    });
    await logBranchAudit(branchId, req, 'EXAMS', `Updated exam ${exam.name}`);
    return res.json({ success: true, exam });
  } catch (error) {
    console.error('Update exam error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update exam.' });
  }
});

/**
 * PUT /api/branch-admin/fees/:invoiceId
 */
router.put('/fees/:invoiceId', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.feeInvoice.findFirst({ where: { id: req.params.invoiceId, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Fee invoice not found in this branch.' });

    const { tuitionDue, transportDue, finesDue, scholarshipDiscount, status, reason } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Mandatory adjustment reason is required.' });
    }
    const inv = await prisma.feeInvoice.update({
      where: { id: req.params.invoiceId },
      data: {
        ...(tuitionDue !== undefined ? { tuitionDue: Number(tuitionDue) } : {}),
        ...(transportDue !== undefined ? { transportDue: Number(transportDue) } : {}),
        ...(finesDue !== undefined ? { finesDue: Number(finesDue) } : {}),
        ...(scholarshipDiscount !== undefined ? { scholarshipDiscount: Number(scholarshipDiscount) } : {}),
        ...(status !== undefined ? { status } : {})
      }
    });
    await logBranchAudit(branchId, req, 'FEES', `Adjusted invoice ${inv.invoiceNo}. Reason: ${String(reason).trim()}`);
    return res.json({ success: true, invoice: inv });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to adjust fee invoice.' });
  }
});

/**
 * Shared safe transactional handler for deleting an application
 * Used by both DELETE /api/branch-admin/applications/:id and DELETE /api/admin/admissions/:id
 */
async function deleteApplicationHandler(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const app = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { applicantUser: { select: { id: true, mobile: true, fullName: true } } }
    });
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    if (req.user?.role !== 'SUPER_ADMIN' && app.branchId && branchId && app.branchId !== branchId) {
      return res.status(403).json({ success: false, message: 'Forbidden: application belongs to another branch.' });
    }
    if (app.status === 'ENROLLED') {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete an already enrolled student application.'
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.application.delete({ where: { id: app.id } });
    });

    console.log('[AUDIT_LOG] DELETE_APPLICATION', {
      applicationId: app.id,
      applicationNo: app.applicationNo,
      branchId: app.branchId || branchId || null,
      deletedBy: req.user?.email || req.user?.id || 'ADMIN',
      role: req.user?.role || 'ADMIN',
      timestamp: new Date().toISOString()
    });

    return res.json({ success: true, id: app.id, message: 'Application deleted successfully.' });
  } catch (error) {
    console.error('Error deleting application:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete application. Please try again.' });
  }
}

/**
 * DELETE /api/branch-admin/applications/:id
 */
router.delete('/applications/:id', requireModulePermission('admissions', 'delete'), deleteApplicationHandler);
router.deleteApplicationHandler = deleteApplicationHandler;

/**
 * DELETE /api/branch-admin/students/:id (Hard-delete only if zero history, otherwise Archive/Deactivate)
 */
router.delete('/students/:id', async (req, res) => {
  try {
    const [attCount, marksCount, feeCount] = await Promise.all([
      prisma.attendanceRecord.count({ where: { studentId: req.params.id } }),
      prisma.examMark.count({ where: { studentId: req.params.id } }),
      prisma.feeInvoice.count({ where: { studentId: req.params.id, totalPaid: { gt: 0 } } })
    ]);
    const st = await prisma.studentProfile.findUnique({ where: { id: req.params.id } });
    if (!st) return res.status(404).json({ success: false, message: 'Student not found.' });

    if (attCount > 0 || marksCount > 0 || feeCount > 0) {
      await prisma.user.update({ where: { id: st.userId }, data: { isActive: false } });
      return res.json({
        success: true,
        archived: true,
        message: 'Student has historical attendance, marks, or fee payments; archived/deactivated instead.'
      });
    }
    await prisma.studentProfile.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Student record deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete student because active records depend on it.' });
  }
});

/**
 * DELETE /api/branch-admin/exams/:id (Blocked if published)
 */
router.delete('/exams/:id', async (req, res) => {
  try {
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found.' });
    if (exam.isPublished) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete exam after results are published.'
      });
    }
    await prisma.exam.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Exam deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete exam because marks or hall tickets depend on it.' });
  }
});

/**
 * DELETE /api/branch-admin/fees/:invoiceId (Blocked if payments exist)
 */
router.delete('/fees/:invoiceId', async (req, res) => {
  try {
    const inv = await prisma.feeInvoice.findUnique({ where: { id: req.params.invoiceId } });
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if ((inv.totalPaid || 0) > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete invoice because payments have already been recorded.'
      });
    }
    await prisma.feeInvoice.delete({ where: { id: req.params.invoiceId } });
    return res.json({ success: true, message: 'Fee invoice deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete invoice because transactions depend on it.' });
  }
});

/**
 * DELETE /api/branch-admin/cms/:id
 */
router.delete('/cms/:id', async (req, res) => {
  try {
    await prisma.cmsContent.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Notice / CMS banner deleted.' });
  } catch (error) {
    return res.status(404).json({ success: false, message: 'CMS item not found.' });
  }
});

/**
 * GET /api/branch-admin/students
 * List enrolled students for the active branch
 */
router.get('/students', requireModulePermission('students', 'read'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const [students, apps, attRecords, bookIssues, transportAllocs, hostelAllocs, allInvoices] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { branchId },
        include: {
          user: { select: { id: true, fullName: true, email: true, mobile: true, isActive: true } },
          parentLinks: { include: { parent: { include: { user: { select: { fullName: true, email: true, mobile: true } } } } } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.application.findMany({
        where: { branchId },
        select: { id: true, convertedStudentId: true, applicationNo: true, academicYear: true, studentDetails: true, parentDetails: true }
      }),
      prisma.attendanceRecord.findMany({ where: { branchId }, select: { studentId: true, status: true } }),
      prisma.bookIssue.findMany({ where: { branchId, status: 'ISSUED' }, select: { userId: true } }),
      prisma.studentTransportAllocation.findMany({ where: { branchId }, include: { route: true, stop: true } }),
      prisma.hostelBedAllocation.findMany({ where: { branchId, status: 'ACTIVE' }, include: { room: { include: { block: true } } } }),
      prisma.feeInvoice.findMany({
        where: { branchId },
        select: { id: true, studentId: true, invoiceNo: true, totalPaid: true, tuitionDue: true, transportDue: true, finesDue: true, status: true }
      })
    ]);

    const maskAadhaar = (val) => {
      const digits = String(val || '').replace(/\D/g, '');
      return digits.length === 12 ? `XXXX-XXXX-${digits.slice(-4)}` : (val ? 'XXXX' : null);
    };
    const canViewFullAadhaar = ['SUPER_ADMIN', 'ADMIN'].includes(req.portalUser?.role);

    const appByStudentId = Object.fromEntries(apps.filter((a) => a.convertedStudentId).map((a) => [a.convertedStudentId, a]));
    const enriched = students.map((st) => {
      const att = attRecords.filter((a) => a.studentId === st.id);
      const present = att.filter((a) => a.status === 'PRESENT').length;
      const attendancePct = att.length > 0 ? Math.round((present / att.length) * 100) : 96;
      const stInvoices = allInvoices.filter((inv) => inv.studentId === st.id);
      const pendingDues = stInvoices.reduce((s, inv) => s + (inv.tuitionDue || 0) + (inv.transportDue || 0) + (inv.finesDue || 0), 0);
      const totalPaid = stInvoices.reduce((s, inv) => s + (inv.totalPaid || 0), 0);
      const activeBooks = bookIssues.filter((b) => b.userId === st.userId).length;
      const tAlloc = transportAllocs.find((t) => t.studentId === st.id);
      const hAlloc = hostelAllocs.find((h) => h.studentId === st.id);
      const app = appByStudentId[st.id] || null;
      const aadhaarMasked = maskAadhaar(st.aadhaarNumber || app?.studentDetails?.aadhaarNumber);
      return {
        ...st,
        feeInvoices: stInvoices,
        aadhaarNumber: canViewFullAadhaar ? st.aadhaarNumber : aadhaarMasked,
        aadhaarMasked,
        application: app,
        attendancePct,
        totalPaid,
        pendingDues,
        totalFee: totalPaid + pendingDues,
        transportAlloc: tAlloc ? `${tAlloc.route?.name || 'Route'} (${tAlloc.stop?.name || 'Stop'})` : (st.transportOpted ? 'Assigned' : 'Not Opted'),
        hostelAlloc: hAlloc ? `${hAlloc.room?.block?.name || 'Block'} - Room ${hAlloc.room?.roomNumber || ''}` : (st.hostelOpted ? 'Assigned' : 'Not Opted'),
        noDues: {
          accounts: pendingDues === 0,
          library: activeBooks === 0,
          hostel: true,
          labs: st.labDuesCleared !== false
        }
      };
    });
    return res.json({ success: true, students: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load students.' });
  }
});

/**
 * POST /api/branch-admin/students
 * Direct Enroll Student with auto-generated Student & Parent login credentials
 */
router.post('/students', requireModulePermission('students', 'create'), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const {
      fullName: rawFullName,
      firstName,
      middleName,
      lastName,
      dob,
      gender,
      bloodGroup,
      aadhaarNumber,
      address,
      state,
      district,
      city,
      pincode,
      admissionNo: rawAdmissionNo,
      academicYear,
      classOrCourse,
      section,
      rollNumber: rawRollNumber,
      board,
      fatherName,
      motherName,
      parentName,
      parentMobile,
      parentEmail,
      studentPassword,
      parentPassword,
      transportOpted,
      transportDestination,
      hostelOpted
    } = req.body || {};

    const fullName = rawFullName
      ? String(rawFullName).trim()
      : [String(firstName || '').trim(), String(middleName || '').trim(), String(lastName || '').trim()].filter(Boolean).join(' ');
    const resolvedFather = String(fatherName || parentName || '').trim();
    const resolvedMother = String(motherName || '').trim();
    const cleanAadhaar = normalizeAadhaarDigits(aadhaarNumber);
    const cleanMobile = String(parentMobile || '').replace(/\D/g, '');

    if (!fullName || !dob || !gender || !/^\d{12}$/.test(cleanAadhaar) || !address || !String(address).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Student Full Name, DOB, Gender, 12-digit Aadhaar Number, and Residential Address are required.'
      });
    }
    if (!classOrCourse || !section || !rawRollNumber) {
      return res.status(400).json({
        success: false,
        message: 'Class / Grade, Section, and Roll Number are required.'
      });
    }
    if (!resolvedFather || !resolvedMother || !validateIndianPhone(cleanMobile).valid || !parentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(parentEmail).trim())) {
      return res.status(400).json({
        success: false,
        message: `Father's/Guardian's Name, Mother's Name, valid Parent Mobile (${INDIAN_PHONE_ERROR}), and valid Parent Email are required.`
      });
    }
    if (!studentPassword || !validateStrongPassword(studentPassword).valid || !parentPassword || !validateStrongPassword(parentPassword).valid) {
      return res.status(400).json({
        success: false,
        message: `Student & Parent Passwords: ${STRONG_PASSWORD_ERROR}`
      });
    }
    if (pincode && String(pincode).trim() !== '') {
      const pinCheck = await verifyPincodeForLocation({ pincode, state, district, city });
      if (!pinCheck.valid) {
        return res.status(400).json({ success: false, message: pinCheck.message });
      }
    }

    const cleanClass = String(classOrCourse).trim();
    const cleanSection = String(section).trim();
    const gradeCfg = await prisma.branchGradeOrCourse.findFirst({
      where: { branchId, name: cleanClass },
      select: { sections: true }
    });
    if (gradeCfg && Array.isArray(gradeCfg.sections) && gradeCfg.sections.length > 0) {
      const allowedSecs = gradeCfg.sections.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean);
      if (allowedSecs.length > 0 && !allowedSecs.includes(cleanSection.toUpperCase())) {
        return res.status(400).json({
          success: false,
          message: `Section "${cleanSection}" is not configured for ${cleanClass}. Allowed sections: ${allowedSecs.join(', ')}.`
        });
      }
    }
    await assertClassIntakeCapacity(prisma, branchId, cleanClass, cleanSection);
    const academicYearId = await getCurrentAcademicYearId(branchId, academicYear);

    const pEmail = String(parentEmail).trim().toLowerCase();
    const studentHash = await bcrypt.hash(String(studentPassword), 10);
    const parentHash = await bcrypt.hash(String(parentPassword), 10);
    const rollNumber = String(rawRollNumber).trim();

    let admissionNo = rawAdmissionNo && String(rawAdmissionNo).trim() ? String(rawAdmissionNo).trim().toUpperCase() : '';
    if (!admissionNo) {
      const year = new Date().getFullYear();
      const totalCount = await prisma.studentProfile.count();
      admissionNo = `SIS-${year}-${String(totalCount + 1).padStart(4, '0')}`;
      while (await prisma.studentProfile.findUnique({ where: { admissionNo } })) {
        admissionNo = `SIS-${year}-${String(Math.floor(1000 + Math.random() * 9000))}${Date.now().toString().slice(-2)}`;
      }
    } else {
      const dupAdm = await prisma.studentProfile.findUnique({ where: { admissionNo } });
      if (dupAdm) {
        return res.status(409).json({ success: false, message: `Admission Number ${admissionNo} already exists.` });
      }
    }

    const dupRoll = await prisma.studentProfile.findFirst({
      where: { branchId, academicYearId, classOrCourse: cleanClass, section: cleanSection, rollNumber }
    });
    if (dupRoll) {
      return res.status(409).json({
        success: false,
        message: `Roll Number ${rollNumber} is already assigned in ${cleanClass} - Section ${cleanSection}.`
      });
    }

    const slug = `${fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'student'}.${admissionNo.toLowerCase().replace(/[^a-z0-9]/g, '').slice(-6)}`;
    const studentEmail = `${slug}@student.skanda.edu.in`;

    const result = await prisma.$transaction(async (tx) => {
      const studentUser = await tx.user.create({
        data: {
          branchId,
          fullName,
          email: studentEmail,
          mobile: cleanMobile,
          passwordHash: studentHash,
          role: 'STUDENT',
          mustChangePassword: true
        }
      });

      const studentProfile = await tx.studentProfile.create({
        data: {
          userId: studentUser.id,
          branchId,
          academicYearId,
          admissionNo,
          rollNumber,
          classOrCourse: String(classOrCourse).trim(),
          section: String(section).trim(),
          institutionType: String(classOrCourse).includes('B.') || String(classOrCourse).includes('BCA') || String(classOrCourse).includes('BBA') ? 'COLLEGE' : 'SCHOOL',
          boardOrDept: req.body?.boardOrUniversity || board || 'CBSE',
          dob: String(dob).trim(),
          gender: String(gender).trim(),
          aadhaarNumber: cleanAadhaar,
          bloodGroup: bloodGroup ? String(bloodGroup).trim() : null,
          address: String(address).trim(),
          state: state ? String(state).trim() : null,
          district: district ? String(district).trim() : null,
          city: city ? String(city).trim() : null,
          pincode: pincode ? String(pincode).replace(/\D/g, '').slice(0, 6) : null,
          fatherName: resolvedFather,
          motherName: resolvedMother,
          admissionType: req.body?.admissionType || 'FRESH',
          stateUt: req.body?.stateUt || state || null,
          regionalLanguage: req.body?.regionalLanguage || null,
          programmeCode: req.body?.programmeCode || null,
          boardOrUniversity: req.body?.boardOrUniversity || board || null,
          streamOrSpecialization: req.body?.streamOrSpecialization || null,
          subjectCombination: req.body?.subjectCombination || null,
          coreSubjectsJson: req.body?.coreSubjectsJson || null,
          secondLanguage: req.body?.secondLanguage || null,
          additionalSubject: req.body?.additionalSubject || null,
          customSubjectText: req.body?.customSubjectText || null,
          mediumOfInstruction: req.body?.mediumOfInstruction || null,
          lateralEntryDetailsJson: req.body?.lateralEntryDetailsJson || null,
          transportOpted: !!transportOpted,
          transportDestination: transportDestination ? String(transportDestination).trim() : null,
          hostelOpted: !!hostelOpted
        }
      });

      let parentUser = await tx.user.findUnique({ where: { email: pEmail } });
      if (parentUser && parentUser.role !== 'PARENT') {
        const roleErr = new Error(`Parent email ${pEmail} is already registered to a ${parentUser.role} account.`);
        roleErr.statusCode = 409;
        throw roleErr;
      }
      if (!parentUser) {
        parentUser = await tx.user.create({
          data: {
            branchId,
            fullName: resolvedFather,
            email: pEmail,
            mobile: cleanMobile,
            passwordHash: parentHash,
            role: 'PARENT',
            mustChangePassword: true
          }
        });
      }

      let parentProfile = await tx.parentProfile.findUnique({ where: { userId: parentUser.id } });
      if (!parentProfile) {
        parentProfile = await tx.parentProfile.create({
          data: { userId: parentUser.id, branchId, phone: cleanMobile }
        });
      }

      await tx.parentStudentLink.create({
        data: { parentId: parentProfile.id, studentId: studentProfile.id }
      });

      await tx.feeInvoice.create({
        data: {
          branchId,
          academicYearId,
          studentId: studentProfile.id,
          invoiceNo: `INV-${String(Date.now()).slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
          tuitionDue: 85000,
          transportDue: transportOpted ? 18000 : 0,
          finesDue: 0,
          totalPaid: 0,
          status: 'PENDING'
        }
      });

      return studentProfile;
    });

    return res.status(201).json({
      success: true,
      student: result,
      provisioned: { studentEmail, parentEmail: pEmail, admissionNo, rollNumber, academicYear: academicYear || '2026-2027' }
    });
  } catch (error) {
    console.error('Direct enroll error:', error);
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    if (error?.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Admission Number, Student Email, or Parent Email already exists.' });
    }
    if (error?.code === 'P2003') {
      return res.status(400).json({ success: false, message: 'Invalid branch or academic year reference.' });
    }
    const rawMsg = String(error?.message || '');
    const isPrismaTrace = rawMsg.includes('prisma.') || rawMsg.includes('Invocation') || rawMsg.includes('C:\\') || rawMsg.includes('/src/');
    return res.status(500).json({
      success: false,
      message: isPrismaTrace ? 'Failed to enroll student due to a database validation error. Please verify all fields.' : (rawMsg || 'Failed to enroll student.')
    });
  }
});

/**
 * GET /api/branch-admin/timetable/available-teachers?day=Monday&periodNo=1
 */
router.get('/timetable/available-teachers', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No active branch resolved.' });
    const { day, periodNo, classOrCourse, section } = req.query;
    const pNo = Number(periodNo) || 1;
    const teachers = await prisma.user.findMany({
      where: { branchId, role: 'TEACHER', isActive: true, isArchived: false },
      select: { id: true, staffId: true, fullName: true, email: true, department: true, permissions: true }
    });
    const busySlots = day && periodNo
      ? await prisma.timetableSlot.findMany({
          where: { branchId, dayOfWeek: String(day), periodNo: pNo },
          select: { teacherUserId: true, classOrCourse: true, section: true, timeRange: true }
        })
      : [];
    const busyMap = {};
    for (const s of busySlots) {
      if (
        classOrCourse &&
        s.classOrCourse === String(classOrCourse) &&
        (!section || s.section === String(section))
      ) {
        continue;
      }
      const roomPart = String(s.timeRange || '').split('|')[1]?.trim();
      busyMap[s.teacherUserId] = `${s.classOrCourse}${s.section ? `-${s.section}` : ''}${roomPart ? ` (${roomPart})` : ''}`;
    }
    const list = teachers
      .map((t) => {
        let parsedPerms = t.permissions;
        if (typeof parsedPerms === 'string') {
          try {
            parsedPerms = JSON.parse(parsedPerms);
          } catch {
            parsedPerms = {};
          }
        }
        const rawSubs = parsedPerms?.subjects;
        let permSubjects = [];
        if (Array.isArray(rawSubs)) {
          permSubjects = rawSubs.map((x) => String(x || '').trim()).filter(Boolean);
        } else if (typeof rawSubs === 'string') {
          permSubjects = rawSubs.split(',').map((x) => x.trim()).filter(Boolean);
        }
        const deptSubjects = t.department
          ? String(t.department).split(',').map((x) => x.trim()).filter(Boolean)
          : [];
        const subjects = Array.from(new Set([...permSubjects, ...deptSubjects]));
        return {
          id: t.id,
          staffId: t.staffId || `STF-${t.id.slice(-4).toUpperCase()}`,
          fullName: t.fullName,
          email: t.email,
          department: t.department,
          subjects,
          isAvailable: !busyMap[t.id],
          isBusy: Boolean(busyMap[t.id]),
          conflictClass: busyMap[t.id] || null,
          conflictDetails: busyMap[t.id] || null
        };
      })
      .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
    return res.json({ success: true, teachers: list });
  } catch (error) {
    console.error('Available teachers error:', error);
    return res.status(500).json({ success: false, message: error?.message || 'Failed to load available teachers.' });
  }
});

/**
 * GET /api/branch-admin/timetable?classOrCourse=Grade%2010&section=A
 */
router.get('/timetable', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { classOrCourse, section } = req.query;
    const rawSlots = await prisma.timetableSlot.findMany({
      where: {
        branchId,
        ...(classOrCourse ? { classOrCourse: String(classOrCourse) } : {}),
        ...(section ? { section: String(section) } : {})
      },
      orderBy: [{ periodNo: 'asc' }]
    });
    const teacherIds = [...new Set(rawSlots.map((s) => s.teacherUserId).filter(Boolean))];
    const teachers = teacherIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: teacherIds } }, select: { id: true, fullName: true } })
      : [];
    const teacherMap = Object.fromEntries(teachers.map((t) => [t.id, t.fullName]));

    const slots = rawSlots.map((s) => {
      const parts = String(s.timeRange || '').split('|');
      return {
        ...s,
        teacherName: teacherMap[s.teacherUserId] || 'Assigned Teacher',
        room: parts[1] ? parts[1].trim() : 'Room 101'
      };
    });
    return res.json({ success: true, slots });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load timetable.' });
  }
});

/**
 * POST /api/branch-admin/timetable (and /timetable/save alias)
 */
async function handleSaveTimetable(req, res) {
  try {
    const branchId = await resolveBranchId(req);
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const { classOrCourse, section = 'A', slots = [] } = req.body || {};
    if (!classOrCourse) return res.status(400).json({ success: false, message: 'classOrCourse is required.' });
    let savedCount = 0;
    await prisma.$transaction(async (tx) => {
      await tx.timetableSlot.deleteMany({ where: { branchId, classOrCourse, section } });
      for (const sl of slots) {
        if (sl.dayOfWeek && sl.periodNo && sl.subject && sl.teacherUserId) {
          const baseTime = sl.timeRange || '09:00 - 09:45';
          const combinedTime = sl.room ? `${baseTime} | ${String(sl.room).trim()}`.slice(0, 32) : String(baseTime).slice(0, 32);
          await tx.timetableSlot.create({
            data: {
              branchId,
              academicYearId,
              classOrCourse,
              section,
              dayOfWeek: sl.dayOfWeek,
              periodNo: Number(sl.periodNo),
              timeRange: combinedTime,
              subject: String(sl.subject).trim(),
              teacherUserId: sl.teacherUserId
            }
          });
          savedCount++;
        }
      }
    });
    return res.json({ success: true, savedCount, message: `Timetable saved and published for ${classOrCourse} - ${section}.` });
  } catch (error) {
    console.error('Save timetable error:', error);
    return res.status(500).json({ success: false, message: 'Failed to save timetable.' });
  }
}

router.post('/timetable', handleSaveTimetable);
router.post('/timetable/save', handleSaveTimetable);

/**
 * PUT /api/branch-admin/academic-setup
 * Persist sessions, grading scale, passing %, working days, term dates & holidays
 */
router.put('/academic-setup', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const branchId = await resolveBranchId(req);
    const {
      activeAcademicYear,
      workingDays,
      termDates,
      terms,
      termStructure,
      holidays,
      gradingScale,
      passingPercentage,
      minPassingPercent,
      minPassingValue,
      minPassingGrade,
      sessionStartDate,
      sessionEndDate,
      gradeThresholds
    } = req.body || {};

    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });

    const resolvedPassing =
      passingPercentage !== undefined
        ? passingPercentage
        : minPassingPercent !== undefined
        ? minPassingPercent
        : undefined;

    const existingAc = branch.academicConfig && typeof branch.academicConfig === 'object' ? branch.academicConfig : {};
    const nextAc = {
      ...existingAc,
      ...(workingDays ? { workingDays } : {}),
      ...(sessionStartDate !== undefined ? { sessionStartDate: sessionStartDate ? String(sessionStartDate).trim() : null } : {}),
      ...(sessionEndDate !== undefined ? { sessionEndDate: sessionEndDate ? String(sessionEndDate).trim() : null } : {}),
      ...(termDates ? { termDates } : {}),
      ...(Array.isArray(terms) ? { terms } : {}),
      ...(termStructure ? { termStructure } : {}),
      ...(Array.isArray(holidays) ? { holidays } : {}),
      ...(gradingScale ? { gradingScale } : {}),
      ...(minPassingValue !== undefined ? { minPassingValue } : {}),
      ...(minPassingGrade !== undefined ? { minPassingGrade: minPassingGrade ? String(minPassingGrade).trim() : null } : {}),
      ...(resolvedPassing !== undefined ? { passingPercentage: Number(resolvedPassing) || 35, minPassingPercent: Number(resolvedPassing) || 35 } : {}),
      ...(Array.isArray(gradeThresholds) ? { gradeThresholds } : {})
    };

    const updated = await prisma.branch.update({
      where: { id: branchId },
      data: {
        ...(activeAcademicYear ? { activeAcademicYear: String(activeAcademicYear).trim() } : {}),
        ...(termStructure ? { termStructure } : {}),
        ...(Array.isArray(terms) ? { termsJson: terms } : {}),
        academicConfig: nextAc
      }
    });

    if (activeAcademicYear) {
      const existingYear = await prisma.academicYear.findFirst({
        where: { branchId, name: String(activeAcademicYear).trim() }
      });
      await prisma.academicYear.updateMany({ where: { branchId }, data: { isCurrent: false } });
      if (existingYear) {
        await prisma.academicYear.update({ where: { id: existingYear.id }, data: { isCurrent: true } });
      } else {
        await prisma.academicYear.create({
          data: { branchId, name: String(activeAcademicYear).trim(), isCurrent: true }
        });
      }
    }

    return res.json({ success: true, branch: updated, academicConfig: nextAc });
  } catch (error) {
    console.error('Academic setup save error:', error);
    return res.status(500).json({ success: false, message: 'Failed to save academic setup.' });
  }
});

/**
 * GET / POST / DELETE /api/branch-admin/notices
 * School Notices & Circulars + Optional Green API WhatsApp Group Broadcast
 */
router.get('/notices', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const branchId = await resolveBranchId(req);
    const notices = await prisma.cmsContent.findMany({
      where: { branchId, category: 'NOTICE' },
      orderBy: { updatedAt: 'desc' },
      take: 50
    });
    return res.json({ success: true, notices: Array.isArray(notices) ? notices : [] });
  } catch (error) {
    console.error('Load notices error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load notices.' });
  }
});

router.post('/notices', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const {
      title,
      body,
      targetAudience,
      targetClass,
      targetSection,
      targetStudentId,
      broadcastToWhatsappGroup
    } = req.body || {};
    if (!title || !String(title).trim() || !body || !String(body).trim()) {
      return res.status(400).json({ success: false, message: 'Notice Title and Message Body are required.' });
    }

    const cleanAudience = String(targetAudience || 'All').trim();
    const cleanClass = targetClass && targetClass !== 'ALL' ? String(targetClass).trim() : null;
    const cleanSection = targetSection && targetSection !== 'ALL' ? String(targetSection).trim() : null;
    const cleanStudentId = targetStudentId ? String(targetStudentId).trim() : null;

    let audienceLabel = cleanAudience;
    if (cleanAudience === 'Particular Student' && cleanStudentId) {
      const targetStu = await prisma.studentProfile.findFirst({
        where: { id: cleanStudentId, branchId },
        include: { user: { select: { fullName: true } } }
      });
      audienceLabel = targetStu
        ? `Student: ${targetStu.user?.fullName || 'Student'} (${targetStu.admissionNo})`
        : 'Particular Student';
    } else if (cleanClass) {
      audienceLabel = `${cleanAudience} (${cleanClass}${cleanSection ? ` - Sec ${cleanSection}` : ''})`;
    }
    const fullBody = `[Audience: ${audienceLabel}]\n${String(body).trim()}`;

    const notice = await prisma.cmsContent.create({
      data: {
        branchId,
        title: String(title).trim(),
        body: fullBody,
        category: 'NOTICE',
        targetAudience: cleanAudience,
        targetClass: cleanClass,
        targetSection: cleanSection,
        targetStudentId: cleanStudentId,
        isActive: true
      }
    });

    let sentToWhatsappGroup = false;
    let whatsappStatus = '';
    if (broadcastToWhatsappGroup) {
      try {
        const { sendGroupWhatsAppMessage } = require('../services/whatsappService');
        const branch = await prisma.branch.findUnique({ where: { id: branchId }, select: { name: true } });
        const formatted = `📢 *${String(title).trim()}*\n_${branch?.name || 'Skanda International School'} • Audience: ${audienceLabel}_\n\n${String(body).trim()}`;
        const waRes = await sendGroupWhatsAppMessage(formatted);
        sentToWhatsappGroup = Boolean(waRes?.ok || waRes?.sent);
        whatsappStatus = waRes?.error || '';
      } catch (waErr) {
        whatsappStatus = waErr.message;
      }
    }

    return res.status(201).json({
      success: true,
      notice,
      sentToWhatsappGroup,
      whatsappStatus
    });
  } catch (error) {
    console.error('Publish notice error:', error);
    return res.status(500).json({ success: false, message: 'Failed to publish notice.' });
  }
});

router.put('/notices/:id', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.cmsContent.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Notice not found in this branch.' });

    const { title, body, targetAudience, targetClass, broadcastToWhatsappGroup } = req.body || {};
    if (!title || !String(title).trim() || !body || !String(body).trim()) {
      return res.status(400).json({ success: false, message: 'Notice Title and Message Body are required.' });
    }
    const audienceLabel = targetClass && targetClass !== 'ALL' ? `${targetAudience || 'Students & Parents'} (${targetClass})` : (targetAudience || 'All');
    const fullBody = body.startsWith('[Audience:') ? String(body).trim() : `[Audience: ${audienceLabel}]\n${String(body).trim()}`;

    const updated = await prisma.cmsContent.update({
      where: { id: req.params.id },
      data: { title: String(title).trim(), body: fullBody }
    });

    let sentToWhatsappGroup = false;
    if (broadcastToWhatsappGroup) {
      try {
        const { sendGroupWhatsAppMessage } = require('../services/whatsappService');
        const branch = await prisma.branch.findUnique({ where: { id: branchId }, select: { name: true } });
        const formatted = `📢 *${String(title).trim()}* (Updated)\n_${branch?.name || 'Skanda International School'} • Audience: ${audienceLabel}_\n\n${String(body).trim()}`;
        const waRes = await sendGroupWhatsAppMessage(formatted);
        sentToWhatsappGroup = Boolean(waRes?.ok || waRes?.sent);
      } catch {
        // non-blocking
      }
    }

    await logBranchAudit(branchId, req, 'NOTICES', `Updated notice ${updated.title}`);
    return res.json({ success: true, notice: updated, sentToWhatsappGroup });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update notice.' });
  }
});

router.delete('/notices/:id', async (req, res) => {
  try {
    await prisma.cmsContent.delete({ where: { id: req.params.id } });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to delete notice.' });
  }
});

/**
 * GET /api/branch-admin/reports
 * Live MySQL Branch Analytics & Reports (never crashes on empty branches)
 */
router.get('/reports', requireRole('SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'TEACHER', 'EXAM_CONTROLLER', 'ADMISSION_OFFICER'), async (req, res) => {
  try {
    const requestedBranchId = req.headers['x-branch-id'] || req.query.branchId;
    if (req.portalUser.role !== 'SUPER_ADMIN' && requestedBranchId && requestedBranchId !== req.portalUser.branchId) {
      return res.status(403).json({ success: false, message: 'Cross-branch report access denied.' });
    }
    const branchId = await resolveBranchId(req);
    const { type = 'ATTENDANCE', classOrCourse = 'ALL', section = 'ALL', fromDate, toDate, academicYear } = req.query || {};

    let academicYearFilter = {};
    if (academicYear && String(academicYear).trim() && String(academicYear).trim() !== 'ALL') {
      const ay = await prisma.academicYear.findFirst({
        where: { branchId, name: String(academicYear).trim() }
      });
      if (ay) academicYearFilter = { academicYearId: ay.id };
    }

    const students = await prisma.studentProfile.findMany({
      where: {
        branchId,
        ...academicYearFilter,
        ...(classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}),
        ...(section !== 'ALL' ? { section: String(section) } : {})
      },
      include: { user: { select: { fullName: true } } }
    });
    const studentIds = students.map((s) => s.id);
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));

    if (type === 'ATTENDANCE') {
      const att = await prisma.attendanceRecord.findMany({
        where: {
          branchId,
          ...(studentIds.length > 0 ? { studentId: { in: studentIds } } : { studentId: '__none__' }),
          ...(fromDate ? { date: { gte: String(fromDate) } } : {}),
          ...(toDate ? { date: { lte: String(toDate) } } : {})
        },
        orderBy: { date: 'desc' },
        take: 200
      });
      const present = att.filter((a) => a.status === 'PRESENT').length;
      const absent = att.filter((a) => a.status === 'ABSENT').length;
      const late = att.filter((a) => a.status === 'LATE').length;
      const pct = att.length > 0 ? Math.round(((present + late) / att.length) * 100) : 0;
      return res.json({
        success: true,
        type,
        kpis: [
          { label: 'Total Records', value: att.length },
          { label: 'Present', value: present },
          { label: 'Absent', value: absent },
          { label: 'Attendance %', value: `${pct}%` }
        ],
        columns: ['Date', 'Student', 'Roll No', 'Class', 'Section', 'Status', 'Remarks'],
        rows: att.map((a) => {
          const st = studentMap[a.studentId];
          return [a.date, st?.user?.fullName || 'Student', st?.rollNumber || '-', st?.classOrCourse || '-', st?.section || '-', a.status, a.remarks || '-'];
        })
      });
    }

    if (type === 'FEES') {
      const invoices = await prisma.feeInvoice.findMany({
        where: {
          branchId,
          ...(studentIds.length > 0 ? { studentId: { in: studentIds } } : { studentId: '__none__' })
        },
        orderBy: { createdAt: 'desc' },
        take: 200
      });
      const totalDue = invoices.reduce((sum, i) => sum + (i.tuitionDue || 0) + (i.transportDue || 0) + (i.finesDue || 0), 0);
      const totalPaid = invoices.reduce((sum, i) => sum + (i.totalPaid || 0), 0);
      const balance = Math.max(0, totalDue - totalPaid);
      return res.json({
        success: true,
        type,
        kpis: [
          { label: 'Invoices', value: invoices.length },
          { label: 'Total Billed', value: `₹${totalDue.toLocaleString()}` },
          { label: 'Collected', value: `₹${totalPaid.toLocaleString()}` },
          { label: 'Outstanding', value: `₹${balance.toLocaleString()}` }
        ],
        columns: ['Invoice No', 'Student', 'Class', 'Total Billed', 'Paid', 'Balance', 'Status'],
        rows: invoices.map((i) => {
          const st = studentMap[i.studentId];
          const billed = (i.tuitionDue || 0) + (i.transportDue || 0) + (i.finesDue || 0);
          return [i.invoiceNo, st?.user?.fullName || 'Student', st?.classOrCourse || '-', `₹${billed}`, `₹${i.totalPaid}`, `₹${Math.max(0, billed - i.totalPaid)}`, i.status];
        })
      });
    }

    if (type === 'EXAMS') {
      const exams = await prisma.exam.findMany({
        where: { branchId, ...(classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}) },
        include: { marks: true },
        orderBy: { createdAt: 'desc' }
      });
      const allMarks = exams.flatMap((e) => e.marks || []);
      const passed = allMarks.filter((m) => m.marksObtained >= Math.round((m.maxMarks || 100) * 0.35)).length;
      const passRate = allMarks.length > 0 ? Math.round((passed / allMarks.length) * 100) : 0;
      return res.json({
        success: true,
        type,
        kpis: [
          { label: 'Total Exams', value: exams.length },
          { label: 'Published', value: exams.filter((e) => e.isPublished).length },
          { label: 'Marks Entries', value: allMarks.length },
          { label: 'Pass Rate', value: `${passRate}%` }
        ],
        columns: ['Exam Name', 'Class', 'Exam Date', 'Entries', 'Status'],
        rows: exams.map((e) => [e.name, e.classOrCourse, e.examDate, (e.marks || []).length, e.isPublished ? 'PUBLISHED' : e.isLocked ? 'LOCKED' : 'DRAFT'])
      });
    }

    if (type === 'ADMISSIONS') {
      const apps = await prisma.application.findMany({
        where: { branchId, ...(classOrCourse !== 'ALL' ? { classOrCourse: String(classOrCourse) } : {}) },
        include: { applicantUser: { select: { fullName: true, mobile: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200
      });
      const enrolled = apps.filter((a) => a.status === 'ENROLLED').length;
      const conv = apps.length > 0 ? Math.round((enrolled / apps.length) * 100) : 0;
      return res.json({
        success: true,
        type,
        kpis: [
          { label: 'Total Applications', value: apps.length },
          { label: 'Accepted', value: apps.filter((a) => a.status === 'ACCEPTED').length },
          { label: 'Enrolled', value: enrolled },
          { label: 'Conversion %', value: `${conv}%` }
        ],
        columns: ['Application No', 'Student Name', 'Class', 'Parent Phone', 'Status'],
        rows: apps.map((a) => [
          a.applicationNo,
          a.studentDetails?.fullName || a.applicantUser?.fullName || 'Applicant',
          a.classOrCourse,
          a.parentDetails?.mobile || a.applicantUser?.mobile || '-',
          a.status
        ])
      });
    }

    if (type === 'STAFF') {
      const staff = await prisma.user.findMany({
        where: { branchId, role: { notIn: ['STUDENT', 'PARENT', 'SUPER_ADMIN'] } },
        orderBy: { fullName: 'asc' }
      });
      const totalPayroll = staff.reduce((sum, u) => sum + (Number(u.permissions?.salary) || 0), 0);
      return res.json({
        success: true,
        type,
        kpis: [
          { label: 'Total Staff', value: staff.length },
          { label: 'Teachers', value: staff.filter((u) => u.role === 'TEACHER').length },
          { label: 'Active Accounts', value: staff.filter((u) => u.isActive).length },
          { label: 'Est. Monthly Payroll', value: `₹${totalPayroll.toLocaleString()}` }
        ],
        columns: ['Name', 'Role', 'Email', 'Phone', 'Department', 'Monthly Salary'],
        rows: staff.map((u) => [u.fullName, u.role, u.email, u.mobile || '-', u.department || '-', u.permissions?.salary ? `₹${u.permissions.salary}` : '-'])
      });
    }

    // OPERATIONS: Library / Transport / Hostel Utilization
    const [booksCount, activeIssues, transportCount, hostelCount] = await Promise.all([
      prisma.libraryBook.count({ where: { branchId } }).catch(() => 0),
      prisma.bookIssue.count({ where: { branchId, status: 'ISSUED' } }).catch(() => 0),
      prisma.studentTransportAllocation.count({ where: { branchId } }).catch(() => 0),
      prisma.hostelBedAllocation.count({ where: { branchId } }).catch(() => 0)
    ]);
    return res.json({
      success: true,
      type: 'OPERATIONS',
      kpis: [
        { label: 'Library Books', value: booksCount },
        { label: 'Active Book Issues', value: activeIssues },
        { label: 'Transport Riders', value: transportCount },
        { label: 'Hostel Residents', value: hostelCount }
      ],
      columns: ['Facility / Module', 'Metric', 'Active Count'],
      rows: [
        ['Library', 'Total Books Cataloged', booksCount],
        ['Library', 'Currently Issued Books', activeIssues],
        ['Transport', 'Students Enrolled in Bus Routes', transportCount],
        ['Hostel', 'Allocated Hostel Beds', hostelCount]
      ]
    });
  } catch (error) {
    console.error('Branch reports error:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate branch report.' });
  }
});

router.get('/settings', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });
    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });
    const op = (branch.operationalConfig && typeof branch.operationalConfig === 'object') ? branch.operationalConfig : {};
    const fac = (branch.facilities && typeof branch.facilities === 'object') ? branch.facilities : {};
    return res.json({
      success: true,
      settings: {
        attendanceThreshold: String(op.attendanceThreshold ?? '75'),
        editWindowHours: String(op.editWindowHours ?? '24'),
        lateFinePerDay: String(op.lateFinePerDay ?? '50'),
        whatsappEnabled: op.whatsappEnabled !== undefined ? Boolean(op.whatsappEnabled) : true,
        smsEnabled: op.smsEnabled !== undefined ? Boolean(op.smsEnabled) : true,
        libraryEnabled: fac.libraryEnabled !== undefined ? Boolean(fac.libraryEnabled) : true,
        transportEnabled: fac.transportEnabled !== undefined ? Boolean(fac.transportEnabled) : true,
        hostelEnabled: fac.hostelEnabled !== undefined ? Boolean(fac.hostelEnabled) : true
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branch settings.' });
  }
});

router.put('/settings', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  try {
    const requestedBranchId = req.headers['x-branch-id'] || req.query.branchId;
    if (req.portalUser.role !== 'SUPER_ADMIN' && requestedBranchId && requestedBranchId !== req.portalUser.branchId) {
      return res.status(403).json({ success: false, message: 'Cross-branch settings update denied.' });
    }
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'No branch assigned.' });
    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });

    const body = req.body || {};
    const attendanceThreshold = Number(body.attendanceThreshold);
    const editWindowHours = Number(body.editWindowHours);
    const lateFinePerDay = Number(body.lateFinePerDay);

    if (!Number.isFinite(attendanceThreshold) || attendanceThreshold < 1 || attendanceThreshold > 100) {
      return res.status(400).json({ success: false, message: 'Attendance shortage threshold must be between 1 and 100%.' });
    }
    if (!Number.isFinite(editWindowHours) || editWindowHours < 0 || editWindowHours > 720) {
      return res.status(400).json({ success: false, message: 'Teacher edit window must be between 0 and 720 hours.' });
    }
    if (!Number.isFinite(lateFinePerDay) || lateFinePerDay < 0 || lateFinePerDay > 10000) {
      return res.status(400).json({ success: false, message: 'Late fine per day must be between 0 and 10000.' });
    }

    const prevOp = (branch.operationalConfig && typeof branch.operationalConfig === 'object') ? branch.operationalConfig : {};
    const prevFac = (branch.facilities && typeof branch.facilities === 'object') ? branch.facilities : {};

    const nextOp = {
      ...prevOp,
      attendanceThreshold,
      editWindowHours,
      lateFinePerDay,
      whatsappEnabled: Boolean(body.whatsappEnabled),
      smsEnabled: Boolean(body.smsEnabled)
    };
    const nextFac = {
      ...prevFac,
      libraryEnabled: Boolean(body.libraryEnabled),
      transportEnabled: Boolean(body.transportEnabled),
      hostelEnabled: Boolean(body.hostelEnabled)
    };

    await prisma.branch.update({
      where: { id: branchId },
      data: {
        operationalConfig: nextOp,
        facilities: nextFac
      }
    });

    await logBranchAudit(branchId, req, 'SETTINGS', `Updated branch governance settings for ${branch.code}`);
    return res.json({
      success: true,
      settings: {
        attendanceThreshold: String(attendanceThreshold),
        editWindowHours: String(editWindowHours),
        lateFinePerDay: String(lateFinePerDay),
        whatsappEnabled: nextOp.whatsappEnabled,
        smsEnabled: nextOp.smsEnabled,
        libraryEnabled: nextFac.libraryEnabled,
        transportEnabled: nextFac.transportEnabled,
        hostelEnabled: nextFac.hostelEnabled
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to save branch settings.' });
  }
});

module.exports = router;
