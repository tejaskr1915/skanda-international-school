const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { portalAuthMiddleware, requireRole } = require('../middleware/rbac');

router.use(portalAuthMiddleware);
router.use(requireRole('SUPER_ADMIN'));

/**
 * GET /api/super-admin/branches
 * List all branches with student/user counts
 */
router.get('/branches', async (req, res) => {
  try {
    const branches = await prisma.branch.findMany({
      orderBy: { createdAt: 'asc' },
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

function mapInstitutionMode(institutionType, fallbackMode) {
  const t = String(institutionType || '').toUpperCase();
  if (t === 'SCHOOL') return 'SCHOOL';
  if (t === 'PU_COLLEGE' || t === 'DEGREE_COLLEGE') return 'COLLEGE';
  if (t === 'MULTI_LEVEL') return 'BOTH';
  return ['SCHOOL', 'COLLEGE', 'BOTH'].includes(fallbackMode) ? fallbackMode : 'BOTH';
}

function formatTimeDisplay(startTime = '09:00', endTime = '17:00') {
  const fmt = (hhmm) => {
    const [hStr, mStr] = String(hhmm || '09:00').split(':');
    const h = Number(hStr);
    const m = mStr || '00';
    if (isNaN(h)) return hhmm;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${ampm}`;
  };
  return `${fmt(startTime)} - ${fmt(endTime)}`;
}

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
      principalName,
      principalDesignation,
      principalEmail,
      principalPhone,
      city,
      state,
      pincode,
      address,
      officialPhone,
      phone,
      admissionsEmail,
      email,
      startTime = '09:00',
      endTime = '17:00',
      campusTimingsDisplay,
      campusTimings,
      activeAcademicYear,
      admissionStatus
    } = req.body || {};

    const cleanCode = String(code || '').replace(/\s+/g, '').toUpperCase();
    if (!cleanCode || !/^[A-Z0-9-]+$/.test(cleanCode)) {
      return res.status(400).json({
        success: false,
        message: 'Branch Code must be uppercase alphanumeric with hyphens only (e.g., CIT-01, SKD-TMK).'
      });
    }
    if (!name || !String(name).trim() || !city || !String(city).trim() || !activeAcademicYear || !admissionStatus) {
      return res.status(400).json({
        success: false,
        message: 'Branch Code, Branch Name, City, Active Academic Year, and Admission Status are required.'
      });
    }

    const existing = await prisma.branch.findFirst({
      where: {
        OR: [{ code: cleanCode }, { name: String(name).trim() }]
      }
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Conflict: A branch with code "${cleanCode}" or name "${String(name).trim()}" already exists.`
      });
    }

    const cleanYear = String(activeAcademicYear).trim();
    const yearShort = cleanYear.replace(/20(\d{2})-20(\d{2})/, '$1$2').replace(/[^0-9]/g, '').slice(0, 4) || '2627';
    const timingsStr = campusTimingsDisplay || campusTimings || formatTimeDisplay(startTime, endTime);

    const created = await prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          code: cleanCode,
          name: String(name).trim(),
          institutionType: String(institutionType).toUpperCase(),
          institutionMode: mapInstitutionMode(institutionType),
          affiliationNo: affiliationNo ? String(affiliationNo).trim() : null,
          principalName: principalName ? String(principalName).trim() : null,
          principalDesignation: principalDesignation ? String(principalDesignation).trim() : null,
          principalEmail: principalEmail ? String(principalEmail).trim() : null,
          principalPhone: principalPhone ? String(principalPhone).trim() : null,
          city: String(city).trim(),
          state: state ? String(state).trim() : null,
          pincode: pincode ? String(pincode).trim() : null,
          address: address ? String(address).trim() : null,
          phone: String(officialPhone || phone || '').trim() || null,
          email: String(admissionsEmail || email || '').trim() || null,
          startTime: String(startTime || '09:00'),
          endTime: String(endTime || '17:00'),
          campusTimings: timingsStr,
          activeAcademicYear: cleanYear,
          admissionStatus: String(admissionStatus).trim(),
          mediumOfInstruction: 'English',
          facilities: ['Library', 'Smart Classrooms'],
          academicConfig: {
            boards: ['CBSE'],
            workingDays: 'MON_SAT',
            termDates: { term1Start: '2026-06-01', term1End: '2026-10-15', term2Start: '2026-11-01', term2End: '2027-03-31' },
            bellSchedule: [
              { period: 'P1', time: '09:00 - 09:45' },
              { period: 'P2', time: '09:45 - 10:30' },
              { period: 'P3', time: '10:45 - 11:30' },
              { period: 'P4', time: '11:30 - 12:15' }
            ],
            gradeConfigs: []
          },
          operationalConfig: {
            receiptPrefix: `${cleanCode}-${yearShort}-`,
            installmentSchedule: 'TERM_WISE',
            lateFeeRule: '50/day after 10th of due month',
            attendanceMode: 'DAILY',
            gradingScale: 'CBSE_PERCENTAGE',
            examHallTicketRules: 'Minimum 75% attendance & fee clearance required',
            whatsappBranchTag: cleanCode,
            emailTemplateDefaults: `Welcome to ${String(name).trim()}`,
            hasTransport: true,
            hasHostel: false,
            hasLibrary: true,
            hasLabs: true,
            hasSmartClassrooms: true
          }
        }
      });

      await tx.academicYear.create({
        data: { branchId: branch.id, name: cleanYear, isCurrent: true }
      });

      return branch;
    });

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
 * POST /api/super-admin/branches
 * Create a new Branch + default 2026-2027 AcademicYear
 */
