const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const { JWT_SECRET } = require('../middleware/auth');
const { sendOtpViaWhatsApp } = require('../services/whatsappService');

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '35m';

function getExpiresInSeconds(val) {
  const str = String(val || '35m').trim();
  const num = parseInt(str, 10);
  if (isNaN(num)) return 2100;
  if (str.endsWith('h')) return num * 3600;
  if (str.endsWith('d')) return num * 86400;
  if (str.endsWith('s')) return num;
  return num * 60;
}

// Helper to generate next unique application number (collision-safe after deletions)
async function generateApplicationNumber() {
  const currentYear = '2026';
  const existing = await prisma.application.findMany({
    select: { applicationNo: true }
  });
  let maxSeq = 0;
  const prefix = `SIS-${currentYear}-`;
  for (const row of existing) {
    if (row.applicationNo && row.applicationNo.startsWith(prefix)) {
      const n = parseInt(row.applicationNo.slice(prefix.length), 10);
      if (!isNaN(n) && n > maxSeq) maxSeq = n;
    }
  }
  const nextNum = (maxSeq + 1).toString().padStart(4, '0');
  return `${prefix}${nextNum}`;
}

// Generate 6-digit OTP
function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * POST /api/auth/register-step1
 * Full applicant registration creating ApplicantUser + initial DRAFT Application
 */
router.post('/register-step1', async (req, res) => {
  try {
    const { fullName, mobile, email, password } = req.body;

    // Strict Validations
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Full name is required (minimum 2 characters).' });
    }

    const cleanMobile = (mobile || '').toString().trim().replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit mobile number.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim().toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    // Minimum 8 characters with at least 1 letter and 1 number
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
    if (!password || !passwordRegex.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long and contain at least 1 letter and 1 number.'
      });
    }

    // Check existing
    const existingUser = await prisma.applicantUser.findFirst({
      where: {
        OR: [
          { mobile: cleanMobile },
          { email: email.trim().toLowerCase() }
        ]
      },
      include: {
        applications: {
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this mobile number or email already exists. Please log in to continue your application.',
        alreadyRegistered: true,
        mobile: existingUser.mobile
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const otpCode = generateOtp();
    const otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

    // Create user & initial draft application
    const applicationNo = await generateApplicationNumber();

    const newUser = await prisma.applicantUser.create({
      data: {
        fullName: fullName.trim(),
        mobile: cleanMobile,
        email: email.trim().toLowerCase(),
        passwordHash,
        isVerified: false,
        otpCode,
        otpExpiresAt,
        applications: {
          create: {
            applicationNo,
            academicYear: '2026-2027',
            status: 'DRAFT',
            currentStep: 1,
            institutionType: 'SCHOOL',
            classOrCourse: 'Grade 6',
            studentDetails: {
              fullName: fullName.trim()
            }
          }
        }
      },
      include: {
        applications: true
      }
    });

    console.log(`\n======================================================`);
    console.log(`[DEV OTP NOTIFICATION] Mobile: ${cleanMobile} | OTP: ${otpCode}`);
    console.log(`Application Created: ${applicationNo}`);
    console.log(`======================================================\n`);
    await sendOtpViaWhatsApp({
      phone: cleanMobile,
      otp: otpCode,
      purpose: 'Admission Step 1 Verification',
      reference: applicationNo
    });

    const application = newUser.applications[0];
    const token = jwt.sign({ userId: newUser.id, mobile: newUser.mobile }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '35m' });

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully. An OTP has been sent for verification.',
      otpPreview: otpCode, // sent for development/demo ease
      token,
      user: {
        id: newUser.id,
        fullName: newUser.fullName,
        mobile: newUser.mobile,
        email: newUser.email,
        isVerified: newUser.isVerified
      },
      application
    });
  } catch (error) {
    console.error('Error in register-step1:', error);
    return res.status(500).json({ success: false, message: 'Registration failed due to a server error.', error: error.message });
  }
});

/**
 * POST /api/auth/send-otp
 * Generates OTP for login or verification
 */
router.post('/send-otp', async (req, res) => {
  try {
    const { mobile } = req.body;
    const cleanMobile = (mobile || '').toString().trim().replace(/\D/g, '');

    if (!cleanMobile || cleanMobile.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
    }

    const user = await prisma.applicantUser.findUnique({
      where: { mobile: cleanMobile }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No application account found with this mobile number. Please start a new application.'
      });
    }

    const otpCode = generateOtp();
    const otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.applicantUser.update({
      where: { id: user.id },
      data: { otpCode, otpExpiresAt }
    });

    console.log(`\n======================================================`);
    console.log(`[DEV OTP SENT] Mobile: ${cleanMobile} | OTP: ${otpCode}`);
    console.log(`======================================================\n`);
    await sendOtpViaWhatsApp({
      phone: cleanMobile,
      otp: otpCode,
      purpose: 'Resume Application & Status Tracking'
    });

    return res.json({
      success: true,
      message: 'OTP has been sent to your registered mobile number.',
      otpPreview: otpCode
    });
  } catch (error) {
    console.error('Error in send-otp:', error);
    return res.status(500).json({ success: false, message: 'Failed to dispatch OTP.', error: error.message });
  }
});

/**
 * POST /api/auth/verify-otp
 * OTP Verification for both registration confirmation and resuming application
 */
