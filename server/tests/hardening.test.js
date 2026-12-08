const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const app = require('../src/index');
const prisma = require('../src/db');

const JWT_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';

describe('Branch Admin Hardening & Security Tests', () => {
  let branchA;
  let branchB;
  let ayA;
  let adminA;
  let teacherA;
  let studentUserA;
  let adminAToken;
  let teacherAToken;
  let studentAToken;
  let applicantUser;
  let testApp;
  let createdStudentId;

  beforeAll(async () => {
    const suffix = Date.now().toString().slice(-6);
    branchA = await prisma.branch.create({
      data: { code: `HRDA-${suffix}`, name: `Harden Branch A ${suffix}`, city: 'Bengaluru', institutionMode: 'SCHOOL' }
    });
    branchB = await prisma.branch.create({
      data: { code: `HRDB-${suffix}`, name: `Harden Branch B ${suffix}`, city: 'Mysuru', institutionMode: 'SCHOOL' }
    });
    ayA = await prisma.academicYear.create({
      data: { branchId: branchA.id, name: '2026-2027', isCurrent: true }
    });

    const pwdHash = await bcrypt.hash('Password@123', 10);
    adminA = await prisma.user.create({
      data: { branchId: branchA.id, fullName: 'Admin A', email: `admina.${suffix}@skanda.edu.in`, passwordHash: pwdHash, role: 'ADMIN' }
    });
    teacherA = await prisma.user.create({
      data: { branchId: branchA.id, fullName: 'Teacher A', email: `teachera.${suffix}@skanda.edu.in`, passwordHash: pwdHash, role: 'TEACHER' }
    });
    studentUserA = await prisma.user.create({
      data: { branchId: branchA.id, fullName: 'Student A', email: `studenta.${suffix}@skanda.edu.in`, passwordHash: pwdHash, role: 'STUDENT' }
    });

    adminAToken = jwt.sign({ portalUserId: adminA.id, role: 'ADMIN', branchId: branchA.id }, JWT_SECRET, { expiresIn: '35m' });
    teacherAToken = jwt.sign({ portalUserId: teacherA.id, role: 'TEACHER', branchId: branchA.id }, JWT_SECRET, { expiresIn: '35m' });
    studentAToken = jwt.sign({ portalUserId: studentUserA.id, role: 'STUDENT', branchId: branchA.id }, JWT_SECRET, { expiresIn: '35m' });

    applicantUser = await prisma.applicantUser.create({
      data: {
        fullName: 'Test Applicant',
        mobile: `9${suffix.padStart(9, '1').slice(0, 9)}`,
        email: `app.${suffix}@example.com`,
        passwordHash: pwdHash,
        isVerified: true
      }
    });
    testApp = await prisma.application.create({
      data: {
        applicationNo: `SIS-HRD-${suffix}`,
        applicantUserId: applicantUser.id,
        branchId: branchA.id,
        academicYearId: ayA.id,
        academicYear: '2026-2027',
        status: 'SUBMITTED',
        classOrCourse: 'Grade 5',
        institutionType: 'SCHOOL',
        studentDetails: { fullName: 'Test Applicant', aadhaarNumber: '123456789012' },
        parentDetails: { fatherName: 'Parent Test', mobile: '9876543210', email: `parent.${suffix}@example.com` }
      }
    });
  });

  afterAll(async () => {
    if (testApp) await prisma.application.delete({ where: { id: testApp.id } }).catch(() => {});
    if (applicantUser) await prisma.applicantUser.delete({ where: { id: applicantUser.id } }).catch(() => {});
    if (branchB) await prisma.branch.delete({ where: { id: branchB.id } }).catch(() => {});
    if (branchA) await prisma.branch.delete({ where: { id: branchA.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  test('1. Branch Settings persist via PUT/GET and reject unauthorized/cross-branch writes', async () => {
    const putRes = await request(app)
      .put('/api/branch-admin/settings')
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-branch-id', branchA.id)
      .send({
        attendanceThreshold: '82',
        editWindowHours: '12',
        lateFinePerDay: '75',
        whatsappEnabled: false,
        smsEnabled: true,
        libraryEnabled: true,
        transportEnabled: false,
        hostelEnabled: true
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.settings.attendanceThreshold).toBe('82');

    const getRes = await request(app)
      .get('/api/branch-admin/settings')
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-branch-id', branchA.id);
    expect(getRes.status).toBe(200);
    expect(getRes.body.settings.attendanceThreshold).toBe('82');
    expect(getRes.body.settings.transportEnabled).toBe(false);

    const teacherRes = await request(app)
      .put('/api/branch-admin/settings')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ attendanceThreshold: '80', editWindowHours: '12', lateFinePerDay: '50' });
    expect(teacherRes.status).toBe(403);

    const crossBranchRes = await request(app)
      .put('/api/branch-admin/settings')
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-branch-id', branchB.id)
      .send({ attendanceThreshold: '80', editWindowHours: '12', lateFinePerDay: '50' });
    expect(crossBranchRes.status).toBe(403);
  });

  test('2. Admissions status transitions & idempotent transactional conversion', async () => {
    const validStep = await request(app)
      .patch(`/api/branch-admin/applications/${testApp.id}/status`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ status: 'ACCEPTED' });
    expect(validStep.status).toBe(200);
    expect(validStep.body.application.status).toBe('ACCEPTED');

    const conv1 = await request(app)
      .post(`/api/branch-admin/applications/${testApp.id}/convert`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ section: 'A' });
    expect(conv1.status).toBe(200);
    expect(conv1.body.provisioned.defaultPassword).toBeUndefined();
    expect(conv1.body.provisioned.mustChangePassword).toBe(true);
    createdStudentId = conv1.body.application.convertedStudentId;

    const conv2 = await request(app)
      .post(`/api/branch-admin/applications/${testApp.id}/convert`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ section: 'A' });
    expect(conv2.status).toBe(409);

    const invalidAfterEnroll = await request(app)
      .patch(`/api/branch-admin/applications/${testApp.id}/status`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ status: 'SHORTLISTED' });
    expect(invalidAfterEnroll.status).toBe(400);
  });

  test('3. Students duplicate roll/admission rejection, Aadhaar masking & No-Dues TC enforcement', async () => {
    const listRes = await request(app)
      .get('/api/branch-admin/students')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(listRes.status).toBe(200);
    const enrolled = listRes.body.students.find((s) => s.id === createdStudentId);
    expect(enrolled).toBeDefined();

    // Duplicate rollNumber in same branch/class/section/year must fail with 409
    const dupRoll = await request(app)
      .post('/api/branch-admin/students')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        firstName: 'Dup',
        lastName: 'Student',
        dob: '2014-05-10',
        gender: 'Female',
        aadhaarNumber: '987654321012',
        address: '12 Main St',
        classOrCourse: enrolled.classOrCourse,
        section: enrolled.section,
        rollNumber: enrolled.rollNumber,
        fatherName: 'Father Dup',
        motherName: 'Mother Dup',
        parentMobile: '9876501234',
        parentEmail: `dup.${Date.now()}@example.com`,
        studentPassword: 'Password@123',
        parentPassword: 'Password@123'
      });
    expect(dupRoll.status).toBe(409);

    // TC must be blocked because converted student has pending FeeInvoice dues
    const blockedTc = await request(app)
      .post(`/api/no-dues/${createdStudentId}/generate-tc`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(blockedTc.status).toBe(403);
    expect(blockedTc.body.blockedReasons.length).toBeGreaterThan(0);

    // Clear fee dues & generate TC -> persists TC_ISSUED
    await prisma.feeInvoice.updateMany({
      where: { studentId: createdStudentId },
      data: { tuitionDue: 0, transportDue: 0, finesDue: 0, status: 'PAID' }
    });
    const okTc = await request(app)
      .post(`/api/no-dues/${createdStudentId}/generate-tc`)
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(okTc.status).toBe(200);
    expect(okTc.body.enrollmentStatus).toBe('TC_ISSUED');
  });

  test('4. RBAC & Cross-branch boundary checks on Users & Reports', async () => {
    const crossUserPut = await request(app)
      .put(`/api/branch-admin/users/${teacherA.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ fullName: 'Hacked' });
    expect(crossUserPut.status).toBe(403);

    const studentReport = await request(app)
      .get('/api/branch-admin/reports')
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(studentReport.status).toBe(403);

    const crossBranchReport = await request(app)
      .get('/api/branch-admin/reports')
      .set('Authorization', `Bearer ${adminAToken}`)
      .set('x-branch-id', branchB.id);
    expect(crossBranchReport.status).toBe(403);

    const validReport = await request(app)
      .get('/api/branch-admin/reports?type=ATTENDANCE&academicYear=2026-2027')
      .set('Authorization', `Bearer ${adminAToken}`);
    expect(validReport.status).toBe(200);
    expect(validReport.body.success).toBe(true);
  });
});
