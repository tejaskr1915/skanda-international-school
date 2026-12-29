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
 * OR a valid x-setup-token / Bearer <setupToken> with scope === 'SYSTEM_CONSOLE'
 * backed by an active SystemSetupCredential row in MySQL.
 */
async function requireSuperAdminOrSetupToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const xSetupToken = String(req.headers['x-setup-token'] || '').trim();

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

      if (decoded?.scope === 'SYSTEM_CONSOLE' && decoded?.credentialId) {
        const cred = await prisma.systemSetupCredential.findUnique({
          where: { id: decoded.credentialId },
          select: { id: true, username: true, isActive: true }
        });
        if (!cred || !cred.isActive) {
          return res.status(401).json({
            success: false,
            message: 'Setup Console session is no longer valid. Please authenticate again.'
          });
        }
        req.setupAuth = { type: 'SETUP_TOKEN', scope: decoded.scope, credentialId: cred.id, username: cred.username };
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

    return res.status(401).json({ success: false, message: 'Invalid or expired System Console token.' });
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
    const trimmedUsername = String(username || '').trim();

    if (!trimmedUsername || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Username and Password are required.' });
    }

    const totalCount = await prisma.systemSetupCredential.count();
    if (totalCount === 0) {
      return res.status(503).json({
        success: false,
        message: 'Setup Console credentials are not initialized. Run npm run setup:credentials inside server/ first.'
      });
    }

    const cred = await prisma.systemSetupCredential.findFirst({
      where: { username: trimmedUsername, isActive: true }
    });

    if (!cred || !cred.passwordHash) {
      return res.status(401).json({ success: false, message: 'Invalid Username or Password.' });
    }

    const isMatch = await bcrypt.compare(password, cred.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid Username or Password.' });
    }

    const setupToken = jwt.sign(
      { scope: 'SYSTEM_CONSOLE', credentialId: cred.id, username: cred.username },
      JWT_SECRET,
      { expiresIn: '30m' }
    );
    const existing = await getSuperAdminRecord();

    return res.json({
      success: true,
      verified: true,
      unlocked: true,
      setupToken,
      hasSuperAdmin: Boolean(existing),
      superAdmin: formatSuperAdmin(existing)
    });
  } catch (error) {
    console.error('verify-setup-key error:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify setup credentials.' });
  }
});

/**
 * GET /api/system/verify-session (Protected by requireSuperAdminOrSetupToken)
 * Validates stored x-setup-token against SystemSetupCredential in MySQL on page refresh.
 */
router.get('/verify-session', requireSuperAdminOrSetupToken, async (req, res) => {
  try {
    const existing = await getSuperAdminRecord();
    return res.json({
      success: true,
      verified: true,
      hasSuperAdmin: Boolean(existing),
      superAdmin: formatSuperAdmin(existing)
    });
  } catch (error) {
    console.error('verify-session error:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify System Console session.' });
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
    if (!fullName || !email || !phone || !password || String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.'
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
      if (String(password).length < 8) {
        return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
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
 * POST /api/system/reset-database
 * Protected by a fresh username/password check against SystemSetupCredential.
 */
router.post('/reset-database', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');
    if (!cleanUser || !rawPass) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password. Factory reset cancelled.'
      });
    }
    const cred = await prisma.systemSetupCredential.findFirst({
      where: { username: cleanUser, isActive: true }
    });
    const isMatch = cred && cred.passwordHash ? await bcrypt.compare(rawPass, cred.passwordHash) : false;
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password. Factory reset cancelled.'
      });
    }

    const tableNames = await prisma.$transaction(async (tx) => {
      const tablesRes = await tx.$queryRawUnsafe(
        `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME != '_prisma_migrations'`
      );
      const names = tablesRes
        .map((row) => row.TABLE_NAME || row.table_name || Object.values(row)[0])
        .filter((t) => t && t !== '_prisma_migrations');

      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
      try {
        for (const tableName of names) {
          const escapedTableName = String(tableName).replace(/`/g, '``');
          await tx.$executeRawUnsafe(`DELETE FROM \`${escapedTableName}\``);
        }
      } finally {
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
      }

      return names;
    }, { timeout: 120000 });

    if (Array.isArray(superAdminRoutes.auditEventBuffer)) {
      superAdminRoutes.auditEventBuffer.length = 0;
    }

    const actor = req.portalUser?.email || req.setupAuth?.username || 'System Console';
    console.log(`[SYSTEM RESET] Database wiped (${tableNames.length} tables cleared including system_setup_credentials) by ${actor}`);
    return res.json({
      success: true,
      reset: true,
      tablesCleared: tableNames.length,
      redirectTo: '/setup-super-admin',
      message: 'All database data and setup console credentials have been permanently deleted.'
    });
  } catch (error) {
    console.error('reset-database error:', error);
    return res.status(500).json({ success: false, message: 'Failed to reset database.' });
  }
});

module.exports = router;
