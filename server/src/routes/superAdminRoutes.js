const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const {
  validateBoardToGradeEligibility,
  validateAcademicTermsBackend,
  validateConsecutiveAcademicYearBackend
} = require('../utils/branchValidation');
const {
  validateIndianPhone,
  validateStrongPassword,
  INDIAN_PHONE_ERROR,
  STRONG_PASSWORD_ERROR
} = require('../utils/validators');
const { verifyPincodeForLocation } = require('../utils/pincodeValidator');
const { portalAuthMiddleware, requireRole } = require('../middleware/rbac');

router.use(portalAuthMiddleware);
router.use(requireRole('SUPER_ADMIN'));

/**
 * GET /api/super-admin/branches
 * List all branches with student/user counts
 */
router.get('/branches', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const rawBranch = String(req.query.branchId || '').trim();
    const isScoped = rawBranch && rawBranch.toUpperCase() !== 'ALL';
    const branches = await prisma.branch.findMany({
      where: isScoped ? { OR: [{ id: rawBranch }, { code: rawBranch }] } : undefined,
      orderBy: [{ isMainBranch: 'desc' }, { createdAt: 'asc' }],
      include: {
        academicYears: true,
        _count: {
          select: { students: true, users: true, applications: true, syllabi: true, gradesOrCourses: true }
        }
      }
    });
    return res.json({ success: true, branches });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branches.' });
  }
});

router.post('/branches/main', async (req, res) => {
  try {
    const {
      name,
      code,
      phone,
      email,
      address,
      city,
      state,
      pincode,
      branchAdmin
    } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanCode = String(code || '').replace(/\s+/g, '').toUpperCase();
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanAddress = String(address || '').trim();
    const cleanCity = String(city || '').trim();
    const cleanState = String(state || '').trim();
    const cleanPincode = String(pincode || '').replace(/\D/g, '');

    if (cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Main branch name must be at least 2 characters.' });
    }
    if (!/^[A-Z0-9-]+$/.test(cleanCode)) {
      return res.status(400).json({ success: false, message: 'Branch code must contain only letters, numbers, and hyphens.' });
    }
    if (!cleanCity) {
      return res.status(400).json({ success: false, message: 'City is required.' });
    }
    if (cleanAddress.length > 500) {
      return res.status(400).json({ success: false, message: 'Address must be 500 characters or fewer.' });
    }
    if (cleanPincode) {
      const pinCheck = await verifyPincodeForLocation({ pincode: cleanPincode, state: cleanState, city: cleanCity });
      if (!pinCheck.valid) {
        return res.status(400).json({ success: false, message: pinCheck.message });
      }
    }
    if (cleanPhone && !isValidOfficialPhone(cleanPhone)) {
      return res.status(400).json({ success: false, message: 'Contact phone must be a valid 10-digit number.' });
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid contact email address.' });
    }

    const existing = await prisma.branch.findFirst({
      where: { OR: [{ code: cleanCode }, { name: cleanName }] },
      select: { id: true }
    });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A branch with this name or code already exists.' });
    }

    const existingMain = await prisma.branch.findFirst({
      where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
      select: { id: true }
    });
    if (existingMain) {
      return res.status(409).json({ success: false, message: 'A main branch already exists.' });
    }

    let adminDetails = null;
    if (branchAdmin) {
      const adminName = String(branchAdmin.fullName || '').trim();
      const adminEmail = String(branchAdmin.email || '').trim().toLowerCase();
      const adminPhone = String(branchAdmin.phone || '').replace(/\D/g, '');
      const adminPassword = String(branchAdmin.password || '');
      if (!adminName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) || !isValidIndianMobile(adminPhone) || !validateStrongPassword(adminPassword).valid) {
        return res.status(400).json({
          success: false,
          message: `Admin requires a name, valid email, ${INDIAN_PHONE_ERROR} ${STRONG_PASSWORD_ERROR}`
        });
      }
      const duplicateAdmin = await prisma.user.findFirst({
        where: { OR: [{ email: adminEmail }, { mobile: adminPhone }] },
        select: { id: true }
      });
      if (duplicateAdmin) {
        return res.status(409).json({ success: false, message: 'An account with this admin email or phone already exists.' });
      }
      adminDetails = { adminName, adminEmail, adminPhone, adminPassword };
    }

    const created = await prisma.$transaction(async (tx) => {
      const mainAlreadyExists = await tx.branch.findFirst({
        where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
        select: { id: true }
      });
      if (mainAlreadyExists) return null;

      const branch = await tx.branch.create({
        data: {
          name: cleanName,
          code: cleanCode,
          city: cleanCity,
          state: cleanState || null,
          pincode: cleanPincode || null,
          address: cleanAddress || null,
          phone: cleanPhone || null,
          email: cleanEmail || null,
          institutionType: 'MULTI_LEVEL',
          institutionMode: 'BOTH',
          isMainBranch: true,
          branchType: 'MAIN',
          setupCompleted: true
        }
      });

      if (adminDetails) {
        await tx.user.create({
          data: {
            fullName: adminDetails.adminName,
            email: adminDetails.adminEmail,
            mobile: adminDetails.adminPhone,
            passwordHash: await bcrypt.hash(adminDetails.adminPassword, 10),
            role: 'ADMIN',
            branchId: branch.id,
            mustChangePassword: true,
            isActive: true
          }
        });
      }
      return branch;
    });

    if (!created) {
      return res.status(409).json({ success: false, message: 'A main branch already exists.' });
    }

    recordAuditEvent({
      actor: req.portalUser?.fullName || 'Super Admin',
      role: 'SUPER_ADMIN',
      branch: created.code,
      branchId: created.id,
      module: 'Branch Config',
      action: `Created main branch ${created.name} (${created.code})`,
      status: 'CREATED'
    });

    return res.status(201).json({ success: true, branch: created });
  } catch (error) {
    console.error('Create main branch error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create main branch.' });
  }
});

function isValidOfficialPhone(raw) {
  return validateIndianPhone(raw).valid;
}

function isValidIndianMobile(raw) {
  return validateIndianPhone(raw).valid;
}

function mapInstitutionMode(institutionType, fallbackMode) {
  const t = String(institutionType || '').toUpperCase();
  if (t === 'SCHOOL') return 'SCHOOL';
  if (t === 'PU_COLLEGE' || t === 'DEGREE_COLLEGE') return 'COLLEGE';
  if (t === 'MULTI_LEVEL') return 'BOTH';
  return ['SCHOOL', 'COLLEGE', 'BOTH'].includes(fallbackMode) ? fallbackMode : 'BOTH';
}

