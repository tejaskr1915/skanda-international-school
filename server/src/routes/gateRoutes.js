const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const prisma = require('../db');
const { sendOtpViaWhatsApp } = require('../services/whatsappService');
const { portalAuthMiddleware, enforceBranchScope, resolveBranchId } = require('../middleware/rbac');

const QR_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';
const ALLOWED_GATE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'SECURITY_GUARD', 'ADMISSION_OFFICER', 'HOSTEL_WARDEN'];

const gateOtpStore = (global.__skandaGateOtpStore = global.__skandaGateOtpStore || new Map());

function normalizePhone10(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

function signQrPayload(passId) {
  const sig = crypto.createHmac('sha256', QR_SECRET).update(passId).digest('hex').slice(0, 12).toUpperCase();
  return `SKD-GP:${passId}:${sig}`;
}

function requireGateAccess(req, res, next) {
  const user = req.portalUser;
  if (!user) return res.status(401).json({ success: false, message: 'Unauthorized.' });
  if (ALLOWED_GATE_ROLES.includes(user.role)) return next();
  const gatePerms = user.permissions?.gate;
  if (Array.isArray(gatePerms) && gatePerms.length > 0) return next();
  return res.status(403).json({ success: false, message: 'Access denied: Gate & Visitors permission required.' });
}

async function logGateAudit(branchId, req, action) {
  try {
    if (prisma.auditLog) {
      await prisma.auditLog.create({
        data: {
          branchId,
          actorId: req.portalUser?.id || 'ADMIN',
          actorName: req.portalUser?.fullName || 'Gate Staff',
          actorRole: req.portalUser?.role || 'ADMIN',
          module: 'GATE',
          action,
          status: 'SUCCESS'
        }
      });
    }
  } catch (_) {}
}

router.use(portalAuthMiddleware);
router.use(requireGateAccess);
router.use(enforceBranchScope);

router.use((req, res, next) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
});

// GET /api/admin/gate/visitors
router.get('/visitors', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch required.' });

    const { status, date, search } = req.query || {};
    const where = { branchId };
    if (status && status !== 'ALL') {
      where.status = String(status).toUpperCase();
    }
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      const start = new Date(`${date}T00:00:00.000Z`);
      const end = new Date(`${date}T23:59:59.999Z`);
      where.createdAt = { gte: start, lte: end };
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { visitorName: { contains: q } },
        { visitorPhone: { contains: q } },
        { personToMeet: { contains: q } },
        { vehicleNumber: { contains: q } },
        { purpose: { contains: q } }
      ];
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

    const [visitors, insideCount, todayTotal, checkedOutToday, pendingPickups] = await Promise.all([
      prisma.hostelVisitorLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 150 }),
      prisma.hostelVisitorLog.count({ where: { branchId, status: 'CHECKED_IN' } }),
      prisma.hostelVisitorLog.count({ where: { branchId, createdAt: { gte: todayStart, lte: todayEnd } } }),
      prisma.hostelVisitorLog.count({ where: { branchId, status: 'CHECKED_OUT', checkedOutAt: { gte: todayStart, lte: todayEnd } } }),
      prisma.gatePass.count({ where: { branchId, status: { in: ['PENDING_PARENT', 'PENDING_WARDEN'] } } })
    ]);

    return res.json({
      success: true,
      visitors,
      summary: { insideCount, todayTotal, checkedOutToday, pendingPickups }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to load visitor logs.' });
  }
});

// POST /api/admin/gate/visitors
router.post('/visitors', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch required.' });

    const {
      visitorName,
      phone,
      visitorPhone,
      purpose,
      personToMeet,
      idProofType,
      idProofNumber,
      vehicleNumber,
      otpVerified,
      notes
    } = req.body || {};

    const cleanName = String(visitorName || '').trim();
    const cleanPhone = normalizePhone10(phone || visitorPhone);
    const cleanPurpose = String(purpose || '').trim();
    const cleanMeet = String(personToMeet || '').trim();

    if (!cleanName) return res.status(400).json({ success: false, message: 'Visitor Name is required.' });
    if (!/^\d{10}$/.test(cleanPhone)) return res.status(400).json({ success: false, message: 'Valid 10-digit Phone Number is required.' });
    if (!cleanPurpose) return res.status(400).json({ success: false, message: 'Purpose of visit is required.' });
    if (!cleanMeet) return res.status(400).json({ success: false, message: 'Person / Student to Meet is required.' });

    const visitor = await prisma.hostelVisitorLog.create({
      data: {
        branchId,
        visitorName: cleanName,
        visitorPhone: cleanPhone,
        purpose: cleanPurpose,
        personToMeet: cleanMeet,
        idProofType: idProofType ? String(idProofType).trim() : null,
        idProofNumber: idProofNumber ? String(idProofNumber).trim() : null,
        vehicleNumber: vehicleNumber ? String(vehicleNumber).trim().toUpperCase() : null,
        notes: notes ? String(notes).trim() : null,
        otpCode: 'WALKIN',
        otpVerified: Boolean(otpVerified),
        status: 'CHECKED_IN',
        checkedInAt: new Date()
      }
    });

    await logGateAudit(branchId, req, `Checked in visitor ${cleanName} (${cleanPhone}) to meet ${cleanMeet}`);
    return res.status(201).json({ success: true, visitor });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to register visitor.' });
  }
});

