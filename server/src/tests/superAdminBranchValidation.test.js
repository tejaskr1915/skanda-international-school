const express = require('express');
const request = require('supertest');

const mockBranchFindFirst = jest.fn();
const mockBranchCreate = jest.fn();
const mockBranchSyllabusCreateMany = jest.fn();
const mockBranchGradeCreate = jest.fn();
const mockAcademicYearCreate = jest.fn();
const mockUserFindUnique = jest.fn();
const mockUserCreate = jest.fn();

jest.mock('../middleware/rbac', () => ({
  portalAuthMiddleware: (req, _res, next) => {
    req.portalUser = { id: 'sa-1', fullName: 'Super Admin', role: 'SUPER_ADMIN' };
    req.user = req.portalUser;
    next();
  },
  requireRole: () => (_req, _res, next) => next()
}));

jest.mock('../db', () => ({
  branch: {
    findFirst: (...args) => mockBranchFindFirst(...args),
    create: (...args) => mockBranchCreate(...args)
  },
  user: {
    findUnique: (...args) => mockUserFindUnique(...args),
    create: (...args) => mockUserCreate(...args)
  },
  $transaction: async (cb) =>
    cb({
      branch: { create: (...args) => mockBranchCreate(...args) },
      branchSyllabus: { createMany: (...args) => mockBranchSyllabusCreateMany(...args) },
      branchGradeOrCourse: { create: (...args) => mockBranchGradeCreate(...args) },
      academicYear: { create: (...args) => mockAcademicYearCreate(...args) }
    })
}));

const superAdminRoutes = require('../routes/superAdminRoutes');

const app = express();
app.use(express.json());
app.use('/api/super-admin', superAdminRoutes);

describe('Super Admin Branch & Staff Provisioning Validation', () => {
  const validPayload = {
    name: 'Skanda Whitefield Campus',
    code: 'SKD-WFD-01',
    institutionType: 'SCHOOL',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560066',
    address: 'Whitefield Main Road, Bengaluru',
    phone: '9845012345',
    branchEmail: 'branch.wfd@skanda.edu.in',
    startTime: '08:30 AM',
    endTime: '03:30 PM',
    activeAcademicYear: '2026-2027',
    admissionStatus: 'OPEN',
    boards: [{ code: 'CBSE', name: 'CBSE', licenceNumber: 'CBSE-LIC-830912' }],
    selectedGrades: ['Grade 1', 'Grade 2']
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockBranchFindFirst.mockResolvedValue(null);
    mockBranchCreate.mockImplementation(async ({ data }) => ({ id: 'br-1', ...data }));
    mockUserFindUnique.mockResolvedValue(null);
    mockUserCreate.mockImplementation(async ({ data }) => ({ id: 'usr-1', ...data }));
  });

  it('rejects WAITLIST admissionStatus and only allows OPEN / CLOSED', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({ ...validPayload, admissionStatus: 'WAITLIST' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/OPEN or CLOSED/i);
  });

  it('rejects missing Licence Number on a selected board', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({
        ...validPayload,
        boards: [
          { code: 'CBSE', name: 'CBSE', licenceNumber: 'CBSE-123' },
          { code: 'KSE', name: 'KSE', licenceNumber: '' }
        ]
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Licence.*KSE/i);
  });

  it('rejects End Time (IST) earlier than Start Time (IST)', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({ ...validPayload, startTime: '03:30 PM', endTime: '08:30 AM' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/End Time \(IST\)/i);
  });

  it('creates branch without standalone affiliationNo and auto-populates from first board licence', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches')
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.branch.affiliationNo).toBe('CBSE-LIC-830912');
    expect(res.body.branch.startTime).toBe('08:30 AM');
    expect(res.body.branch.endTime).toBe('03:30 PM');
  });

  it('provisions ADMIN and EXAM_CONTROLLER without requiring teacher Qualification', async () => {
    const res = await request(app)
      .post('/api/super-admin/users')
      .send({
        branchId: 'br-1',
        fullName: 'Rajesh Kulkarni',
        email: 'admin.wfd@skanda.edu.in',
        mobile: '9845012345',
        password: 'Password@123',
        role: 'EXAM_CONTROLLER',
        permissions: { exams: ['create', 'read', 'update'] }
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
  });
});