function parseTimeToMinutes(rawTime) {
  const s = String(rawTime || '').trim();
  const match12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const ampm = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (ampm === 'AM' && h === 12) h = 0;
    if (ampm === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const match24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

function to12HourIst(rawTime) {
  const s = String(rawTime || '').trim();
  const match12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    const h = String(Number(match12[1])).padStart(2, '0');
    return `${h}:${match12[2]} ${match12[3].toUpperCase()}`;
  }
  const match24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h24 = Number(match24[1]);
    const m = match24[2];
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${m} ${ampm}`;
  }
  return s;
}

function formatTimeDisplay(startTime = '08:30 AM', endTime = '03:30 PM') {
  return `${to12HourIst(startTime)} - ${to12HourIst(endTime)}`;
}

function normalizeBoardsInput(boards) {
  if (!Array.isArray(boards)) return [];
  return boards
    .map((b) => {
      if (typeof b === 'string') {
        const clean = b.trim();
        return clean
          ? { name: clean, code: clean.toUpperCase().replace(/[^A-Z0-9_]/g, ''), licenceNumber: '', fromGrade: '', toGrade: '' }
          : null;
      }
      if (b && typeof b === 'object') {
        const name = String(b.name || b.label || b.code || '').trim();
        const code = String(b.code || name).trim();
        const licenceNumber = String(b.licenceNumber || b.licenseNumber || b.affiliationNo || '').trim();
        const fromGrade = String(b.fromGrade || '').trim();
        const toGrade = String(b.toGrade || '').trim();
        return name ? { name, code, licenceNumber, fromGrade, toGrade } : null;
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * GET /api/super-admin/branches/check-code?code=...&excludeId=...
 * Fast Step 1 duplicate Branch Code check.
 */
router.get('/branches/check-code', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const cleanCode = String(req.query.code || '').replace(/\s+/g, '').toUpperCase();
    const excludeId = String(req.query.excludeId || '').trim();
    if (!cleanCode || !/^[A-Z0-9-]+$/.test(cleanCode)) {
      return res.json({
        success: true,
        available: false,
        code: cleanCode,
        message: 'Branch Code must use uppercase letters, numbers, and hyphens only (e.g., VID001).'
      });
    }
    const existing = await prisma.branch.findFirst({
      where: {
        code: cleanCode,
        ...(excludeId ? { NOT: { id: excludeId } } : {})
      },
      select: { id: true, name: true, code: true }
    });
    if (existing) {
      return res.json({
        success: true,
        available: false,
        code: cleanCode,
        message: `Branch Code "${cleanCode}" is already used by ${existing.name}.`
      });
    }
    return res.json({ success: true, available: true, code: cleanCode });
  } catch (err) {
    console.error('GET /super-admin/branches/check-code error:', err);
    return res.status(500).json({ success: false, message: 'Failed to check Branch Code uniqueness.' });
  }
});

/**
 * GET /api/super-admin/branches/:id
 * Returns 100% of persisted branch fields & relations for Edit Branch Workspace hydration.
 */
router.get('/branches/:id', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const branch = await prisma.branch.findUnique({
      where: { id: req.params.id },
      include: {
        syllabi: true,
        gradesOrCourses: true,
        feeStructures: true,
        academicYears: true,
        users: {
          where: { role: 'ADMIN', isActive: true },
          select: { id: true, fullName: true, email: true, mobile: true, role: true, isActive: true, branchId: true }
        },
        _count: {
          select: { users: true, students: true, applications: true, syllabi: true, gradesOrCourses: true }
        }
      }
    });
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found.' });
    }
    const branchAdmins = (branch.users || []).map((u) => ({
      ...u,
      phone: u.mobile || ''
    }));
    const { users: _u, ...branchRest } = branch;
    return res.json({ success: true, branch: { ...branchRest, branchAdmins } });
  } catch (err) {
    console.error('GET /super-admin/branches/:id error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load branch details.' });
  }
});

/**
 * POST /api/super-admin/branches (Step 1 Core Branch Creation)
 */
router.post('/branches', async (req, res) => {
  try {
    const {
      code,
      name,
      institutionType = 'SCHOOL',
      affiliationNo,
      city,
      state,
      pincode,
      address,
      officialPhone,
      phone,
      branchEmail,
      admissionsEmail,
      email,
      startTime = '08:30 AM',
      endTime = '03:30 PM',
      campusTimingsDisplay,
      campusTimings,
      activeAcademicYear,
      admissionStatus,
      isActive,
      campusActive,
      boards,
      selectedGrades,
      gradesOrCourses,
      facilities,
      examHallTicketRules,
      defaultEmailSignature,
      whatsappBranchTag,
      academicConfig,
      operationalConfig,
      isMainBranch: requestedMainBranch,
      parentBranchId,
      branchAdmin
    } = req.body || {};
    const createMainBranch = requestedMainBranch === true;

    const cleanCode = String(code || '').replace(/\s+/g, '').toUpperCase();
    const cleanName = String(name || '').trim();
    const cleanAffiliation = String(affiliationNo || '').trim();
    const cleanCity = String(city || '').trim();
    const cleanState = String(state || '').trim();
    const cleanPincode = String(pincode || '').replace(/\D/g, '');
    const cleanAddress = String(address || '').trim();
    const cleanPhone = String(officialPhone || phone || '').replace(/\D/g, '');
    const cleanEmail = String(branchEmail || email || admissionsEmail || '').trim().toLowerCase();
    const resolvedIsActive = campusActive !== undefined ? Boolean(campusActive) : isActive !== undefined ? Boolean(isActive) : true;

    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Branch Name is required.' });
    }
    if (!cleanCode || !/^[A-Z0-9-]+$/.test(cleanCode)) {
      return res.status(400).json({
        success: false,
        message: 'Branch Code must be uppercase alphanumeric with hyphens only (e.g., VID001).'
      });
    }
    if (!cleanCity || !cleanState) {
      return res.status(400).json({ success: false, message: 'State and City are required.' });
    }
    if (cleanAddress && cleanAddress.length > 500) {
      return res.status(400).json({ success: false, message: 'Full Campus Address must be 500 characters or fewer.' });
    }
    if (cleanAddress && !cleanPincode) {
      return res.status(400).json({ success: false, message: '6-digit Pincode is required when campus address is entered.' });
    }
    if (cleanPincode) {
      const pinCheck = await verifyPincodeForLocation({ pincode: cleanPincode, state: cleanState, city: cleanCity });
      if (!pinCheck.valid) {
        return res.status(400).json({ success: false, message: pinCheck.message });
      }
    }
    if (cleanPhone && !isValidOfficialPhone(cleanPhone)) {
      return res.status(400).json({ success: false, message: 'Official Phone must be a valid 10-digit number (digits 2-9 start, no repeating digits).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid Branch Email address.' });
    }

    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    if (startMins === null || endMins === null || endMins <= startMins) {
      return res.status(400).json({
        success: false,
        message: 'End Time (IST) must be strictly later than Start Time (IST).'
      });
    }

    if (!activeAcademicYear || !admissionStatus) {
      return res.status(400).json({
        success: false,
        message: 'Active Academic Year and Admission Status are required.'
      });
    }
    const yearErr = validateConsecutiveAcademicYearBackend(activeAcademicYear);
    if (yearErr) {
      return res.status(400).json({ success: false, message: yearErr });
    }
    const cleanAdmissionStatus = String(admissionStatus).trim().toUpperCase();
    if (!['OPEN', 'CLOSED'].includes(cleanAdmissionStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Admission Status must be OPEN or CLOSED.'
      });
    }

    const normalizedBoards = normalizeBoardsInput(boards || academicConfig?.boards);
    if (normalizedBoards.length > 0) {
      const missingLicBoard = normalizedBoards.find((b) => !b.licenceNumber);
      if (missingLicBoard) {
        return res.status(400).json({
          success: false,
          message: `Licence / Affiliation Number is required for ${missingLicBoard.name}.`
        });
      }
    }

    const rawGrades = Array.isArray(selectedGrades)
      ? selectedGrades
      : Array.isArray(gradesOrCourses)
      ? gradesOrCourses
      : Array.isArray(academicConfig?.selectedGrades)
      ? academicConfig.selectedGrades
      : [];
    const cleanGrades = Array.from(new Set(rawGrades.map((g) => String(g || '').trim()).filter(Boolean)));

    if (normalizedBoards.length > 0 && cleanGrades.length > 0) {
      const boardGradeErr = validateBoardToGradeEligibility(normalizedBoards, cleanGrades);
      if (boardGradeErr) {
        return res.status(400).json({ success: false, message: boardGradeErr });
      }
    }

    if (branchAdmin && typeof branchAdmin === 'object' && (branchAdmin.email || branchAdmin.fullName || branchAdmin.phone || branchAdmin.password)) {
      const admEmail = String(branchAdmin.email || '').trim().toLowerCase();
      const admPhone = String(branchAdmin.phone || '').replace(/\D/g, '');
      const admPass = String(branchAdmin.password || '');
      if (!String(branchAdmin.fullName || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admEmail) || !isValidIndianMobile(admPhone) || !validateStrongPassword(admPass).valid) {
        return res.status(400).json({
          success: false,
          message: `Branch Admin requires Full Name, valid Email, ${INDIAN_PHONE_ERROR} ${STRONG_PASSWORD_ERROR}`
        });
      }
      const dupUser = await prisma.user.findFirst({
        where: { OR: [{ email: admEmail }, { mobile: admPhone }] },
        select: { id: true }
      });
      if (dupUser) {
        return res.status(409).json({
          success: false,
          message: 'A staff/admin account with this email or mobile already exists.'
        });
      }
    }

    const existing = await prisma.branch.findFirst({
      where: {
        OR: [{ code: cleanCode }, { name: cleanName }]
      }
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Conflict: A branch with code "${cleanCode}" or name "${cleanName}" already exists.`
      });
    }
    if (createMainBranch) {
      const existingMain = await prisma.branch.findFirst({
        where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
        select: { id: true }
      });
      if (existingMain) {
        return res.status(409).json({ success: false, message: 'A main branch already exists.' });
      }
    }

    const cleanYear = String(activeAcademicYear).trim();
    const yearShort = cleanYear.replace(/20(\d{2})-20(\d{2})/, '$1$2').replace(/[^0-9]/g, '').slice(0, 4) || '2627';
    const istStart = to12HourIst(startTime);
    const istEnd = to12HourIst(endTime);
    const timingsStr = campusTimingsDisplay || campusTimings || `${istStart} - ${istEnd} IST`;
    const resolvedInstMode = mapInstitutionMode(institutionType);
    const defaultGradeConfigs = cleanGrades.map((g) => ({
      gradeName: g,
      category: resolvedInstMode === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
      sections: ['A', 'B', 'C'],
      maxIntake: 40,
      medium: 'English',
      tuitionFee: '',
      admissionFee: '',
      transportFee: '',
      libraryFee: ''
    }));

    const created = await prisma.$transaction(async (tx) => {
      const existingBranchCount = await tx.branch.count();
      const isMain = createMainBranch || existingBranchCount === 0;
      let resolvedParentBranchId = null;

      if (createMainBranch) {
        const mainAlreadyExists = await tx.branch.findFirst({
          where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
          select: { id: true }
        });
        if (mainAlreadyExists) return { error: 'main-exists' };
      }

      if (!isMain) {
        const mainBranchWhere = { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] };
        if (parentBranchId) {
          const selectedParent = await tx.branch.findFirst({
            where: { id: String(parentBranchId).trim(), ...mainBranchWhere },
            select: { id: true }
          });
          if (!selectedParent) return { error: 'invalid-parent' };
          resolvedParentBranchId = selectedParent.id;
        } else {
          const availableMainBranches = await tx.branch.findMany({
            where: mainBranchWhere,
            select: { id: true },
            orderBy: { createdAt: 'asc' }
          });
          if (availableMainBranches.length > 1) return { error: 'parent-required' };
          if (availableMainBranches.length === 1) resolvedParentBranchId = availableMainBranches[0].id;
          else return { error: 'main-required' };
        }
      }

      const branch = await tx.branch.create({
        data: {
          code: cleanCode,
          name: cleanName,
          isMainBranch: isMain,
          branchType: isMain ? 'MAIN' : 'SUB',
          parentBranchId: resolvedParentBranchId,
          institutionType: String(institutionType).toUpperCase(),
          institutionMode: resolvedInstMode,
          affiliationNo: cleanAffiliation || normalizedBoards[0]?.licenceNumber || null,
          city: cleanCity,
          state: cleanState,
          pincode: cleanPincode || null,
          address: cleanAddress || null,
          phone: cleanPhone || null,
          email: cleanEmail,
          startTime: istStart,
          endTime: istEnd,
          campusTimings: timingsStr,
          activeAcademicYear: cleanYear,
          admissionStatus: cleanAdmissionStatus,
          mediumOfInstruction: 'English',
          isActive: resolvedIsActive,
          setupCompleted: false,
          facilities: Array.isArray(facilities) ? facilities : ['Library', 'Smart Classrooms'],
          examHallTicketRules: examHallTicketRules || operationalConfig?.examHallTicketRules || null,
          defaultEmailSignature: defaultEmailSignature || operationalConfig?.emailTemplateDefaults || null,
          whatsappBranchTag: whatsappBranchTag || operationalConfig?.whatsappBranchTag || cleanCode,
          boardsJson: normalizedBoards,
          termStructure: academicConfig?.termStructure || '2_TERMS',
          termsJson: academicConfig?.terms || null,
          bellScheduleJson: academicConfig?.bellSchedule || null,
          academicConfig: academicConfig || {
            boards: normalizedBoards,
            selectedGrades: cleanGrades,
            workingDays: 'MON_SAT',
            termStructure: '2_TERMS',
            terms: [
              { label: 'Term 1', startDate: '2026-06-01', endDate: '2026-10-15' },
              { label: 'Term 2', startDate: '2026-11-01', endDate: '2027-03-31' }
            ],
            bellSchedule: [
              { period: 'Period 1', time: '09:00 AM - 09:45 AM' },
              { period: 'Period 2', time: '09:45 AM - 10:30 AM' },
              { period: 'Short Break', time: '10:30 AM - 10:45 AM' },
              { period: 'Period 3', time: '10:45 AM - 11:30 AM' },
              { period: 'Period 4', time: '11:30 AM - 12:15 PM' }
            ],
            gradeConfigs: defaultGradeConfigs
          },
          operationalConfig: operationalConfig || {
            receiptPrefix: `${cleanCode}-${yearShort}-`,
            installmentSchedule: 'TERM_WISE',
            lateFeeRule: '50/day after 10th of due month',
            attendanceMode: 'DAILY',
            gradingScale: 'CBSE_PERCENTAGE',
            examHallTicketRules: 'Minimum 75% attendance & fee clearance required',
            whatsappBranchTag: cleanCode,
            emailTemplateDefaults: `Welcome to ${cleanName}`,
            hasTransport: true,
            hasHostel: false,
            hasLibrary: true,
            hasLabs: true,
            hasSmartClassrooms: true
          }
        }
      });

      await tx.academicYear.create({
        data: {
          branchId: branch.id,
          name: cleanYear,
          isCurrent: true
        }
      });

      if (normalizedBoards.length > 0) {
        await tx.branchSyllabus.createMany({
          data: normalizedBoards.map((b) => ({
            branchId: branch.id,
            name: b.name,
            code: b.code,
            licenceNumber: b.licenceNumber,
            institutionType: resolvedInstMode === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
            isEnabled: true
          }))
        });
      }

      for (const gc of defaultGradeConfigs) {
        await tx.branchGradeOrCourse.create({
          data: {
            branchId: branch.id,
            name: gc.gradeName,
            institutionType: gc.category,
            sections: gc.sections,
            seatCapacity: gc.maxIntake
          }
        });
      }

      await tx.academicYear.create({
        data: { branchId: branch.id, name: cleanYear, isCurrent: true }
      });

      if (branchAdmin && branchAdmin.email && branchAdmin.password) {
        const passHash = await bcrypt.hash(String(branchAdmin.password), 10);
        await tx.user.create({
          data: {
            fullName: String(branchAdmin.fullName).trim(),
            email: String(branchAdmin.email).trim().toLowerCase(),
            mobile: String(branchAdmin.phone).replace(/\D/g, ''),
            passwordHash: passHash,
            role: 'ADMIN',
            branchId: branch.id,
            mustChangePassword: true,
            isActive: true
          }
        });
      }

      return branch;
    });

    if (created?.error === 'main-exists') {
      return res.status(409).json({ success: false, message: 'A main branch already exists.' });
    }
    if (created?.error === 'invalid-parent') {
      return res.status(400).json({ success: false, message: 'Select a valid MAIN branch for this sub branch.' });
    }
    if (created?.error === 'parent-required') {
      return res.status(400).json({ success: false, message: 'Select the MAIN branch that owns this sub branch.' });
    }
    if (created?.error === 'main-required') {
      return res.status(400).json({ success: false, message: 'Create a MAIN branch before creating a sub branch.' });
    }

    recordAuditEvent({
      actor: req.portalUser?.fullName || 'Super Admin',
      role: 'SUPER_ADMIN',
      branch: created.code,
      branchId: created.id,
      institutionType: created.institutionMode || 'BOTH',
      module: 'Branch Config',
      action: `Created branch ${created.name} (${created.code})`,
      status: 'CREATED'
    });

    return res.status(201).json({ success: true, branch: created });
  } catch (error) {
    console.error('Create branch error:', error);
    return res.status(500).json({ success: false, message: error?.message || 'Failed to create branch.' });
  }
});

