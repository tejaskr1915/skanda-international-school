const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const prisma = require('../db');
const {
  portalAuthMiddleware,
  requireRole,
  enforceBranchScope,
  resolveBranchId
} = require('../middleware/rbac');

const THIRD_LANGUAGE_CHOICES = [
  'Hindi',
  'Sanskrit',
  'State Language',
  'French',
  'German',
  'Spanish',
  'Japanese',
  'Urdu',
  'Arabic',
  'Other'
];

function setNoStore(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

function normalizeCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Helper: Resolve effective branch offerings for a branchId.
 * Returns null if branchId is omitted or branch has no BranchAcademicOffering rows yet (falls back to global defaults).
 */
async function getBranchOfferingsMap(branchId) {
  if (!branchId) return null;
  const rows = await prisma.branchAcademicOffering.findMany({
    where: { branchId }
  });
  if (rows.length === 0) return null;
  return rows;
}

// ============================================================================
// 1. PUBLIC / APPLICANT READ APIS
// ============================================================================

/**
 * GET /api/catalogue/states
 * All 28 Indian States + 8 Union Territories with default state board & regional language.
 */
router.get('/states', async (req, res) => {
  try {
    const states = await prisma.stateUT.findMany({
      where: { isActive: true },
      orderBy: [{ type: 'asc' }, { name: 'asc' }]
    });
    return res.json({ success: true, states });
  } catch (err) {
    console.error('GET /catalogue/states error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load States & Union Territories.' });
  }
});

/**
 * GET /api/catalogue/programmes?branchId=...
 */
router.get('/programmes', async (req, res) => {
  try {
    const branchId = String(req.query.branchId || '').trim() || null;
    if (branchId) setNoStore(res);

    const allProgrammes = await prisma.academicProgramme.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' }
    });

    if (!branchId) {
      return res.json({ success: true, programmes: allProgrammes });
    }

    const offerings = await getBranchOfferingsMap(branchId);
    if (!offerings) {
      // Fallback: filter by Branch.institutionType if offerings haven't been explicitly saved yet
      const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { institutionType: true }
      });
      const inst = String(branch?.institutionType || 'MULTI_LEVEL').toUpperCase();
      const filtered = allProgrammes.filter((p) => {
        if (inst === 'SCHOOL') return ['PRE_PRIMARY', 'PRIMARY', 'SECONDARY', 'SENIOR_SECONDARY_PU'].includes(p.code);
        if (inst === 'PU_COLLEGE') return p.code === 'SENIOR_SECONDARY_PU';
        if (inst === 'DEGREE_COLLEGE') return ['UG', 'PG'].includes(p.code);
        return true;
      });
      return res.json({ success: true, programmes: filtered });
    }

    const enabledProgIds = new Set(offerings.filter((o) => o.isEnabled).map((o) => o.programmeId));
    const filtered = allProgrammes.filter((p) => enabledProgIds.has(p.id));
    return res.json({ success: true, programmes: filtered.length > 0 ? filtered : allProgrammes });
  } catch (err) {
    console.error('GET /catalogue/programmes error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load academic programmes.' });
  }
});

/**
 * GET /api/catalogue/boards?programmeCode=...&stateUtId=...&branchId=...
 */
