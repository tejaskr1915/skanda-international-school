const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db');
const { JWT_SECRET } = require('../middleware/auth');
const superAdminRoutes = require('./superAdminRoutes');
const { getSeedableTablesWithCounts, seedDummyData } = require('../services/dummySeederService');

async function getSuperAdminRecord() {
  return prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, fullName: true, email: true, mobile: true, role: true }
  });
}

function formatSuperAdmin(u) {
  if (!u) return null;
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.mobile || '',
    role: u.role
  };
}

/**
 * Shared Middleware: Allows either a logged-in SUPER_ADMIN Bearer token
 * OR a valid x-setup-token / Bearer <setupToken> with scope === 'SYSTEM_SETUP'.
 */
async function requireSuperAdminOrSetupToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const xSetupToken = String(req.headers['x-setup-token'] || '').trim();

    // 1. Check x-setup-token first if provided, or bearer if it's a setup token
    const candidateTokens = [xSetupToken, bearer].filter(Boolean);
    if (candidateTokens.length === 0) {
      return res.status(401).json({ success: false, message: 'Authorization or setup token required.' });
    }

    for (const token of candidateTokens) {
      let decoded;
      try {
        decoded = jwt.verify(token, JWT_SECRET);
      } catch {
        continue;
      }

      if (decoded?.scope === 'SYSTEM_SETUP') {
        req.setupAuth = { type: 'SETUP_TOKEN', scope: decoded.scope };
        return next();
      }

      if (decoded?.portalUserId) {
        const user = await prisma.user.findUnique({
          where: { id: decoded.portalUserId },
          include: { branch: true }
        });
        if (user && user.isActive && user.role === 'SUPER_ADMIN') {
          req.portalUser = user;
          req.setupAuth = { type: 'SUPER_ADMIN', email: user.email };
          return next();
        }
      }
    }

    return res.status(403).json({ success: false, message: 'Forbidden: Valid Super Admin or System Setup token required.' });
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired authorization token.' });
  }
}

/**
 * GET /api/system/bootstrap-status (Public)
 */
router.get('/bootstrap-status', async (req, res) => {
  try {
    const existing = await getSuperAdminRecord();
    return res.json({ success: true, hasSuperAdmin: Boolean(existing) });
  } catch (error) {
    console.error('bootstrap-status error:', error);
    return res.status(500).json({ success: false, message: 'Failed to check bootstrap status.' });
  }
});

/**
 * POST /api/system/verify-setup-key (Public — Always Active)
 * Validates master setup credentials strictly against SystemSetupCredential in MySQL.
 */
router.post('/verify-setup-key', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');

    if (!cleanUser || !rawPass) {
      return res.status(400).json({ success: false, message: 'Setup Username and Setup Password are required.' });
    }

    const activeCount = await prisma.systemSetupCredential.count({ where: { isActive: true } });
    if (activeCount === 0) {
      return res.status(503).json({
        success: false,
        message: 'Setup Console credentials are not initialized yet. Run `npm run setup:credentials` inside server/ to create them.'
      });
    }

    const credential = await prisma.systemSetupCredential.findUnique({
      where: { username: cleanUser }
    });

    if (!credential || !credential.isActive) {
      return res.status(401).json({ success: false, message: 'Invalid setup credentials.' });
    }

    const valid = await bcrypt.compare(rawPass, credential.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid setup credentials.' });
    }

    const setupToken = jwt.sign({ scope: 'SYSTEM_SETUP', setupUser: credential.username }, JWT_SECRET, { expiresIn: '2h' });
    const existing = await getSuperAdminRecord();

    return res.json({
      success: true,
      unlocked: true,
      setupToken,
      hasSuperAdmin: Boolean(existing),
      superAdmin: formatSuperAdmin(existing)
    });
  } catch (error) {
    console.error('verify-setup-key error:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify setup key.' });
  }
});

/**
 * POST /api/system/create-super-admin (Protected by requireSuperAdminOrSetupToken)
 */
