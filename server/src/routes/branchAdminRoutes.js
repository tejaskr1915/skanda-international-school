const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../db');
const {
  portalAuthMiddleware,
  requireRole,
  requireModulePermission,
  resolveBranchId,
  getCurrentAcademicYearId
} = require('../middleware/rbac');

router.use(portalAuthMiddleware);
router.use(
  requireRole(
    'SUPER_ADMIN',
    'ADMIN',
    'ACCOUNTANT',
    'ADMISSION_OFFICER',
    'EXAM_CONTROLLER',
    'LIBRARIAN',
    'TRANSPORT_MANAGER',
    'HOSTEL_WARDEN'
  )
);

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
      pendingTeacherLeaves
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
      prisma.leaveRequest.count({ where: { branchId, requesterType: 'TEACHER', status: 'PENDING' } })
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
      }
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
router.patch('/applications/:id/status', requireModulePermission('admissions', 'update'), async (req, res) => {
  try {
    const { status } = req.body || {};
    const allowed = ['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status update.' });
    }
    const branchId = await resolveBranchId(req);
    const updated = await prisma.application.update({
      where: { id: req.params.id },
      data: { status, branchId: branchId || undefined }
    });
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

    // 1. Provision Student User + Profile
    const studentUser = await prisma.user.create({
      data: {
        branchId,
        fullName: studentFullName,
        email: studentEmail,
        mobile: app.applicantUser.mobile,
        passwordHash: defaultPasswordHash,
        role: 'STUDENT'
      }
    });

    const [studentCount, globalStudentCount] = await Promise.all([
      prisma.studentProfile.count({ where: { branchId } }),
      prisma.studentProfile.count()
    ]);
    const rollNumber = `${(app.classOrCourse || 'G1').replace(/\s+/g, '').slice(0, 4).toUpperCase()}-${String(studentCount + 1).padStart(2, '0')}`;
    const admissionNo = `SKD-ADM-${new Date().getFullYear()}-${String(globalStudentCount + 1).padStart(4, '0')}-${Date.now().toString().slice(-3)}`;

    const studentProfile = await prisma.studentProfile.create({
      data: {
        userId: studentUser.id,
        branchId,
        academicYearId,
        admissionNo,
        rollNumber,
        classOrCourse: app.classOrCourse || 'Grade 6',
        section: req.body?.section || 'A',
        institutionType: app.institutionType || 'SCHOOL',
        boardOrDept: app.specializationOrStream || app.board || 'CBSE',
        hostelOpted: !!facilities?.hostel?.opted,
        transportOpted: !!facilities?.transport?.opted,
        libraryOpted: facilities?.library !== false
      }
    });

    // 2. Provision Parent User + Profile + Link (reuse if parent email already exists)
    let parentUser = await prisma.user.findUnique({ where: { email: parentEmail } });
    if (!parentUser) {
      parentUser = await prisma.user.create({
        data: {
          branchId,
          fullName: parentFullName,
          email: parentEmail,
          mobile: parentDetails.mobile || app.applicantUser.mobile,
          passwordHash: defaultPasswordHash,
          role: 'PARENT'
        }
      });
    }

    let parentProfile = await prisma.parentProfile.findUnique({ where: { userId: parentUser.id } });
    if (!parentProfile) {
      parentProfile = await prisma.parentProfile.create({
        data: {
          userId: parentUser.id,
          branchId,
          phone: parentDetails.mobile || app.applicantUser.mobile
        }
      });
    }

    await prisma.parentStudentLink.create({
      data: { parentId: parentProfile.id, studentId: studentProfile.id, relation: 'Guardian' }
    });

    // 3. Generate Initial FeeInvoice from BranchFeeStructure
    const feeStruct = await prisma.branchFeeStructure.findFirst({
      where: { branchId, gradeOrCourse: app.classOrCourse || 'Grade 10' }
    });
    const tuitionDue = feeStruct ? feeStruct.tuitionFee : app.institutionType === 'COLLEGE' ? 145000 : 85000;
    const transportDue = facilities?.transport?.opted ? (feeStruct?.transportFee || 18000) : 0;

    const invoice = await prisma.feeInvoice.create({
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
    const updatedApp = await prisma.application.update({
      where: { id: app.id },
      data: {
        status: 'ENROLLED',
        branchId,
        academicYearId,
        convertedStudentId: studentProfile.id
      }
    });

    return res.json({
      success: true,
      message: `Converted ${studentFullName} to Enrolled Student (${rollNumber})`,
      application: updatedApp,
      provisioned: {
        studentEmail,
        parentEmail,
        defaultPassword: 'Password@123',
        rollNumber,
        section: studentProfile.section,
        admissionNo,
        invoiceNo: invoice.invoiceNo,
        forwardedServices: {
          hostel: studentProfile.hostelOpted,
          transport: studentProfile.transportOpted,
          library: studentProfile.libraryOpted
        }
      }
    });
  } catch (error) {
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
    const records = await prisma.attendanceRecord.findMany({
      where: { branchId },
      orderBy: { date: 'desc' },
      take: 50
    });
    const students = await prisma.studentProfile.findMany({
      where: { branchId },
      include: { user: { select: { fullName: true } } }
    });
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    return res.json({
      success: true,
      records: records.map((r) => ({
        ...r,
        studentName: studentMap[r.studentId]?.user?.fullName || 'Student',
        rollNumber: studentMap[r.studentId]?.rollNumber || '-',
        classOrCourse: studentMap[r.studentId]?.classOrCourse || '-'
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load attendance.' });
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
    const { name, examType, classOrCourse, examDate, maxMarks, subjects } = req.body || {};
    if (!name || !classOrCourse || !examDate) {
      return res.status(400).json({ success: false, message: 'Exam Name, Class/Course, and Exam Date are required.' });
    }
    const exam = await prisma.exam.create({
      data: {
        branchId,
        academicYearId,
        name: String(name).trim(),
        examType: examType || 'TERM',
        classOrCourse: String(classOrCourse).trim(),
        examDate: String(examDate).trim(),
        maxMarks: Number(maxMarks) || 100,
        subjects: Array.isArray(subjects) ? subjects : (typeof subjects === 'string' ? subjects.split(',').map((s) => s.trim()).filter(Boolean) : ['Mathematics', 'Science', 'English']),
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
 * PUT /api/branch-admin/applications/:id
 */
router.put('/applications/:id', requireModulePermission('admissions', 'update'), async (req, res) => {
  try {
    const { classOrCourse, board, mode, status, studentDetails } = req.body || {};
    const app = await prisma.application.update({
      where: { id: req.params.id },
      data: {
        ...(classOrCourse !== undefined ? { classOrCourse } : {}),
        ...(board !== undefined ? { board } : {}),
        ...(mode !== undefined ? { mode } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(studentDetails !== undefined ? { studentDetails } : {})
      }
    });
    return res.json({ success: true, application: app });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update application.' });
  }
});

/**
 * PUT /api/branch-admin/students/:id
 */
router.put('/students/:id', async (req, res) => {
  try {
    const { classOrCourse, section, rollNumber, hostelOpted, transportOpted, fullName, mobile } = req.body || {};
    const student = await prisma.studentProfile.update({
      where: { id: req.params.id },
      data: {
        ...(classOrCourse !== undefined ? { classOrCourse } : {}),
        ...(section !== undefined ? { section } : {}),
        ...(rollNumber !== undefined ? { rollNumber } : {}),
        ...(hostelOpted !== undefined ? { hostelOpted: !!hostelOpted } : {}),
        ...(transportOpted !== undefined ? { transportOpted: !!transportOpted } : {})
      },
      include: { user: true }
    });
    if (fullName || mobile) {
      await prisma.user.update({
        where: { id: student.userId },
        data: {
          ...(fullName ? { fullName: fullName.trim() } : {}),
          ...(mobile ? { mobile: mobile.trim() } : {})
        }
      });
    }
    return res.json({ success: true, student });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update student.' });
  }
});

/**
 * PUT /api/branch-admin/exams/:id
 */
router.put('/exams/:id', async (req, res) => {
  try {
    const { title, examDate, isPublished } = req.body || {};
    const exam = await prisma.exam.update({
      where: { id: req.params.id },
      data: {
        ...(title !== undefined ? { title: title.trim() } : {}),
        ...(examDate !== undefined ? { examDate } : {}),
        ...(isPublished !== undefined ? { isPublished: !!isPublished } : {})
      }
    });
    return res.json({ success: true, exam });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update exam.' });
  }
});

/**
 * PUT /api/branch-admin/fees/:invoiceId
 */
router.put('/fees/:invoiceId', async (req, res) => {
  try {
    const { tuitionDue, transportDue, finesDue, scholarshipDiscount, reason } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Mandatory adjustment reason is required.' });
    }
    const inv = await prisma.feeInvoice.update({
      where: { id: req.params.invoiceId },
      data: {
        ...(tuitionDue !== undefined ? { tuitionDue: Number(tuitionDue) } : {}),
        ...(transportDue !== undefined ? { transportDue: Number(transportDue) } : {}),
        ...(finesDue !== undefined ? { finesDue: Number(finesDue) } : {}),
        ...(scholarshipDiscount !== undefined ? { scholarshipDiscount: Number(scholarshipDiscount) } : {})
      }
    });
    return res.json({ success: true, invoice: inv });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to adjust invoice.' });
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
    const [students, apps, attRecords, bookIssues, transportAllocs, hostelAllocs] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { branchId },
        include: {
          user: { select: { id: true, fullName: true, email: true, mobile: true, isActive: true } },
          parentLinks: { include: { parent: { include: { user: { select: { fullName: true, email: true, mobile: true } } } } } },
          feeInvoices: { select: { id: true, invoiceNo: true, totalPaid: true, tuitionDue: true, transportDue: true, finesDue: true, status: true } }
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
      prisma.hostelBedAllocation.findMany({ where: { branchId, status: 'ACTIVE' }, include: { room: { include: { block: true } } } })
    ]);

    const appByStudentId = Object.fromEntries(apps.filter((a) => a.convertedStudentId).map((a) => [a.convertedStudentId, a]));
    const enriched = students.map((st) => {
      const att = attRecords.filter((a) => a.studentId === st.id);
      const present = att.filter((a) => a.status === 'PRESENT').length;
      const attendancePct = att.length > 0 ? Math.round((present / att.length) * 100) : 96;
      const pendingDues = (st.feeInvoices || []).reduce((s, inv) => s + (inv.tuitionDue || 0) + (inv.transportDue || 0) + (inv.finesDue || 0), 0);
      const totalPaid = (st.feeInvoices || []).reduce((s, inv) => s + (inv.totalPaid || 0), 0);
      const activeBooks = bookIssues.filter((b) => b.userId === st.userId).length;
      const tAlloc = transportAllocs.find((t) => t.studentId === st.id);
      const hAlloc = hostelAllocs.find((h) => h.studentId === st.id);
      const app = appByStudentId[st.id] || null;
      return {
        ...st,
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
    const academicYearId = await getCurrentAcademicYearId(branchId);
    const {
      firstName,
      middleName,
      lastName,
      dob,
      gender,
      bloodGroup,
      aadhaarNumber,
      classOrCourse,
      section,
      board,
      parentName,
      parentMobile,
      parentEmail,
      address,
      transportOpted,
      hostelOpted
    } = req.body || {};

    if (!firstName || !lastName || !classOrCourse || !parentName || !parentMobile) {
      return res.status(400).json({
        success: false,
        message: 'First Name, Last Name, Class/Course, Parent Name, and Parent Mobile are required.'
      });
    }

    const fullName = [firstName.trim(), (middleName || '').trim(), lastName.trim()].filter(Boolean).join(' ');
    const rand = Math.floor(1000 + Math.random() * 9000);
    const slug = `${firstName.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}.${rand}`;
    const studentEmail = `${slug}@student.skanda.edu.in`;
    const pEmail = parentEmail && parentEmail.trim() ? parentEmail.trim().toLowerCase() : `parent.${slug}@skanda.edu.in`;
    const passwordHash = await bcrypt.hash('Password@123', 10);
    const rollNumber = `${String(classOrCourse).replace(/\s+/g, '').slice(0, 4).toUpperCase()}-${rand}`;

    const result = await prisma.$transaction(async (tx) => {
      const studentUser = await tx.user.create({
        data: {
          branchId,
          fullName,
          email: studentEmail,
          mobile: String(parentMobile).trim(),
          passwordHash,
          role: 'STUDENT',
          mustChangePassword: true
        }
      });

      const studentProfile = await tx.studentProfile.create({
        data: {
          userId: studentUser.id,
          branchId,
          academicYearId,
          admissionNo: `ADM-${rand}-${Date.now().toString().slice(-3)}`,
          rollNumber,
          classOrCourse: String(classOrCourse).trim(),
          section: section || 'A',
          institutionType: String(classOrCourse).includes('B.') || String(classOrCourse).includes('BCA') || String(classOrCourse).includes('BBA') ? 'COLLEGE' : 'SCHOOL',
          boardOrDept: board || 'CBSE',
          transportOpted: !!transportOpted,
          hostelOpted: !!hostelOpted
        }
      });

      let parentUser = await tx.user.findUnique({ where: { email: pEmail } });
      if (!parentUser) {
        parentUser = await tx.user.create({
          data: {
            branchId,
            fullName: parentName.trim(),
            email: pEmail,
            mobile: String(parentMobile).trim(),
            passwordHash,
            role: 'PARENT',
            mustChangePassword: true
          }
        });
      }

      let parentProfile = await tx.parentProfile.findUnique({ where: { userId: parentUser.id } });
      if (!parentProfile) {
        parentProfile = await tx.parentProfile.create({
          data: { userId: parentUser.id, branchId, mobile: String(parentMobile).trim() }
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
          invoiceNo: `INV-${rand}-${Date.now().toString().slice(-4)}`,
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
      provisioned: { studentEmail, parentEmail: pEmail, password: 'Password@123', rollNumber }
    });
  } catch (error) {
    console.error('Direct enroll error:', error);
    return res.status(500).json({ success: false, message: 'Failed to enroll student.' });
  }
});

/**
 * GET /api/branch-admin/timetable/available-teachers?day=Monday&periodNo=1
 */
router.get('/timetable/available-teachers', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { day, periodNo } = req.query;
    const teachers = await prisma.user.findMany({
      where: { branchId, role: 'TEACHER', isActive: true },
      select: { id: true, fullName: true, email: true, department: true }
    });
    const busySlots = day && periodNo
      ? await prisma.timetableSlot.findMany({
          where: { branchId, dayOfWeek: String(day), periodNo: Number(periodNo) || 1 },
          select: { teacherUserId: true, classOrCourse: true, section: true }
        })
      : [];
    const busyMap = Object.fromEntries(busySlots.map((s) => [s.teacherUserId, `${s.classOrCourse}-${s.section}`]));
    const list = teachers
      .map((t) => ({
        ...t,
        isAvailable: !busyMap[t.id],
        conflictClass: busyMap[t.id] || null
      }))
      .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
    return res.json({ success: true, teachers: list });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load available teachers.' });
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

module.exports = router;