router.get('/boards', async (req, res) => {
  try {
    const programmeCode = String(req.query.programmeCode || '').trim().toUpperCase();
    const stateUtId = String(req.query.stateUtId || '').trim() || null;
    const branchId = String(req.query.branchId || '').trim() || null;
    if (branchId) setNoStore(res);

    const isCollege = ['UG', 'PG'].includes(programmeCode);
    const categories = isCollege ? ['UNIVERSITY', 'AUTONOMOUS'] : ['SCHOOL_BOARD'];

    const [boards, stateRecord, programme] = await Promise.all([
      prisma.educationBoard.findMany({
        where: { isActive: true, category: { in: categories } },
        orderBy: [{ isStateBoard: 'asc' }, { name: 'asc' }]
      }),
      stateUtId ? prisma.stateUT.findUnique({ where: { id: stateUtId } }) : null,
      programmeCode ? prisma.academicProgramme.findUnique({ where: { code: programmeCode } }) : null
    ]);

    let resultBoards = boards.map((b) => {
      if (b.isStateBoard && stateRecord?.defaultStateBoardName) {
        return {
          ...b,
          displayName: `${stateRecord.defaultStateBoardName}`,
          stateBoardResolved: true
        };
      }
      return { ...b, displayName: b.name, stateBoardResolved: false };
    });

    if (branchId && programme) {
      const offerings = await prisma.branchAcademicOffering.findMany({
        where: { branchId, programmeId: programme.id, isEnabled: true, boardId: { not: null } }
      });
      if (offerings.length > 0) {
        const allowedBoardIds = new Set(offerings.map((o) => o.boardId));
        const filtered = resultBoards.filter((b) => allowedBoardIds.has(b.id));
        if (filtered.length > 0) resultBoards = filtered;
      }
    }

    return res.json({
      success: true,
      boards: resultBoards,
      stateUt: stateRecord
    });
  } catch (err) {
    console.error('GET /catalogue/boards error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load boards and universities.' });
  }
});

/**
 * GET /api/catalogue/courses?programmeCode=...&boardId=...&branchId=...
 */
router.get('/courses', async (req, res) => {
  try {
    const programmeCode = String(req.query.programmeCode || '').trim().toUpperCase();
    const branchId = String(req.query.branchId || '').trim() || null;
    if (branchId) setNoStore(res);

    if (!programmeCode) {
      return res.status(400).json({ success: false, message: 'programmeCode is required.' });
    }

    const programme = await prisma.academicProgramme.findUnique({ where: { code: programmeCode } });
    if (!programme) {
      return res.status(404).json({ success: false, message: 'Programme not found.' });
    }

    const courses = await prisma.courseClass.findMany({
      where: { programmeId: programme.id, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }]
    });

    let offerings = [];
    if (branchId) {
      offerings = await prisma.branchAcademicOffering.findMany({
        where: { branchId, programmeId: programme.id, courseClassId: { not: null } }
      });
    }

    const offeringByCourse = new Map();
    for (const off of offerings) {
      if (off.courseClassId) offeringByCourse.set(off.courseClassId, off);
    }

    const hasExplicitCourseFilter = offerings.some((o) => o.isEnabled);

    const enriched = courses
      .filter((c) => {
        if (!hasExplicitCourseFilter) return true;
        const off = offeringByCourse.get(c.id);
        return off ? off.isEnabled : false;
      })
      .map((c) => {
        const off = offeringByCourse.get(c.id);
        return {
          ...c,
          lateralEntryEnabled: Boolean(off?.lateralEntryEnabled),
          lateralEntryYears: Array.isArray(off?.lateralEntryYearsJson) ? off.lateralEntryYearsJson : [],
          lateralEntryQualifications: Array.isArray(off?.lateralEntryQualificationsJson) ? off.lateralEntryQualificationsJson : [],
          syllabusPdfUrl: off?.syllabusPdfUrl || null,
          textbookListUrl: off?.textbookListUrl || null
        };
      });

    return res.json({ success: true, programme, courses: enriched });
  } catch (err) {
    console.error('GET /catalogue/courses error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load courses and classes.' });
  }
});

/**
 * GET /api/catalogue/streams-specializations?courseClassId=...&programmeCode=...&branchId=...
 */