router.post('/create-super-admin', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const existing = await getSuperAdminRecord();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Super Admin already exists. Use PUT /api/system/super-admin to update.'
      });
    }

    const { fullName, email, phone, password } = req.body || {};
    if (!fullName || !email || !phone || !password || String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Full Name, Official Email, 10-Digit Phone, and Password (min 6 chars) are required.'
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const created = await prisma.user.create({
      data: {
        fullName: String(fullName).trim(),
        email: String(email).trim().toLowerCase(),
        mobile: String(phone).trim(),
        passwordHash,
        role: 'SUPER_ADMIN',
        isActive: true,
        mustChangePassword: false
      },
      select: { id: true, fullName: true, email: true, mobile: true, role: true }
    });

    console.log(`[SYSTEM BOOTSTRAP] Created SUPER_ADMIN: ${created.email}`);
    return res.status(201).json({ success: true, user: formatSuperAdmin(created) });
  } catch (error) {
    console.error('create-super-admin error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create Super Admin account: ' + error.message });
  }
});

/**
 * GET /api/system/super-admin (Protected by requireSuperAdminOrSetupToken)
 */
router.get('/super-admin', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const existing = await getSuperAdminRecord();
    return res.json({
      success: true,
      hasSuperAdmin: Boolean(existing),
      superAdmin: formatSuperAdmin(existing)
    });
  } catch (error) {
    console.error('get-super-admin error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load Super Admin status.' });
  }
});

/**
 * PUT /api/system/super-admin (Protected by requireSuperAdminOrSetupToken)
 */
router.put('/super-admin', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const existing = await getSuperAdminRecord();
    if (!existing) {
      return res.status(404).json({ success: false, message: 'No Super Admin account exists yet.' });
    }

    const { fullName, email, phone, password } = req.body || {};
    if (!fullName || !email || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Full Name, Official Email, and Phone Number are required.'
      });
    }

    const updateData = {
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      mobile: String(phone).trim(),
      isActive: true
    };

    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
      }
      updateData.passwordHash = await bcrypt.hash(String(password), 10);
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: updateData,
      select: { id: true, fullName: true, email: true, mobile: true, role: true }
    });

    console.log(`[SYSTEM CONSOLE] Updated SUPER_ADMIN: ${updated.email}`);
    return res.json({ success: true, user: formatSuperAdmin(updated) });
  } catch (error) {
    console.error('update-super-admin error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update Super Admin account: ' + error.message });
  }
});

/**
 * GET /api/system/seedable-tables (Protected by requireSuperAdminOrSetupToken)
 */
router.get('/seedable-tables', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const tables = await getSeedableTablesWithCounts();
    return res.json({ success: true, tables });
  } catch (error) {
    console.error('seedable-tables error:', error);
    return res.status(500).json({ success: false, message: 'Failed to inspect seedable tables: ' + error.message });
  }
});

/**
 * POST /api/system/seed-dummy-data (Protected by requireSuperAdminOrSetupToken)
 */
router.post('/seed-dummy-data', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const { selections } = req.body || {};
    if (!Array.isArray(selections) || selections.length === 0) {
      return res.status(400).json({ success: false, message: 'selections array is required.' });
    }
    for (const sel of selections) {
      const n = Number(sel?.count);
      if (!sel?.tableKey || !Number.isFinite(n) || n < 1 || n > 500) {
        return res.status(400).json({
          success: false,
          message: `Invalid count for ${sel?.tableKey || 'table'}. Count must be between 1 and 500.`
        });
      }
    }
    const actor = req.portalUser?.email || 'System Console';
    const summary = await seedDummyData(selections, actor);
    return res.json({ success: true, summary });
  } catch (error) {
    console.error('seed-dummy-data error:', error);
    return res.status(500).json({ success: false, message: 'Failed to seed dummy data: ' + error.message });
  }
});

/**
 * POST /api/system/reset-database (Protected by requireSuperAdminOrSetupToken)
 */
router.post('/reset-database', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const tablesRes = await prisma.$queryRawUnsafe('SHOW TABLES');
    const tableNames = tablesRes
      .map((row) => Object.values(row)[0])
      .filter((t) => t && t !== '_prisma_migrations' && t !== 'system_setup_credentials');

    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');
    try {
      for (const table of tableNames) {
        await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${table}\`;`);
      }
    } finally {
      await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');
    }

    if (Array.isArray(superAdminRoutes.auditEventBuffer)) {
      superAdminRoutes.auditEventBuffer.length = 0;
    }

    const actor = req.portalUser?.email || 'System Console';
    console.log(`[SYSTEM RESET] Database wiped (${tableNames.length} tables truncated) by ${actor}`);
    return res.json({
      success: true,
      tablesCleared: tableNames.length,
      redirectTo: '/setup-super-admin'
    });
  } catch (error) {
    console.error('reset-database error:', error);
    return res.status(500).json({ success: false, message: 'Failed to reset database: ' + error.message });
  }
});

module.exports = router;
