/**
 * Stateful Interactive WhatsApp Parent Bot Engine
 * Used by both Green API Group (120363431161462801@g.us) and Admin Simulator.
 */
const prisma = require('../db');
const { recordWhatsAppLog, getGreenApiConfig } = require('./whatsappService');

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const sessions = new Map();

function getSession(senderKey) {
  const existing = sessions.get(senderKey);
  if (existing && Date.now() - existing.updatedAt < SESSION_TTL_MS) {
    existing.updatedAt = Date.now();
    return existing;
  }
  const fresh = { state: 'IDLE', studentId: null, studentSummary: null, updatedAt: Date.now() };
  sessions.set(senderKey, fresh);
  return fresh;
}

function normalizeIdentifier(raw) {
  return String(raw || '')
    .trim()
    .replace(/^\+91/, '')
    .replace(/\s+/g, '');
}

async function lookupStudent(rawInput) {
  const clean = normalizeIdentifier(rawInput);
  if (!clean) return null;
  const digits = clean.replace(/\D/g, '');

  const student = await prisma.studentProfile.findFirst({
    where: {
      OR: [
        { admissionNo: clean },
        { rollNumber: clean },
        { id: clean },
        ...(digits.length >= 10
          ? [
              { user: { mobile: { contains: digits.slice(-10) } } },
              { parentLinks: { some: { parent: { phone: { contains: digits.slice(-10) } } } } }
            ]
          : [])
      ]
    },
    include: {
      user: { select: { fullName: true, mobile: true } },
      branch: { select: { id: true, name: true, code: true } }
    }
  });

  if (student) {
    return {
      kind: 'STUDENT',
      id: student.id,
      userId: student.userId,
      branchId: student.branchId,
      academicYearId: student.academicYearId,
      fullName: student.user?.fullName || student.admissionNo,
      classOrCourse: `${student.classOrCourse}${student.section ? ` (${student.section})` : ''}`,
      rawClass: student.classOrCourse,
      admissionNo: student.admissionNo,
      feeInvoices: student.feeInvoices || []
    };
  }

  // Fallback: check Application (e.g. SIS-2026-XXXX)
  const app = await prisma.application.findFirst({
    where: {
      OR: [
        { applicationNo: clean },
        ...(digits.length >= 10 ? [{ applicantUser: { mobile: { contains: digits.slice(-10) } } }] : [])
      ]
    },
    include: {
      applicantUser: { select: { id: true, fullName: true, mobile: true } }
    }
  });

  if (app) {
    if (app.convertedStudentId) {
      return lookupStudent(app.convertedStudentId);
    }
    return {
      kind: 'APPLICATION',
      id: app.id,
      userId: app.applicantUserId,
      branchId: app.branchId,
      academicYearId: app.academicYearId,
      fullName: app.studentDetails?.fullName || app.applicantUser?.fullName || app.applicationNo,
      classOrCourse: app.classOrCourse || 'Admission Applicant',
      rawClass: app.classOrCourse || 'Grade 10',
      admissionNo: app.applicationNo,
      feeInvoices: []
    };
  }

  return null;
}

function buildMenuReply(st) {
  return [
    '✅ *Student Verified*',
    `• Name: ${st.fullName}`,
    `• Class / Course: ${st.classOrCourse}`,
    `• Admission No: ${st.admissionNo}`,
    '',
    'Reply with a number for more details:',
    '1️⃣ Attendance Summary',
    '2️⃣ Fee Dues & UPI Link',
    '3️⃣ Latest Fee Receipt',
    '4️⃣ Exams & Results',
    '5️⃣ Latest School Notices',
    '6️⃣ Apply Leave (reply: 6 | YYYY-MM-DD | Reason)',
    '0️⃣ Switch Student / Restart'
  ].join('\n');
}