router.get('/streams-specializations', async (req, res) => {
  try {
    const courseClassId = String(req.query.courseClassId || '').trim() || null;
    const programmeCode = String(req.query.programmeCode || '').trim().toUpperCase();
    const branchId = String(req.query.branchId || '').trim() || null;
    if (branchId) setNoStore(res);

    let programmeId = null;
    if (programmeCode) {
      const prog = await prisma.academicProgramme.findUnique({ where: { code: programmeCode } });
      programmeId = prog?.id || null;
    } else if (courseClassId) {
      const course = await prisma.courseClass.findUnique({ where: { id: courseClassId } });
      programmeId = course?.programmeId || null;
    }

    if (!programmeId) {
      return res.json({ success: true, streams: [], combinations: [], specializations: [] });
    }

    const rows = await prisma.streamSpecialization.findMany({
      where: {
        programmeId,
        isActive: true,
        OR: courseClassId ? [{ courseClassId }, { courseClassId: null }] : undefined
      },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }]
    });

    let filtered = rows;
    if (branchId) {
      const branchOfferings = await prisma.branchAcademicOffering.findMany({
        where: { branchId, programmeId, streamSpecializationId: { not: null } }
      });
      const enabledIds = new Set(branchOfferings.filter((o) => o.isEnabled).map((o) => o.streamSpecializationId));
      if (enabledIds.size > 0) {
        filtered = rows.filter((r) => enabledIds.has(r.id));
      }
    }

    return res.json({
      success: true,
      streams: filtered.filter((r) => r.kind === 'STREAM'),
      combinations: filtered.filter((r) => r.kind === 'COMBINATION'),
      specializations: filtered.filter((r) => r.kind === 'SPECIALIZATION'),
      items: filtered
    });
  } catch (err) {
    console.error('GET /catalogue/streams-specializations error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load streams and specializations.' });
  }
});

/**
 * GET /api/catalogue/curriculum?programmeCode=...&boardId=...&courseClassId=...&streamId=...&stateUtId=...&branchId=...
 */