router.post('/verify-otp', async (req, res) => {
  try {
    const { mobile, otp } = req.body;
    const cleanMobile = (mobile || '').toString().trim().replace(/\D/g, '');

    if (!cleanMobile || cleanMobile.length !== 10) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number is required.' });
    }

    if (!otp || otp.toString().trim().length < 4) {
      return res.status(400).json({ success: false, message: 'Please enter the OTP.' });
    }

    const user = await prisma.applicantUser.findUnique({
      where: { mobile: cleanMobile },
      include: {
        applications: {
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found for this mobile number.' });
    }

    // Check OTP match or master test OTP '123456'
    const trimmedOtp = otp.toString().trim();
    const isMasterOtp = trimmedOtp === '123456';
    const isMatched = user.otpCode === trimmedOtp;

    if (!isMasterOtp && !isMatched) {
      return res.status(400).json({ success: false, message: 'Invalid OTP entered. Please try again.' });
    }

    if (!isMasterOtp && user.otpExpiresAt && new Date() > new Date(user.otpExpiresAt)) {
      return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
    }

    // Mark verified
    const updatedUser = await prisma.applicantUser.update({
      where: { id: user.id },
      data: {
        isVerified: true,
        otpCode: null
      }
    });

    let application = user.applications && user.applications[0];
    if (!application) {
      const applicationNo = await generateApplicationNumber();
      application = await prisma.application.create({
        data: {
          applicationNo,
          applicantUserId: user.id,
          branchId: req.body?.branchId || null,
          academicYear: '2026-2027',
          status: 'DRAFT',
          currentStep: 1,
          institutionType: 'SCHOOL'
        }
      });
    }

    const token = jwt.sign({ userId: updatedUser.id, mobile: updatedUser.mobile }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '35m' });

    return res.json({
      success: true,
      message: 'Mobile verification successful.',
      token,
      user: {
        id: updatedUser.id,
        fullName: updatedUser.fullName,
        mobile: updatedUser.mobile,
        email: updatedUser.email,
        isVerified: updatedUser.isVerified
      },
      application,
      redirectStep: application?.status === 'DRAFT' ? Math.min(8, Math.max(1, application.currentStep || 1)) : 8
    });
  } catch (error) {
    console.error('Error in verify-otp:', error);
    return res.status(500).json({ success: false, message: 'OTP verification failed.', error: error.message });
  }
});

/**
 * POST /api/auth/login-password
 * Direct login with registered mobile and password
 */
router.post('/login-password', async (req, res) => {
  try {
    const { mobile, password } = req.body;
    const cleanMobile = (mobile || '').toString().trim().replace(/\D/g, '');

    if (!cleanMobile || cleanMobile.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit mobile number.' });
    }

    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required.' });
    }

    const user = await prisma.applicantUser.findUnique({
      where: { mobile: cleanMobile },
      include: {
        applications: {
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'No registered applicant found with this mobile number.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid password. Please verify your credentials or use OTP login.' });
    }

    let application = user.applications && user.applications[0];
    if (!application) {
      const applicationNo = await generateApplicationNumber();
      application = await prisma.application.create({
        data: {
          applicationNo,
          applicantUserId: user.id,
          branchId: req.body?.branchId || null,
          academicYear: '2026-2027',
          status: 'DRAFT',
          currentStep: 1,
          institutionType: 'SCHOOL'
        }
      });
    }

    const token = jwt.sign({ userId: user.id, mobile: user.mobile }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '35m' });

    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        mobile: user.mobile,
        email: user.email,
        isVerified: user.isVerified
      },
      application,
      redirectStep: application?.status === 'DRAFT' ? Math.min(8, Math.max(1, application.currentStep || 1)) : 8
    });
  } catch (error) {
    console.error('Error in login-password:', error);
    return res.status(500).json({ success: false, message: 'Login failed due to a server error.', error: error.message });
  }
});

/**
 * POST /api/auth/refresh
 * Refreshes an active Portal or Applicant JWT before it expires (35m lifetime).
 */
router.post('/refresh', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authorization Bearer token is required.' });
    }
    const currentToken = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET || JWT_SECRET;
    const decoded = jwt.verify(currentToken, secret);

    if (decoded.portalUserId) {
      const user = await prisma.user.findUnique({ where: { id: decoded.portalUserId } });
      if (!user || !user.isActive) {
        return res.status(401).json({ success: false, message: 'User account inactive or not found.' });
      }
    } else if (decoded.userId) {
      const applicant = await prisma.applicantUser.findUnique({ where: { id: decoded.userId } });
      if (!applicant) {
        const appRecord = decoded.applicationId
          ? await prisma.application.findUnique({ where: { id: decoded.applicationId } })
          : null;
        if (!appRecord) {
          return res.status(401).json({ success: false, message: 'Applicant session not found.' });
        }
      }
    } else {
      return res.status(401).json({ success: false, message: 'Invalid token payload.' });
    }

    const { iat, exp, ...payload } = decoded;
    const expiresIn = process.env.JWT_EXPIRES_IN || JWT_EXPIRES_IN || '35m';
    const newToken = jwt.sign(payload, secret, { expiresIn });
    return res.json({
      success: true,
      token: newToken,
      expiresInSeconds: getExpiresInSeconds(expiresIn)
    });
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
});

module.exports = router;