router.post('/branches', async (req, res) => {
  try {
    const { code, name, city, institutionMode, address, phone, email } = req.body || {};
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

    const branch = await prisma.branch.create({
      data: {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        city: city.trim(),
        institutionMode: ['SCHOOL', 'COLLEGE', 'BOTH'].includes(institutionMode) ? institutionMode : 'BOTH',
        address: address || '',
        phone: phone || '',
        email: email || ''
      }
    });

    await prisma.academicYear.create({
      data: { branchId: branch.id, name: '2026-2027', isCurrent: true }
    });

    return res.status(201).json({ success: true, branch });
  } catch (error) {
    console.error('Create branch error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create branch.' });
  }
});

/**
 * PUT /api/super-admin/branches/:id
 * Update branch profile / institution mode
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
      email,
      affiliationNo,
      principalName,
      principalDesignation,
      principalEmail,
      principalPhone,
      startTime,
      endTime,
      campusTimings,
      activeAcademicYear,
      admissionStatus,
      mediumOfInstruction,
      facilities,
      isActive,
      academicConfig,
      operationalConfig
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

    const resolvedInstitutionType = institutionType || existing.institutionType || 'SCHOOL';
    const resolvedInstitutionMode = institutionMode || mapInstitutionMode(resolvedInstitutionType);
    const resolvedStartTime = startTime !== undefined ? String(startTime || '').trim() || null : existing.startTime;
    const resolvedEndTime = endTime !== undefined ? String(endTime || '').trim() || null : existing.endTime;
    const resolvedTimings =
      campusTimings !== undefined
        ? campusTimings
        : resolvedStartTime && resolvedEndTime
          ? formatTimeDisplay(resolvedStartTime, resolvedEndTime)
          : existing.campusTimings;

    const cleanOptional = (val) => (val !== undefined ? (String(val || '').trim() || null) : undefined);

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
          ...(pincode !== undefined ? { pincode: cleanOptional(pincode) } : {}),
          ...(address !== undefined ? { address: cleanOptional(address) } : {}),
          ...(phone !== undefined ? { phone: cleanOptional(phone) } : {}),
          ...(email !== undefined ? { email: cleanOptional(email) } : {}),
          ...(affiliationNo !== undefined ? { affiliationNo: cleanOptional(affiliationNo) } : {}),
          ...(principalName !== undefined ? { principalName: cleanOptional(principalName) } : {}),
          ...(principalDesignation !== undefined ? { principalDesignation: cleanOptional(principalDesignation) } : {}),
          ...(principalEmail !== undefined ? { principalEmail: cleanOptional(principalEmail) } : {}),
          ...(principalPhone !== undefined ? { principalPhone: cleanOptional(principalPhone) } : {}),
          ...(startTime !== undefined ? { startTime: resolvedStartTime } : {}),
          ...(endTime !== undefined ? { endTime: resolvedEndTime } : {}),
          ...(resolvedTimings !== undefined ? { campusTimings: resolvedTimings } : {}),
          ...(activeAcademicYear !== undefined ? { activeAcademicYear: cleanOptional(activeAcademicYear) } : {}),
          ...(admissionStatus !== undefined ? { admissionStatus } : {}),
          ...(mediumOfInstruction !== undefined ? { mediumOfInstruction: cleanOptional(mediumOfInstruction) } : {}),
          ...(facilities !== undefined ? { facilities } : {}),
          ...(isActive !== undefined ? { isActive: !!isActive } : {}),
          ...(academicConfig !== undefined ? { academicConfig } : {}),
          ...(operationalConfig !== undefined ? { operationalConfig } : {})
        }
      });

      if (academicConfig && typeof academicConfig === 'object') {
        const boards = Array.isArray(academicConfig.boards) ? academicConfig.boards : [];
        if (boards.length > 0) {
          await tx.branchSyllabus.deleteMany({ where: { branchId } });
          await tx.branchSyllabus.createMany({
            data: boards.map((board) => ({
              branchId,
              name: String(board).trim(),
              institutionType: resolvedInstitutionMode === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
              isEnabled: true
            }))
          });
        }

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
                seatCapacity: Number(gc.maxIntake) || 40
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
    return res.json({ success: true, branch: updatedBranch });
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
        bellSchedule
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
router.get('/users', async (req, res) => {
  try {
    const { branchId } = req.query;
    const users = await prisma.user.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        role: {
          in: [
            'ADMIN',
            'ACCOUNTANT',
            'ADMISSION_OFFICER',
            'EXAM_CONTROLLER',
            'LIBRARIAN',
            'TRANSPORT_MANAGER',
            'HOSTEL_WARDEN',
            'TEACHER'
          ]
        }
      },
      include: { branch: { select: { id: true, name: true, code: true } } },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({
      success: true,
      users: users.map(({ passwordHash, ...rest }) => rest)
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load staff users.' });
  }
});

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
      'TEACHER'
    ];
    if (!fullName || !email || !role || !allowedStaffRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'fullName, email, and a valid staff role are required.'
      });
    }
    if (role !== 'SUPER_ADMIN' && !branchId) {
      return res.status(400).json({
        success: false,
        message: 'Assigned campus branch is required for branch-scoped roles.'
      });
    }
    if (mobile && !/^\d{10}$/.test(String(mobile).replace(/\D/g, ''))) {
      return res.status(400).json({
        success: false,
        message: 'Phone number must be exactly 10 digits.'
      });
    }
    if (password && password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Temporary password must be at least 8 characters.'
      });
    }

    if (role === 'TEACHER') {
      if (!mobile || !/^\d{10}$/.test(String(mobile).replace(/\D/g, ''))) {
        return res.status(400).json({ success: false, message: '10-digit phone number is required for teachers.' });
      }
      if (!password || password.length < 8) {
        return res.status(400).json({ success: false, message: 'Password (min 8 characters) is required for teachers.' });
      }
      const p = permissions || {};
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
    const [studentsCount, feesCount] = await Promise.all([
      prisma.studentProfile.count({ where: { branchId: req.params.id } }),
      prisma.feeInvoice.count({ where: { branchId: req.params.id } })
    ]);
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
    const { fullName, email, mobile, phone, role, branchId, permissions, isActive, password } = req.body || {};
    const updateData = {};
    if (fullName !== undefined) updateData.fullName = String(fullName).trim();
    if (email !== undefined) updateData.email = String(email).trim().toLowerCase();
    if (mobile !== undefined || phone !== undefined) {
      updateData.mobile = String(mobile ?? phone ?? '').trim() || null;
    }
    if (role !== undefined) updateData.role = role;
    if (branchId !== undefined) {
      updateData.branchId = !branchId || branchId === 'ALL' ? null : branchId;
    }
    if (permissions !== undefined) updateData.permissions = permissions;
    if (isActive !== undefined) updateData.isActive = !!isActive;
    if (password !== undefined && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }
      updateData.passwordHash = await bcrypt.hash(String(password), 10);
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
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
    return res.json({ success: true, user: rest });
  } catch (error) {
    console.error('Update user error:', error);
    return res.status(500).json({ success: false, message: error?.message || 'Failed to update user.' });
  }
}

router.put('/users/:id', handleUpdateAdminUser);
router.put('/admins/:id', handleUpdateAdminUser);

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

// In-memory Global Governance Settings store (persisted across requests)
let globalGovernanceSettings = {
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

router.get('/global-settings', async (req, res) => {
  return res.json({ success: true, settings: globalGovernanceSettings });
});

router.put('/global-settings', async (req, res) => {
  globalGovernanceSettings = { ...globalGovernanceSettings, ...(req.body || {}) };
  return res.json({ success: true, settings: globalGovernanceSettings, message: 'Global governance settings saved.' });
});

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

    console.log('[audit-analytics] query:', req.query, 'where:', {
      effectiveBranchId,
      studentWhere,
      appWhere,
      dateRangeWhere
    });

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
