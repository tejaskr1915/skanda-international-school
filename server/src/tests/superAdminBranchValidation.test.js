const express = require('express');
const request = require('supertest');

const mockBranchFindFirst = jest.fn();
const mockBranchFindMany = jest.fn();
const mockBranchCount = jest.fn();
const mockBranchCreate = jest.fn();
const mockBranchSyllabusCreateMany = jest.fn();
const mockBranchGradeCreate = jest.fn();
const mockAcademicYearCreate = jest.fn();
const mockUserFindUnique = jest.fn();
const mockUserFindFirst = jest.fn();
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
    findFirst: (...args) => mockUserFindFirst(...args),
    create: (...args) => mockUserCreate(...args)
  },
  $transaction: async (cb) =>
    cb({
      branch: {
        findFirst: (...args) => mockBranchFindFirst(...args),
        findMany: (...args) => mockBranchFindMany(...args),
        count: (...args) => mockBranchCount(...args),
        create: (...args) => mockBranchCreate(...args)
      },
      user: { create: (...args) => mockUserCreate(...args) },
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
    mockBranchCount.mockResolvedValue(0);
    mockBranchCreate.mockImplementation(async ({ data }) => ({ id: 'br-1', ...data }));
    mockUserFindUnique.mockResolvedValue(null);
    mockUserFindFirst.mockResolvedValue(null);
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

  it('creates a minimal main branch without requiring institution or academic setup fields', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches/main')
      .send({
        name: 'Skanda International',
        code: 'skd-main',
        city: 'Bengaluru'
      });

    expect(res.status).toBe(201);
    expect(res.body.branch).toMatchObject({
      name: 'Skanda International',
      code: 'SKD-MAIN',
      city: 'Bengaluru',
      isMainBranch: true,
      branchType: 'MAIN'
    });
    expect(mockUserCreate).not.toHaveBeenCalled();
  });

  it('optionally creates a main branch admin in the same transaction', async () => {
    const res = await request(app)
      .post('/api/super-admin/branches/main')
      .send({
        name: 'Skanda International',
        code: 'SKD-MAIN',
        city: 'Bengaluru',
        branchAdmin: {
          fullName: 'Main Branch Admin',
          email: 'main.admin@skanda.edu.in',
          phone: '9845012345',
          password: 'Password@123'
        }
      });

    expect(res.status).toBe(201);
    expect(mockUserCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'main.admin@skanda.edu.in',
          role: 'ADMIN',
          branchId: 'br-1',
          mustChangePassword: true
        })
      })
    );
  });

  it('rejects creating a second main branch', async () => {
    mockBranchFindFirst.mockImplementation(async ({ where }) => {
      const isMainLookup = where.OR?.some((condition) => condition.isMainBranch || condition.branchType === 'MAIN');
      return isMainLookup ? { id: 'existing-main' } : null;
    });

    const res = await request(app)
      .post('/api/super-admin/branches/main')
      .send({ name: 'Another Main', code: 'SKD-MAIN-2', city: 'Mysuru' });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/main branch already exists/i);
    expect(mockBranchCreate).not.toHaveBeenCalled();
  });

  it('assigns a new sub branch to the selected main branch', async () => {
    mockBranchCount.mockResolvedValue(1);
    mockBranchFindFirst.mockImplementation(async ({ where }) =>
      where.id === 'main-2' ? { id: 'main-2', isMainBranch: true, branchType: 'MAIN' } : null
    );

    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({ ...validPayload, parentBranchId: 'main-2' });

    expect(res.status).toBe(201);
    expect(mockBranchCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isMainBranch: false,
          branchType: 'SUB',
          parentBranchId: 'main-2'
        })
      })
    );
  });

  it('creates a fully configured main branch when requested explicitly', async () => {
    mockBranchCount.mockResolvedValue(12);

    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({ ...validPayload, isMainBranch: true });

    expect(res.status).toBe(201);
    expect(mockBranchCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isMainBranch: true,
          branchType: 'MAIN',
          parentBranchId: null,
          institutionType: 'SCHOOL',
          city: validPayload.city,
          state: validPayload.state,
          setupCompleted: false
        })
      })
    );
  });

  it('rejects explicitly creating a second main branch', async () => {
    mockBranchFindFirst.mockImplementation(async ({ where }) => {
      const mainLookup = where.OR?.some((condition) => condition.isMainBranch || condition.branchType === 'MAIN');
      return mainLookup ? { id: 'existing-main' } : null;
    });

    const res = await request(app)
      .post('/api/super-admin/branches')
      .send({ ...validPayload, isMainBranch: true });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/main branch already exists/i);
    expect(mockBranchCreate).not.toHaveBeenCalled();
  });

  it('requires an explicit parent when multiple main branches exist', async () => {
    mockBranchCount.mockResolvedValue(2);
    mockBranchFindMany.mockResolvedValue([{ id: 'main-1' }, { id: 'main-2' }]);

    const res = await request(app)
      .post('/api/super-admin/branches')
      .send(validPayload);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/select the main branch/i);
    expect(mockBranchCreate).not.toHaveBeenCalled();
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