// POST /api/admin/gate/visitors/send-otp
router.post('/visitors/send-otp', async (req, res) => {
  try {
    const phone10 = normalizePhone10(req.body?.phone || req.body?.visitorPhone);
    if (!/^\d{10}$/.test(phone10)) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit Phone Number is required.' });
    }
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    gateOtpStore.set(phone10, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });
    await sendOtpViaWhatsApp({ mobileNumber: phone10, otp, purpose: 'Campus Gate Visitor Verification' });
    return res.json({ success: true, otpSent: true, phone: phone10, otp });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to send visitor OTP.' });
  }
});

// POST /api/admin/gate/visitors/verify-otp
router.post('/visitors/verify-otp', async (req, res) => {
  try {
    const phone10 = normalizePhone10(req.body?.phone || req.body?.visitorPhone);
    const submittedOtp = String(req.body?.otp || req.body?.otpCode || '').replace(/\D/g, '').trim();
    const record = gateOtpStore.get(phone10);
    if (!record || record.expiresAt < Date.now() || String(record.otp).trim() !== submittedOtp) {
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP entered.' });
    }
    gateOtpStore.delete(phone10);
    return res.json({ success: true, verified: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'OTP verification failed.' });
  }
});

// PUT /api/admin/gate/visitors/:id
router.put('/visitors/:id', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.hostelVisitorLog.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Visitor record not found in this branch.' });

    const {
      visitorName,
      phone,
      visitorPhone,
      purpose,
      personToMeet,
      idProofType,
      idProofNumber,
      vehicleNumber,
      status,
      notes
    } = req.body || {};

    const cleanName = String(visitorName ?? existing.visitorName).trim();
    const cleanPhone = normalizePhone10(phone || visitorPhone || existing.visitorPhone);
    const cleanPurpose = String(purpose ?? existing.purpose).trim();

    if (!cleanName || !/^\d{10}$/.test(cleanPhone) || !cleanPurpose) {
      return res.status(400).json({ success: false, message: 'Visitor Name, 10-digit Phone, and Purpose are required.' });
    }

    const nextStatus = ['CHECKED_IN', 'CHECKED_OUT'].includes(String(status || '').toUpperCase())
      ? String(status).toUpperCase()
      : existing.status;

    const visitor = await prisma.hostelVisitorLog.update({
      where: { id: existing.id },
      data: {
        visitorName: cleanName,
        visitorPhone: cleanPhone,
        purpose: cleanPurpose,
        personToMeet: personToMeet !== undefined ? (String(personToMeet).trim() || null) : existing.personToMeet,
        idProofType: idProofType !== undefined ? (String(idProofType).trim() || null) : existing.idProofType,
        idProofNumber: idProofNumber !== undefined ? (String(idProofNumber).trim() || null) : existing.idProofNumber,
        vehicleNumber: vehicleNumber !== undefined ? (String(vehicleNumber).trim().toUpperCase() || null) : existing.vehicleNumber,
        notes: notes !== undefined ? (String(notes).trim() || null) : existing.notes,
        status: nextStatus,
        ...(nextStatus === 'CHECKED_OUT' && !existing.checkedOutAt
          ? { checkedOutAt: new Date(), checkedOutBy: req.portalUser.id }
          : {})
      }
    });

    await logGateAudit(branchId, req, `Updated visitor ${visitor.visitorName} (${visitor.status})`);
    return res.json({ success: true, visitor });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to update visitor.' });
  }
});

// PATCH /api/admin/gate/visitors/:id/checkout
router.patch('/visitors/:id/checkout', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.hostelVisitorLog.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Visitor record not found in this branch.' });

    const visitor = await prisma.hostelVisitorLog.update({
      where: { id: existing.id },
      data: {
        status: 'CHECKED_OUT',
        checkedOutAt: new Date(),
        checkedOutBy: req.portalUser.id
      }
    });

    await logGateAudit(branchId, req, `Checked out visitor ${visitor.visitorName}`);
    return res.json({ success: true, visitor });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to check out visitor.' });
  }
});