router.get('/curriculum', async (req, res) => {
  try {
    const programmeCode = String(req.query.programmeCode || '').trim().toUpperCase();
    const boardId = String(req.query.boardId || '').trim() || null;
    const courseClassId = String(req.query.courseClassId || '').trim() || null;
    const streamId = String(req.query.streamId || '').trim() || null;
    const stateUtId = String(req.query.stateUtId || '').trim() || null;
    const branchId = String(req.query.branchId || '').trim() || null;
    if (branchId) setNoStore(res);

    if (!programmeCode) {
      return res.status(400).json({ success: false, message: 'programmeCode is required.' });
    }

    const [programme, course, stream, stateRecord, boardRecord] = await Promise.all([
      prisma.academicProgramme.findUnique({ where: { code: programmeCode } }),
      courseClassId ? prisma.courseClass.findUnique({ where: { id: courseClassId } }) : null,
      streamId ? prisma.streamSpecialization.findUnique({ where: { id: streamId } }) : null,
      stateUtId ? prisma.stateUT.findUnique({ where: { id: stateUtId } }) : null,
      boardId ? prisma.educationBoard.findUnique({ where: { id: boardId } }) : null
    ]);

    if (!programme) {
      return res.status(404).json({ success: false, message: 'Programme not found.' });
    }

    const regionalLanguage = stateRecord?.defaultRegionalLanguage || 'Kannada';

    // Load global defaults + branch overrides
    const allMappings = await prisma.curriculumSubjectMapping.findMany({
      where: {
        programmeId: programme.id,
        OR: [{ branchId: null }, ...(branchId ? [{ branchId }] : [])]
      },
      include: { subject: true },
      orderBy: [{ displayOrder: 'asc' }]
    });

    // Prefer branch overrides when present for the same (subjectId, roleType)
    const relevantMappings = allMappings.filter((m) => {
      const courseMatch = !m.courseClassId || (course && m.courseClassId === course.id);
      const streamMatch = !m.streamSpecializationId || (stream && m.streamSpecializationId === stream.id);
      const boardMatch = !m.boardId || (boardRecord && m.boardId === boardRecord.id);
      return courseMatch && streamMatch && boardMatch;
    });

    const mergedByKey = new Map();
    for (const m of relevantMappings) {
      if (!m.branchId) {
        mergedByKey.set(`${m.roleType}:${m.subjectId}`, m);
      }
    }
    for (const m of relevantMappings) {
      if (m.branchId) {
        mergedByKey.set(`${m.roleType}:${m.subjectId}`, m);
      }
    }

    const activeList = Array.from(mergedByKey.values()).filter((m) => m.isEnabled && m.subject?.isActive);

    const resolveName = (raw) =>
      raw === '__STATE_LANGUAGE__' ? `${regionalLanguage} (State Language)` : raw;

    const coreSubjects = [];
    const secondLanguageOptions = [];
    const additionalSubjects = [];
    const combinationPool = [];

    for (const m of activeList) {
      const item = {
        id: m.subject.id,
        name: resolveName(m.subject.name),
        rawName: m.subject.name,
        category: m.subject.category,
        isLanguage: m.subject.isLanguage
      };
      if (m.roleType === 'CORE') coreSubjects.push(item);
      else if (m.roleType === 'SECOND_LANGUAGE') secondLanguageOptions.push(item);
      else if (m.roleType === 'ADDITIONAL') additionalSubjects.push(item);
      else if (m.roleType === 'COMBINATION_POOL') combinationPool.push(item);
    }

    // Ensure __STATE_LANGUAGE__ is always first in secondLanguageOptions
    secondLanguageOptions.sort((a, b) => {
      if (a.rawName === '__STATE_LANGUAGE__') return -1;
      if (b.rawName === '__STATE_LANGUAGE__') return 1;
      return 0;
    });

    let offering = null;
    if (branchId) {
      offering = await prisma.branchAcademicOffering.findFirst({
        where: {
          branchId,
          programmeId: programme.id,
          ...(course ? { courseClassId: course.id } : {})
        }
      });
    }

    const resolvedBoardName = boardRecord?.isStateBoard && stateRecord?.defaultStateBoardName
      ? stateRecord.defaultStateBoardName
      : boardRecord?.name || programme.name;

    const defaultTextbooks = coreSubjects.map((s, idx) => ({
      slNo: idx + 1,
      subject: s.name,
      bookTitle: `${resolvedBoardName} ${course?.name || programme.name} — ${s.name}`,
      publisher: boardRecord?.code === 'CBSE' ? 'NCERT' : resolvedBoardName
    }));

    return res.json({
      success: true,
      programmeCode: programme.code,
      programmeName: programme.name,
      boardName: resolvedBoardName,
      courseName: course?.name || null,
      classFocusSummary: course?.classFocusSummary || null,
      regionalLanguage,
      requiresSecondLanguage: programme.requiresSecondLanguage && secondLanguageOptions.length > 0,
      coreSubjects,
      secondLanguageOptions,
      additionalSubjects,
      combinationPool,
      thirdLanguageChoices: THIRD_LANGUAGE_CHOICES,
      syllabusPdfUrl: offering?.syllabusPdfUrl || `/api/catalogue/syllabus-pdf?programmeCode=${encodeURIComponent(programme.code)}&courseClassId=${encodeURIComponent(course?.id || '')}&boardId=${encodeURIComponent(boardRecord?.id || '')}&stateUtId=${encodeURIComponent(stateRecord?.id || '')}&branchId=${encodeURIComponent(branchId || '')}`,
      textbookList: Array.isArray(offering?.textbookListJson) && offering.textbookListJson.length > 0
        ? offering.textbookListJson
        : defaultTextbooks
    });
  } catch (err) {
    console.error('GET /catalogue/curriculum error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load curriculum and subjects.' });
  }
});

/**
 * GET /api/catalogue/syllabus-pdf
 * Downloads custom uploaded Syllabus PDF URL or streams a clean generated PDF.
 */
