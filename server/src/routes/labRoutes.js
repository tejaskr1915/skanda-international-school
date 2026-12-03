const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { portalAuthMiddleware, requireRole, resolveBranchId, getCurrentAcademicYearId } = require('../middleware/rbac');

router.use(portalAuthMiddleware);

const LAB_ROLES = ['SUPER_ADMIN', 'ADMIN', 'LAB_ASSISTANT', 'TEACHER'];

async function syncLabFineToInvoice(branchId, studentId, fineDelta) {
  if (!fineDelta || fineDelta <= 0) return null;
  let inv = await prisma.feeInvoice.findFirst({ where: { branchId, studentId }, orderBy: { createdAt: 'desc' } });
  if (!inv) {
    const academicYearId = await getCurrentAcademicYearId(branchId);
    return prisma.feeInvoice.create({
      data: { branchId, academicYearId, studentId, invoiceNo: `INV-LAB-${Date.now().toString().slice(-6)}`, finesDue: fineDelta, tuitionDue: 0, transportDue: 0, status: 'PENDING' }
    });
  }
  return prisma.feeInvoice.update({
    where: { id: inv.id },
    data: { finesDue: inv.finesDue + fineDelta, status: inv.status === 'PAID' ? 'PARTIAL' : inv.status }
  });
}

