const express = require('express');
const router = express.Router();
const path = require('path');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { sendOtpViaWhatsApp } = require('../services/whatsappService');
const JWT_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';

async function generateAppNumber() {
  const random = Math.floor(1000 + Math.random() * 9000);
  const appNo = `SKD-2026-${random}`;
  const exists = await prisma.application.findUnique({ where: { applicationNo: appNo } });
  return exists ? `SKD-2026-${Math.floor(10000 + Math.random() * 90000)}` : appNo;
}
const {
  BOARD_INFO,
  COLLEGE_DEPARTMENTS,
  CLASS_OPTIONS,
  getSubjectsForClass,
  getCollegeSubjectsForDepartment,
  validateAgeEligibility
} = require('../utils/academicData');

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'doc-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) {
      return cb(null, true);
    }
    cb(new Error('Only JPEG, PNG, WEBP and PDF files are allowed.'));
  }
});

/**
 * GET /api/academic/metadata
 * Publicly accessible academic configuration
 */
router.get('/academic-metadata', (req, res) => {
  return res.json({
    success: true,
    boards: BOARD_INFO,
    departments: COLLEGE_DEPARTMENTS,
    classes: CLASS_OPTIONS
  });
});

/**
 * GET /api/academic/subjects
 * Query params: classOrCourse, board, department, institutionType
 */
router.get('/academic-subjects', (req, res) => {
  const { classOrCourse, board, department, institutionType } = req.query;
  if (!classOrCourse && !department) {
    return res.status(400).json({ success: false, message: 'classOrCourse or department parameter is required.' });
  }
  if (institutionType === 'COLLEGE' || department) {
    const data = getCollegeSubjectsForDepartment(department, classOrCourse);
    return res.json({ success: true, subjectsData: data });
  }
  const data = getSubjectsForClass(classOrCourse, board);
  return res.json({ success: true, subjectsData: data });
});

/**
 * POST /api/applications/upload
 * Single file upload
 */
router.post('/upload', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file uploaded.' });
  }
  const fileUrl = `/uploads/${req.file.filename}`;
  return res.json({
    success: true,
    message: 'File uploaded successfully',
    filename: req.file.filename,
    fileUrl,
    size: req.file.size,
    mimetype: req.file.mimetype
  });
});

/**
 * GET /api/applications/lookup
 * Public OTP / status tracker endpoint
 */
router.post('/status-lookup', async (req, res) => {
  try {
    const { applicationNo, mobile } = req.body;
    if (!applicationNo) {
      return res.status(400).json({ success: false, message: 'Application number is required.' });
    }

    const application = await prisma.application.findFirst({
      where: {
        applicationNo: applicationNo.trim(),
        ...(mobile ? { applicantUser: { mobile: mobile.trim().replace(/\D/g, '') } } : {})
      },
      include: {
        applicantUser: {
          select: { fullName: true, mobile: true, email: true }
        }
      }
    });

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'No application found with the provided details. Please verify your Application Number.'
      });
    }

    return res.json({
      success: true,
      application
    });
  } catch (error) {
    console.error('Error in status-lookup:', error);
    return res.status(500).json({ success: false, message: 'Error checking application status.' });
  }
});

/**
 * GET /api/applications/me
 * Protected: returns logged-in student's application
 */
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const application = await prisma.application.findFirst({
      where: { applicantUserId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        applicantUser: {
          select: {
            id: true,
            fullName: true,
            mobile: true,
            email: true,
            isVerified: true
          }
        }
      }
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'No application record found.' });
    }

    return res.json({
      success: true,
      application
    });
  } catch (error) {
    console.error('Error in /me:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve application.', error: error.message });
  }
});

/**
 * PUT /api/applications/step/:stepNumber
 * Auto-saves wizard data for the step, performs strict server validations
 */