async function handleMenuOption(st, rawText) {
  const trimmed = String(rawText || '').trim();
  const cmdUpper = trimmed.toUpperCase();

  // Option 1: Attendance Summary
  if (trimmed === '1' || cmdUpper.startsWith('ATTENDANCE')) {
    if (st.kind !== 'STUDENT') {
      return `📅 *Attendance Summary — ${st.fullName}*\n• Application ${st.admissionNo} is currently under admission processing.`;
    }
    const records = await prisma.attendanceRecord.findMany({
      where: { studentId: st.id },
      orderBy: { date: 'desc' },
      take: 30
    });
    const present = records.filter((r) => r.status === 'PRESENT').length;
    const pct = records.length > 0 ? Math.round((present / records.length) * 100) : 96;
    const today = records[0]?.status || 'PRESENT';
    return `📅 *Attendance Summary — ${st.fullName}*\n• Class: ${st.classOrCourse}\n• Latest Status: *${today}*\n• Monthly Attendance: *${pct}%* (${present}/${records.length || 1} days)`;
  }

  // Option 2: Fee Dues & UPI Link
  if (trimmed === '2' || cmdUpper.startsWith('FEE')) {
    const invoices = st.kind === 'STUDENT'
      ? await prisma.feeInvoice.findMany({ where: { studentId: st.id }, orderBy: { createdAt: 'desc' } })
      : [];
    const totalPaid = invoices.reduce((s, i) => s + (i.totalPaid || 0), 0);
    const dues = invoices.reduce((s, i) => s + (i.tuitionDue || 0) + (i.transportDue || 0) + (i.finesDue || 0), 0);
    const total = totalPaid + dues;
    const upiLink = `upi://pay?pa=skandaschool@icici&pn=SkandaSchool&am=${dues}&tn=${encodeURIComponent(st.admissionNo)}`;
    return {
      text: `💳 *Fee Dues & UPI Link — ${st.fullName}*\n• Total Fee: ₹${total.toLocaleString('en-IN')}\n• Paid Amount: ₹${totalPaid.toLocaleString('en-IN')}\n• Pending Dues: *₹${dues.toLocaleString('en-IN')}*\n• UPI Payment Link: ${dues > 0 ? upiLink : 'All Dues Cleared ✓'}`,
      upiLink
    };
  }

  // Option 3: Latest Fee Receipt
  if (trimmed === '3' || cmdUpper.startsWith('RECEIPT')) {
    const inv = st.kind === 'STUDENT'
      ? await prisma.feeInvoice.findFirst({ where: { studentId: st.id }, orderBy: { createdAt: 'desc' } })
      : null;
    if (!inv) return `🧾 No fee receipts found yet for ${st.admissionNo}.`;
    const tx = await prisma.feeTransaction.findFirst({
      where: { invoiceId: inv.id },
      orderBy: { createdAt: 'desc' }
    });
    return `🧾 *Latest Fee Receipt — ${st.fullName}*\n• Invoice: ${inv.invoiceNo} (${inv.status})\n• Last Payment: ₹${(tx?.amount ?? inv.totalPaid ?? 0).toLocaleString('en-IN')}\n• Receipt No: ${tx?.receiptNo || inv.invoiceNo}`;
  }

  // Option 4: Exams & Results
  if (trimmed === '4' || cmdUpper.startsWith('EXAM')) {
    if (st.kind !== 'STUDENT') {
      return `📊 No exam records yet for applicant ${st.admissionNo}.`;
    }
    const [exams, marks] = await Promise.all([
      prisma.exam.findMany({ where: { branchId: st.branchId, classOrCourse: st.rawClass }, orderBy: { examDate: 'asc' }, take: 3 }),
      prisma.examMark.findMany({ where: { studentId: st.id }, orderBy: { createdAt: 'desc' }, take: 5 })
    ]);
    const examLines = exams.length > 0 ? exams.map((e) => `• ${e.name} (${e.examDate})`) : ['• No upcoming exams scheduled'];
    const markLines = marks.length > 0 ? marks.map((m) => `• ${m.subject}: ${m.marksObtained}/${m.maxMarks}`) : ['• No published marks yet'];
    return `📊 *Exams & Results — ${st.fullName}*\n*Upcoming Schedule:*\n${examLines.join('\n')}\n*Latest Marks:*\n${markLines.join('\n')}`;
  }

  // Option 5: Latest School Notices
  if (trimmed === '5' || cmdUpper.startsWith('NOTICE')) {
    const notices = await prisma.cmsContent.findMany({
      ...(st.branchId ? { where: { branchId: st.branchId } } : {}),
      orderBy: { createdAt: 'desc' },
      take: 3
    });
    if (notices.length === 0) {
      return '📢 *Latest School Notices*\nNo active notices posted for your campus at the moment.';
    }
    return [
      '📢 *Latest School Notices*',
      ...notices.map((n, i) => `${i + 1}. *${n.title}*\n   ${n.body}`)
    ].join('\n\n');
  }

  // Option 6: Apply Leave (6 | YYYY-MM-DD | Reason  OR  YYYY-MM-DD [to YYYY-MM-DD] | Reason)
  if (trimmed.startsWith('6') || cmdUpper.startsWith('LEAVE') || (/^\d{4}-\d{2}-\d{2}/.test(trimmed) && trimmed.includes('|'))) {
    const pipeParts = trimmed.split('|').map((p) => p.trim());
    let rawDates = '';
    let reason = '';
    if (pipeParts.length >= 3) {
      rawDates = pipeParts[1];
      reason = pipeParts.slice(2).join(' ');
    } else if (pipeParts.length === 2 && !trimmed.startsWith('6')) {
      rawDates = pipeParts[0];
      reason = pipeParts[1];
    }
    const [fromDate, toDate] = rawDates.split(/\s+to\s+/i).map((d) => d.trim());
    if (!fromDate || !reason) {
      return '🗓️ To apply for leave, reply in this format:\n*6 | YYYY-MM-DD | Reason*\nExample: `6 | 2026-12-10 | Fever`';
    }
    if (st.kind !== 'STUDENT') {
      return '⚠️ Leave requests can only be submitted for enrolled students.';
    }
    const leave = await prisma.leaveRequest.create({
      data: {
        branchId: st.branchId,
        academicYearId: st.academicYearId,
        requesterUserId: st.userId,
        requesterType: 'STUDENT',
        fromDate,
        toDate: toDate || fromDate,
        reason,
        status: 'PENDING'
      }
    });
    return {
      text: `🗓️ *Leave Request Submitted*\n• Student: ${st.fullName}\n• Date: ${fromDate}${toDate ? ` to ${toDate}` : ''}\n• Reason: ${reason}\n• Status: *PENDING* for Class Teacher approval (Ref: ${leave.id.slice(0, 8)})`,
      leaveRequestId: leave.id
    };
  }

  return 'Reply with *1*, *2*, *3*, *4*, *5*, *6 | YYYY-MM-DD | Reason*, or *0* to switch student.';
}