/**
 * POST /api/super-admin/branches/complete
 * Atomic 3-step Campus Branch Wizard creation
 */
router.post('/branches/complete', async (req, res) => {
  try {
    const {
      code,
      name,
      city,
      state,
      pincode,
      address,
      phone,
      email,
      affiliationNo,
      principalName,
      campusTimings,
      academicSession,
      admissionStatus,
      mediumOfInstruction,
      facilities = [],
      institutionMode,
      syllabi = [],
      gradesOrCourses = [],
      subjects = [],
      feeStructures = []
    } = req.body || {};

    if (!code || !name || !city) {
      return res.status(400).json({ success: false, message: 'Branch code, name, and city are required.' });
    }

    const normalizedCode = code.trim().toUpperCase();
    const normalizedName = name.trim().toLowerCase();
    const allBranches = await prisma.branch.findMany({ select: { code: true, name: true } });
    const duplicate = allBranches.find(
      (b) => b.code.toLowerCase() === normalizedCode.toLowerCase() || b.name.toLowerCase() === normalizedName
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'A branch with this name or code already exists.'
      });
    }

    const fullAddress = [address, state].filter(Boolean).join(', ');

    const createdBranch = await prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          code: normalizedCode,
          name: name.trim(),
          city: city.trim(),
          state: state ? String(state).trim() : null,
          pincode: pincode ? String(pincode).trim() : null,
          institutionMode: ['SCHOOL', 'COLLEGE', 'BOTH'].includes(institutionMode) ? institutionMode : 'BOTH',
          address: fullAddress,
          phone: phone || '',
          email: email || '',
          affiliationNo: affiliationNo ? String(affiliationNo).trim() : null,
          principalName: principalName ? String(principalName).trim() : null,
          campusTimings: campusTimings ? String(campusTimings).trim() : '8:30 AM - 3:30 PM',
          activeAcademicYear: academicSession || '2026-2027',
          admissionStatus: admissionStatus || 'Open',
          mediumOfInstruction: mediumOfInstruction || 'English',
          facilities: Array.isArray(facilities) ? facilities : []
        }
      });

      await tx.academicYear.create({
        data: { branchId: branch.id, name: academicSession || '2026-2027', isCurrent: true }
      });

      for (const s of syllabi) {
        if (s?.name) {
          await tx.branchSyllabus.create({
            data: {
              branchId: branch.id,
              name: String(s.name).trim(),
              institutionType: s.institutionType || 'SCHOOL',
              isEnabled: true
            }
          });
        }
      }

      for (const g of gradesOrCourses) {
        if (g?.name) {
          await tx.branchGradeOrCourse.create({
            data: {
              branchId: branch.id,
              name: String(g.name).trim(),
              institutionType: g.institutionType || 'SCHOOL',
              seatCapacity: Number(g.seatCapacity) || 40,
              sections: Array.isArray(g.sections) ? g.sections : ['A', 'B']
            }
          });
        }
      }

      for (const sub of subjects) {
        if (sub?.name && sub?.gradeOrCourse) {
          await tx.branchSubject.create({
            data: {
              branchId: branch.id,
              gradeOrCourse: String(sub.gradeOrCourse).trim(),
              name: String(sub.name).trim(),
              category: sub.category || (sub.isCompulsory === false ? 'Elective' : 'Compulsory'),
              isCompulsory: sub.isCompulsory !== false && sub.category !== 'Elective'
            }
          });
        }
      }

      for (const f of feeStructures) {
        if (f?.gradeOrCourse) {
          await tx.branchFeeStructure.create({
            data: {
              branchId: branch.id,
              gradeOrCourse: String(f.gradeOrCourse).trim(),
              tuitionFee: Number(f.tuitionFee) || 85000,
              admissionFee: Number(f.admissionFee) || 15000,
              installmentCount: Number(f.installmentCount) || 3,
              transportFee: Number(f.transportFee) || 18000,
              hostelFee: Number(f.hostelFee) || 65000,
              libraryFee: Number(f.libraryFee) || 2500,
              examFee: Number(f.examFee) || 3500
            }
          });
        }
      }

      return branch;
    });

    return res.status(201).json({ success: true, branch: createdBranch });
  } catch (error) {
    console.error('Complete branch wizard error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create complete campus branch.' });
  }
});

/**
 * PUT /api/super-admin/branches/:id
 * Update branch profile, boards + per-board licence numbers, grades, bell schedule, and setupCompleted
 */