// GET /api/admin/gate/pickups
router.get('/pickups', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch required.' });

    const [pickups, students] = await Promise.all([
      prisma.gatePass.findMany({
        where: { branchId },
        include: {
          student: {
            include: { user: { select: { fullName: true, mobile: true } } }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.studentProfile.findMany({
        where: { branchId },
        include: { user: { select: { fullName: true, mobile: true } } },
        orderBy: { admissionNo: 'asc' },
        take: 200
      })
    ]);

    return res.json({ success: true, pickups, students });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to load early pickups.' });
  }
});

// POST /api/admin/gate/pickups
router.post('/pickups', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch required.' });

    const { studentId, pickupPersonName, pickupPersonPhone, relation, reason, sendWhatsappConsent } = req.body || {};
    const cleanPerson = String(pickupPersonName || '').trim();
    const cleanPhone = normalizePhone10(pickupPersonPhone);
    const cleanRelation = String(relation || '').trim();
    const cleanReason = String(reason || '').trim();

    if (!studentId) return res.status(400).json({ success: false, message: 'Student selection is required.' });
    if (!cleanPerson) return res.status(400).json({ success: false, message: 'Pickup Person Name is required.' });
    if (!/^\d{10}$/.test(cleanPhone)) return res.status(400).json({ success: false, message: 'Valid 10-digit Pickup Person Phone is required.' });
    if (!cleanRelation) return res.status(400).json({ success: false, message: 'Relation is required.' });
    if (!cleanReason) return res.status(400).json({ success: false, message: 'Reason for early pickup is required.' });

    const student = await prisma.studentProfile.findFirst({
      where: { id: studentId, branchId },
      include: { user: { select: { fullName: true, mobile: true } } }
    });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found in this branch.' });

    const passId = crypto.randomUUID();
    const pickup = await prisma.gatePass.create({
      data: {
        id: passId,
        branchId,
        studentId: student.id,
        passType: 'EARLY_PICKUP',
        reason: cleanReason,
        pickupPersonName: cleanPerson,
        pickupPersonPhone: cleanPhone,
        relation: cleanRelation,
        qrPayload: signQrPayload(passId),
        expiresAt: new Date(Date.now() + 8 * 3600000),
        status: 'PENDING_PARENT'
      },
      include: {
        student: { include: { user: { select: { fullName: true, mobile: true } } } }
      }
    });

    if (sendWhatsappConsent) {
      await sendOtpViaWhatsApp({
        mobileNumber: student.user?.mobile || cleanPhone,
        otp: pickup.qrPayload.slice(-6),
        purpose: `Early Pickup Approval (${student.user?.fullName || student.admissionNo})`
      }).catch(() => {});
    }

    await logGateAudit(branchId, req, `Created Early Pickup Pass for ${student.user?.fullName || student.admissionNo} (${cleanPerson})`);
    return res.status(201).json({ success: true, pickup });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to create early pickup pass.' });
  }
});

// PATCH /api/admin/gate/pickups/:id/status
router.patch('/pickups/:id/status', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const existing = await prisma.gatePass.findFirst({ where: { id: req.params.id, branchId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Gate pass not found in this branch.' });

    const { status, rejectionReason } = req.body || {};
    const target = String(status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'EXITED'].includes(target)) {
      return res.status(400).json({ success: false, message: 'Status must be APPROVED, REJECTED, or EXITED.' });
    }

    if (target === 'EXITED' && existing.status !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot mark EXITED before parent/admin approval.'
      });
    }

    const updateData = { status: target };
    if (target === 'APPROVED') {
      updateData.parentApprovedAt = existing.parentApprovedAt || new Date();
      updateData.wardenApprovedAt = new Date();
      updateData.approvedBy = req.portalUser.id;
      updateData.qrPayload = existing.qrPayload || signQrPayload(existing.id);
    } else if (target === 'REJECTED') {
      updateData.rejectedAt = new Date();
      updateData.rejectionReason = rejectionReason ? String(rejectionReason).trim() : null;
    } else if (target === 'EXITED') {
      updateData.exitScannedAt = new Date();
      updateData.exitedBy = req.portalUser.id;
    }

    const pickup = await prisma.gatePass.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        student: { include: { user: { select: { fullName: true, mobile: true } } } }
      }
    });

    await logGateAudit(branchId, req, `GatePass ${existing.id} transitioned to ${target}`);
    return res.json({ success: true, pickup });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to update gate pass status.' });
  }
});

module.exports = router;
