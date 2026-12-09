const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const app = require('../src/index');
const prisma = require('../src/db');

const JWT_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';

describe('Gate & Visitors Management Integration Tests', () => {
  let branchA;
  let branchB;
  let ayA;
  let adminA;
  let studentUserA;
  let studentProfileA;
  let adminAToken;
  let studentAToken;
  let createdVisitorId;
  let createdPickupId;

  beforeAll(async () => {
    const suffix = Date.now().toString().slice(-6);
    branchA = await prisma.branch.create({
      data: { code: `GTEA-${suffix}`, name: `Gate Branch A ${suffix}`, city: 'Bengaluru', institutionMode: 'SCHOOL' }
    });
    branchB = await prisma.branch.create({
      data: { code: `GTEB-${suffix}`, name: `Gate Branch B ${suffix}`, city: 'Mysuru', institutionMode: 'SCHOOL' }
    });
    ayA = await prisma.academicYear.create({
      data: { branchId: branchA.id, name: '2026-2027', isCurrent: true }
    });

    const pwdHash = await bcrypt.hash('Password@123', 10);
    adminA = await prisma.user.create({
      data: { branchId: branchA.id, fullName: 'Gate Admin A', email: `gadmin.${suffix}@skanda.edu.in`, passwordHash: pwdHash, role: 'ADMIN' }
    });
    studentUserA = await prisma.user.create({
      data: { branchId: branchA.id, fullName: 'Gate Student A', email: `gstu.${suffix}@skanda.edu.in`, mobile: '9876543210', passwordHash: pwdHash, role: 'STUDENT' }
    });
    studentProfileA = await prisma.studentProfile.create({
      data: {
        userId: studentUserA.id,
        branchId: branchA.id,
        academicYearId: ayA.id,
        admissionNo: `GTE-ADM-${suffix}`,
        rollNumber: `G-${suffix}`,
        classOrCourse: 'Grade 8',
        section: 'A',
        institutionType: 'SCHOOL'
      }
    });

    adminAToken = jwt.sign({ portalUserId: adminA.id, role: 'ADMIN', branchId: branchA.id }, JWT_SECRET, { expiresIn: '35m' });
    studentAToken = jwt.sign({ portalUserId: studentUserA.id, role: 'STUDENT', branchId: branchA.id }, JWT_SECRET, { expiresIn: '35m' });
  });

  afterAll(async () => {
    if (branchB) await prisma.branch.delete({ where: { id: branchB.id } }).catch(() => {});
    if (branchA) await prisma.branch.delete({ where: { id: branchA.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  test('1. Enforces RBAC (403 for STUDENT) and cross-branch isolation (403)', async () => {
    const stuRes = await request(app)
      .get('/api/admin/gate/visitors')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(stuRes.status).toBe(403);

    const crossRes = await request(app)
      .get('/api/admin/gate/visitors')
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-branch-id', branchB.id);
    expect(crossRes.status).toBe(403);
  });

  test('2. Registers, edits, and checks out a Visitor', async () => {
    const createRes = await request(app)
      .post('/api/admin/gate/visitors')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        visitorName: 'Ramesh Kumar',
        phone: '9876543210',
        purpose: 'Parent Meeting',
        personToMeet: 'Principal',
        idProofType: 'Driving License',
        idProofNumber: 'KA01-2020-9999',
        vehicleNumber: 'KA-01-AB-1234'
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.visitor.status).toBe('CHECKED_IN');
    createdVisitorId = createRes.body.visitor.id;

    const putRes = await request(app)
      .put(`/api/admin/gate/visitors/${createdVisitorId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        visitorName: 'Ramesh K',
        phone: '9876543210',
        purpose: 'Fee Inquiry',
        personToMeet: 'Accounts Office',
        vehicleNumber: 'KA-01-AB-9999'
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.visitor.visitorName).toBe('Ramesh K');

    const outRes = await request(app)
      .patch(`/api/admin/gate/visitors/${createdVisitorId}/checkout`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({});
    expect(outRes.status).toBe(200);
    expect(outRes.body.visitor.status).toBe('CHECKED_OUT');
    expect(outRes.body.visitor.checkedOutAt).toBeTruthy();
  });

  test('3. Early Pickup Pass lifecycle: blocks EXITED before approval, approves QR, then marks EXITED', async () => {
    const createRes = await request(app)
      .post('/api/admin/gate/pickups')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        studentId: studentProfileA.id,
        pickupPersonName: 'Suresh Father',
        pickupPersonPhone: '9876501234',
        relation: 'Father',
        reason: 'Doctor Appointment'
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.pickup.status).toBe('PENDING_PARENT');
    expect(createRes.body.pickup.qrPayload).toContain('SKD-GP:');
    createdPickupId = createRes.body.pickup.id;

    // Must block EXITED before APPROVED
    const earlyExit = await request(app)
      .patch(`/api/admin/gate/pickups/${createdPickupId}/status`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ status: 'EXITED' });
    expect(earlyExit.status).toBe(400);

    // Approve & issue QR
    const approveRes = await request(app)
      .patch(`/api/admin/gate/pickups/${createdPickupId}/status`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ status: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.pickup.status).toBe('APPROVED');

    // Mark Exited
    const exitRes = await request(app)
      .patch(`/api/admin/gate/pickups/${createdPickupId}/status`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ status: 'EXITED' });
    expect(exitRes.status).toBe(200);
    expect(exitRes.body.pickup.status).toBe('EXITED');
    expect(exitRes.body.pickup.exitScannedAt).toBeTruthy();
  });
});