router.get('/syllabus-pdf', async (req, res) => {
  try {
    const programmeCode = String(req.query.programmeCode || 'PRIMARY').trim().toUpperCase();
    const courseClassId = String(req.query.courseClassId || '').trim() || null;
    const boardId = String(req.query.boardId || '').trim() || null;
    const stateUtId = String(req.query.stateUtId || '').trim() || null;
    const branchId = String(req.query.branchId || '').trim() || null;

    const [programme, course, board, stateRecord, branch] = await Promise.all([
      prisma.academicProgramme.findUnique({ where: { code: programmeCode } }),
      courseClassId ? prisma.courseClass.findUnique({ where: { id: courseClassId } }) : null,
      boardId ? prisma.educationBoard.findUnique({ where: { id: boardId } }) : null,
      stateUtId ? prisma.stateUT.findUnique({ where: { id: stateUtId } }) : null,
      branchId ? prisma.branch.findUnique({ where: { id: branchId } }) : null
    ]);

    if (branchId && programme && course) {
      const offering = await prisma.branchAcademicOffering.findFirst({
        where: { branchId, programmeId: programme.id, courseClassId: course.id }
      });
      if (offering?.syllabusPdfUrl && /^https?:\/\//i.test(offering.syllabusPdfUrl)) {
        return res.redirect(offering.syllabusPdfUrl);
      }
    }

    const mappings = programme
      ? await prisma.curriculumSubjectMapping.findMany({
          where: {
            programmeId: programme.id,
            isEnabled: true,
            OR: course ? [{ courseClassId: course.id }, { courseClassId: null }] : [{ courseClassId: null }]
          },
          include: { subject: true },
          orderBy: { displayOrder: 'asc' }
        })
      : [];

    const regionalLanguage = stateRecord?.defaultRegionalLanguage || 'Kannada';
    const boardTitle = board?.isStateBoard && stateRecord?.defaultStateBoardName
      ? stateRecord.defaultStateBoardName
      : board?.name || 'All-India Standard';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Skanda_Syllabus_${programmeCode}_${course?.code || 'ALL'}.pdf"`
    );

    const doc = new PDFDocument({ margin: 48 });
    doc.pipe(res);

    doc.fontSize(18).fillColor('#1D4ED8').text(branch?.name || 'Skanda International School', { align: 'left' });
    doc.fontSize(12).fillColor('#0F172A').text(`Official Academic Syllabus — ${course?.name || programme?.name || programmeCode}`);
    doc.fontSize(10).fillColor('#475569').text(`Board / University: ${boardTitle} | State Regional Language: ${regionalLanguage}`);
    doc.moveDown(1);

    const groups = [
      { title: '1. Core Compulsory Subjects', items: mappings.filter((m) => m.roleType === 'CORE') },
      { title: '2. Second Language Options', items: mappings.filter((m) => m.roleType === 'SECOND_LANGUAGE') },
      { title: '3. Additional / Optional Subjects', items: mappings.filter((m) => m.roleType === 'ADDITIONAL') }
    ];

    for (const g of groups) {
      if (g.items.length === 0) continue;
      doc.fontSize(12).fillColor('#1D4ED8').text(g.title);
      doc.moveDown(0.3);
      const seen = new Set();
      for (const m of g.items) {
        const label = m.subject.name === '__STATE_LANGUAGE__' ? `${regionalLanguage} (State Language)` : m.subject.name;
        if (seen.has(label)) continue;
        seen.add(label);
        doc.fontSize(10).fillColor('#1E293B').text(`• ${label}`, { indent: 14 });
      }
      doc.moveDown(0.8);
    }

    doc.end();
  } catch (err) {
    console.error('GET /catalogue/syllabus-pdf error:', err);
    return res.status(500).json({ success: false, message: 'Failed to generate syllabus PDF.' });
  }
});

/**
 * GET /api/catalogue/textbooks
 */
