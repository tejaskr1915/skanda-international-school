const express = require('express');
const request = require('supertest');

const mockStudentFindUnique = jest.fn();
const mockStudentFindFirst = jest.fn();
const mockAttendanceFindMany = jest.fn();
const mockAttendanceFindFirst = jest.fn();
const mockAttendanceCreate = jest.fn();
const mockTimetableFindMany = jest.fn();
const mockAssignmentFindMany = jest.fn();
const mockSubmissionFindMany = jest.fn();
const mockExamMarkFindMany = jest.fn();
const mockHallTicketFindMany = jest.fn();
const mockFeeInvoiceFindMany = jest.fn();
const mockCmsFindMany = jest.fn();
const mockLeaveFindMany = jest.fn();
const mockBranchSubjectFindMany = jest.fn();
const mockAcademicYearFindUnique = jest.fn();
const mockUserFindMany = jest.fn();
const mockAuditLogCreate = jest.fn();

jest.mock('../middleware/rbac', () => ({
  portalAuthMiddleware: (req, _res, next) => {
    req.portalUser = { id: 'u-1', fullName: 'Test User', role: 'STUDENT', branchId: 'br-1' };
    req.user = req.portalUser;
    next();
  },
  requireRole: () => (_req, _res, next) => next(),
  requireModulePermission: () => (_req, _res, next) => next(),
  enforceBranchScope: (_req, _res, next) => next(),
  resolveBranchId: async () => 'br-1',
  getCurrentAcademicYearId: async () => 'ay-1'
}));

jest.mock('../db', () => ({
  studentProfile: {
    findUnique: (...args) => mockStudentFindUnique(...args),
    findFirst: (...args) => mockStudentFindFirst(...args)
  },
  attendanceRecord: {
    findMany: (...args) => mockAttendanceFindMany(...args),
    findFirst: (...args) => mockAttendanceFindFirst(...args),
    create: (...args) => mockAttendanceCreate(...args)
  },
  timetableSlot: { findMany: (...args) => mockTimetableFindMany(...args) },
  assignment: { findMany: (...args) => mockAssignmentFindMany(...args) },
  assignmentSubmission: { findMany: (...args) => mockSubmissionFindMany(...args) },
  examMark: { findMany: (...args) => mockExamMarkFindMany(...args) },
  hallTicket: { findMany: (...args) => mockHallTicketFindMany(...args) },
  feeInvoice: { findMany: (...args) => mockFeeInvoiceFindMany(...args) },
  cmsContent: { findMany: (...args) => mockCmsFindMany(...args) },
  leaveRequest: { findMany: (...args) => mockLeaveFindMany(...args) },
  branchSubject: { findMany: (...args) => mockBranchSubjectFindMany(...args) },
  academicYear: { findUnique: (...args) => mockAcademicYearFindUnique(...args) },
  user: { findMany: (...args) => mockUserFindMany(...args) },
  auditLog: { create: (...args) => mockAuditLogCreate(...args) }
}));

const rolePortalRoutes = require('../routes/rolePortalRoutes');
const branchAdminRoutes = require('../routes/branchAdminRoutes');

const app = express();
app.use(express.json());
app.use('/api/portal', rolePortalRoutes);
app.use('/api/branch-admin', branchAdminRoutes);

