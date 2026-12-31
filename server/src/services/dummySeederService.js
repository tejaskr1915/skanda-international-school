const bcrypt = require('bcryptjs');
const { Prisma } = require('@prisma/client');
const prisma = require('../db');
const superAdminRoutes = require('../routes/superAdminRoutes');

const INDIAN_FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Diya', 'Ananya', 'Aadhya', 'Saanvi', 'Pari', 'Myra', 'Ira', 'Riya', 'Kavya', 'Navya',
  'Rohan', 'Siddharth', 'Karthik', 'Pranav', 'Nikhil', 'Meera', 'Sneha', 'Pooja', 'Tanvi', 'Shreya'
];

const INDIAN_LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Reddy', 'Nair', 'Rao', 'Kulkarni', 'Joshi', 'Iyer', 'Menon',
  'Gowda', 'Deshmukh', 'Bhat', 'Hegde', 'Shetty', 'Agarwal', 'Gupta', 'Mehta', 'Kapoor', 'Malhotra'
];

const CITIES = [
  { city: 'Bengaluru', state: 'Karnataka', pincode: '560062' },
  { city: 'Mysuru', state: 'Karnataka', pincode: '570001' },
  { city: 'Tumakuru', state: 'Karnataka', pincode: '572101' },
  { city: 'Hubballi', state: 'Karnataka', pincode: '580020' },
  { city: 'Mangaluru', state: 'Karnataka', pincode: '575001' },
  { city: 'Hyderabad', state: 'Telangana', pincode: '500001' },
  { city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' }
];

const GRADES_SCHOOL = ['Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 3', 'Grade 5', 'Grade 8', 'Grade 10', 'Grade 12'];
const GRADES_COLLEGE = ['B.Tech CSE', 'B.Com Honors', 'BBA', 'B.Sc Data Science', 'BCA'];
const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'English', 'Social Science', 'Biology', 'Economics'];
const DEPARTMENTS = ['Computer Science & Engineering', 'Commerce & Management', 'Science & Humanities', 'Mathematics'];
const COMPANIES = ['Infosys', 'TCS', 'Wipro', 'Zoho', 'Razorpay', 'Flipkart', 'Bosch India', 'Accenture'];

function pick(arr, idx) {
  return arr[idx % arr.length];
}

function makeName(idx) {
  return `${pick(INDIAN_FIRST_NAMES, idx)} ${pick(INDIAN_LAST_NAMES, idx * 3 + 1)}`;
}

function makeMobile(seedBase, idx) {
  const num = String(900000000 + ((seedBase * 137 + idx * 7919) % 99999999)).padStart(9, '0');
  return `9${num.slice(0, 9)}`;
}

function makeDateOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

// Ordered in strict topological (parent-first) order
const SEEDABLE_TABLE_DEFS = [
  // Core Setup
  { key: 'Branch', model: 'Branch', label: 'Branch (Campuses)', category: 'Core Setup', defaultCount: 3, dependencies: [] },
  { key: 'AcademicYear', model: 'AcademicYear', label: 'AcademicYear', category: 'Core Setup', defaultCount: 2, dependencies: ['Branch'] },
  { key: 'BranchSyllabus', model: 'BranchSyllabus', label: 'Syllabus / Department', category: 'Core Setup', defaultCount: 5, dependencies: ['Branch'] },
  { key: 'BranchGradeOrCourse', model: 'BranchGradeOrCourse', label: 'Class / Course', category: 'Core Setup', defaultCount: 6, dependencies: ['Branch'] },
  { key: 'BranchSubject', model: 'BranchSubject', label: 'Subject', category: 'Core Setup', defaultCount: 8, dependencies: ['Branch'] },
  { key: 'BranchFeeStructure', model: 'BranchFeeStructure', label: 'FeeStructure', category: 'Core Setup', defaultCount: 5, dependencies: ['Branch'] },

  // People & Admissions
  { key: 'User', model: 'User', label: 'User (Teachers & Sub-Admins)', category: 'People & Admissions', defaultCount: 6, dependencies: ['Branch'] },
  { key: 'Application', model: 'Application', label: 'Application (Admissions)', category: 'People & Admissions', defaultCount: 8, dependencies: ['Branch', 'AcademicYear'] },
  { key: 'StudentProfile', model: 'StudentProfile', label: 'StudentProfile (Students & Parents)', category: 'People & Admissions', defaultCount: 10, dependencies: ['Branch', 'AcademicYear'] },

  // Academics & Finance
  { key: 'AttendanceRecord', model: 'AttendanceRecord', label: 'AttendanceRecord', category: 'Academics & Finance', defaultCount: 10, dependencies: ['Branch', 'AcademicYear', 'StudentProfile'] },
  { key: 'TimetableSlot', model: 'TimetableSlot', label: 'TimetableSlot', category: 'Academics & Finance', defaultCount: 8, dependencies: ['Branch', 'AcademicYear', 'User'] },
  { key: 'Assignment', model: 'Assignment', label: 'Assignment', category: 'Academics & Finance', defaultCount: 6, dependencies: ['Branch', 'AcademicYear', 'User'] },
  { key: 'Exam', model: 'Exam', label: 'Exam', category: 'Academics & Finance', defaultCount: 4, dependencies: ['Branch', 'AcademicYear'] },
  { key: 'ExamMark', model: 'ExamMark', label: 'ExamMark', category: 'Academics & Finance', defaultCount: 10, dependencies: ['Exam', 'Branch', 'StudentProfile'] },
  { key: 'FeeInvoice', model: 'FeeInvoice', label: 'FeeInvoice', category: 'Academics & Finance', defaultCount: 10, dependencies: ['Branch', 'AcademicYear', 'StudentProfile'] },
  { key: 'FeeTransaction', model: 'FeeTransaction', label: 'FeeTransaction', category: 'Academics & Finance', defaultCount: 6, dependencies: ['FeeInvoice', 'Branch'] },

  // Engagement & Facilities
  { key: 'Notice', model: 'CmsContent', label: 'Notice (Announcements)', category: 'Engagement & Facilities', defaultCount: 5, dependencies: ['Branch'] },
  { key: 'LeaveRequest', model: 'LeaveRequest', label: 'LeaveRequest', category: 'Engagement & Facilities', defaultCount: 6, dependencies: ['Branch', 'AcademicYear', 'User'] },
  { key: 'PTMEvent', model: 'PTMEvent', label: 'PTMEvent', category: 'Engagement & Facilities', defaultCount: 4, dependencies: ['Branch', 'User'] },
  { key: 'LibraryBook', model: 'LibraryBook', label: 'LibraryBook', category: 'Engagement & Facilities', defaultCount: 8, dependencies: ['Branch'] },
  { key: 'BookIssue', model: 'BookIssue', label: 'BookIssue', category: 'Engagement & Facilities', defaultCount: 6, dependencies: ['Branch', 'LibraryBook', 'User'] },
  { key: 'TransportVehicle', model: 'TransportVehicle', label: 'TransportVehicle', category: 'Engagement & Facilities', defaultCount: 4, dependencies: ['Branch'] },
  { key: 'TransportRoute', model: 'TransportRoute', label: 'TransportRoute', category: 'Engagement & Facilities', defaultCount: 4, dependencies: ['Branch', 'TransportVehicle'] },
  { key: 'HostelBlock', model: 'HostelBlock', label: 'HostelBlock', category: 'Engagement & Facilities', defaultCount: 3, dependencies: ['Branch'] },
  { key: 'HostelRoom', model: 'HostelRoom', label: 'HostelRoom', category: 'Engagement & Facilities', defaultCount: 6, dependencies: ['Branch', 'HostelBlock'] },
  { key: 'VisitorLog', model: 'HostelVisitorLog', label: 'VisitorLog', category: 'Engagement & Facilities', defaultCount: 6, dependencies: ['Branch', 'StudentProfile'] },
  { key: 'AlumniProfile', model: 'AlumniProfile', label: 'AlumniProfile', category: 'Engagement & Facilities', defaultCount: 6, dependencies: ['Branch'] },
  { key: 'PlacementDrive', model: 'PlacementDrive', label: 'PlacementDrive', category: 'Engagement & Facilities', defaultCount: 5, dependencies: ['Branch'] },
  { key: 'AuditLog', model: null, label: 'AuditLog', category: 'Engagement & Facilities', defaultCount: 5, dependencies: [] }
];