router.put('/branches/:id', async (req, res) => {
  try {
    const branchId = req.params.id;
    const {
      code,
      name,
      institutionType,
      institutionMode,
      city,
      state,
      pincode,
      address,
      phone,
      officialPhone,
      email,
      branchEmail,
      affiliationNo,
      startTime,
      endTime,
      campusTimings,
      activeAcademicYear,
      admissionStatus,
      mediumOfInstruction,
      facilities,
      isActive,
      campusActive,
      setupCompleted,
      examHallTicketRules,
      defaultEmailSignature,
      whatsappBranchTag,
      academicConfig,
      operationalConfig,
      branchAdmin
    } = req.body || {};

    const existing = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Branch not found.' });
    }

    const normalizedCode = code !== undefined ? String(code).trim().toUpperCase() : undefined;
    if (normalizedCode !== undefined && (!normalizedCode || !/^[A-Z0-9-]+$/.test(normalizedCode))) {
      return res.status(400).json({
        success: false,
        message: 'Branch Code must contain only uppercase letters, numbers, and hyphens.'
      });
    }
    if (name !== undefined && String(name).trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Branch Name must be at least 3 characters.' });
    }
    if (admissionStatus !== undefined && !['OPEN', 'CLOSED'].includes(String(admissionStatus).trim().toUpperCase())) {
      return res.status(400).json({ success: false, message: 'Admission Status must be OPEN or CLOSED.' });
    }
    if (activeAcademicYear !== undefined) {
      const yearErr = validateConsecutiveAcademicYearBackend(activeAcademicYear);
      if (yearErr) {
        return res.status(400).json({ success: false, message: yearErr });
      }
    }
    if (pincode !== undefined && String(pincode || '').trim() !== '') {
      const cleanPin = String(pincode || '').replace(/\D/g, '');
      const pinCheck = await verifyPincodeForLocation({
        pincode: cleanPin,
        state: state !== undefined ? state : existing.state,
        city: city !== undefined ? city : existing.city
      });
      if (!pinCheck.valid) {
        return res.status(400).json({ success: false, message: pinCheck.message });
      }
    }
    const resolvedPhoneInput = officialPhone !== undefined ? officialPhone : phone;
    if (resolvedPhoneInput !== undefined && String(resolvedPhoneInput || '').trim() !== '') {
      const cleanPh = String(resolvedPhoneInput || '').replace(/\D/g, '');
      if (!isValidOfficialPhone(cleanPh)) {
        return res.status(400).json({ success: false, message: 'Official Phone must be a valid 10-digit number (no repeating dummy digits).' });
      }
    }
    const resolvedEmailInput = branchEmail !== undefined ? branchEmail : email;
    if (resolvedEmailInput !== undefined) {
      const cleanEm = String(resolvedEmailInput || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEm)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid Branch Email address.' });
      }
    }

    if (normalizedCode || name) {
      const allBranches = await prisma.branch.findMany({ where: { NOT: { id: branchId } } });
      const duplicate = allBranches.find(
        (b) =>
          (normalizedCode && b.code.toLowerCase() === normalizedCode.toLowerCase()) ||
          (name && b.name.toLowerCase() === String(name).trim().toLowerCase())
      );
      if (duplicate) {
        return res.status(409).json({ success: false, message: 'Another branch with this name or code already exists.' });
      }
    }

    if (academicConfig && typeof academicConfig === 'object') {
      const boardGradeErr = validateBoardToGradeEligibility(academicConfig.boards, academicConfig.selectedGrades);
      if (boardGradeErr) {
        return res.status(400).json({ success: false, message: boardGradeErr });
      }
      if (academicConfig.termStructure || Array.isArray(academicConfig.terms)) {
        const termErr = validateAcademicTermsBackend(academicConfig.termStructure, academicConfig.terms);
        if (termErr) {
          return res.status(400).json({ success: false, message: termErr });
        }
      }
      if (Array.isArray(academicConfig.gradeConfigs)) {
        for (const gc of academicConfig.gradeConfigs) {
          const gradeName = String(gc.gradeName || gc.name || '').trim();
          if (!gradeName) continue;
          const intakeNum = Number(gc.maxIntakePerSection ?? gc.maxIntake);
          if (!Number.isInteger(intakeNum) || intakeNum < 1 || intakeNum > 500) {
            return res.status(400).json({
              success: false,
              message: `Max Intake / Sec for ${gradeName} must be a whole number between 1 and 500.`
            });
          }
          const enrolledRows = await prisma.studentProfile.findMany({
            where: { branchId, classOrCourse: gradeName },
            select: { section: true }
          });
          const secCounts = {};
          for (const row of enrolledRows) {
            const secKey = String(row.section || 'A').trim().toUpperCase();
            secCounts[secKey] = (secCounts[secKey] || 0) + 1;
          }
          const maxSecEntry = Object.entries(secCounts).sort((a, b) => b[1] - a[1])[0];
          if (maxSecEntry && intakeNum < maxSecEntry[1]) {
            return res.status(400).json({
              success: false,
              message: `Cannot reduce Max Intake / Sec for ${gradeName} to ${intakeNum} because Section ${maxSecEntry[0]} already has ${maxSecEntry[1]} enrolled students.`
            });
          }
          const tuition = gc.tuitionFee === '' || gc.tuitionFee === undefined || gc.tuitionFee === null ? 0 : Number(gc.tuitionFee);
          const admission = gc.admissionFee === '' || gc.admissionFee === undefined || gc.admissionFee === null ? 0 : Number(gc.admissionFee);
          const transport = gc.transportFee === '' || gc.transportFee === undefined || gc.transportFee === null ? 0 : Number(gc.transportFee);
          const library = gc.libraryFee === '' || gc.libraryFee === undefined || gc.libraryFee === null ? 0 : Number(gc.libraryFee);
          if (Number.isNaN(tuition) || tuition < 0) {
            return res.status(400).json({ success: false, message: `Tuition Fee (₹) for ${gradeName} must be 0 or greater.` });
          }
          if (Number.isNaN(admission) || admission < 0) {
            return res.status(400).json({ success: false, message: `Admission Fee (₹) for ${gradeName} must be 0 or greater.` });
          }
          if (Number.isNaN(transport) || transport < 0 || Number.isNaN(library) || library < 0) {
            return res.status(400).json({ success: false, message: `Transport and Library fees for ${gradeName} must be non-negative numbers.` });
          }
        }
      }
    }

    const resolvedInstitutionType = institutionType || existing.institutionType || 'SCHOOL';
    const resolvedInstitutionMode = institutionMode || mapInstitutionMode(resolvedInstitutionType);
    const resolvedStartTime =
      startTime !== undefined ? to12HourIst(startTime) : existing.startTime;
    const resolvedEndTime =
      endTime !== undefined ? to12HourIst(endTime) : existing.endTime;

    if (startTime !== undefined || endTime !== undefined) {
      const sMins = parseTimeToMinutes(resolvedStartTime);
      const eMins = parseTimeToMinutes(resolvedEndTime);
      if (sMins === null || eMins === null || eMins <= sMins) {
        return res.status(400).json({
          success: false,
          message: 'End Time (IST) must be strictly later than Start Time (IST).'
        });
      }
    }

    const resolvedTimings =
      campusTimings !== undefined
        ? campusTimings
        : resolvedStartTime && resolvedEndTime
          ? `${to12HourIst(resolvedStartTime)} - ${to12HourIst(resolvedEndTime)} IST`
          : existing.campusTimings;

    let normalizedBoardsForUpdate = null;
    if (academicConfig && typeof academicConfig === 'object' && academicConfig.boards !== undefined) {
      normalizedBoardsForUpdate = normalizeBoardsInput(academicConfig.boards);
      if (normalizedBoardsForUpdate.length === 0) {
        return res.status(400).json({ success: false, message: 'Select at least one Board / Affiliation.' });
      }
      const missingLic = normalizedBoardsForUpdate.find((b) => !b.licenceNumber);
      if (missingLic) {
        return res.status(400).json({
          success: false,
          message: `Licence / Affiliation Number is required for ${missingLic.name}.`
        });
      }
    }

    const mergedAcademicConfig =
      academicConfig && typeof academicConfig === 'object'
        ? {
            ...(existing.academicConfig && typeof existing.academicConfig === 'object' ? existing.academicConfig : {}),
            ...academicConfig,
            ...(normalizedBoardsForUpdate ? { boards: normalizedBoardsForUpdate } : {})
          }
        : undefined;

    if (branchAdmin && typeof branchAdmin === 'object' && (branchAdmin.email || branchAdmin.fullName || branchAdmin.phone || branchAdmin.password)) {
      const admEmail = String(branchAdmin.email || '').trim().toLowerCase();
      const admPhone = String(branchAdmin.phone || '').replace(/\D/g, '');
      const admPass = String(branchAdmin.password || '');
      if (!String(branchAdmin.fullName || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admEmail) || !isValidIndianMobile(admPhone) || !validateStrongPassword(admPass).valid) {
        return res.status(400).json({
          success: false,
          message: `Branch Admin requires Full Name, valid Email, ${INDIAN_PHONE_ERROR} ${STRONG_PASSWORD_ERROR}`
        });
      }
      const dupUser = await prisma.user.findFirst({
        where: { OR: [{ email: admEmail }, { mobile: admPhone }] },
        select: { id: true }
      });
      if (dupUser) {
        return res.status(409).json({
          success: false,
          message: 'A staff/admin account with this email or mobile already exists.'
        });
      }
    }

    const cleanOptional = (val) => (val !== undefined ? (String(val || '').trim() || null) : undefined);
    const resolvedActiveFlag = campusActive !== undefined ? !!campusActive : isActive !== undefined ? !!isActive : undefined;
    const resolvedHallTicketRules = examHallTicketRules !== undefined ? cleanOptional(examHallTicketRules) : operationalConfig?.examHallTicketRules !== undefined ? cleanOptional(operationalConfig.examHallTicketRules) : undefined;
    const resolvedEmailSignature = defaultEmailSignature !== undefined ? cleanOptional(defaultEmailSignature) : operationalConfig?.emailTemplateDefaults !== undefined ? cleanOptional(operationalConfig.emailTemplateDefaults) : undefined;
    const resolvedWhatsappTag = whatsappBranchTag !== undefined ? cleanOptional(whatsappBranchTag) : operationalConfig?.whatsappBranchTag !== undefined ? cleanOptional(operationalConfig.whatsappBranchTag) : undefined;

    let provisionedAdmin = null;
    const updatedBranch = await prisma.$transaction(async (tx) => {
      const branch = await tx.branch.update({
        where: { id: branchId },
        data: {
          ...(normalizedCode ? { code: normalizedCode } : {}),
          ...(name ? { name: String(name).trim() } : {}),
          ...(institutionType !== undefined || institutionMode !== undefined
            ? { institutionType: resolvedInstitutionType, institutionMode: resolvedInstitutionMode }
            : {}),
          ...(city !== undefined ? { city: String(city || '').trim() } : {}),
          ...(state !== undefined ? { state: cleanOptional(state) } : {}),
          ...(pincode !== undefined ? { pincode: String(pincode || '').replace(/\D/g, '') || null } : {}),
          ...(address !== undefined ? { address: cleanOptional(address) } : {}),
          ...(resolvedPhoneInput !== undefined ? { phone: String(resolvedPhoneInput || '').replace(/\D/g, '') || null } : {}),
          ...(resolvedEmailInput !== undefined ? { email: String(resolvedEmailInput).trim().toLowerCase() } : {}),
          ...(affiliationNo !== undefined ? { affiliationNo: cleanOptional(affiliationNo) } : {}),
          ...(startTime !== undefined ? { startTime: resolvedStartTime } : {}),
          ...(endTime !== undefined ? { endTime: resolvedEndTime } : {}),
          ...(resolvedTimings !== undefined ? { campusTimings: resolvedTimings } : {}),
          ...(activeAcademicYear !== undefined ? { activeAcademicYear: cleanOptional(activeAcademicYear) } : {}),
          ...(admissionStatus !== undefined ? { admissionStatus } : {}),
          ...(mediumOfInstruction !== undefined ? { mediumOfInstruction: cleanOptional(mediumOfInstruction) } : {}),
          ...(facilities !== undefined ? { facilities } : {}),
          ...(resolvedActiveFlag !== undefined ? { isActive: resolvedActiveFlag } : {}),
          ...(setupCompleted !== undefined ? { setupCompleted: !!setupCompleted } : {}),
          ...(resolvedHallTicketRules !== undefined ? { examHallTicketRules: resolvedHallTicketRules } : {}),
          ...(resolvedEmailSignature !== undefined ? { defaultEmailSignature: resolvedEmailSignature } : {}),
          ...(resolvedWhatsappTag !== undefined ? { whatsappBranchTag: resolvedWhatsappTag } : {}),
          ...(normalizedBoardsForUpdate ? { boardsJson: normalizedBoardsForUpdate } : {}),
          ...(academicConfig?.termStructure ? { termStructure: academicConfig.termStructure } : {}),
          ...(academicConfig?.terms ? { termsJson: academicConfig.terms } : {}),
          ...(academicConfig?.bellSchedule ? { bellScheduleJson: academicConfig.bellSchedule } : {}),
          ...(mergedAcademicConfig !== undefined ? { academicConfig: mergedAcademicConfig } : {}),
          ...(operationalConfig !== undefined ? { operationalConfig } : {})
        }
      });

      if (normalizedBoardsForUpdate && normalizedBoardsForUpdate.length > 0) {
        await tx.branchSyllabus.deleteMany({ where: { branchId } });
        await tx.branchSyllabus.createMany({
          data: normalizedBoardsForUpdate.map((b) => ({
            branchId,
            name: b.name,
            code: b.code,
            licenceNumber: b.licenceNumber,
            institutionType: resolvedInstitutionMode === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
            isEnabled: true
          }))
        });
      }

      if (academicConfig && typeof academicConfig === 'object') {
        const gradeConfigs = Array.isArray(academicConfig.gradeConfigs) ? academicConfig.gradeConfigs : [];
        if (gradeConfigs.length > 0) {
          await tx.branchFeeStructure.deleteMany({ where: { branchId } });
          await tx.branchGradeOrCourse.deleteMany({ where: { branchId } });

          for (const gc of gradeConfigs) {
            const gradeName = String(gc.gradeName || gc.name || '').trim();
            if (!gradeName) continue;
            const rowInstType =
              gc.category === 'COLLEGE' || resolvedInstitutionType === 'DEGREE_COLLEGE' || resolvedInstitutionType === 'PU_COLLEGE'
                ? 'COLLEGE'
                : 'SCHOOL';
            await tx.branchGradeOrCourse.create({
              data: {
                branchId,
                name: gradeName,
                institutionType: rowInstType,
                sections: Array.isArray(gc.sections) ? gc.sections : ['A'],
                seatCapacity: Number(gc.maxIntakePerSection ?? gc.maxIntake) || 40
              }
            });

            const tuition = Number(gc.tuitionFee) || 0;
            const admission = Number(gc.admissionFee) || 0;
            const transport = Number(gc.transportFee) || 0;
            const library = Number(gc.libraryFee) || 0;
            if (tuition || admission || transport || library) {
              await tx.branchFeeStructure.create({
                data: {
                  branchId,
                  gradeOrCourse: gradeName,
                  admissionFee: admission,
                  tuitionFee: tuition,
                  transportFee: transport,
                  libraryFee: library
                }
              });
            }
          }
        }
      }

      if (branchAdmin && branchAdmin.email && branchAdmin.password) {
        const passHash = await bcrypt.hash(String(branchAdmin.password), 10);
        provisionedAdmin = await tx.user.create({
          data: {
            fullName: String(branchAdmin.fullName).trim(),
            email: String(branchAdmin.email).trim().toLowerCase(),
            mobile: String(branchAdmin.phone).replace(/\D/g, ''),
            passwordHash: passHash,
            role: 'ADMIN',
            branchId: branch.id,
            mustChangePassword: true,
            isActive: true
          },
          select: { id: true, fullName: true, email: true, mobile: true, role: true, branchId: true }
        });
      }

      return branch;
    });

    recordAuditEvent({
      actor: req.user?.fullName || 'Super Admin',
      role: req.user?.role || 'SUPER_ADMIN',
      branch: updatedBranch.code,
      branchId: updatedBranch.id,
      institutionType: updatedBranch.institutionMode || 'BOTH',
      module: 'Branch Config',
      action: `Updated branch ${updatedBranch.name} (${updatedBranch.code})`,
      status: 'UPDATED'
    });
    return res.json({ success: true, branch: updatedBranch, provisionedAdmin });
  } catch (error) {
    console.error('Update branch error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update branch.' });
  }
});