router.get('/textbooks', async (req, res) => {
  try {
    const programmeCode = String(req.query.programmeCode || 'PRIMARY').trim().toUpperCase();
    const courseClassId = String(req.query.courseClassId || '').trim() || null;
    const boardId = String(req.query.boardId || '').trim() || null;
    const stateUtId = String(req.query.stateUtId || '').trim() || null;
    const branchId = String(req.query.branchId || '').trim() || null;

    const [programme, course, board, stateRecord] = await Promise.all([
      prisma.academicProgramme.findUnique({ where: { code: programmeCode } }),
      courseClassId ? prisma.courseClass.findUnique({ where: { id: courseClassId } }) : null,
      boardId ? prisma.educationBoard.findUnique({ where: { id: boardId } }) : null,
      stateUtId ? prisma.stateUT.findUnique({ where: { id: stateUtId } }) : null
    ]);

    if (branchId && programme && course) {
      const offering = await prisma.branchAcademicOffering.findFirst({
        where: { branchId, programmeId: programme.id, courseClassId: course.id }
      });
      if (offering?.textbookListUrl && /^https?:\/\//i.test(offering.textbookListUrl)) {
        return res.json({ success: true, textbookListUrl: offering.textbookListUrl, textbooks: offering.textbookListJson || [] });
      }
      if (Array.isArray(offering?.textbookListJson) && offering.textbookListJson.length > 0) {
        return res.json({ success: true, textbooks: offering.textbookListJson });
      }
    }

    const coreMappings = programme
      ? await prisma.curriculumSubjectMapping.findMany({
          where: {
            programmeId: programme.id,
            roleType: 'CORE',
            isEnabled: true,
            OR: course ? [{ courseClassId: course.id }, { courseClassId: null }] : [{ courseClassId: null }]
          },
          include: { subject: true },
          orderBy: { displayOrder: 'asc' }
        })
      : [];

    const boardTitle = board?.isStateBoard && stateRecord?.defaultStateBoardName
      ? stateRecord.defaultStateBoardName
      : board?.name || programme?.name || 'Standard';

    const seen = new Set();
    const textbooks = [];
    for (const m of coreMappings) {
      if (seen.has(m.subject.name)) continue;
      seen.add(m.subject.name);
      textbooks.push({
        slNo: textbooks.length + 1,
        subject: m.subject.name,
        bookTitle: `${boardTitle} ${course?.name || programme?.name || ''} — ${m.subject.name}`,
        publisher: board?.code === 'CBSE' ? 'NCERT' : boardTitle
      });
    }

    return res.json({ success: true, boardTitle, courseName: course?.name || programme?.name, textbooks });
  } catch (err) {
    console.error('GET /catalogue/textbooks error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load prescribed textbook list.' });
  }
});

// ============================================================================
// 2. ADMIN CONFIGURATION APIS (JWT + RBAC + Branch Scoped)
// ============================================================================

const adminGuard = [
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'),
  enforceBranchScope
];

router.get('/admin/overview', ...adminGuard, async (req, res) => {
  try {
    setNoStore(res);
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch is required.' });

    const [states, boards, programmes, courses, streams, subjects, offerings, mappings] = await Promise.all([
      prisma.stateUT.findMany({ orderBy: { name: 'asc' } }),
      prisma.educationBoard.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      prisma.academicProgramme.findMany({ orderBy: { displayOrder: 'asc' } }),
      prisma.courseClass.findMany({ orderBy: [{ programmeId: 'asc' }, { displayOrder: 'asc' }] }),
      prisma.streamSpecialization.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }] }),
      prisma.subjectMaster.findMany({ orderBy: { name: 'asc' } }),
      prisma.branchAcademicOffering.findMany({ where: { branchId } }),
      prisma.curriculumSubjectMapping.findMany({
        where: { OR: [{ branchId: null }, { branchId }] },
        include: { subject: true },
        orderBy: { displayOrder: 'asc' }
      })
    ]);

    return res.json({
      success: true,
      branchId,
      states,
      boards,
      programmes,
      courses,
      streams,
      subjects,
      offerings,
      mappings
    });
  } catch (err) {
    console.error('GET /catalogue/admin/overview error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load academic catalogue overview.' });
  }
});