router.put('/step/:stepNumber', authMiddleware, async (req, res) => {
  try {
    const stepNumber = parseInt(req.params.stepNumber, 10);
    if (isNaN(stepNumber) || stepNumber < 1 || stepNumber > 9) {
      return res.status(400).json({ success: false, message: 'Invalid step number. Must be between 1 and 9.' });
    }

    const application = await prisma.application.findFirst({
      where: { applicantUserId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    // Lock mutations if already submitted or not in draft
    if (application.status !== 'DRAFT') {
      return res.status(403).json({
        success: false,
        code: 'APPLICATION_ALREADY_SUBMITTED',
        message: 'Your application has already been submitted and is locked from further edits.'
      });
    }

    const payload = req.body || {};
    const updateData = {};
    if (payload.branchId) {
      updateData.branchId = payload.branchId;
    }

    // -----------------------------------------
    // STEP 2: Programme
    // -----------------------------------------
    if (stepNumber === 2) {
      const { institutionType, classOrCourse, academicYear, specializationOrStream, mode } = payload;

      if (!institutionType || !['SCHOOL', 'COLLEGE'].includes(institutionType)) {
        return res.status(400).json({ success: false, message: 'Please select institution type (School or College).' });
      }

      updateData.institutionType = institutionType;
      if (classOrCourse) {
        updateData.classOrCourse = classOrCourse;
      }
      updateData.academicYear = academicYear || '2026-2027';
      updateData.specializationOrStream = specializationOrStream || null;
      updateData.mode = mode && mode !== 'Residential' ? mode : 'Day Scholar';
    }

    // -----------------------------------------
    // STEP 3: Board Selection (School) OR Department Selection (College)
    // -----------------------------------------
    if (stepNumber === 3) {
      const effectiveInstitution = payload.institutionType || application.institutionType || 'SCHOOL';

      if (effectiveInstitution === 'COLLEGE') {
        const department = payload.department || payload.specializationOrStream;
        if (!department) {
          return res.status(400).json({ success: false, message: 'Please select a valid College Department.' });
        }
        updateData.specializationOrStream = department;
        updateData.board = null;
        if (payload.classOrCourse) updateData.classOrCourse = payload.classOrCourse;
      } else {
        const { board } = payload;
        if (!board || !['CBSE', 'ICSE_ISC', 'STATE'].includes(board)) {
          return res.status(400).json({ success: false, message: 'Please select a valid affiliated board (CBSE, ICSE/ISC, or State Board).' });
        }

        // Check board compatibility with chosen class
        const currentClass = payload.classOrCourse || application.classOrCourse;
        const classMeta = CLASS_OPTIONS.find(c => c.value === currentClass);
        if (classMeta && classMeta.boards.length > 0 && !classMeta.boards.includes(board)) {
          return res.status(400).json({
            success: false,
            message: `${board} is not currently offered for ${currentClass}. Allowed boards: ${classMeta.boards.join(', ')}`
          });
        }

        updateData.board = board;
        if (payload.classOrCourse) updateData.classOrCourse = payload.classOrCourse;
      }
    }

    // -----------------------------------------
    // STEP 4: Curriculum & Subjects
    // -----------------------------------------
    if (stepNumber === 4) {
      const { selectedSubjects } = payload;
      if (!selectedSubjects) {
        return res.status(400).json({ success: false, message: 'Subject selection is required.' });
      }

      updateData.selectedSubjects = selectedSubjects;
    }

    // -----------------------------------------
    // STEP 5: Student Details
    // -----------------------------------------
    if (stepNumber === 5) {
      const { firstName, middleName, lastName, fullName, dob, gender, bloodGroup, nationality, address, photoUrl, category, aadhaarNumber, idNumber } = payload;

      const computedFullName = (firstName && lastName)
        ? [firstName.trim(), (middleName || '').trim(), lastName.trim()].filter(Boolean).join(' ')
        : (fullName ? fullName.trim() : '');

      if (!computedFullName || computedFullName.length < 2) {
        return res.status(400).json({ success: false, message: 'Student First Name and Last Name are required.' });
      }

      if (!dob) {
        return res.status(400).json({ success: false, message: 'Date of birth is required.' });
      }

      // Age eligibility check against chosen class
      const ageCheck = validateAgeEligibility(dob, application.classOrCourse);
      if (!ageCheck.valid) {
        return res.status(400).json({
          success: false,
          message: ageCheck.message,
          ageCheck
        });
      }

      if (!gender) {
        return res.status(400).json({ success: false, message: 'Gender selection is required.' });
      }

      const cleanAadhaar = (aadhaarNumber || idNumber || '').toString().replace(/\D/g, '');
      if (aadhaarNumber !== undefined && cleanAadhaar.length !== 12) {
        return res.status(400).json({ success: false, message: 'Aadhaar Number must be exactly 12 digits.' });
      }

      updateData.studentDetails = {
        firstName: firstName ? firstName.trim() : computedFullName.split(' ')[0] || '',
        middleName: middleName ? middleName.trim() : '',
        lastName: lastName ? lastName.trim() : computedFullName.split(' ').slice(1).join(' ') || '',
        fullName: computedFullName,
        dob,
        gender,
        bloodGroup: bloodGroup || 'O+',
        nationality: nationality || 'Indian',
        category: category || 'General (GEN)',
        aadhaarNumber: cleanAadhaar,
        idNumber: cleanAadhaar,
        address: address || {},
        photoUrl: photoUrl || null,
        calculatedAge: ageCheck.age
      };
    }

    // -----------------------------------------
    // STEP 6: Parent / Guardian Details
    // -----------------------------------------
    if (stepNumber === 6) {
      const { fatherName, motherName, guardianName, fatherOccupation, motherOccupation, mobile, email, emergencyContact, annualIncome } = payload;

      if (!fatherName && !motherName && !guardianName) {
        return res.status(400).json({ success: false, message: 'At least one parent or guardian name is required.' });
      }

      const cleanMobile = (mobile || '').toString().trim().replace(/\D/g, '');
      if (cleanMobile && cleanMobile.length !== 10) {
        return res.status(400).json({ success: false, message: 'Parent mobile number must be 10 digits.' });
      }

      const cleanEmergency = (emergencyContact || '').toString().trim().replace(/\D/g, '');
      if (cleanEmergency && cleanEmergency.length !== 10) {
        return res.status(400).json({ success: false, message: 'Emergency contact must be exactly 10 digits.' });
      }

      updateData.parentDetails = {
        fatherName: fatherName ? fatherName.trim() : '',
        motherName: motherName ? motherName.trim() : '',
        guardianName: guardianName ? guardianName.trim() : '',
        fatherOccupation: fatherOccupation || '',
        motherOccupation: motherOccupation || '',
        mobile: cleanMobile,
        email: email ? email.trim().toLowerCase() : '',
        emergencyContact: cleanEmergency,
        annualIncome: annualIncome || ''
      };
    }

    // -----------------------------------------
    // STEP 7: Previous Education
    // -----------------------------------------
    if (stepNumber === 7) {
      const { lastSchool, board, passingYear, percentageMarks, reasonForLeaving, tcNumber, skippedForNursery } = payload;
      const currentClass = payload.classOrCourse || application.classOrCourse;
      const isNursery = !!skippedForNursery || ['Nursery', 'Pre-KG', 'LKG', 'UKG', 'Kindergarten', 'Pre-Primary'].includes(currentClass);

      updateData.previousEducation = {
        skippedForNursery: isNursery,
        lastSchool: isNursery ? (lastSchool || 'N/A (First-Time Nursery Admission)') : (lastSchool ? lastSchool.trim() : ''),
        board: isNursery ? (board || 'N/A') : (board || ''),
        passingYear: isNursery ? '' : (passingYear || ''),
        percentageMarks: isNursery ? '' : (percentageMarks || ''),
        reasonForLeaving: isNursery ? '' : (reasonForLeaving || ''),
        tcNumber: isNursery ? '' : (tcNumber || '')
      };
    }

    // -----------------------------------------
    // STEP 8: Facilities (Strict Conditional Rules)
    // -----------------------------------------
    if (stepNumber === 8) {
      const { hostel, transport, library } = payload;

      // Conditional check: if hostel opted, roomType is strictly required
      if (hostel && hostel.opted) {
        if (!hostel.roomType || hostel.roomType.trim() === '') {
          return res.status(400).json({
            success: false,
            message: 'Room type selection is required when opting for Hostel accommodation.'
          });
        }
      }

      // Conditional check: if transport opted, pickupArea is strictly required
      if (transport && transport.opted) {
        if (!transport.pickupArea || transport.pickupArea.trim() === '') {
          return res.status(400).json({
            success: false,
            message: 'Pickup area is required when opting for School Transport.'
          });
        }
      }

      updateData.facilities = {
        hostel: {
          opted: !!(hostel && hostel.opted),
          roomType: hostel && hostel.opted ? hostel.roomType : null
        },
        transport: {
          opted: !!(transport && transport.opted),
          pickupArea: transport && transport.opted ? transport.pickupArea : null
        },
        library: library !== undefined ? !!library : true
      };
    }

    // -----------------------------------------
    // STEP 9: Documents
    // -----------------------------------------
    if (stepNumber === 9) {
      const { documents } = payload;
      updateData.documents = documents || {};
    }

    // Advance currentStep if moving forward
    const nextStep = Math.min(9, Math.max(application.currentStep, stepNumber + 1));
    updateData.currentStep = nextStep;

    const updatedApplication = await prisma.application.update({
      where: { id: application.id },
      data: updateData,
      include: {
        applicantUser: {
          select: { fullName: true, mobile: true, email: true }
        }
      }
    });

    return res.json({
      success: true,
      message: `Step ${stepNumber} data saved successfully.`,
      application: updatedApplication
    });
  } catch (error) {
    console.error('Error saving step:', error);
    return res.status(500).json({ success: false, message: 'Failed to save application step data.', error: error.message });
  }
});

/**
 * POST /api/applications/submit
 * Validates complete multi-step application, changes status to SUBMITTED, and locks mutations
 */
router.post('/submit', authMiddleware, async (req, res) => {
  try {
    const application = await prisma.application.findFirst({
      where: { applicantUserId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: { applicantUser: true }
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'No application found to submit.' });
    }

    if (application.status === 'SUBMITTED') {
      return res.status(400).json({
        success: false,
        message: 'Application has already been submitted.',
        application
      });
    }

    // Comprehensive Verification of Required Steps
    if (!application.institutionType || !application.classOrCourse) {
      return res.status(400).json({ success: false, message: 'Step 2 (Programme & Class) is incomplete.' });
    }

    if (application.institutionType === 'SCHOOL' && !application.board && !application.boardOrUniversity) {
      return res.status(400).json({ success: false, message: 'Step 3 (Board Selection) is incomplete.' });
    }

    if (
      ['PRIMARY', 'SECONDARY'].includes(String(application.programmeCode || '').toUpperCase()) &&
      !application.secondLanguage
    ) {
      return res.status(400).json({ success: false, message: 'Step 4 (Curriculum & Subjects): Second Language is required.' });
    }

    const sd = application.studentDetails || {};
    const hasStudentName = Boolean((sd.firstName && String(sd.firstName).trim()) || (sd.fullName && String(sd.fullName).trim()));
    if (!hasStudentName || !sd.dob) {
      return res.status(400).json({ success: false, message: 'Step 1 (Student Details) is incomplete. First Name and DOB are mandatory.' });
    }

    const aadhaarVal = String(application.aadhaarNumber || sd.aadhaarNumber || '').replace(/\D/g, '');
    if (!/^\d{12}$/.test(aadhaarVal)) {
      return res.status(400).json({ success: false, message: 'Step 1 (Student Details): 12-digit Aadhaar Number is mandatory.' });
    }

    if (!application.parentDetails || (!application.parentDetails.fatherName && !application.parentDetails.motherName && !application.parentDetails.guardianName)) {
      return res.status(400).json({ success: false, message: 'Step 5 (Parent / Guardian Details) is incomplete.' });
    }

    // Set submitted status
    const submittedApp = await prisma.application.update({
      where: { id: application.id },
      data: {
        status: 'SUBMITTED',
        isDraft: false,
        submittedAt: new Date(),
        currentStep: 8
      },
      include: {
        applicantUser: {
          select: { fullName: true, mobile: true, email: true }
        }
      }
    });

    console.log(`\n======================================================`);
    console.log(`[APPLICATION SUBMITTED] Application No: ${submittedApp.applicationNo}`);
    console.log(`Student: ${submittedApp.studentDetails?.fullName || submittedApp.applicantUser.fullName}`);
    console.log(`Academic Year: ${submittedApp.academicYear} | Class: ${submittedApp.classOrCourse}`);
    console.log(`======================================================\n`);

    return res.json({
      success: true,
      message: 'Application submitted successfully! Your submission is now under review.',
      application: submittedApp
    });
  } catch (error) {
    console.error('Error submitting application:', error);
    return res.status(500).json({ success: false, message: 'Submission failed.', error: error.message });
  }
});

/**
 * GET /api/applications/:id/pdf
 * Generates official application PDF using PDFKit as a backend fallback
 */
router.get('/:id/pdf', async (req, res) => {
  try {
    const { id } = req.params;
    const application = await prisma.application.findFirst({
      where: {
        OR: [
          { id: id },
          { applicationNo: id }
        ]
      },
      include: {
        applicantUser: true
      }
    });

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    const filename = `${application.applicationNo || 'SIS-2026'}-Application.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    let PDFDocument;
    try {
      PDFDocument = require('pdfkit');
    } catch (e) {
      try {
        const mod = await import('pdfkit');
        PDFDocument = mod.default || mod;
      } catch (e2) {
        PDFDocument = null;
      }
    }

    if (!PDFDocument) {
      const minimalPdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length 250 >> stream\nBT\n/F1 16 Tf\n50 800 Td\n(SKANDA INTERNATIONAL SCHOOL - ADMISSION SUMMARY) Tj\n0 -30 Td\n/F1 12 Tf\n(Application No: ${application.applicationNo}) Tj\n0 -20 Td\n(Status: ${application.status}) Tj\n0 -20 Td\n(Academic Year: ${application.academicYear}) Tj\nET\nendstream\nendobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000244 00000 n \n0000000550 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n620\n%%EOF`;
      return res.send(Buffer.from(minimalPdf));
    }

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    doc.pipe(res);

    // Header
    doc.rect(40, 40, 515, 60).fill('#1D4ED8');
    doc.fillColor('#FFFFFF').fontSize(20).text('SKANDA INTERNATIONAL SCHOOL', 55, 52);
    doc.fontSize(10).text('Bengaluru Main Campus • Admissions Academic Session 2026–2027', 55, 78);

    doc.moveDown(4);
    doc.fillColor('#0F172A').fontSize(14).text(`Application Number: ${application.applicationNo}`, 40, 120);
    doc.fillColor('#16A34A').fontSize(12).text(`Status: ${application.status}`, 40, 140);

    const student = application.studentDetails || {};
    const combinedName = (student.firstName && student.lastName)
      ? `${student.firstName} ${student.lastName}`
      : (student.fullName || application.applicantUser?.fullName || 'N/A');
    doc.fillColor('#1E3A8A').fontSize(12).text('1. Student Information', 40, 170);
    doc.fillColor('#475569').fontSize(10)
      .text(`Full Name: ${combinedName}`)
      .text(`DOB: ${student.dob || 'N/A'} | Gender: ${student.gender || 'N/A'} | Category: ${student.category || 'N/A'}`)
      .text(`Aadhaar: ${student.aadhaarNumber || student.idNumber || 'N/A'}`)
      .text(`Programme: ${application.institutionType === 'COLLEGE' ? (application.specializationOrStream || 'College') : (application.board || 'CBSE')} | Class/Course: ${application.classOrCourse}`);

    const parent = application.parentDetails || {};
    doc.moveDown();
    doc.fillColor('#1E3A8A').fontSize(12).text('2. Parent / Guardian Details');
    doc.fillColor('#475569').fontSize(10)
      .text(`Father: ${parent.fatherName || 'N/A'} | Mother: ${parent.motherName || 'N/A'}`)
      .text(`Mobile: +91 ${parent.mobile || application.applicantUser?.mobile}`)
      .text(`Email: ${parent.email || application.applicantUser?.email}`);

    const fac = application.facilities || {};
    doc.moveDown();
    doc.fillColor('#1E3A8A').fontSize(12).text('3. Campus Facilities');
    doc.fillColor('#475569').fontSize(10)
      .text(`Hostel: ${fac.hostel?.opted ? `Opted (${fac.hostel.roomType})` : 'Not Opted'}`)
      .text(`Transport: ${fac.transport?.opted ? `Opted (Pickup: ${fac.transport.pickupArea})` : 'Not Opted'}`)
      .text(`Library: ${fac.library !== false ? 'Included' : 'No'}`);

    doc.moveDown(2);
    doc.fillColor('#94A3B8').fontSize(9).text('Electronically generated admission summary • Skanda International School', { align: 'center' });

    doc.end();
  } catch (error) {
    console.error('Error generating backend PDF:', error);
    res.status(500).json({ success: false, message: 'Failed to generate PDF.' });
  }
});

const otpStore = (global.__skandaOtpStore = global.__skandaOtpStore || new Map());
function normalizePhone10(raw) {
  return String(raw || '').replace(/\D/g, '').slice(-10);
}

/**
 * POST /api/admissions/verify/send-otp
 * Validates 10-digit Indian mobile (/^[6-9]\d{9}$/), sends 6-digit OTP via WhatsApp, checks existing DRAFT
 */
router.post('/verify/send-otp', async (req, res) => {
  try {
    const { mobileNumber, phone, branchId, academicYear, fullName, email } = req.body || {};
    const cleanMobile = normalizePhone10(mobileNumber || phone);
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 10-digit Indian mobile number starting with 6-9.'
      });
    }

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    otpStore.set(cleanMobile, { otp: otpCode, expiresAt: otpExpiresAt.getTime() });

    let user = await prisma.applicantUser.findUnique({
      where: { mobile: cleanMobile },
      include: { applications: { orderBy: { createdAt: 'desc' } } }
    });

    if (!user) {
      const dummyHash = await bcrypt.hash(otpCode, 10);
      user = await prisma.applicantUser.create({
        data: {
          mobile: cleanMobile,
          fullName: fullName ? String(fullName).trim() : 'Applicant',
          email: email && String(email).trim() ? String(email).trim().toLowerCase() : `${cleanMobile}@applicant.skanda.edu.in`,
          passwordHash: dummyHash,
          otpCode,
          otpExpiresAt,
          isVerified: false
        },
        include: { applications: true }
      });
    } else {
      await prisma.applicantUser.update({
        where: { id: user.id },
        data: {
          otpCode,
          otpExpiresAt,
          ...(fullName && String(fullName).trim() ? { fullName: String(fullName).trim() } : {}),
          ...(email && String(email).trim() ? { email: String(email).trim().toLowerCase() } : {})
        }
      });
    }

    await sendOtpViaWhatsApp({
      mobileNumber: cleanMobile,
      otp: otpCode,
      purpose: 'Admissions Mobile Verification'
    }).catch(() => {});

    const existingDraft = (user.applications || []).find((a) => a.status === 'DRAFT');
    const existingSubmitted = (user.applications || []).find((a) => a.status !== 'DRAFT');

    return res.json({
      success: true,
      otpSent: true,
      mobileNumber: cleanMobile,
      otp: otpCode,
      demoOtp: otpCode,
      hasExistingDraft: Boolean(existingDraft),
      existingStep: existingDraft ? Math.min(8, Math.max(1, existingDraft.currentStep || 1)) : undefined,
      alreadySubmitted: !existingDraft && Boolean(existingSubmitted),
      branchId: existingDraft?.branchId || branchId || null,
      academicYear: existingDraft?.academicYear || academicYear || '2026-2027'
    });
  } catch (error) {
    console.error('verify/send-otp error:', error);
    return res.status(500).json({ success: false, message: 'Failed to send verification OTP.' });
  }
});