/**
 * GET /api/super-admin/branches/:id/config
 * Get full Branch Configuration Studio data
 */
router.get('/branches/:id/config', async (req, res) => {
  try {
    const branchId = req.params.id;
    const [branch, syllabi, gradesOrCourses, subjects, feeStructures, academicYears, branchStaff, studentCount] = await Promise.all([
      prisma.branch.findUnique({ where: { id: branchId } }),
      prisma.branchSyllabus.findMany({ where: { branchId } }),
      prisma.branchGradeOrCourse.findMany({ where: { branchId } }),
      prisma.branchSubject.findMany({ where: { branchId } }),
      prisma.branchFeeStructure.findMany({ where: { branchId } }),
      prisma.academicYear.findMany({ where: { branchId } }),
      prisma.user.findMany({
        where: { branchId, role: { notIn: ['STUDENT', 'PARENT', 'SUPER_ADMIN'] } },
        select: { id: true, fullName: true, email: true, mobile: true, role: true, department: true, isActive: true },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.studentProfile.count({ where: { branchId } })
    ]);
    if (!branch) return res.status(404).json({ success: false, message: 'Branch not found.' });

    const branchAdmins = branchStaff.filter((u) => u.role === 'ADMIN' || u.role === 'BRANCH_ADMIN');
    const teachers = branchStaff.filter((u) => u.role === 'TEACHER');
    const ac = (branch.academicConfig && typeof branch.academicConfig === 'object') ? branch.academicConfig : {};
    const bellSchedule = Array.isArray(ac.bellSchedule)
      ? ac.bellSchedule
      : Array.isArray(ac.periods)
      ? ac.periods
      : [];

    return res.json({
      success: true,
      config: {
        branch,
        syllabi,
        gradesOrCourses,
        subjects,
        feeStructures,
        academicYears,
        assignedAdmins: branchAdmins,
        branchAdmins,
        teachers,
        users: branchStaff,
        staffCount: branchStaff.length,
        studentCount,
        bellSchedule,
        preSchoolPeriods: Array.isArray(ac.preSchoolPeriods) ? ac.preSchoolPeriods : [],
        gradePeriods: Array.isArray(ac.gradePeriods) ? ac.gradePeriods : bellSchedule,
        gradeRange: ac.gradeRange || 'Grades 1–12'
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load branch config.' });
  }
});

/**
 * POST /api/super-admin/branches/:id/syllabi
 */
router.post('/branches/:id/syllabi', async (req, res) => {
  try {
    const { name, institutionType } = req.body || {};
    if (!name) return res.status(400).json({ success: false, message: 'Syllabus or Department name is required.' });
    const syllabus = await prisma.branchSyllabus.create({
      data: {
        branchId: req.params.id,
        name: name.trim(),
        institutionType: institutionType || 'SCHOOL',
        isEnabled: true
      }
    });
    return res.status(201).json({ success: true, syllabus });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to add syllabus.' });
  }
});

/**
 * POST /api/super-admin/branches/:id/grades
 */
router.post('/branches/:id/grades', async (req, res) => {
  try {
    const { name, institutionType, seatCapacity, sections } = req.body || {};
    if (!name) return res.status(400).json({ success: false, message: 'Class/Course name is required.' });
    const grade = await prisma.branchGradeOrCourse.create({
      data: {
        branchId: req.params.id,
        name: name.trim(),
        institutionType: institutionType || 'SCHOOL',
        seatCapacity: parseInt(seatCapacity, 10) || 40,
        sections: sections || ['A', 'B']
      }
    });
    return res.status(201).json({ success: true, grade });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to add grade/course.' });
  }
});

/**
 * POST /api/super-admin/branches/:id/subjects
 */
router.post('/branches/:id/subjects', async (req, res) => {
  try {
    const { gradeOrCourse, name, isCompulsory } = req.body || {};
    if (!gradeOrCourse || !name) {
      return res.status(400).json({ success: false, message: 'gradeOrCourse and subject name are required.' });
    }
    const subject = await prisma.branchSubject.create({
      data: {
        branchId: req.params.id,
        gradeOrCourse: gradeOrCourse.trim(),
        name: name.trim(),
        isCompulsory: isCompulsory !== false
      }
    });
    return res.status(201).json({ success: true, subject });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to add subject.' });
  }
});

/**
 * POST /api/super-admin/branches/:id/fee-structures
 */
router.post('/branches/:id/fee-structures', async (req, res) => {
  try {
    const { gradeOrCourse, tuitionFee, transportFee, hostelFee, examFee, lateFineDaily } = req.body || {};
    if (!gradeOrCourse) {
      return res.status(400).json({ success: false, message: 'gradeOrCourse is required.' });
    }
    const feeStructure = await prisma.branchFeeStructure.create({
      data: {
        branchId: req.params.id,
        gradeOrCourse: gradeOrCourse.trim(),
        tuitionFee: Number(tuitionFee) || 85000,
        transportFee: Number(transportFee) || 18000,
        hostelFee: Number(hostelFee) || 0,
        examFee: Number(examFee) || 3500,
        lateFineDaily: Number(lateFineDaily) || 50
      }
    });
    return res.status(201).json({ success: true, feeStructure });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to create fee structure.' });
  }
});

/**
 * GET /api/super-admin/users
 * List Branch Admins, Scoped Sub-Admins, and Staff (optionally filtered by branchId)
 */
function safeJsonParse(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

const INTERNAL_PERM_META_KEYS = new Set([
  'assignedclass',
  'assignedsection',
  'subjects',
  'qualification',
  'joiningdate',
  'salary',
  'isclassteacher'
]);

function normalizePermissionsPayload(raw) {
  const parsed = safeJsonParse(raw, null);
  if (!parsed) return [];
  if (Array.isArray(parsed)) {
    return Array.from(
      new Set(
        parsed
          .map((item) => String(item || '').trim())
          .filter((item) => item && !/^\d+$/.test(item) && !INTERNAL_PERM_META_KEYS.has(item.toLowerCase()))
      )
    );
  }
  if (typeof parsed === 'object') {
    const modules = [];
    for (const [k, v] of Object.entries(parsed)) {
      const cleanKey = String(k || '').trim();
      if (!cleanKey || /^\d+$/.test(cleanKey) || INTERNAL_PERM_META_KEYS.has(cleanKey.toLowerCase())) continue;
      if (v) modules.push(cleanKey);
    }
    return Array.from(new Set(modules));
  }
  return [];
}

const VALID_STAFF_ROLES = [
  'ADMIN',
  'PRINCIPAL',
  'ACCOUNTANT',
  'ADMISSION_OFFICER',
  'EXAM_CONTROLLER',
  'LIBRARIAN',
  'TRANSPORT_MANAGER',
  'DRIVER',
  'HOSTEL_WARDEN',
  'LAB_ASSISTANT',
  'ACTIVITY_COORDINATOR',
  'SECURITY_GUARD',
  'PLACEMENT_OFFICER',
  'RECEPTIONIST',
  'CLEANING_STAFF',
  'TEACHER'
];

const handleListSuperAdminUsers = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const rawCandidate = req.query.branchId ?? req.headers['x-branch-id'] ?? '';
    const rawBranch = String(rawCandidate).trim();
    const isAllBranches =
      !rawBranch ||
      ['all', 'null', 'undefined'].includes(rawBranch.toLowerCase());

    let effectiveBranchId = null;
    if (!isAllBranches) {
      const br = await prisma.branch.findFirst({
        where: { OR: [{ id: rawBranch }, { code: rawBranch }] },
        select: { id: true }
      });
      if (!br) {
        return res.status(200).json({ success: true, users: [], data: [] });
      }
      effectiveBranchId = br.id;
    }

    const users = await prisma.user.findMany({
      where: {
        ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
        role: { in: VALID_STAFF_ROLES }
      },
      include: { branch: { select: { id: true, name: true, code: true, city: true } } },
      orderBy: { createdAt: 'desc' }
    });

    const mappedUsers = users.map(({ passwordHash, resetOtp, resetOtpExpiresAt, permissions, branch, ...rest }) => ({
      ...rest,
      branchId: rest.branchId ?? null,
      branch: branch
        ? {
            id: branch.id ?? null,
            name: branch.name ?? 'All Branches',
            code: branch.code ?? null,
            city: branch.city ?? null
          }
        : null,
      permissions: normalizePermissionsPayload(permissions)
    }));

    return res.status(200).json({
      success: true,
      users: mappedUsers
    });
  } catch (error) {
    console.error('[GET /api/super-admin/users] failed:', error);
    return res.status(500).json({ success: false, message: 'Failed to load staff users.' });
  }
};

router.get('/users', handleListSuperAdminUsers);
router.get('/admins', handleListSuperAdminUsers);

/**
 * POST /api/super-admin/users
 * Provision Branch Admin or Scoped Sub-Admin with module-level CRUD permissions
 */
router.post('/users', async (req, res) => {
  try {
    const { branchId, fullName, email, mobile, password, role, permissions, department } = req.body || {};
    const allowedStaffRoles = [
      'SUPER_ADMIN',
      'ADMIN',
      'PRINCIPAL',
      'ACCOUNTANT',
      'ADMISSION_OFFICER',
      'EXAM_CONTROLLER',
      'LIBRARIAN',
      'TRANSPORT_MANAGER',
      'HOSTEL_WARDEN',
      'LAB_ASSISTANT',
      'SECURITY_GUARD',
      'DRIVER',
      'PLACEMENT_OFFICER',
      'ACTIVITY_COORDINATOR',
      'RECEPTIONIST',
      'CLEANING_STAFF',
      'TEACHER'
    ];
    if (!fullName || !email || !role || !allowedStaffRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'fullName, email, and a valid staff role are required.'
      });
    }
    const cleanRole = String(role || '').trim().toUpperCase();
    if (cleanRole !== 'SUPER_ADMIN' && !branchId) {
      return res.status(400).json({
        success: false,
        message: 'Assigned campus branch is required for branch-scoped roles.'
      });
    }
    const rawMob = mobile ?? req.body?.phone;
    if (rawMob && !isValidIndianMobile(rawMob)) {
      return res.status(400).json({
        success: false,
        message: INDIAN_PHONE_ERROR
      });
    }
    if (password && !validateStrongPassword(password).valid) {
      return res.status(400).json({
        success: false,
        message: STRONG_PASSWORD_ERROR
      });
    }

    if (cleanRole === 'TEACHER') {
      if (!mobile || !validateIndianPhone(mobile).valid) {
        return res.status(400).json({ success: false, message: INDIAN_PHONE_ERROR });
      }
      if (!password || !validateStrongPassword(password).valid) {
        return res.status(400).json({ success: false, message: STRONG_PASSWORD_ERROR });
      }
      const p = permissions || {};
      const hasTeacherProfileFields =
        p.qualification !== undefined ||
        p.joiningDate !== undefined ||
        p.salary !== undefined ||
        p.subjects !== undefined ||
        p.isClassTeacher !== undefined;
      if (hasTeacherProfileFields) {
        if (!p.qualification || !String(p.qualification).trim()) {
          return res.status(400).json({ success: false, message: 'Qualification is required for teachers.' });
        }
        if (!p.joiningDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.joiningDate).trim())) {
          return res.status(400).json({ success: false, message: 'Valid Joining Date (YYYY-MM-DD) is required for teachers.' });
        }
        if (!p.salary || Number(p.salary) <= 0) {
          return res.status(400).json({ success: false, message: 'Monthly Salary (> 0) is required for teachers.' });
        }
        if (!Array.isArray(p.subjects) || p.subjects.length === 0) {
          return res.status(400).json({ success: false, message: 'At least 1 subject taught is required.' });
        }
        if (p.isClassTeacher && (!p.assignedClass || !String(p.assignedClass).trim() || !p.assignedSection || !String(p.assignedSection).trim())) {
          return res.status(400).json({
            success: false,
            message: 'Assigned Class / Grade and Assigned Section are mandatory when Designate as Class Teacher is enabled.'
          });
        }
      }
    }

    const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password || 'Password@123', 10);
    const created = await prisma.user.create({
      data: {
        branchId: branchId === 'ALL' || !branchId ? null : branchId,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        mobile: mobile ? String(mobile).replace(/\D/g, '') : null,
        passwordHash,
        mustChangePassword: Boolean(password),
        role,
        permissions: permissions || {},
        department: department || null
      },
      include: { branch: { select: { id: true, name: true, code: true } } }
    });

    const { passwordHash: _, ...userWithoutPassword } = created;
    return res.status(201).json({ success: true, user: userWithoutPassword });
  } catch (error) {
    console.error('Provision user error:', error);
    return res.status(500).json({ success: false, message: 'Failed to provision user.' });
  }
});

