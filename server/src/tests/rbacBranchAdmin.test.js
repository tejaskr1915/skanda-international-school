const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockUserFindUnique = jest.fn();

jest.mock('../db', () => ({
  user: {
    findUnique: (...args) => mockUserFindUnique(...args)
  }
}));

const {
  portalAuthMiddleware,
  requireRole,
  requireModulePermission
} = require('../middleware/rbac');

const TEST_JWT_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';

const app = express();
app.use(express.json());
app.post(
  '/api/branch-admin/students',
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'ADMISSION_OFFICER'),
  requireModulePermission('students', 'create'),
  (req, res) => {
    return res.status(201).json({ success: true, role: req.portalUser.role });
  }
);

describe('BRANCH_ADMIN RBAC normalization & permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows BRANCH_ADMIN (and lowercase branch_admin) to enroll students without 403', async () => {
    mockUserFindUnique.mockResolvedValue({
      id: 'ba-1',
      fullName: 'Branch Admin',
      email: 'admin@skanda.edu.in',
      role: 'branch_admin',
      branchId: 'br-1',
      isActive: true,
      permissions: {}
    });

    const token = jwt.sign({ portalUserId: 'ba-1' }, TEST_JWT_SECRET, { expiresIn: '1h' });
    const res = await request(app)
      .post('/api/branch-admin/students')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Tejas kr' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.role).toBe('BRANCH_ADMIN');
  });

  it('rejects STUDENT role with 403', async () => {
    mockUserFindUnique.mockResolvedValue({
      id: 'st-1',
      fullName: 'Student',
      email: 'student@skanda.edu.in',
      role: 'STUDENT',
      branchId: 'br-1',
      isActive: true,
      permissions: {}
    });

    const token = jwt.sign({ portalUserId: 'st-1' }, TEST_JWT_SECRET, { expiresIn: '1h' });
    const res = await request(app)
      .post('/api/branch-admin/students')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Tejas kr' });

    expect(res.status).toBe(403);
  });
});