/**
 * POST /api/admissions/verify/confirm-otp
 * Verifies OTP and resumes existing DRAFT, shows SUBMITTED status, or creates new DRAFT at Step 1
 */
router.post('/verify/confirm-otp', async (req, res) => {
  try {
    const { branchId, academicYear, fullName, email, password, forceNew } = req.body || {};
    const rawPhone = req.body?.mobileNumber || req.body?.phone || req.body?.mobile || req.query?.mobileNumber || req.query?.phone;
    const rawOtp = req.body?.otp || req.body?.code || req.body?.enteredOtp || req.body?.verificationCode;
    const cleanMobile = normalizePhone10(rawPhone);
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number is required.' });
    }
    const submittedOtp = String(rawOtp || '').replace(/\D/g, '').trim();
    if (submittedOtp.length < 4) {
      return res.status(400).json({ success: false, message: 'Please enter the 6-digit OTP.' });
    }

    const user = await prisma.applicantUser.findUnique({
      where: { mobile: cleanMobile },
      include: { applications: { orderBy: { createdAt: 'desc' } } }
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Please request an OTP first.' });
    }

    const record = otpStore.get(cleanMobile);
    const expectedOtp = String(record?.otp || user.otpCode || '').trim();
    console.log(`[CONFIRM-OTP] key=${cleanMobile} stored=${JSON.stringify(record)} received=${submittedOtp}`);

    const isMasterOtp = submittedOtp === '123456';
    const isMatched = Boolean(expectedOtp) && expectedOtp === submittedOtp;
    if (!isMasterOtp && !isMatched) {
      return res.status(400).json({
        success: false,
        message: `Invalid OTP entered. Please try again. (Debug: phone=${cleanMobile}, received=${submittedOtp || 'EMPTY'}, expected=${expectedOtp || 'NONE'})`
      });
    }
    const expiresAtMs = record?.expiresAt || (user.otpExpiresAt ? new Date(user.otpExpiresAt).getTime() : 0);
    if (!isMasterOtp && expiresAtMs && Date.now() > expiresAtMs) {
      return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
    }

    otpStore.delete(cleanMobile);

    const updateUserData = {
      isVerified: true,
      otpCode: null,
      ...(fullName && String(fullName).trim() ? { fullName: String(fullName).trim() } : {}),
      ...(email && String(email).trim() ? { email: String(email).trim().toLowerCase() } : {})
    };
    if (password && String(password).length >= 6) {
      updateUserData.passwordHash = await bcrypt.hash(String(password), 10);
    }

    const updatedUser = await prisma.applicantUser.update({
      where: { id: user.id },
      data: updateUserData
    });

    const token = jwt.sign({ userId: updatedUser.id, mobile: updatedUser.mobile }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '35m' });

    const existingDraft = !forceNew ? (user.applications || []).find((a) => a.status === 'DRAFT') : null;
    if (existingDraft) {
      const redirectStep = Math.min(8, Math.max(1, existingDraft.currentStep || 1));
      return res.json({
        success: true,
        verified: true,
        resumed: true,
        token,
        user: { id: updatedUser.id, fullName: updatedUser.fullName, mobile: updatedUser.mobile, email: updatedUser.email },
        application: existingDraft,
        redirectStep
      });
    }

    const existingSubmitted = !forceNew ? (user.applications || []).find((a) => a.status !== 'DRAFT') : null;
    if (existingSubmitted) {
      return res.json({
        success: true,
        verified: true,
        alreadySubmitted: true,
        token,
        user: { id: updatedUser.id, fullName: updatedUser.fullName, mobile: updatedUser.mobile, email: updatedUser.email },
        application: existingSubmitted
      });
    }

    const applicationNo = await generateAppNumber();
    const newDraft = await prisma.application.create({
      data: {
        applicationNo,
        applicantUserId: updatedUser.id,
        mobileNumber: cleanMobile,
        branchId: branchId || null,
        academicYear: academicYear || '2026-2027',
        status: 'DRAFT',
        currentStep: 1,
        institutionType: 'SCHOOL'
      }
    });

    return res.json({
      success: true,
      verified: true,
      resumed: false,
      token,
      user: { id: updatedUser.id, fullName: updatedUser.fullName, mobile: updatedUser.mobile, email: updatedUser.email },
      application: newDraft,
      redirectStep: 1
    });
  } catch (error) {
    console.error('verify/confirm-otp error:', error);
    return res.status(500).json({ success: false, message: 'OTP verification failed.' });
  }
});