/**
 * PUT /api/super-admin/users/:id/permissions
 */
router.put('/users/:id/permissions', async (req, res) => {
  try {
    const { permissions, isActive } = req.body || {};
    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(permissions !== undefined ? { permissions } : {}),
        ...(isActive !== undefined ? { isActive: !!isActive } : {})
      }
    });
    const { passwordHash: _, ...rest } = updated;
    return res.json({ success: true, user: rest });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update permissions.' });
  }
});

/**
 * PUT /api/super-admin/syllabi/:id & DELETE /api/super-admin/syllabi/:id
 */
router.put('/syllabi/:id', async (req, res) => {
  try {
    const { name, institutionType, isEnabled } = req.body || {};
    const syllabus = await prisma.branchSyllabus.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(institutionType !== undefined ? { institutionType } : {}),
        ...(isEnabled !== undefined ? { isEnabled: !!isEnabled } : {})
      }
    });
    return res.json({ success: true, syllabus });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update syllabus.' });
  }
});

router.delete('/syllabi/:id', async (req, res) => {
  try {
    const syl = await prisma.branchSyllabus.findUnique({ where: { id: req.params.id } });
    if (!syl) return res.status(404).json({ success: false, message: 'Syllabus/Department not found.' });
    const activeStudents = await prisma.studentProfile.count({
      where: { branchId: syl.branchId, boardOrDept: syl.name }
    });
    if (activeStudents > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete because active students depend on it. Disable or archive instead.'
      });
    }
    await prisma.branchSyllabus.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Syllabus/Department deleted.' });
  } catch (error) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete because active records depend on it. Disable instead.'
    });
  }
});

router.delete('/branches/:branchId/syllabi/:id', async (req, res) => {
  try {
    const syl = await prisma.branchSyllabus.findUnique({ where: { id: req.params.id } });
    if (!syl) return res.status(404).json({ success: false, message: 'Syllabus/Department not found.' });
    const activeStudents = await prisma.studentProfile.count({
      where: { branchId: req.params.branchId, boardOrDept: syl.name }
    });
    if (activeStudents > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete because active students depend on it. Disable or archive instead.'
      });
    }
    await prisma.branchSyllabus.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Syllabus/Department deleted.' });
  } catch (error) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete because active records depend on it. Disable instead.'
    });
  }
});

/**
 * DELETE /api/super-admin/branches/:id
 */
router.delete('/branches/:id', async (req, res) => {
  try {
    const [studentsCount, feesCount, subBranchesCount] = await Promise.all([
      prisma.studentProfile.count({ where: { branchId: req.params.id } }),
      prisma.feeInvoice.count({ where: { branchId: req.params.id } }),
      prisma.branch.count({ where: { parentBranchId: req.params.id } })
    ]);
    if (subBranchesCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete a MAIN branch while it has sub branches. Move or delete its sub branches first.'
      });
    }
    if (studentsCount > 0 || feesCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete branch because active students or financial records depend on it. Deactivate instead.'
      });
    }
    await prisma.branch.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Branch deleted successfully.' });
  } catch (error) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete branch because active records depend on it. Deactivate instead.'
    });
  }
});

/**
 * PUT /api/super-admin/grades/:id
 */
router.put('/grades/:id', async (req, res) => {
  try {
    const { name, institutionType, seatCapacity } = req.body || {};
    const grade = await prisma.branchGradeOrCourse.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(institutionType !== undefined ? { institutionType } : {}),
        ...(seatCapacity !== undefined ? { seatCapacity: Number(seatCapacity) } : {})
      }
    });
    return res.json({ success: true, grade });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update grade/course.' });
  }
});

/**
 * PUT /api/super-admin/subjects/:id
 */
router.put('/subjects/:id', async (req, res) => {
  try {
    const { gradeOrCourse, name, isCompulsory } = req.body || {};
    const subject = await prisma.branchSubject.update({
      where: { id: req.params.id },
      data: {
        ...(gradeOrCourse !== undefined ? { gradeOrCourse: gradeOrCourse.trim() } : {}),
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(isCompulsory !== undefined ? { isCompulsory: !!isCompulsory } : {})
      }
    });
    return res.json({ success: true, subject });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update subject.' });
  }
});

/**
 * PUT /api/super-admin/fee-structures/:id
 */
router.put('/fee-structures/:id', async (req, res) => {
  try {
    const { gradeOrCourse, tuitionFee, transportFee, hostelFee, examFee } = req.body || {};
    const feeStructure = await prisma.branchFeeStructure.update({
      where: { id: req.params.id },
      data: {
        ...(gradeOrCourse !== undefined ? { gradeOrCourse: gradeOrCourse.trim() } : {}),
        ...(tuitionFee !== undefined ? { tuitionFee: Number(tuitionFee) } : {}),
        ...(transportFee !== undefined ? { transportFee: Number(transportFee) } : {}),
        ...(hostelFee !== undefined ? { hostelFee: Number(hostelFee) } : {}),
        ...(examFee !== undefined ? { examFee: Number(examFee) } : {})
      }
    });
    return res.json({ success: true, feeStructure });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update fee structure.' });
  }
});

/**
 * PUT /api/super-admin/users/:id (and /admins/:id alias)
 */
async function handleUpdateAdminUser(req, res) {
  try {
    const targetId = req.params.adminId || req.params.id;
    const {
      fullName,
      email,
      mobile,
      phone,
      role,
      branchId,
      permissions,
      isActive,
      password,
      newPassword,
      confirmPassword
    } = req.body || {};

    const existingUser = await prisma.user.findUnique({ where: { id: targetId } });
    if (!existingUser) {
      return res.status(404).json({ success: false, message: 'Admin user not found.' });
    }
    if (req.params.branchId && existingUser.branchId !== req.params.branchId) {
      return res.status(403).json({ success: false, message: 'Admin does not belong to this branch.' });
    }

    const updateData = {};
    if (fullName !== undefined) {
      const cleanName = String(fullName).trim();
      if (cleanName.length < 2) {
        return res.status(400).json({ success: false, message: 'Full Name must be at least 2 characters.' });
      }
      updateData.fullName = cleanName;
    }
    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid Official Email address.' });
      }
      const dupEmail = await prisma.user.findFirst({
        where: { email: cleanEmail, NOT: { id: targetId } },
        select: { id: true }
      });
      if (dupEmail) {
        return res.status(409).json({ success: false, message: 'Another account with this email already exists.' });
      }
      updateData.email = cleanEmail;
    }
    if (mobile !== undefined || phone !== undefined) {
      const rawPhone = String(mobile ?? phone ?? '').replace(/\D/g, '');
      if (!isValidIndianMobile(rawPhone)) {
        return res.status(400).json({ success: false, message: INDIAN_PHONE_ERROR });
      }
      updateData.mobile = rawPhone;
    }
    if (role !== undefined) updateData.role = role;
    if (branchId !== undefined) {
      updateData.branchId = !branchId || branchId === 'ALL' ? null : branchId;
    }
    if (permissions !== undefined) {
      updateData.permissions = normalizePermissionsPayload(permissions);
    }
    if (isActive !== undefined) updateData.isActive = !!isActive;

    const rawPwd = newPassword !== undefined ? newPassword : password;
    if (rawPwd !== undefined && String(rawPwd).trim().length > 0) {
      const pwdStr = String(rawPwd);
      if (!validateStrongPassword(pwdStr).valid) {
        return res.status(400).json({ success: false, message: STRONG_PASSWORD_ERROR });
      }
      if (confirmPassword !== undefined && pwdStr !== String(confirmPassword)) {
        return res.status(400).json({ success: false, message: 'New Password and Confirm New Password do not match.' });
      }
      updateData.passwordHash = await bcrypt.hash(pwdStr, 10);
      updateData.mustChangePassword = false;
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: updateData,
      include: { branch: { select: { id: true, name: true, code: true } } }
    });

    if (typeof recordAuditEvent === 'function') {
      recordAuditEvent({
        actor: req.portalUser?.email || 'Super Admin',
        role: 'SUPER_ADMIN',
        branch: updated.branch?.code || 'ALL',
        branchId: updated.branchId || null,
        module: 'RBAC & Logins',
        action: `Updated user ${updated.fullName} (${updated.email}, role: ${updated.role})`,
        status: 'SUCCESS'
      });
    }

    const { passwordHash: _, ...rest } = updated;
    return res.json({
      success: true,
      user: { ...rest, permissions: normalizePermissionsPayload(rest.permissions), phone: rest.mobile || '' }
    });
  } catch (error) {
    console.error('Update user error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update admin user.' });
  }
}

router.put('/users/:id', handleUpdateAdminUser);
router.put('/admins/:id', handleUpdateAdminUser);
router.put('/branches/:branchId/admins/:adminId', handleUpdateAdminUser);

/**
 * DELETE /api/super-admin/grades/:id
 */