function getDelegateName(modelName) {
  if (!modelName) return null;
  if (modelName === 'PTMEvent') return 'pTMEvent';
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

async function getTableCount(def) {
  if (def.key === 'AuditLog') {
    return Array.isArray(superAdminRoutes.auditEventBuffer) ? superAdminRoutes.auditEventBuffer.length : 0;
  }
  const delegate = getDelegateName(def.model);
  if (!delegate || !prisma[delegate]) return 0;
  return prisma[delegate].count();
}

async function getSeedableTablesWithCounts() {
  const dmmfModels = new Set((Prisma.dmmf?.datamodel?.models || []).map((m) => m.name));
  const tables = await Promise.all(
    SEEDABLE_TABLE_DEFS.filter((d) => !d.model || dmmfModels.has(d.model)).map(async (def) => ({
      key: def.key,
      label: def.label,
      category: def.category,
      currentCount: await getTableCount(def),
      defaultCount: def.defaultCount,
      dependencies: def.dependencies
    }))
  );
  return tables;
}

async function seedDummyData(selections, actorEmail) {
  const runTag = `${Date.now().toString(36).toUpperCase().slice(-5)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const seedBase = Date.now() % 1000000;
  const defaultPasswordHash = await bcrypt.hash('Test@123', 10);

  // Validate & sort selections in topological order
  const defIndexMap = new Map(SEEDABLE_TABLE_DEFS.map((d, idx) => [d.key, idx]));
  const normalized = (Array.isArray(selections) ? selections : [])
    .filter((s) => s && defIndexMap.has(s.tableKey))
    .map((s) => ({
      tableKey: s.tableKey,
      count: Math.max(1, Math.min(500, Number(s.count) || 1))
    }))
    .sort((a, b) => defIndexMap.get(a.tableKey) - defIndexMap.get(b.tableKey));

  if (normalized.length === 0) {
    throw new Error('Please select at least one valid table with count between 1 and 500.');
  }

  // Parent auto-creation helpers so child tables never fail FK constraints
  let cachedBranches = await prisma.branch.findMany({ take: 20, orderBy: { createdAt: 'asc' } });
  const branchYearCache = new Map();

  async function ensureYearForBranch(branchId) {
    if (branchYearCache.has(branchId)) return branchYearCache.get(branchId);
    let ay = await prisma.academicYear.findFirst({ where: { branchId, isCurrent: true } });
    if (!ay) ay = await prisma.academicYear.findFirst({ where: { branchId } });
    if (!ay) {
      ay = await prisma.academicYear.create({
        data: { branchId, name: '2026-2027', isCurrent: true, isLocked: false }
      });
    }
    branchYearCache.set(branchId, ay);
    return ay;
  }

  async function ensureBranches() {
    if (cachedBranches.length > 0) return cachedBranches;
    const loc = CITIES[0];
    const b = await prisma.branch.create({
      data: {
        code: `SKD-${runTag}-0`,
        name: `Skanda International School (${loc.city} Campus)`,
        city: loc.city,
        state: loc.state,
        pincode: loc.pincode,
        institutionType: 'MULTI_LEVEL',
        institutionMode: 'BOTH',
        isMainBranch: true,
        branchType: 'MAIN',
        address: `Main Road, ${loc.city}`,
        phone: makeMobile(seedBase, 99),
        email: `campus.${runTag.toLowerCase()}@skanda.edu.in`,
        principalName: 'Dr. Kavitha Rao',
        activeAcademicYear: '2026-2027',
        admissionStatus: 'OPEN',
        isActive: true,
        academicConfig: {
          boards: [{ code: 'CBSE', name: 'CBSE', licenceNumber: `CBSE-${runTag.slice(-4)}`, fromGrade: 'Nursery', toGrade: 'Grade 12' }],
          selectedGrades: ['Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 5', 'Grade 8', 'Grade 10'],
          workingDays: 'MON_SAT',
          termStructure: '2_TERMS',
          gradeConfigs: ['Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 5', 'Grade 8', 'Grade 10'].map((g) => ({
            gradeName: g,
            category: 'SCHOOL',
            sections: ['A', 'B'],
            maxIntake: 40,
            maxIntakePerSection: 40,
            medium: 'English',
            tuitionFee: 75000,
            admissionFee: 15000
          }))
        }
      }
    });
    await ensureYearForBranch(b.id);
    cachedBranches = [b];
    return cachedBranches;
  }

  let cachedYears = await prisma.academicYear.findMany({ take: 20 });
  async function ensureAcademicYears() {
    if (cachedYears.length > 0) return cachedYears;
    const branches = await ensureBranches();
    const ay = await ensureYearForBranch(branches[0].id);
    cachedYears = [ay];
    return cachedYears;
  }

  let cachedTeachers = await prisma.user.findMany({ where: { role: 'TEACHER' }, take: 20 });
  async function ensureTeachers() {
    if (cachedTeachers.length > 0) return cachedTeachers;
    const branches = await ensureBranches();
    const t = await prisma.user.create({
      data: {
        branchId: branches[0].id,
        fullName: makeName(3),
        email: `teacher.auto.${runTag.toLowerCase()}@skanda.edu.in`,
        mobile: makeMobile(seedBase, 101),
        passwordHash: defaultPasswordHash,
        role: 'TEACHER',
        department: 'Mathematics',
        isActive: true
      }
    });
    cachedTeachers = [t];
    return cachedTeachers;
  }

  let cachedStudents = await prisma.studentProfile.findMany({ take: 30 });
  async function ensureStudents() {
    if (cachedStudents.length > 0) return cachedStudents;
    const branches = await ensureBranches();
    const years = await ensureAcademicYears();
    const stuUser = await prisma.user.create({
      data: {
        branchId: branches[0].id,
        fullName: makeName(5),
        email: `student.auto.${runTag.toLowerCase()}@skanda.edu.in`,
        mobile: makeMobile(seedBase, 102),
        passwordHash: defaultPasswordHash,
        role: 'STUDENT',
        isActive: true
      }
    });
    const sp = await prisma.studentProfile.create({
      data: {
        userId: stuUser.id,
        branchId: branches[0].id,
        academicYearId: years[0].id,
        admissionNo: `SIS-2026-A${runTag}`,
        rollNumber: '26SK001',
        classOrCourse: 'Grade 8',
        section: 'A',
        institutionType: 'SCHOOL',
        boardOrDept: 'CBSE'
      }
    });
    cachedStudents = [sp];
    return cachedStudents;
  }

  let cachedExams = await prisma.exam.findMany({ take: 20 });
  async function ensureExams() {
    if (cachedExams.length > 0) return cachedExams;
    const branches = await ensureBranches();
    const years = await ensureAcademicYears();
    const ex = await prisma.exam.create({
      data: {
        branchId: branches[0].id,
        academicYearId: years[0].id,
        name: 'Mid-Term Assessment 2026',
        classOrCourse: 'Grade 8',
        examDate: makeDateOffset(14),
        isPublished: true
      }
    });
    cachedExams = [ex];
    return cachedExams;
  }

  let cachedInvoices = await prisma.feeInvoice.findMany({ take: 30 });
  async function ensureInvoices() {
    if (cachedInvoices.length > 0) return cachedInvoices;
    const branches = await ensureBranches();
    const years = await ensureAcademicYears();
    const students = await ensureStudents();
    const inv = await prisma.feeInvoice.create({
      data: {
        branchId: branches[0].id,
        academicYearId: years[0].id,
        studentId: students[0].id,
        invoiceNo: `INV-2026-A${runTag}`,
        tuitionDue: 85000,
        transportDue: 18000,
        totalPaid: 35000,
        status: 'PARTIAL'
      }
    });
    cachedInvoices = [inv];
    return cachedInvoices;
  }

  let cachedBooks = await prisma.libraryBook.findMany({ take: 30 });
  async function ensureBooks() {
    if (cachedBooks.length > 0) return cachedBooks;
    const branches = await ensureBranches();
    const bk = await prisma.libraryBook.create({
      data: {
        branchId: branches[0].id,
        isbn: '978-81-203-5214-8',
        title: 'Concepts of Physics Vol. 1',
        author: 'H.C. Verma',
        category: 'Science',
        totalCopies: 10,
        availableCopies: 8,
        accessionCode: `ACC-A${runTag}`
      }
    });
    cachedBooks = [bk];
    return cachedBooks;
  }

  let cachedVehicles = await prisma.transportVehicle.findMany({ take: 20 });
  async function ensureVehicles() {
    if (cachedVehicles.length > 0) return cachedVehicles;
    const branches = await ensureBranches();
    const v = await prisma.transportVehicle.create({
      data: {
        branchId: branches[0].id,
        busNumber: `KA05-${runTag.slice(-4)}`,
        registrationNo: `KA05AB${String(seedBase).slice(-4)}`,
        capacity: 42,
        insuranceExpiry: new Date('2027-06-30'),
        fitnessExpiry: new Date('2027-06-30'),
        driverName: makeName(9),
        driverPhone: makeMobile(seedBase, 109),
        driverLicenseExpiry: new Date('2028-12-31')
      }
    });
    cachedVehicles = [v];
    return cachedVehicles;
  }

  let cachedBlocks = await prisma.hostelBlock.findMany({ take: 20 });
  async function ensureBlocks() {
    if (cachedBlocks.length > 0) return cachedBlocks;
    const branches = await ensureBranches();
    const hb = await prisma.hostelBlock.create({
      data: {
        branchId: branches[0].id,
        blockName: `Cauvery Block ${runTag.slice(-3)}`,
        genderType: 'BOYS'
      }
    });
    cachedBlocks = [hb];
    return cachedBlocks;
  }

  const summary = [];

  for (const sel of normalized) {
    const { tableKey, count } = sel;
    let inserted = 0;

    if (tableKey === 'Branch') {
      let existingMain = await prisma.branch.findFirst({
        where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
        orderBy: { createdAt: 'asc' }
      });

      for (let i = 0; i < count; i++) {
        const loc = pick(CITIES, i);
        const shouldBeMain = !existingMain && i === 0;
        const instType = i % 3 === 0 ? 'MULTI_LEVEL' : i % 3 === 1 ? 'SCHOOL' : 'PU_COLLEGE';
        const instMode = instType === 'MULTI_LEVEL' ? 'BOTH' : instType === 'SCHOOL' ? 'SCHOOL' : 'COLLEGE';
        const defaultGrades = instMode === 'COLLEGE' ? ['1st PUC Science', '2nd PUC Science', 'B.Tech CSE'] : ['Nursery', 'LKG', 'Grade 1', 'Grade 5', 'Grade 8', 'Grade 10'];
        const b = await prisma.branch.create({
          data: {
            code: `SKD-${runTag.slice(-4)}-${i + 1}`,
            name: `Skanda ${i % 2 === 0 ? 'International School' : 'World School'} (${loc.city} #${i + 1})`,
            city: loc.city,
            state: loc.state,
            pincode: loc.pincode,
            institutionType: instType,
            institutionMode: instMode,
            isMainBranch: shouldBeMain,
            branchType: shouldBeMain ? 'MAIN' : 'SUB',
            parentBranchId: shouldBeMain ? null : existingMain.id,
            address: `Sector ${i + 1}, ${loc.city}, ${loc.state}`,
            phone: makeMobile(seedBase, 200 + i),
            email: `branch.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            principalName: `Dr. ${makeName(i + 10)}`,
            campusTimings: '08:30 AM - 03:30 PM',
            activeAcademicYear: '2026-2027',
            admissionStatus: 'OPEN',
            mediumOfInstruction: 'English',
            isActive: true,
            academicConfig: {
              boards: [{ code: 'CBSE', name: 'CBSE', licenceNumber: `CBSE-${runTag.slice(-3)}-${i + 1}`, fromGrade: defaultGrades[0], toGrade: defaultGrades[defaultGrades.length - 1] }],
              selectedGrades: defaultGrades,
              workingDays: 'MON_SAT',
              termStructure: '2_TERMS',
              gradeConfigs: defaultGrades.map((g) => ({
                gradeName: g,
                category: instMode === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
                sections: ['A', 'B'],
                maxIntake: 40,
                maxIntakePerSection: 40,
                medium: 'English',
                tuitionFee: 75000,
                admissionFee: 15000
              }))
            }
          }
        });
        if (shouldBeMain) {
          existingMain = b;
        }
        const ay = await ensureYearForBranch(b.id);
        cachedYears.push(ay);
        cachedBranches.push(b);
        inserted++;
      }
    } else if (tableKey === 'AcademicYear') {
      const branches = await ensureBranches();
      const yearLabels = ['2026-2027', '2025-2026', '2027-2028', '2024-2025'];
      for (let i = 0; i < count; i++) {
        const ay = await prisma.academicYear.create({
          data: {
            branchId: pick(branches, i).id,
            name: pick(yearLabels, i),
            isCurrent: i === 0,
            isLocked: i % 3 === 2
          }
        });
        cachedYears.push(ay);
        inserted++;
      }
    } else if (tableKey === 'BranchSyllabus') {
      const branches = await ensureBranches();
      const items = [
        { name: 'CBSE', institutionType: 'SCHOOL' },
        { name: 'ICSE_ISC', institutionType: 'SCHOOL' },
        { name: 'STATE', institutionType: 'SCHOOL' },
        { name: 'Department of Computer Science & Engineering', institutionType: 'COLLEGE' },
        { name: 'Department of Commerce & Management', institutionType: 'COLLEGE' }
      ];
      for (let i = 0; i < count; i++) {
        const item = pick(items, i);
        await prisma.branchSyllabus.create({
          data: {
            branchId: pick(branches, i).id,
            name: item.name,
            institutionType: item.institutionType,
            isEnabled: true
          }
        });
        inserted++;
      }
    } else if (tableKey === 'BranchGradeOrCourse') {
      const branches = await ensureBranches();
      const all = [...GRADES_SCHOOL, ...GRADES_COLLEGE];
      for (let i = 0; i < count; i++) {
        const name = pick(all, i);
        await prisma.branchGradeOrCourse.create({
          data: {
            branchId: pick(branches, i).id,
            name,
            institutionType: GRADES_COLLEGE.includes(name) ? 'COLLEGE' : 'SCHOOL',
            seatCapacity: 40 + (i % 3) * 20,
            sections: ['A', 'B']
          }
        });
        inserted++;
      }
    } else if (tableKey === 'BranchSubject') {
      const branches = await ensureBranches();
      for (let i = 0; i < count; i++) {
        await prisma.branchSubject.create({
          data: {
            branchId: pick(branches, i).id,
            gradeOrCourse: pick(GRADES_SCHOOL, i),
            name: pick(SUBJECTS, i),
            category: i % 4 === 3 ? 'Elective' : i % 4 === 2 ? 'Language' : 'Compulsory',
            isCompulsory: i % 4 !== 3
          }
        });
        inserted++;
      }
    } else if (tableKey === 'BranchFeeStructure') {
      const branches = await ensureBranches();
      const all = [...GRADES_SCHOOL, ...GRADES_COLLEGE];
      for (let i = 0; i < count; i++) {
        await prisma.branchFeeStructure.create({
          data: {
            branchId: pick(branches, i).id,
            gradeOrCourse: pick(all, i),
            tuitionFee: 75000 + (i % 5) * 10000,
            admissionFee: 15000,
            installmentCount: 3,
            transportFee: 18000,
            hostelFee: 65000,
            libraryFee: 2500,
            examFee: 3500
          }
        });
        inserted++;
      }
    } else if (tableKey === 'User') {
      const branches = await ensureBranches();
      const roles = ['TEACHER', 'TEACHER', 'ADMIN', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_MANAGER', 'HOSTEL_WARDEN'];
      for (let i = 0; i < count; i++) {
        const role = pick(roles, i);
        const br = pick(branches, i);
        const bCode = String(br.code || 'BR').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'BR';
        const subj = pick(SUBJECTS, i);
        const staffId = `${role === 'TEACHER' ? 'STF' : 'ADM'}-${bCode}-${runTag.slice(-3)}${String(i + 1).padStart(2, '0')}`;
        const u = await prisma.user.create({
          data: {
            branchId: br.id,
            staffId,
            fullName: makeName(i + 20),
            email: `${role.toLowerCase()}.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            mobile: makeMobile(seedBase, 300 + i),
            passwordHash: defaultPasswordHash,
            role,
            department: role === 'TEACHER' ? subj : pick(DEPARTMENTS, i),
            bloodGroup: pick(['O+', 'A+', 'B+', 'AB+'], i),
            experienceYears: 3 + (i % 12),
            permissions: role === 'TEACHER'
              ? {
                  qualification: 'M.Sc, B.Ed',
                  joiningDate: '2024-06-01',
                  salary: 45000 + (i % 4) * 5000,
                  subjects: [subj],
                  isClassTeacher: false
                }
              : undefined,
            isActive: true,
            isArchived: false
          }
        });
        if (role === 'TEACHER') cachedTeachers.push(u);
        inserted++;
      }
    } else if (tableKey === 'Application') {
      const branches = await ensureBranches();
      const statuses = ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'ENROLLED'];
      const boards = ['CBSE', 'ICSE_ISC', 'STATE'];
      for (let i = 0; i < count; i++) {
        const br = pick(branches, i);
        const yr = await ensureYearForBranch(br.id);
        const applicantName = makeName(i + 40);
        const appUser = await prisma.applicantUser.create({
          data: {
            fullName: applicantName,
            mobile: makeMobile(seedBase, 500 + i),
            email: `applicant.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            passwordHash: defaultPasswordHash,
            isVerified: true
          }
        });
        const grade = pick(GRADES_SCHOOL, i);
        await prisma.application.create({
          data: {
            applicationNo: `SIS-2026-${runTag.slice(-4)}-${String(i + 1).padStart(3, '0')}`,
            applicantUserId: appUser.id,
            branchId: br.id,
            academicYearId: yr.id,
            academicYear: yr.name || '2026-2027',
            status: pick(statuses, i),
            currentStep: 5,
            institutionType: 'SCHOOL',
            classOrCourse: grade,
            board: pick(boards, i),
            mode: 'Regular',
            studentDetails: { fullName: applicantName, gender: i % 2 === 0 ? 'Male' : 'Female', dob: '2014-05-12' },
            parentDetails: { fatherName: makeName(i + 60), mobile: makeMobile(seedBase, 600 + i) },
            submittedAt: new Date()
          }
        });
        inserted++;
      }
    } else if (tableKey === 'StudentProfile') {
      const branches = await ensureBranches();
      for (let i = 0; i < count; i++) {
        const branch = pick(branches, i);
        const year = await ensureYearForBranch(branch.id);
        const stuName = makeName(i + 80);
        const stuUser = await prisma.user.create({
          data: {
            branchId: branch.id,
            fullName: stuName,
            email: `student.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            mobile: makeMobile(seedBase, 700 + i),
            passwordHash: defaultPasswordHash,
            role: 'STUDENT',
            isActive: true
          }
        });
        const grade = pick([...GRADES_SCHOOL, ...GRADES_COLLEGE], i);
        const sp = await prisma.studentProfile.create({
          data: {
            userId: stuUser.id,
            branchId: branch.id,
            academicYearId: year.id,
            admissionNo: `SIS-2026-S${runTag.slice(-3)}${String(i + 1).padStart(3, '0')}`,
            rollNumber: `26SK${String(i + 1).padStart(3, '0')}`,
            classOrCourse: grade,
            section: i % 2 === 0 ? 'A' : 'B',
            institutionType: GRADES_COLLEGE.includes(grade) ? 'COLLEGE' : 'SCHOOL',
            boardOrDept: GRADES_COLLEGE.includes(grade) ? 'CSE' : 'CBSE',
            transportOpted: i % 2 === 0,
            hostelOpted: i % 4 === 0
          }
        });
        // Also create linked Parent account + ParentProfile
        const parentUser = await prisma.user.create({
          data: {
            branchId: branch.id,
            fullName: `${INDIAN_FIRST_NAMES[(i + 5) % INDIAN_FIRST_NAMES.length]} ${stuName.split(' ')[1] || 'Rao'}`,
            email: `parent.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            mobile: makeMobile(seedBase, 800 + i),
            passwordHash: defaultPasswordHash,
            role: 'PARENT',
            isActive: true
          }
        });
        const pp = await prisma.parentProfile.create({
          data: {
            userId: parentUser.id,
            branchId: branch.id,
            phone: parentUser.mobile
          }
        });
        await prisma.parentStudentLink.create({
          data: {
            parentId: pp.id,
            studentId: sp.id,
            relation: i % 2 === 0 ? 'Father' : 'Mother'
          }
        });
        cachedStudents.push(sp);
        inserted++;
      }
    } else if (tableKey === 'AttendanceRecord') {
      const branches = await ensureBranches();
      const years = await ensureAcademicYears();
      const students = await ensureStudents();
      const statuses = ['PRESENT', 'PRESENT', 'PRESENT', 'ABSENT', 'LATE'];
      for (let i = 0; i < count; i++) {
        const stu = pick(students, i);
        await prisma.attendanceRecord.create({
          data: {
            branchId: stu.branchId || branches[0].id,
            academicYearId: stu.academicYearId || years[0].id,
            studentId: stu.id,
            date: makeDateOffset(-(i % 15)),
            status: pick(statuses, i)
          }
        });
        inserted++;
      }
    } else if (tableKey === 'TimetableSlot') {
      const branches = await ensureBranches();
      const teachers = await ensureTeachers();
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const times = ['09:00 - 09:45', '09:45 - 10:30', '10:45 - 11:30', '11:30 - 12:15', '01:00 - 01:45'];
      for (let i = 0; i < count; i++) {
        const t = pick(teachers, i);
        const bId = t.branchId || branches[0].id;
        const yr = await ensureYearForBranch(bId);
        await prisma.timetableSlot.create({
          data: {
            branchId: bId,
            academicYearId: yr.id,
            classOrCourse: pick(GRADES_SCHOOL, i),
            section: 'A',
            dayOfWeek: pick(days, i),
            periodNo: (i % 5) + 1,
            timeRange: pick(times, i),
            subject: pick(SUBJECTS, i),
            teacherUserId: t.id
          }
        });
        inserted++;
      }
    } else if (tableKey === 'Assignment') {
      const branches = await ensureBranches();
      const teachers = await ensureTeachers();
      for (let i = 0; i < count; i++) {
        const t = pick(teachers, i);
        const bId = t.branchId || branches[0].id;
        const yr = await ensureYearForBranch(bId);
        const subj = pick(SUBJECTS, i);
        await prisma.assignment.create({
          data: {
            branchId: bId,
            academicYearId: yr.id,
            classOrCourse: pick(GRADES_SCHOOL, i),
            subject: subj,
            title: `${subj} Practice Worksheet #${i + 1}`,
            description: `Complete exercises from Chapter ${(i % 8) + 1} and submit before due date.`,
            dueDate: makeDateOffset(5 + (i % 10)),
            teacherUserId: t.id
          }
        });
        inserted++;
      }
    } else if (tableKey === 'Exam') {
      const branches = await ensureBranches();
      const names = ['Unit Test I', 'Mid-Term Examination', 'Unit Test II', 'Annual Examination'];
      for (let i = 0; i < count; i++) {
        const br = pick(branches, i);
        const yr = await ensureYearForBranch(br.id);
        const exDate = makeDateOffset(10 + i * 7);
        const isInternal = i % 2 === 0;
        const ex = await prisma.exam.create({
          data: {
            branchId: br.id,
            academicYearId: yr.id,
            name: `${pick(names, i)} 2026`,
            examType: isInternal ? 'Internal Assessment / Unit Test' : 'Mid-Term',
            examCategory: isInternal ? 'Internal Assessment / Unit Test' : 'Mid-Term',
            maxPapersPerDay: isInternal ? 2 : 1,
            academicYear: yr.name || '2026-2027',
            classOrCourse: pick(GRADES_SCHOOL, i),
            section: 'All Sections',
            examDate: exDate,
            startDate: exDate,
            endDate: exDate,
            papers: [
              {
                subject: pick(SUBJECTS, i),
                examDate: exDate,
                startTime: '09:30 AM',
                endTime: '11:00 AM',
                durationMins: 90,
                maxMarks: 100,
                passMarks: 35,
                room: 'Hall A'
              }
            ],
            isPublished: i % 2 === 0
          }
        });
        cachedExams.push(ex);
        inserted++;
      }
    } else if (tableKey === 'ExamMark') {
      const branches = await ensureBranches();
      const students = await ensureStudents();
      const exams = await ensureExams();
      for (let i = 0; i < count; i++) {
        const stu = pick(students, i);
        const ex = pick(exams, i);
        const marks = 55 + ((i * 11) % 44);
        const grade = marks >= 90 ? 'A+' : marks >= 80 ? 'A' : marks >= 70 ? 'B+' : marks >= 60 ? 'B' : 'C';
        await prisma.examMark.create({
          data: {
            examId: ex.id,
            branchId: stu.branchId || branches[0].id,
            studentId: stu.id,
            subject: pick(SUBJECTS, i),
            marksObtained: marks,
            maxMarks: 100,
            grade
          }
        });
        inserted++;
      }
    } else if (tableKey === 'FeeInvoice') {
      const branches = await ensureBranches();
      const years = await ensureAcademicYears();
      const students = await ensureStudents();
      const statuses = ['PAID', 'PARTIAL', 'PENDING'];
      for (let i = 0; i < count; i++) {
        const stu = pick(students, i);
        const status = pick(statuses, i);
        const tuitionDue = 85000;
        const transportDue = 18000;
        const total = tuitionDue + transportDue;
        const totalPaid = status === 'PAID' ? total : status === 'PARTIAL' ? 45000 : 0;
        const inv = await prisma.feeInvoice.create({
          data: {
            branchId: stu.branchId || branches[0].id,
            academicYearId: stu.academicYearId || years[0].id,
            studentId: stu.id,
            invoiceNo: `INV-2026-${runTag.slice(-4)}-${String(i + 1).padStart(3, '0')}`,
            tuitionDue,
            transportDue,
            finesDue: status === 'PENDING' ? 500 : 0,
            totalPaid,
            status
          }
        });
        cachedInvoices.push(inv);
        inserted++;
      }
    } else if (tableKey === 'FeeTransaction') {
      const branches = await ensureBranches();
      const invoices = await ensureInvoices();
      const methods = ['ONLINE_UPI', 'NET_BANKING', 'CARD', 'CASH'];
      for (let i = 0; i < count; i++) {
        const inv = pick(invoices, i);
        await prisma.feeTransaction.create({
          data: {
            invoiceId: inv.id,
            branchId: inv.branchId || branches[0].id,
            amount: 25000 + (i % 3) * 10000,
            allocatedToTuition: 20000 + (i % 3) * 10000,
            allocatedToTransport: 5000,
            paymentMethod: pick(methods, i),
            receiptNo: `RCPT-2026-${runTag.slice(-4)}-${String(i + 1).padStart(3, '0')}`
          }
        });
        inserted++;
      }
    } else if (tableKey === 'Notice') {
      const branches = await ensureBranches();
      const titles = [
        'Annual Sports Day Schedule Released',
        'Parent-Teacher Meeting (PTM) This Saturday',
        'Summer Vacation & Reopening Dates',
        'Science & Robotics Exhibition Registration',
        'Fee Installment Due Date Reminder'
      ];
      for (let i = 0; i < count; i++) {
        await prisma.cmsContent.create({
          data: {
            branchId: pick(branches, i).id,
            title: `${pick(titles, i)} (${i + 1})`,
            body: '[Audience: Students & Parents]\nAll students and parents are requested to check the campus portal for detailed circulars and timings.',
            category: 'NOTICE',
            targetAudience: 'Students & Parents',
            targetClass: 'ALL',
            targetSection: 'ALL',
            isActive: true
          }
        });
        inserted++;
      }
    } else if (tableKey === 'LeaveRequest') {
      const branches = await ensureBranches();
      const teachers = await ensureTeachers();
      const statuses = ['PENDING', 'APPROVED', 'REJECTED'];
      for (let i = 0; i < count; i++) {
        const t = pick(teachers, i);
        const bId = t.branchId || branches[0].id;
        const yr = await ensureYearForBranch(bId);
        await prisma.leaveRequest.create({
          data: {
            branchId: bId,
            academicYearId: yr.id,
            requesterUserId: t.id,
            requesterType: i % 2 === 0 ? 'TEACHER' : 'STUDENT',
            fromDate: makeDateOffset(2 + i),
            toDate: makeDateOffset(3 + i),
            reason: i % 2 === 0 ? 'Family function out of station' : 'Medical checkup & rest',
            status: pick(statuses, i)
          }
        });
        inserted++;
      }
    } else if (tableKey === 'PTMEvent') {
      const branches = await ensureBranches();
      const teachers = await ensureTeachers();
      for (let i = 0; i < count; i++) {
        const t = pick(teachers, i);
        await prisma.pTMEvent.create({
          data: {
            branchId: t.branchId || branches[0].id,
            teacherUserId: t.id,
            title: `Term ${(i % 2) + 1} Parent-Teacher Meet (${pick(GRADES_SCHOOL, i)})`,
            eventDate: makeDateOffset(7 + i * 3),
            startTime: '09:30',
            endTime: '12:30',
            slotMinutes: 10,
            meetingMode: i % 2 === 0 ? 'IN_PERSON' : 'ONLINE'
          }
        });
        inserted++;
      }
    } else if (tableKey === 'LibraryBook') {
      const branches = await ensureBranches();
      const titles = [
        ['Concepts of Physics', 'H.C. Verma', 'STEM'],
        ['Introduction to Algorithms', 'Cormen et al.', 'STEM'],
        ['Wings of Fire', 'A.P.J. Abdul Kalam', 'Literature'],
        ['Malgudi Days', 'R.K. Narayan', 'Fiction'],
        ['Higher Algebra', 'Hall & Knight', 'Reference']
      ];
      for (let i = 0; i < count; i++) {
        const br = pick(branches, i);
        const bCode = String(br.code || 'BR').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8) || 'BR';
        const [title, author, category] = pick(titles, i);
        const existingInBranch = await prisma.libraryBook.count({ where: { branchId: br.id } });
        let seq = existingInBranch + 1;
        let accCode = `LIB-${bCode}-${String(seq).padStart(4, '0')}`;
        while (await prisma.libraryBook.findUnique({ where: { accessionCode: accCode }, select: { id: true } })) {
          seq += 1;
          accCode = `LIB-${bCode}-${String(seq).padStart(4, '0')}`;
        }
        const bk = await prisma.libraryBook.create({
          data: {
            branchId: br.id,
            isbn: `978-81-${String(100000 + i).slice(-6)}-${i % 9}`,
            title: `${title} (Ed. ${(i % 4) + 1})`,
            author,
            category,
            totalCopies: 8,
            availableCopies: 6,
            accessionCode: accCode
          }
        });
        cachedBooks.push(bk);
        inserted++;
      }
    } else if (tableKey === 'BookIssue') {
      const branches = await ensureBranches();
      const books = await ensureBooks();
      const students = await ensureStudents();
      const statuses = ['ISSUED', 'RETURNED', 'OVERDUE'];
      for (let i = 0; i < count; i++) {
        const bk = pick(books, i);
        const stu = pick(students, i);
        await prisma.bookIssue.create({
          data: {
            branchId: bk.branchId || branches[0].id,
            bookId: bk.id,
            userId: stu.userId,
            dueDate: new Date(Date.now() + 7 * 86400000),
            status: pick(statuses, i),
            fineAmount: i % 3 === 2 ? 40 : 0
          }
        });
        inserted++;
      }
    } else if (tableKey === 'TransportVehicle') {
      const branches = await ensureBranches();
      for (let i = 0; i < count; i++) {
        const v = await prisma.transportVehicle.create({
          data: {
            branchId: pick(branches, i).id,
            busNumber: `KA05-${runTag.slice(-3)}-${i + 1}`,
            registrationNo: `KA05SK${String(1000 + i)}`,
            capacity: 40,
            insuranceExpiry: new Date('2027-08-15'),
            fitnessExpiry: new Date('2027-08-15'),
            driverName: makeName(i + 90),
            driverPhone: makeMobile(seedBase, 900 + i),
            driverLicenseExpiry: new Date('2029-03-31'),
            isActive: true
          }
        });
        cachedVehicles.push(v);
        inserted++;
      }
    } else if (tableKey === 'TransportRoute') {
      const branches = await ensureBranches();
      const vehicles = await ensureVehicles();
      const areas = ['Jayanagar', 'Whitefield', 'Indiranagar', 'Koramangala', 'JP Nagar', 'Yelahanka'];
      for (let i = 0; i < count; i++) {
        const v = pick(vehicles, i);
        await prisma.transportRoute.create({
          data: {
            branchId: v.branchId || branches[0].id,
            vehicleId: v.id,
            routeCode: `RT-${runTag.slice(-3)}-${i + 1}`,
            routeName: `${pick(areas, i)} Express Route #${i + 1}`
          }
        });
        inserted++;
      }
    } else if (tableKey === 'HostelBlock') {
      const branches = await ensureBranches();
      const blockNames = ['Cauvery', 'Narmada', 'Godavari', 'Tungabhadra'];
      const genders = ['BOYS', 'GIRLS', 'CO_ED'];
      for (let i = 0; i < count; i++) {
        const hb = await prisma.hostelBlock.create({
          data: {
            branchId: pick(branches, i).id,
            blockName: `${pick(blockNames, i)} ${runTag.slice(-3)}-${i + 1}`,
            genderType: pick(genders, i)
          }
        });
        cachedBlocks.push(hb);
        inserted++;
      }
    } else if (tableKey === 'HostelRoom') {
      const branches = await ensureBranches();
      const blocks = await ensureBlocks();
      for (let i = 0; i < count; i++) {
        const blk = pick(blocks, i);
        await prisma.hostelRoom.create({
          data: {
            branchId: blk.branchId || branches[0].id,
            blockId: blk.id,
            roomNumber: `${101 + i}-${runTag.slice(-3)}`,
            floor: (i % 3) + 1,
            capacity: 3
          }
        });
        inserted++;
      }
    } else if (tableKey === 'VisitorLog') {
      const branches = await ensureBranches();
      const students = await ensureStudents();
      const purposes = ['Parent Meet', 'Document Submission', 'Hostel Parcel Drop', 'Admission Enquiry'];
      for (let i = 0; i < count; i++) {
        const stu = pick(students, i);
        await prisma.hostelVisitorLog.create({
          data: {
            branchId: stu.branchId || branches[0].id,
            visitorName: makeName(i + 110),
            visitorPhone: makeMobile(seedBase, 1100 + i),
            purpose: pick(purposes, i),
            hostStudentId: stu.id,
            otpCode: String(100000 + ((i * 7919) % 899999)),
            otpVerified: i % 2 === 0,
            checkedInAt: new Date()
          }
        });
        inserted++;
      }
    } else if (tableKey === 'AlumniProfile') {
      const branches = await ensureBranches();
      for (let i = 0; i < count; i++) {
        await prisma.alumniProfile.create({
          data: {
            branchId: pick(branches, i).id,
            fullName: makeName(i + 130),
            email: `alumni.${runTag.toLowerCase()}.${i + 1}@skanda.edu.in`,
            graduationYear: 2018 + (i % 7),
            department: pick(DEPARTMENTS, i),
            company: pick(COMPANIES, i),
            roleTitle: i % 2 === 0 ? 'Senior Software Engineer' : 'Product Manager',
            story: 'Grateful for the strong academic foundation and mentorship at Skanda International School.',
            isPublished: true,
            status: 'VERIFIED'
          }
        });
        inserted++;
      }
    } else if (tableKey === 'PlacementDrive') {
      const branches = await ensureBranches();
      const roles = ['Software Development Engineer', 'Associate Analyst', 'Graduate Engineer Trainee', 'Product Intern'];
      for (let i = 0; i < count; i++) {
        await prisma.placementDrive.create({
          data: {
            branchId: pick(branches, i).id,
            companyName: pick(COMPANIES, i),
            jobTitle: pick(roles, i),
            packageLpa: 6.5 + (i % 6) * 2.5,
            minCgpa: 6.5,
            maxBacklogs: 0,
            driveDate: makeDateOffset(15 + i * 4),
            moderationStatus: 'APPROVED'
          }
        });
        inserted++;
      }
    } else if (tableKey === 'AuditLog') {
      const branches = await ensureBranches();
      for (let i = 0; i < count; i++) {
        const br = pick(branches, i);
        if (prisma.auditLog) {
          await prisma.auditLog.create({
            data: {
              branchId: br.id,
              actorName: actorEmail || 'Super Admin',
              actorRole: 'SUPER_ADMIN',
              module: 'Governance & Seeding',
              action: `Sample Governance Audit Event #${i + 1} (${runTag})`,
              status: 'VERIFIED'
            }
          });
        }
        if (typeof superAdminRoutes.recordAuditEvent === 'function') {
          superAdminRoutes.recordAuditEvent({
            actor: actorEmail || 'Super Admin',
            role: 'SUPER_ADMIN',
            branch: br.code || 'GLOBAL',
            module: 'Governance & Seeding',
            action: `Sample Governance Audit Event #${i + 1} (${runTag})`,
            status: 'VERIFIED'
          });
        }
        inserted++;
      }
    }

    const def = SEEDABLE_TABLE_DEFS.find((d) => d.key === tableKey);
    const totalNow = def ? await getTableCount(def) : inserted;
    summary.push({ tableKey, label: def?.label || tableKey, insertedCount: inserted, totalNow });
  }

  // Record a single BULK_DUMMY_SEED entry in AuditLog
  if (typeof superAdminRoutes.recordAuditEvent === 'function') {
    const totalInserted = summary.reduce((acc, s) => acc + s.insertedCount, 0);
    superAdminRoutes.recordAuditEvent({
      actor: actorEmail || 'Super Admin',
      role: 'SUPER_ADMIN',
      branch: 'GLOBAL',
      module: 'BULK_DUMMY_SEED',
      action: `BULK_DUMMY_SEED: Inserted ${totalInserted} dummy records across ${summary.length} tables`,
      status: 'SUCCESS'
    });
  }

  return summary;
}

module.exports = {
  getSeedableTablesWithCounts,
  seedDummyData
};