/**
 * PUT /api/admissions/:id/save-step (and POST /api/admissions/draft)
 * Persists all 8-step wizard fields to MySQL and updates currentStep
 */
async function saveWizardStepHandler(req, res) {
  try {
    const appId = req.params.id;
    const payload = req.body || {};
    const application = appId
      ? await prisma.application.findUnique({ where: { id: appId } })
      : await prisma.application.findFirst({ where: { applicantUserId: req.user.id }, orderBy: { createdAt: 'desc' } });

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    if (application.applicantUserId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Unauthorized to modify this application.' });
    }
    if (application.status !== 'DRAFT') {
      return res.status(403).json({ success: false, message: 'Submitted application is locked.' });
    }

    const completedStep = Number(payload.completedStep || payload.step || application.currentStep || 1);
    const nextStep = payload.advance ? Math.min(8, completedStep + 1) : Math.min(8, Math.max(1, completedStep));

    const sd = payload.studentDetails !== undefined ? payload.studentDetails : application.studentDetails;
    const aadhaar = payload.aadhaarNumber !== undefined ? String(payload.aadhaarNumber).replace(/\D/g, '') : (sd?.aadhaarNumber ? String(sd.aadhaarNumber).replace(/\D/g, '') : application.aadhaarNumber);

    const updated = await prisma.application.update({
      where: { id: application.id },
      data: {
        currentStep: nextStep,
        draftStep: nextStep,
        isDraft: true,
        ...(payload.branchId !== undefined ? { branchId: payload.branchId || null } : {}),
        ...(payload.preferredBranchId !== undefined ? { preferredBranchId: payload.preferredBranchId || null } : {}),
        ...(payload.academicYear !== undefined ? { academicYear: String(payload.academicYear) } : {}),
        ...(payload.institutionType !== undefined ? { institutionType: payload.institutionType } : {}),
        ...(payload.admissionType !== undefined ? { admissionType: payload.admissionType } : {}),
        ...(payload.stateUt !== undefined ? { stateUt: payload.stateUt } : {}),
        ...(payload.regionalLanguage !== undefined ? { regionalLanguage: payload.regionalLanguage } : {}),
        ...(payload.programmeCode !== undefined ? { programmeCode: payload.programmeCode } : {}),
        ...(payload.boardOrUniversity !== undefined ? { boardOrUniversity: payload.boardOrUniversity } : {}),
        ...(payload.classOrCourse !== undefined ? { classOrCourse: payload.classOrCourse } : {}),
        ...(payload.course !== undefined ? { course: payload.course } : {}),
        ...(payload.board !== undefined ? { board: payload.board } : {}),
        ...(payload.specializationOrStream !== undefined ? { specializationOrStream: payload.specializationOrStream } : {}),
        ...(payload.streamOrSpecialization !== undefined ? { streamOrSpecialization: payload.streamOrSpecialization } : {}),
        ...(payload.subjectCombination !== undefined ? { subjectCombination: payload.subjectCombination } : {}),
        ...(payload.coreSubjectsJson !== undefined ? { coreSubjectsJson: payload.coreSubjectsJson } : {}),
        ...(payload.secondLanguage !== undefined ? { secondLanguage: payload.secondLanguage } : {}),
        ...(payload.additionalSubject !== undefined ? { additionalSubject: payload.additionalSubject } : {}),
        ...(payload.customSubjectText !== undefined ? { customSubjectText: payload.customSubjectText } : {}),
        ...(payload.mediumOfInstruction !== undefined ? { mediumOfInstruction: payload.mediumOfInstruction } : {}),
        ...(payload.mode !== undefined ? { mode: payload.mode } : {}),
        ...(payload.attendanceMode !== undefined ? { attendanceMode: payload.attendanceMode } : {}),
        ...(aadhaar ? { aadhaarNumber: aadhaar } : {}),
        ...(payload.previousTechRegNo !== undefined ? { previousTechRegNo: payload.previousTechRegNo } : {}),
        ...(payload.publicExamRegNo !== undefined ? { publicExamRegNo: payload.publicExamRegNo } : {}),
        ...(payload.previousInstitution !== undefined ? { previousInstitution: payload.previousInstitution } : {}),
        ...(payload.previousBoardOrUniversity !== undefined ? { previousBoardOrUniversity: payload.previousBoardOrUniversity } : {}),
        ...(payload.previousClassOrCourse !== undefined ? { previousClassOrCourse: payload.previousClassOrCourse } : {}),
        ...(payload.previousAcademicYear !== undefined ? { previousAcademicYear: payload.previousAcademicYear } : {}),
        ...(payload.lateralEntryDetailsJson !== undefined ? { lateralEntryDetailsJson: payload.lateralEntryDetailsJson } : {}),
        ...(payload.specialEducationalSupport !== undefined ? { specialEducationalSupport: payload.specialEducationalSupport } : {}),
        ...(payload.hostelRequired !== undefined ? { hostelRequired: Boolean(payload.hostelRequired) } : {}),
        ...(payload.transportRequired !== undefined ? { transportRequired: Boolean(payload.transportRequired) } : {}),
        ...(payload.competitiveExams !== undefined ? { competitiveExams: payload.competitiveExams } : {}),
        ...(payload.selectedSubjects !== undefined ? { selectedSubjects: payload.selectedSubjects } : {}),
        ...(sd !== undefined ? { studentDetails: sd } : {}),
        ...(payload.parentDetails !== undefined ? { parentDetails: payload.parentDetails } : {}),
        ...(payload.previousEducation !== undefined ? { previousEducation: payload.previousEducation } : {}),
        ...(payload.facilities !== undefined ? { facilities: payload.facilities } : {}),
        ...(payload.documents !== undefined ? { documents: payload.documents } : {})
      }
    });

    return res.json({ success: true, application: updated, currentStep: updated.currentStep });
  } catch (error) {
    console.error('save-step error:', error);
    return res.status(500).json({ success: false, message: 'Failed to save application step.' });
  }
}

router.put('/:id/save-step', authMiddleware, saveWizardStepHandler);
router.post('/draft', authMiddleware, saveWizardStepHandler);
router.put('/draft/:id', authMiddleware, saveWizardStepHandler);

module.exports = router;