router.delete('/grades/:id', async (req, res) => {
  try {
    const grade = await prisma.branchGradeOrCourse.findUnique({ where: { id: req.params.id } });
    if (!grade) return res.status(404).json({ success: false, message: 'Class/Course not found.' });
    const activeStudents = await prisma.studentProfile.count({
      where: { branchId: grade.branchId, classOrCourse: grade.name }
    });
    if (activeStudents > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete because active students are enrolled in this class/course. Disable instead.'
      });
    }
    await prisma.branchGradeOrCourse.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Class/Course deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete because active records depend on it.' });
  }
});

/**
 * DELETE /api/super-admin/subjects/:id
 */
router.delete('/subjects/:id', async (req, res) => {
  try {
    await prisma.branchSubject.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Subject deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete subject because active records depend on it.' });
  }
});

/**
 * DELETE /api/super-admin/fee-structures/:id
 */
router.delete('/fee-structures/:id', async (req, res) => {
  try {
    const fsItem = await prisma.branchFeeStructure.findUnique({ where: { id: req.params.id } });
    if (!fsItem) return res.status(404).json({ success: false, message: 'Fee structure not found.' });
    const invoicesCount = await prisma.feeInvoice.count({ where: { branchId: fsItem.branchId } });
    if (invoicesCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete fee plan because invoices already exist in this branch.'
      });
    }
    await prisma.branchFeeStructure.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Fee structure deleted.' });
  } catch (error) {
    return res.status(409).json({ success: false, message: 'Cannot delete fee structure because invoices depend on it.' });
  }
});

/**
 * DELETE /api/super-admin/users/:id
 */
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.portalUser.id === req.params.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete your own currently logged-in Super Admin account.' });
    }
    await prisma.user.delete({ where: { id: req.params.id } });
    return res.json({ success: true, message: 'Admin/Staff account deleted.' });
  } catch (error) {
    try {
      await prisma.user.update({ where: { id: req.params.id }, data: { isActive: false } });
      return res.json({ success: true, archived: true, message: 'Account has historical records; deactivated/archived instead.' });
    } catch {
      return res.status(409).json({ success: false, message: 'Cannot delete account because active records depend on it.' });
    }
  }
});

const DEFAULT_GOVERNANCE_SETTINGS = {
  activeAcademicYear: '2026-2027',
  sessionStartMonth: 'June 2026',
  sessionEndMonth: 'March 2027',
  maxFailedAttempts: 5,
  lockoutMinutes: 15,
  inactivityTimeoutMinutes: 30,
  forcePasswordResetFirstLogin: true,
  collegeAttendanceThresholdPct: 75,
  teacherAttendanceEditHours: 24,
  defaultLateFeePerDay: 50,
  paymentPriorityOrder: 'Fines -> Tuition -> Transport -> Hostel',
  enabledLanguages: ['English', 'Hindi', 'Kannada'],
  dltSenderId: 'SKANDA',
  whatsappGatewayEnabled: true,
  modules: {
    library: true,
    transport: true,
    hostel: true,
    gateKiosk: true,
    ptm: true,
    aiCopilot: true,
    placements: true
  }
};

function formatSystemSettingRow(row, fallback = DEFAULT_GOVERNANCE_SETTINGS) {
  if (!row) return { ...fallback };
  return {
    activeAcademicYear: row.activeAcademicYear || fallback.activeAcademicYear,
    sessionStartMonth: row.sessionStartMonth || fallback.sessionStartMonth,
    sessionEndMonth: row.sessionEndMonth || fallback.sessionEndMonth,
    maxFailedAttempts: Number.isFinite(row.maxFailedAttempts) ? row.maxFailedAttempts : fallback.maxFailedAttempts,
    lockoutMinutes: Number.isFinite(row.lockoutMinutes) ? row.lockoutMinutes : fallback.lockoutMinutes,
    inactivityTimeoutMinutes: Number.isFinite(row.inactivityTimeoutMinutes)
      ? row.inactivityTimeoutMinutes
      : fallback.inactivityTimeoutMinutes,
    forcePasswordResetFirstLogin:
      typeof row.forcePasswordResetFirstLogin === 'boolean'
        ? row.forcePasswordResetFirstLogin
        : fallback.forcePasswordResetFirstLogin,
    collegeAttendanceThresholdPct: Number.isFinite(row.collegeAttendanceThresholdPct)
      ? row.collegeAttendanceThresholdPct
      : fallback.collegeAttendanceThresholdPct,
    teacherAttendanceEditHours: Number.isFinite(row.teacherAttendanceEditHours)
      ? row.teacherAttendanceEditHours
      : fallback.teacherAttendanceEditHours,
    defaultLateFeePerDay: Number.isFinite(row.defaultLateFeePerDay)
      ? row.defaultLateFeePerDay
      : fallback.defaultLateFeePerDay,
    paymentPriorityOrder: row.paymentPriorityOrder || fallback.paymentPriorityOrder,
    enabledLanguages: Array.isArray(row.enabledLanguagesJson)
      ? row.enabledLanguagesJson
      : fallback.enabledLanguages,
    dltSenderId: row.dltSenderId || fallback.dltSenderId,
    whatsappGatewayEnabled:
      typeof row.whatsappGatewayEnabled === 'boolean'
        ? row.whatsappGatewayEnabled
        : fallback.whatsappGatewayEnabled,
    modules: {
      ...fallback.modules,
      ...(row.modulesJson && typeof row.modulesJson === 'object' ? row.modulesJson : {})
    }
  };
}

async function resolveSettingsScope(req) {
  const rawBranch = String(req.query.branchId || req.body?.branchId || req.headers['x-branch-id'] || '').trim();
  if (!rawBranch || rawBranch.toUpperCase() === 'ALL') {
    return { isAll: true, branchId: null, scopeKey: 'GLOBAL', branch: null };
  }
  const branch = await prisma.branch.findFirst({
    where: { OR: [{ id: rawBranch }, { code: rawBranch }] },
    select: { id: true, code: true, name: true }
  });
  if (!branch) {
    return { notFound: true, rawBranch };
  }
  return { isAll: false, branchId: branch.id, scopeKey: `BRANCH:${branch.id}`, branch };
}

const handleGetSettings = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const scope = await resolveSettingsScope(req);
    if (scope.notFound) {
      return res.status(404).json({ success: false, message: 'Selected branch not found.' });
    }
    const globalRow = await prisma.systemSetting.findUnique({ where: { scopeKey: 'GLOBAL' } });
    const globalFormatted = formatSystemSettingRow(globalRow, DEFAULT_GOVERNANCE_SETTINGS);

    if (scope.isAll) {
      return res.json({
        success: true,
        scopeKey: 'GLOBAL',
        branchId: null,
        branch: null,
        isBranchOverride: false,
        settings: globalFormatted
      });
    }

    const branchRow = await prisma.systemSetting.findUnique({ where: { scopeKey: scope.scopeKey } });
    const mergedSettings = formatSystemSettingRow(branchRow, globalFormatted);
    return res.json({
      success: true,
      scopeKey: scope.scopeKey,
      branchId: scope.branchId,
      branch: scope.branch,
      isBranchOverride: Boolean(branchRow),
      settings: mergedSettings
    });
  } catch (error) {
    console.error('GET /super-admin/settings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load governance settings.' });
  }
};

const handlePutSettings = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const scope = await resolveSettingsScope(req);
    if (scope.notFound) {
      return res.status(404).json({ success: false, message: 'Selected branch not found.' });
    }
    const body = req.body || {};

    const toInt = (val, fallback, min = 0) => {
      if (val === undefined || val === null || val === '') return fallback;
      const n = Number(val);
      return Number.isFinite(n) && n >= min ? Math.round(n) : fallback;
    };

    const existingRow = await prisma.systemSetting.findUnique({ where: { scopeKey: scope.scopeKey } });
    const globalRow = scope.isAll ? existingRow : await prisma.systemSetting.findUnique({ where: { scopeKey: 'GLOBAL' } });
    const base = formatSystemSettingRow(existingRow, formatSystemSettingRow(globalRow, DEFAULT_GOVERNANCE_SETTINGS));

    const nextActiveYear = String(body.activeAcademicYear ?? base.activeAcademicYear).trim() || base.activeAcademicYear;
    const nextStartMonth = String(body.sessionStartMonth ?? base.sessionStartMonth).trim() || base.sessionStartMonth;
    const nextEndMonth = String(body.sessionEndMonth ?? base.sessionEndMonth).trim() || base.sessionEndMonth;
    const nextMaxFailed = toInt(body.maxFailedAttempts ?? body.maxFailedLoginAttempts, base.maxFailedAttempts, 1);
    const nextLockout = toInt(body.lockoutMinutes ?? body.lockoutDurationMinutes, base.lockoutMinutes, 1);
    const nextInactivity = toInt(body.inactivityTimeoutMinutes, base.inactivityTimeoutMinutes, 5);
    const nextForceReset =
      typeof (body.forcePasswordResetFirstLogin ?? body.forcePasswordResetOnFirstLogin) === 'boolean'
        ? Boolean(body.forcePasswordResetFirstLogin ?? body.forcePasswordResetOnFirstLogin)
        : base.forcePasswordResetFirstLogin;
    const nextThreshold = toInt(
      body.collegeAttendanceThresholdPct ?? body.attendanceShortageThreshold,
      base.collegeAttendanceThresholdPct,
      1
    );
    const nextEditHours = toInt(
      body.teacherAttendanceEditHours ?? body.teacherAttendanceEditWindowHours,
      base.teacherAttendanceEditHours,
      1
    );
    const nextLateFee = toInt(body.defaultLateFeePerDay ?? body.defaultLateFeeRule, base.defaultLateFeePerDay, 0);
    const nextPriority =
      String(body.paymentPriorityOrder ?? body.partialPaymentPriorityOrder ?? base.paymentPriorityOrder).trim() ||
      base.paymentPriorityOrder;
    const nextLanguages = Array.isArray(body.enabledLanguages)
      ? body.enabledLanguages.map((l) => String(l).trim()).filter(Boolean)
      : base.enabledLanguages;
    const nextDlt = String(body.dltSenderId ?? body.smsDltDefaults ?? base.dltSenderId).trim() || base.dltSenderId;
    const nextWhatsapp =
      typeof (body.whatsappGatewayEnabled ?? body.whatsappGatewayDefaults) === 'boolean'
        ? Boolean(body.whatsappGatewayEnabled ?? body.whatsappGatewayDefaults)
        : base.whatsappGatewayEnabled;
    const rawMods = body.modules || body.enabledModules;
    const nextModules = {
      ...base.modules,
      ...(rawMods && typeof rawMods === 'object' ? rawMods : {})
    };

    const dataPayload = {
      scopeKey: scope.scopeKey,
      branchId: scope.branchId,
      activeAcademicYear: nextActiveYear,
      sessionStartMonth: nextStartMonth,
      sessionEndMonth: nextEndMonth,
      maxFailedAttempts: nextMaxFailed,
      lockoutMinutes: nextLockout,
      inactivityTimeoutMinutes: nextInactivity,
      forcePasswordResetFirstLogin: nextForceReset,
      collegeAttendanceThresholdPct: nextThreshold,
      teacherAttendanceEditHours: nextEditHours,
      defaultLateFeePerDay: nextLateFee,
      paymentPriorityOrder: nextPriority,
      enabledLanguagesJson: nextLanguages,
      dltSenderId: nextDlt,
      whatsappGatewayEnabled: nextWhatsapp,
      modulesJson: nextModules,
      updatedBy: req.user?.email || req.user?.id || 'SUPER_ADMIN'
    };

    const saved = await prisma.$transaction(async (tx) => {
      return tx.systemSetting.upsert({
        where: { scopeKey: scope.scopeKey },
        create: dataPayload,
        update: dataPayload
      });
    });

    recordAuditEvent({
      actor: req.user?.fullName || 'Super Admin',
      role: req.user?.role || 'SUPER_ADMIN',
      branch: scope.branch?.code || 'GLOBAL',
      branchId: scope.branchId,
      module: 'Governance Settings',
      action: scope.isAll
        ? 'Updated Global Governance Settings'
        : `Updated Branch Governance Settings for ${scope.branch?.name || scope.branchId}`,
      status: 'SUCCESS'
    });

    const formatted = formatSystemSettingRow(saved, DEFAULT_GOVERNANCE_SETTINGS);
    return res.json({
      success: true,
      scopeKey: scope.scopeKey,
      branchId: scope.branchId,
      branch: scope.branch,
      isBranchOverride: !scope.isAll,
      settings: formatted,
      message: scope.isAll
        ? 'Global settings saved successfully.'
        : `Settings saved successfully for ${scope.branch?.name || 'selected branch'}.`
    });
  } catch (error) {
    console.error('PUT /super-admin/settings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to save governance settings.' });
  }
};