describe('Student DB Linkage, Timetable Available Teachers & Attendance Override', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAttendanceFindMany.mockResolvedValue([]);
    mockTimetableFindMany.mockResolvedValue([]);
    mockAssignmentFindMany.mockResolvedValue([]);
    mockSubmissionFindMany.mockResolvedValue([]);
    mockExamMarkFindMany.mockResolvedValue([]);
    mockHallTicketFindMany.mockResolvedValue([]);
    mockFeeInvoiceFindMany.mockResolvedValue([]);
    mockCmsFindMany.mockResolvedValue([]);
    mockLeaveFindMany.mockResolvedValue([]);
    mockAcademicYearFindUnique.mockResolvedValue({ id: 'ay-1', name: '2026-2027' });
    mockAuditLogCreate.mockResolvedValue({});
  });

  it('GET /api/portal/student-view returns real student, parent, subjects, and masked hasGovernmentId', async () => {
    mockStudentFindUnique.mockResolvedValue({
      id: 'stu-1',
      userId: 'u-1',
      branchId: 'br-1',
      academicYearId: 'ay-1',
      admissionNo: 'SIS-2026-1752',
      rollNumber: '24',
      classOrCourse: 'Nursery',
      section: 'A',
      institutionType: 'SCHOOL',
      boardOrDept: 'CBSE',
      dob: '2012-05-15',
      gender: 'Male',
      bloodGroup: 'O+',
      address: 'Indiranagar, Bengaluru',
      aadhaarNumber: '123456789012',
      fatherName: 'Ramesh Rao',
      motherName: 'Lakshmi Rao',
      transportOpted: true,
      hostelOpted: false,
      libraryOpted: true,
      user: { fullName: 'Tejas first grade kr', email: 'tejas@student.skanda.edu.in', mobile: '9876543210' },
      branch: { id: 'br-1', name: 'Skanda Indiranagar', activeAcademicYear: '2026-2027', operationalConfig: { attendanceMode: 'DAILY' } },
      parentLinks: [
        {
          parent: {
            phone: '9876543210',
            user: { fullName: 'Ramesh Rao', email: 'ramesh@gmail.com', mobile: '9876543210' }
          }
        }
      ]
    });
    mockBranchSubjectFindMany.mockResolvedValue([{ name: 'Physics' }, { name: 'Mathematics' }]);

    const res = await request(app).get('/api/portal/student-view');
    expect(res.status).toBe(200);
    expect(res.body.student.fullName).toBe('Tejas first grade kr');
    expect(res.body.student.admissionNo).toBe('SIS-2026-1752');
    expect(res.body.student.subjects).toEqual(['Physics', 'Mathematics']);
    expect(res.body.student.hasGovernmentId).toBe(true);
    expect(res.body.student.aadhaarNumber).toBeUndefined();
    expect(res.body.student.fatherName).toBe('Ramesh Rao');
    expect(res.body.student.parentEmail).toBe('ramesh@gmail.com');
  });

  it('POST /api/branch-admin/attendance/override succeeds without reason using valid schema fields', async () => {
    mockStudentFindFirst.mockResolvedValue({ id: 'stu-1' });
    mockAttendanceFindFirst.mockResolvedValue(null);
    mockAttendanceCreate.mockImplementation(async ({ data }) => ({ id: 'att-1', ...data }));

    const res = await request(app)
      .post('/api/branch-admin/attendance/override')
      .send({ studentId: 'stu-1', date: '2026-12-15', status: 'PRESENT', reason: '' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.record.academicYearId).toBe('ay-1');
    expect(res.body.record.markedByUserId).toBe('u-1');
    expect(mockAuditLogCreate).toHaveBeenCalledTimes(1);
  });

  it('GET /api/branch-admin/timetable/available-teachers returns 200 with adopted subjects & availability', async () => {
    mockUserFindMany.mockResolvedValue([
      {
        id: 't-1',
        fullName: 'Sushmitha',
        email: 'sushmitha@skanda.edu.in',
        department: 'Science',
        permissions: { subjects: ['Physics', 'Mathematics'] }
      }
    ]);
    mockTimetableFindMany.mockResolvedValue([]);

    const res = await request(app)
      .get('/api/branch-admin/timetable/available-teachers?day=Monday&periodNo=1');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.teachers).toHaveLength(1);
    expect(res.body.teachers[0].subjects).toEqual(['Physics', 'Mathematics', 'Science']);
    expect(res.body.teachers[0].isAvailable).toBe(true);
  });
});
