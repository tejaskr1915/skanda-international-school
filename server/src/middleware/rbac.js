const jwt = require('jsonwebtoken');
const prisma = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'skanda_secret_jwt_key_2026_super_secure';

async function portalAuthMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authorization token required.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    if (!decoded.portalUserId) {
      return res.status(401).json({ success: false, message: 'Invalid portal session token.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.portalUserId },
      include: { branch: true }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'User account inactive or not found.' });
    }

    const normalizedRole = String(user.role || '').trim().toUpperCase();
    req.portalUser = { ...user, role: normalizedRole };
    req.user = req.portalUser;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

function normalizeRoleSet(allowedRoles) {
  const expanded = new Set();
  for (const r of allowedRoles) {
    const clean = String(r || '').trim().toUpperCase();
    if (!clean) continue;
    expanded.add(clean);
    if (clean === 'ADMIN') {
      expanded.add('BRANCH_ADMIN');
      expanded.add('PRINCIPAL');
    }
    if (clean === 'BRANCH_ADMIN') expanded.add('ADMIN');
  }
  return expanded;
}

function requireRole(...allowedRoles) {
  const allowed = normalizeRoleSet(allowedRoles);
  return (req, res, next) => {
    const userRole = String(req.portalUser?.role || '').trim().toUpperCase();
    if (!req.portalUser || !allowed.has(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`
      });
    }
    next();
  };
}

function requireModulePermission(moduleName, action = 'read') {
  return (req, res, next) => {
    const user = req.portalUser;
    if (!user) return res.status(401).json({ success: false, message: 'Unauthorized.' });

    const userRole = String(user.role || '').trim().toUpperCase();
    if (userRole === 'SUPER_ADMIN' || userRole === 'ADMIN' || userRole === 'BRANCH_ADMIN' || userRole === 'PRINCIPAL') {
      return next();
    }

    const perms = user.permissions || {};
    const modulePerms = perms[moduleName];
    if (Array.isArray(modulePerms) && modulePerms.includes(action)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: `Scoped RBAC Guard: Missing '${action}' permission for module '${moduleName}'.`
    });
  };
}

function enforceBranchScope(req, res, next) {
  if (!req.portalUser) return res.status(401).json({ success: false, message: 'Unauthorized.' });
  if (req.portalUser.role === 'SUPER_ADMIN') return next();
  const explicitBranch = req.headers['x-branch-id'] || req.query.branchId || req.body?.branchId;
  if (explicitBranch && String(explicitBranch) !== String(req.portalUser.branchId)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied: Cross-branch access is not permitted for your role.'
    });
  }
  return next();
}

async function resolveBranchId(req) {
  if (req.portalUser.role === 'SUPER_ADMIN') {
    const requested = req.headers['x-branch-id'] || req.query.branchId || req.body?.branchId;
    if (requested) return requested;
    const firstBranch = await prisma.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
    return firstBranch ? firstBranch.id : null;
  }
  return req.portalUser.branchId;
}

async function getCurrentAcademicYearId(branchId, requestedYearOrId) {
  if (!branchId) return null;
  const reqStr = requestedYearOrId ? String(requestedYearOrId).trim() : '';
  if (reqStr) {
    const byIdOrName = await prisma.academicYear.findFirst({
      where: {
        branchId,
        OR: [{ id: reqStr }, { name: reqStr }]
      }
    });
    if (byIdOrName) return byIdOrName.id;
  }
  const ay = await prisma.academicYear.findFirst({
    where: { branchId, isCurrent: true }
  });
  if (ay) return ay.id;
  const fallback = await prisma.academicYear.findFirst({ where: { branchId } });
  if (fallback) return fallback.id;

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: { activeAcademicYear: true }
  });
  const yearName = reqStr || branch?.activeAcademicYear || '2026-2027';
  const created = await prisma.academicYear.create({
    data: { branchId, name: yearName, isCurrent: true }
  });
  return created.id;
}

module.exports = {
  portalAuthMiddleware,
  requireRole,
  requireModulePermission,
  enforceBranchScope,
  resolveBranchId,
  getCurrentAcademicYearId
};