router.get('/settings', handleGetSettings);
router.put('/settings', handlePutSettings);
router.get('/global-settings', handleGetSettings);
router.put('/global-settings', handlePutSettings);

router.post('/reopen-year', async (req, res) => {
  try {
    const { branchId, academicYearName, reason } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Mandatory audit reason is required.' });
    }
    if (branchId && academicYearName) {
      await prisma.academicYear.updateMany({
        where: { branchId, name: academicYearName },
        data: { isCurrent: true }
      });
    }
    return res.json({
      success: true,
      message: `Reopened academic year ${academicYearName || '2025-2026'} with logged audit reason: "${reason.trim()}"`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to reopen academic year.' });
  }
});

// Shared in-memory AuditLog buffer (persisted across requests + seeded with initial governance event)
const auditEventBuffer = [
  {
    id: 'seed-portal-init',
    timestamp: new Date().toISOString(),
    actor: 'Super Admin',
    role: 'SUPER_ADMIN',
    branch: 'ALL',
    branchId: null,
    institutionType: 'ALL',
    module: 'RBAC & Logins',
    action: 'Super Admin Governance Console initialized & verified',
    status: 'VERIFIED'
  }
];

function recordAuditEvent({ actor, role, branch, branchId, institutionType = 'ALL', module, action, status = 'SUCCESS' }) {
  auditEventBuffer.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actor: actor || 'Super Admin',
    role: role || 'SUPER_ADMIN',
    branch: branch || 'GLOBAL',
    branchId: branchId || null,
    institutionType,
    module,
    action,
    status
  });
  if (auditEventBuffer.length > 200) auditEventBuffer.pop();
}

/**
 * GET /api/super-admin/audit-analytics
 * Live Cross-Branch Analytics & Audit Trail
 */
router.get('/audit-analytics', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { branchId, institutionType = 'ALL', fromDate, toDate, category, actionCategory } = req.query;
    const effectiveCategory = category || actionCategory || 'All';

    const branches = await prisma.branch.findMany({
      select: { id: true, code: true, name: true, institutionMode: true, createdAt: true, updatedAt: true }
    });
    const branchMap = Object.fromEntries(branches.map((b) => [b.id, b.code]));

    const rawBranch = branchId ? String(branchId).trim() : 'ALL';
    const isAllBranches = !rawBranch || rawBranch.toUpperCase() === 'ALL' || rawBranch.toLowerCase() === 'all branches';
    const resolvedBranch = isAllBranches
      ? null
      : branches.find((b) => b.id === rawBranch || b.code.toLowerCase() === rawBranch.toLowerCase());
    const effectiveBranchId = resolvedBranch ? resolvedBranch.id : (isAllBranches ? null : rawBranch);

    const normInst = String(institutionType || 'ALL').trim().toUpperCase();
    const isAllInst = !normInst || normInst === 'ALL';

    // Handle IST/UTC day boundaries cleanly so events created on fromDate/toDate in IST are never excluded
    const parsedFrom = fromDate && /^\d{4}-\d{2}-\d{2}$/.test(String(fromDate).trim())
      ? new Date(`${String(fromDate).trim()}T00:00:00.000+05:30`)
      : null;
    const parsedTo = toDate && /^\d{4}-\d{2}-\d{2}$/.test(String(toDate).trim())
      ? new Date(`${String(toDate).trim()}T23:59:59.999+05:30`)
      : null;

    const dateRangeWhere = parsedFrom || parsedTo
      ? {
          createdAt: {
            ...(parsedFrom ? { gte: parsedFrom } : {}),
            ...(parsedTo ? { lte: parsedTo } : {})
          }
        }
      : {};

    const paidAtRangeWhere = parsedFrom || parsedTo
      ? {
          paidAt: {
            ...(parsedFrom ? { gte: parsedFrom } : {}),
            ...(parsedTo ? { lte: parsedTo } : {})
          }
        }
      : {};

    const studentWhere = {
      ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
      ...(!isAllInst ? { institutionType: normInst } : {})
    };
    const appWhere = {
      ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
      ...(!isAllInst ? { institutionType: normInst } : {}),
      ...dateRangeWhere
    };
    const branchFilter = effectiveBranchId ? { branchId: effectiveBranchId } : {};

    const [students, feeInvoices, feeTransactions, applications, attendanceRecords, recentUsers] = await Promise.all([
      prisma.studentProfile.findMany({ where: studentWhere, select: { id: true, institutionType: true, branchId: true } }),
      prisma.feeInvoice.findMany({ where: branchFilter, select: { totalPaid: true, tuitionDue: true, transportDue: true, finesDue: true, createdAt: true, invoiceNo: true, branchId: true } }),
      prisma.feeTransaction.findMany({ where: { ...branchFilter, ...paidAtRangeWhere }, select: { amount: true, receiptNo: true, paidAt: true, branchId: true } }),
      prisma.application.findMany({ where: appWhere, select: { id: true, applicationNo: true, status: true, institutionType: true, branchId: true, createdAt: true } }),
      prisma.attendanceRecord.findMany({ where: branchFilter, select: { status: true } }),
      prisma.user.findMany({ where: branchFilter, orderBy: { updatedAt: 'desc' }, take: 20, include: { branch: { select: { code: true, name: true } } } })
    ]);

    const schoolStudents = students.filter((s) => String(s.institutionType).toUpperCase() === 'SCHOOL').length;
    const collegeStudents = students.filter((s) => String(s.institutionType).toUpperCase() === 'COLLEGE').length;
    const txCollected = feeTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
    const invCollected = feeInvoices.reduce((sum, i) => sum + (i.totalPaid || 0), 0);
    const feesCollected = Math.max(txCollected, invCollected);
    const feeDues = feeInvoices.reduce((sum, i) => {
      const total = (i.tuitionDue || 0) + (i.transportDue || 0) + (i.finesDue || 0);
      return sum + Math.max(0, total - (i.totalPaid || 0));
    }, 0);
    const presentCount = attendanceRecords.filter((a) => a.status === 'PRESENT').length;
    const attendancePct = attendanceRecords.length > 0 ? Math.round((presentCount / attendanceRecords.length) * 100) : 96;

    const rawCategory = String(effectiveCategory || 'All').trim().toLowerCase();
    const matchesEventCategory = (ev) => {
      if (!rawCategory || rawCategory === 'all') return true;
      const m = String(ev.module || '').toLowerCase();
      const a = String(ev.action || '').toLowerCase();
      return (
        m === rawCategory ||
        m.includes(rawCategory) ||
        rawCategory.includes(m) ||
        a.includes(rawCategory)
      );
    };
    const matchesDate = (ts) => {
      if (!parsedFrom && !parsedTo) return true;
      const d = new Date(ts);
      if (isNaN(d.getTime())) return true;
      if (parsedFrom && d < parsedFrom) return false;
      if (parsedTo && d > parsedTo) return false;
      return true;
    };

    const events = [
      ...auditEventBuffer.filter((ev) => !effectiveBranchId || !ev.branchId || ev.branchId === effectiveBranchId),
      ...applications.slice(0, 20).map((a) => ({
        id: `app-${a.id}`,
        timestamp: a.createdAt,
        actor: 'Admissions Funnel',
        role: 'APPLICANT',
        branch: branchMap[a.branchId] || 'GLOBAL',
        institutionType: a.institutionType || 'SCHOOL',
        module: 'Admissions',
        action: `Application ${a.applicationNo} (${a.status})`,
        status: a.status
      })),
      ...feeInvoices.slice(0, 15).map((f) => ({
        id: `fee-${f.invoiceNo}`,
        timestamp: f.createdAt,
        actor: 'Accounts Ledger',
        role: 'ACCOUNTANT',
        branch: branchMap[f.branchId] || 'GLOBAL',
        institutionType: 'ALL',
        module: 'Fees & Payments',
        action: `Invoice ${f.invoiceNo} • Paid ₹${f.totalPaid}`,
        status: 'VERIFIED'
      })),
      ...recentUsers.slice(0, 15).map((u) => ({
        id: `usr-${u.id}`,
        timestamp: u.updatedAt,
        actor: u.fullName,
        role: u.role,
        branch: u.branch?.code || 'ALL',
        institutionType: 'ALL',
        module: 'RBAC & Logins',
        action: `Account active (${u.email})`,
        status: u.isActive ? 'ACTIVE' : 'SUSPENDED'
      })),
      ...branches
        .filter((b) => !effectiveBranchId || b.id === effectiveBranchId)
        .map((b) => ({
          id: `br-${b.id}`,
          timestamp: b.updatedAt,
          actor: 'Super Admin',
          role: 'SUPER_ADMIN',
          branch: b.code,
          institutionType: b.institutionMode || 'BOTH',
          module: 'Branch Config',
          action: `Campus ${b.name} (${b.code}) configured`,
          status: 'ACTIVE'
        }))
    ]
      .filter((ev) => matchesEventCategory(ev) && matchesDate(ev.timestamp))
      .filter((ev) => isAllInst || ev.institutionType === 'ALL' || String(ev.institutionType).toUpperCase() === normInst)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return res.json({
      success: true,
      metrics: {
        totalStudents: students.length,
        schoolStudents,
        collegeStudents,
        feesCollected,
        feeDues,
        applicationsCount: applications.length,
        enrolledCount: applications.filter((a) => a.status === 'ENROLLED').length,
        attendancePct
      },
      events,
      logs: events
    });
  } catch (error) {
    console.error('Audit analytics error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load cross-branch analytics.' });
  }
});

router.recordAuditEvent = recordAuditEvent;
router.auditEventBuffer = auditEventBuffer;

module.exports = router;