router.get('/', async (req, res) => {
  try {
    const branchId = req.portalUser.branchId || (await resolveBranchId(req));
    let labs = await prisma.lab.findMany({
      where: { branchId },
      include: {
        batches: true,
        experiments: true,
        equipment: true
      },
      orderBy: { name: 'asc' }
    });

    if (labs.length === 0 && branchId) {
      const defaults = [
        {
          name: 'Physics & Optics Lab',
          labType: 'PHYSICS',
          roomNo: 'Block A - 201',
          capacity: 30,
          batch: { batchName: 'Batch A1', classOrCourse: 'Grade 10', scheduleSlot: 'Tue 11:00 - 12:30' },
          exp: { title: "Ohm's Law & Circuit Resistance", aim: 'Verify V = I * R using ammeter, voltmeter, and rheostat. Safety: Keep power < 6V.', maxMarks: 25 },
          eq: { name: 'Digital Multimeter Kit', category: 'APPARATUS', quantity: 15, minStockLevel: 5 }
        },
        {
          name: 'Chemistry Analytical Lab',
          labType: 'CHEMISTRY',
          roomNo: 'Block A - 204',
          capacity: 28,
          batch: { batchName: 'Batch B1', classOrCourse: 'Grade 10', scheduleSlot: 'Wed 02:00 - 03:30' },
          exp: { title: 'Acid-Base Volumetric Titration', aim: 'Determine molarity of NaOH using standard oxalic acid. Safety: Wear lab coat & goggles.', maxMarks: 25 },
          eq: { name: 'Borosilicate Burette & Pipette Set', category: 'APPARATUS', quantity: 20, minStockLevel: 6 }
        },
        {
          name: 'Computer Science & AI Lab',
          labType: 'COMPUTER_SCIENCE',
          roomNo: 'Tech Wing - 102',
          capacity: 40,
          batch: { batchName: 'CS-1', classOrCourse: 'Grade 10', scheduleSlot: 'Thu 09:45 - 11:15' },
          exp: { title: 'Python Data Structures & SQL Queries', aim: 'Implement binary search and relational JOIN queries. Safety: Save work before shutdown.', maxMarks: 25 },
          eq: { name: 'Linux/Windows Workstation Node', category: 'APPARATUS', quantity: 40, minStockLevel: 10 }
        },
        {
          name: 'Biology & Life Sciences Lab',
          labType: 'BIOLOGY',
          roomNo: 'Block B - 105',
          capacity: 30,
          batch: { batchName: 'Bio-1', classOrCourse: 'Grade 10', scheduleSlot: 'Fri 11:00 - 12:30' },
          exp: { title: 'Compound Microscope Mitosis Slide Study', aim: 'Observe stages of mitosis in onion root tip. Safety: Handle glass slides carefully.', maxMarks: 25 },
          eq: { name: 'Binocular Compound Microscope', category: 'APPARATUS', quantity: 18, minStockLevel: 4 }
        }
      ];
      for (const d of defaults) {
        const createdLab = await prisma.lab.create({
          data: { branchId, name: d.name, labType: d.labType, roomNo: d.roomNo, capacity: d.capacity }
        });
        await prisma.labBatch.create({ data: { branchId, labId: createdLab.id, ...d.batch } });
        await prisma.labExperiment.create({ data: { branchId, labId: createdLab.id, ...d.exp } });
        await prisma.labEquipmentItem.create({
          data: {
            branchId,
            labId: createdLab.id,
            name: d.eq.name,
            qrTag: `LAB-${d.labType.slice(0, 3)}-${Date.now().toString().slice(-4)}`,
            category: d.eq.category,
            quantity: d.eq.quantity,
            minStockLevel: d.eq.minStockLevel,
            calibrationStatus: 'OK'
          }
        });
      }
      labs = await prisma.lab.findMany({
        where: { branchId },
        include: { batches: true, experiments: true, equipment: true },
        orderBy: { name: 'asc' }
      });
    }

    const now = Date.now();
    const enriched = labs.map((lab) => ({
      ...lab,
      equipment: lab.equipment.map((eq) => ({
        ...eq,
        lowStockAlert: eq.quantity <= eq.minStockLevel,
        expiryAlert: eq.expiryDate ? new Date(eq.expiryDate).getTime() - now <= 30 * 86400000 : false
      }))
    }));
    res.json({ success: true, labs: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { name, labType, roomNo, capacity } = req.body;
    if (!name || !labType || !roomNo) return res.status(400).json({ success: false, message: 'name, labType, and roomNo are required.' });
    const lab = await prisma.lab.create({
      data: { branchId, name: name.trim(), labType: labType.trim().toUpperCase(), roomNo: roomNo.trim(), capacity: Number(capacity) || 30 }
    });
    res.status(201).json({ success: true, lab });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:labId/equipment', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { name, category, quantity, minStockLevel, expiryDate, calibrationStatus } = req.body;
    if (!name || !category) return res.status(400).json({ success: false, message: 'name and category are required.' });
    const qrTag = req.body.qrTag || `LAB-EQ-${Date.now().toString().slice(-6)}`;
    const item = await prisma.labEquipmentItem.create({
      data: {
        branchId,
        labId: req.params.labId,
        name: name.trim(),
        qrTag,
        category: category.trim().toUpperCase(),
        quantity: Number(quantity) || 1,
        minStockLevel: Number(minStockLevel) || 5,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        calibrationStatus: calibrationStatus || 'OK'
      }
    });
    res.status(201).json({ success: true, item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/equipment/:id', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const item = await prisma.labEquipmentItem.update({
      where: { id: req.params.id },
      data: {
        calibrationStatus: req.body.calibrationStatus,
        maintenanceNotes: req.body.maintenanceNotes,
        quantity: req.body.quantity !== undefined ? Number(req.body.quantity) : undefined
      }
    });
    res.json({ success: true, item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/equipment/:id/issue', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { emailOrAdmission, studentId, quantity } = req.body;
    const item = await prisma.labEquipmentItem.findFirst({ where: { id: req.params.id, branchId } });
    if (!item || item.quantity < (Number(quantity) || 1)) {
      return res.status(400).json({ success: false, message: 'Insufficient lab equipment stock.' });
    }
    const student = studentId
      ? await prisma.studentProfile.findFirst({ where: { id: studentId, branchId } })
      : await prisma.studentProfile.findFirst({
          where: { branchId, OR: [{ admissionNo: String(emailOrAdmission).trim() }, { user: { email: String(emailOrAdmission).trim() } }] }
        });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' });

    const qty = Number(quantity) || 1;
    const [issue] = await prisma.$transaction([
      prisma.labEquipmentIssue.create({ data: { branchId, itemId: item.id, studentId: student.id, quantity: qty } }),
      prisma.labEquipmentItem.update({ where: { id: item.id }, data: { quantity: { decrement: qty } } })
    ]);
    res.status(201).json({ success: true, issue });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/equipment-issues/:issueId/return', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const issue = await prisma.labEquipmentIssue.findFirst({ where: { id: req.params.issueId, branchId } });
    if (!issue || issue.status !== 'ISSUED') return res.status(404).json({ success: false, message: 'Active issue not found.' });

    const damaged = Boolean(req.body.damaged);
    const damageFine = damaged ? Number(req.body.damageFine) || 500 : 0;

    const updated = await prisma.labEquipmentIssue.update({
      where: { id: issue.id },
      data: { status: damaged ? 'DAMAGED' : 'RETURNED', damageFine, returnedAt: new Date() }
    });
    if (!damaged) {
      await prisma.labEquipmentItem.update({ where: { id: issue.itemId }, data: { quantity: { increment: issue.quantity } } });
    }
    let syncedInvoice = null;
    if (damageFine > 0) {
      syncedInvoice = await syncLabFineToInvoice(branchId, issue.studentId, damageFine);
    }
    res.json({ success: true, issue: updated, damageFine, syncedInvoice });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/journals', async (req, res) => {
  try {
    const branchId = req.portalUser.branchId || (await resolveBranchId(req));
    let where = { branchId };
    if (req.portalUser.role === 'STUDENT') {
      const sp = await prisma.studentProfile.findUnique({ where: { userId: req.portalUser.id } });
      where = { studentId: sp?.id };
    }
    const journals = await prisma.labJournal.findMany({
      where,
      include: { experiment: { include: { lab: true } } },
      orderBy: { id: 'desc' }
    });
    res.json({ success: true, journals });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/journals', async (req, res) => {
  try {
    const { experimentId, submissionNotes, studentId: reqStudentId } = req.body;
    if (!experimentId || !submissionNotes) return res.status(400).json({ success: false, message: 'experimentId and submissionNotes required.' });
    let studentId = reqStudentId;
    if (req.portalUser.role === 'STUDENT') {
      const sp = await prisma.studentProfile.findUnique({ where: { userId: req.portalUser.id } });
      studentId = sp?.id;
    }
    const exp = await prisma.labExperiment.findUnique({ where: { id: experimentId } });
    if (!exp || !studentId) return res.status(404).json({ success: false, message: 'Experiment or student not found.' });

    const journal = await prisma.labJournal.create({
      data: { branchId: exp.branchId, experimentId, studentId, submissionNotes: submissionNotes.trim() }
    });
    res.status(201).json({ success: true, journal });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/journals/:id/grade', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const { observationMarks = 0, recordMarks = 0, vivaMarks = 0 } = req.body;
    const totalMarks = Number(observationMarks) + Number(recordMarks) + Number(vivaMarks);
    const journal = await prisma.labJournal.update({
      where: { id: req.params.id },
      data: {
        observationMarks: Number(observationMarks),
        recordMarks: Number(recordMarks),
        vivaMarks: Number(vivaMarks),
        totalMarks,
        signedOffById: req.portalUser.id,
        signedOffAt: new Date(),
        status: 'GRADED_SIGNED'
      },
      include: { experiment: { include: { lab: true } } }
    });

    // Flow into internal practical marks if an Exam exists in the branch
    const exam = await prisma.exam.findFirst({ where: { branchId: journal.branchId }, orderBy: { createdAt: 'desc' } });
    if (exam) {
      await prisma.examMark.create({
        data: {
          examId: exam.id,
          branchId: journal.branchId,
          studentId: journal.studentId,
          subject: `${journal.experiment?.lab?.labType || 'Lab'} Practical`,
          marksObtained: totalMarks,
          maxMarks: journal.experiment?.maxMarks || 25,
          grade: totalMarks >= 20 ? 'A1' : 'B1'
        }
      });
    }

    res.json({ success: true, journal });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/equipment/:id/report-damage', async (req, res) => {
  try {
    const { notes = 'Reported damaged/missing' } = req.body || {};
    const item = await prisma.labEquipmentItem.update({
      where: { id: req.params.id },
      data: { calibrationStatus: 'MAINTENANCE', maintenanceNotes: String(notes).slice(0, 290) }
    });
    res.json({ success: true, item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/bookings', async (req, res) => {
  try {
    const branchId = req.portalUser.branchId || (await resolveBranchId(req));
    const isStaff = LAB_ROLES.includes(req.portalUser.role);
    const rows = await prisma.notification.findMany({
      where: isStaff
        ? { branchId, category: 'LAB_SLOT_BOOKING' }
        : { userId: req.portalUser.id, category: 'LAB_SLOT_BOOKING' },
      orderBy: { createdAt: 'desc' },
      take: 40
    });
    res.json({ success: true, bookings: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/:labId/experiments', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { title, aim, maxMarks = 25 } = req.body || {};
    if (!title || !aim) {
      return res.status(400).json({ success: false, message: 'title and aim are required.' });
    }
    const exp = await prisma.labExperiment.create({
      data: { branchId, labId: req.params.labId, title: String(title).trim(), aim: String(aim).trim(), maxMarks: Number(maxMarks) || 25 }
    });
    res.status(201).json({ success: true, experiment: exp });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/bookings/:id/decision', requireRole(...LAB_ROLES), async (req, res) => {
  try {
    const { decision = 'APPROVED' } = req.body || {};
    const existing = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Booking not found.' });
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        message: `${existing.message.replace(/\s•\s(APPROVED|DECLINED)$/, '')} • ${decision}`
      }
    });
    res.json({ success: true, booking: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/bookings', async (req, res) => {
  try {
    const branchId = req.portalUser.branchId || (await resolveBranchId(req));
    const { labName, date, slotTime, purpose = 'Practice Session' } = req.body || {};
    if (!labName || !date || !slotTime) {
      return res.status(400).json({ success: false, message: 'labName, date, and slotTime are required.' });
    }
    const booking = await prisma.notification.create({
      data: {
        branchId,
        userId: req.portalUser.id,
        title: `Lab Slot Booked: ${labName}`,
        message: `${date} • ${slotTime} • ${purpose}`,
        category: 'LAB_SLOT_BOOKING',
        targetTab: 'Labs'
      }
    });
    res.status(201).json({ success: true, booking });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