router.post('/admin/boards', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { name, code, category = 'UNIVERSITY', stateUtId, programmeId } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanCode = normalizeCode(code || cleanName);
    if (cleanName.length < 2 || !cleanCode) {
      return res.status(400).json({ success: false, message: 'Board / University name is required.' });
    }
    const board = await prisma.educationBoard.upsert({
      where: { code: cleanCode },
      update: { name: cleanName, category, stateUtId: stateUtId || null, isActive: true },
      create: { code: cleanCode, name: cleanName, category, stateUtId: stateUtId || null, isStateBoard: false, isActive: true }
    });
    if (branchId && programmeId) {
      const existingOff = await prisma.branchAcademicOffering.findFirst({
        where: { branchId, programmeId, boardId: board.id }
      });
      if (!existingOff) {
        await prisma.branchAcademicOffering.create({
          data: { branchId, programmeId, boardId: board.id, isEnabled: true }
        });
      }
    }
    return res.status(201).json({ success: true, board });
  } catch (err) {
    console.error('POST /catalogue/admin/boards error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add board or university.' });
  }
});

router.post('/admin/courses', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { programmeId, name, levelType = 'DEGREE' } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!programmeId || cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Programme and Course / Class name are required.' });
    }
    const cleanCode = normalizeCode(cleanName);
    const course = await prisma.courseClass.upsert({
      where: { programmeId_code: { programmeId, code: cleanCode } },
      update: { name: cleanName, levelType, isActive: true },
      create: { programmeId, code: cleanCode, name: cleanName, levelType, isCustom: true, isActive: true, displayOrder: 99 }
    });
    if (branchId) {
      const existingOff = await prisma.branchAcademicOffering.findFirst({
        where: { branchId, programmeId, courseClassId: course.id }
      });
      if (!existingOff) {
        await prisma.branchAcademicOffering.create({
          data: { branchId, programmeId, courseClassId: course.id, isEnabled: true }
        });
      }
    }
    return res.status(201).json({ success: true, course });
  } catch (err) {
    console.error('POST /catalogue/admin/courses error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add course or class.' });
  }
});

router.post('/admin/streams', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { programmeId, courseClassId, name, kind = 'SPECIALIZATION', parentStreamName } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!programmeId || cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Programme and Stream / Specialization name are required.' });
    }
    let stream = await prisma.streamSpecialization.findFirst({
      where: { programmeId, courseClassId: courseClassId || null, name: cleanName }
    });
    if (!stream) {
      stream = await prisma.streamSpecialization.create({
        data: {
          programmeId,
          courseClassId: courseClassId || null,
          kind,
          name: cleanName,
          code: normalizeCode(cleanName),
          parentStreamName: parentStreamName || null,
          isCustom: true,
          isActive: true
        }
      });
    }
    if (branchId) {
      const existingOff = await prisma.branchAcademicOffering.findFirst({
        where: { branchId, programmeId, streamSpecializationId: stream.id }
      });
      if (!existingOff) {
        await prisma.branchAcademicOffering.create({
          data: { branchId, programmeId, courseClassId: courseClassId || null, streamSpecializationId: stream.id, isEnabled: true }
        });
      }
    }
    return res.status(201).json({ success: true, stream });
  } catch (err) {
    console.error('POST /catalogue/admin/streams error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add stream or specialization.' });
  }
});

router.post('/admin/subjects', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { name, category = 'CORE', isLanguage = false, programmeId, courseClassId, roleType = 'CORE' } = req.body || {};
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ success: false, message: 'Subject name is required.' });
    }
    const subject = await prisma.subjectMaster.upsert({
      where: { name: cleanName },
      update: { category, isLanguage: Boolean(isLanguage), isActive: true },
      create: { name: cleanName, category, isLanguage: Boolean(isLanguage), isCustom: true, isActive: true }
    });
    let mapping = null;
    if (branchId && programmeId) {
      mapping = await prisma.curriculumSubjectMapping.create({
        data: {
          branchId,
          programmeId,
          courseClassId: courseClassId || null,
          subjectId: subject.id,
          roleType,
          isEnabled: true
        },
        include: { subject: true }
      });
    }
    return res.status(201).json({ success: true, subject, mapping });
  } catch (err) {
    console.error('POST /catalogue/admin/subjects error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add subject.' });
  }
});