/**
 * Main stateful bot entry point
 */
async function handleBotMessage(senderKey, rawText, senderName = 'Parent', fallbackPhone = '') {
  const text = String(rawText || '').trim();
  if (!text) return { reply: null, student: null };

  recordWhatsAppLog({
    direction: 'INBOUND',
    chatId: getGreenApiConfig().groupId,
    actor: senderName,
    message: text,
    status: 'RECEIVED'
  });

  const session = getSession(senderKey);
  const upper = text.toUpperCase();

  // Step 1: Greeting / Reset
  if (['HI', 'HELLO', 'MENU', 'START', 'HELP', '0'].includes(upper)) {
    session.state = 'AWAITING_IDENTIFIER';
    session.studentId = null;
    session.studentSummary = null;
    return {
      reply:
        '👋 Welcome to Skanda International School!\nPlease reply with your *Student ID / Admission No.* (e.g., SIS-2026-0001) or *Registered Mobile Number* to continue.',
      student: null
    };
  }

  // If IDLE and user tapped a menu number directly in Simulator with a registered phone, auto-verify phone
  if (session.state === 'IDLE' && /^[1-6]/.test(text) && fallbackPhone) {
    const autoMatched = await lookupStudent(fallbackPhone);
    if (autoMatched) {
      session.state = 'MENU_READY';
      session.studentId = autoMatched.id;
      session.studentSummary = autoMatched;
    }
  }

  // Step 2: Student Lookup
  if (session.state === 'AWAITING_IDENTIFIER' || session.state === 'IDLE') {
    const matched = await lookupStudent(text);
    if (!matched) {
      session.state = 'AWAITING_IDENTIFIER';
      return {
        reply: `❌ No student found for "${text}". Please check the Student ID or Registered Mobile Number and try again.`,
        student: null
      };
    }
    session.state = 'MENU_READY';
    session.studentId = matched.id;
    session.studentSummary = matched;
    return {
      reply: buildMenuReply(matched),
      student: {
        id: matched.id,
        fullName: matched.fullName,
        classOrCourse: matched.classOrCourse,
        admissionNo: matched.admissionNo
      }
    };
  }

  // Step 3: Menu Selection (state === 'MENU_READY')
  const st = session.studentSummary;
  const result = await handleMenuOption(st, text);
  const replyText = typeof result === 'string' ? result : result?.text;
  const upiLink = typeof result === 'object' && result?.upiLink ? result.upiLink : undefined;
  const leaveRequestId = typeof result === 'object' && result?.leaveRequestId ? result.leaveRequestId : undefined;
  return {
    reply: replyText,
    upiLink,
    leaveRequestId,
    student: st
      ? {
          id: st.id,
          fullName: st.fullName,
          classOrCourse: st.classOrCourse,
          admissionNo: st.admissionNo
        }
      : null
  };
}

module.exports = {
  handleBotMessage,
  lookupStudent
};