router.put('/admin/offerings/toggle', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch is required.' });

    const {
      programmeId,
      boardId = null,
      courseClassId = null,
      streamSpecializationId = null,
      isEnabled = true,
      lateralEntryEnabled,
      lateralEntryYearsJson,
      lateralEntryQualificationsJson,
      syllabusPdfUrl,
      textbookListUrl,
      textbookListJson
    } = req.body || {};

    if (!programmeId) {
      return res.status(400).json({ success: false, message: 'programmeId is required.' });
    }

    const existing = await prisma.branchAcademicOffering.findFirst({
      where: {
        branchId,
        programmeId,
        boardId: boardId || null,
        courseClassId: courseClassId || null,
        streamSpecializationId: streamSpecializationId || null
      }
    });

    const data = {
      isEnabled: Boolean(isEnabled),
      ...(lateralEntryEnabled !== undefined ? { lateralEntryEnabled: Boolean(lateralEntryEnabled) } : {}),
      ...(lateralEntryYearsJson !== undefined ? { lateralEntryYearsJson } : {}),
      ...(lateralEntryQualificationsJson !== undefined ? { lateralEntryQualificationsJson } : {}),
      ...(syllabusPdfUrl !== undefined ? { syllabusPdfUrl: syllabusPdfUrl || null } : {}),
      ...(textbookListUrl !== undefined ? { textbookListUrl: textbookListUrl || null } : {}),
      ...(textbookListJson !== undefined ? { textbookListJson } : {})
    };

    const offering = existing
      ? await prisma.branchAcademicOffering.update({ where: { id: existing.id }, data })
      : await prisma.branchAcademicOffering.create({
          data: {
            branchId,
            programmeId,
            boardId: boardId || null,
            courseClassId: courseClassId || null,
            streamSpecializationId: streamSpecializationId || null,
            ...data
          }
        });

    return res.json({ success: true, offering });
  } catch (err) {
    console.error('PUT /catalogue/admin/offerings/toggle error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update branch academic offering.' });
  }
});

router.put('/admin/curriculum-mapping', ...adminGuard, async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    if (!branchId) return res.status(400).json({ success: false, message: 'Active branch is required.' });

    const {
      programmeId,
      courseClassId = null,
      boardId = null,
      streamSpecializationId = null,
      subjectId,
      roleType = 'CORE',
      isEnabled = true
    } = req.body || {};

    if (!programmeId || !subjectId) {
      return res.status(400).json({ success: false, message: 'programmeId and subjectId are required.' });
    }

    const existing = await prisma.curriculumSubjectMapping.findFirst({
      where: {
        branchId,
        programmeId,
        courseClassId: courseClassId || null,
        boardId: boardId || null,
        streamSpecializationId: streamSpecializationId || null,
        subjectId
      }
    });

    const mapping = existing
      ? await prisma.curriculumSubjectMapping.update({
          where: { id: existing.id },
          data: { roleType, isEnabled: Boolean(isEnabled) },
          include: { subject: true }
        })
      : await prisma.curriculumSubjectMapping.create({
          data: {
            branchId,
            programmeId,
            courseClassId: courseClassId || null,
            boardId: boardId || null,
            streamSpecializationId: streamSpecializationId || null,
            subjectId,
            roleType,
            isEnabled: Boolean(isEnabled)
          },
          include: { subject: true }
        });

    return res.json({ success: true, mapping });
  } catch (err) {
    console.error('PUT /catalogue/admin/curriculum-mapping error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update curriculum subject mapping.' });
  }
});

module.exports = router;
