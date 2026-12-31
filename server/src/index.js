const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
if (!process.env.DATABASE_URL && process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME) {
  const dbPort = process.env.DB_PORT || '3306';
  const dbPass = encodeURIComponent(process.env.DB_PASSWORD || '');
  process.env.DATABASE_URL = `mysql://${process.env.DB_USER}:${dbPass}@${process.env.DB_HOST}:${dbPort}/${process.env.DB_NAME}`;
}
const express = require('express');
const cors = require('cors');
const os = require('os');
const authRoutes = require('./routes/authRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const portalAuthRoutes = require('./routes/portalAuthRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const branchAdminRoutes = require('./routes/branchAdminRoutes');
const rolePortalRoutes = require('./routes/rolePortalRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const transportRoutes = require('./routes/transportRoutes');
const hostelRoutes = require('./routes/hostelRoutes');
const kioskRoutes = require('./routes/kioskRoutes');
const noDuesRoutes = require('./routes/noDuesRoutes');
const commsRoutes = require('./routes/commsRoutes');
const whatsappWebhookRoutes = require('./routes/whatsappWebhookRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const systemBootstrapRoutes = require('./routes/systemBootstrapRoutes');
const labRoutes = require('./routes/labRoutes');
const activityRoutes = require('./routes/activityRoutes');
const rolloverRoutes = require('./routes/rolloverRoutes');
const academicsExtendedRoutes = require('./routes/academicsExtendedRoutes');
const financeDocRoutes = require('./routes/financeDocRoutes');
const placementRoutes = require('./routes/placementRoutes');
const gateRoutes = require('./routes/gateRoutes');
const catalogueRoutes = require('./routes/catalogueRoutes');
const locationRoutes = require('./routes/locationRoutes');
const { notificationsRouter, messagesRouter } = require('./routes/notificationsAndMessagesRoutes');
const prisma = require('./db');
const { portalAuthMiddleware, requireRole } = require('./middleware/rbac');

const app = express();
const PORT = process.env.PORT || 5000;

// Helper to detect active Wi-Fi / LAN IPv4 address
function getNetworkIPv4() {
  const interfaces = os.networkInterfaces();
  let fallbackIp = null;

  for (const [name, netInterface] of Object.entries(interfaces)) {
    if (!netInterface) continue;
    for (const iface of netInterface) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const lowerName = name.toLowerCase();
        if (
          lowerName.includes('wi-fi') ||
          lowerName.includes('wifi') ||
          lowerName.includes('wlan') ||
          lowerName.includes('wireless') ||
          lowerName.includes('eth') ||
          lowerName.includes('en')
        ) {
          return iface.address;
        }
        if (!fallbackIp) {
          fallbackIp = iface.address;
        }
      }
    }
  }

  return fallbackIp || '127.0.0.1';
}

// Dynamic CORS configuration allowing localhost and private LAN IPv4 subnets
const LAN_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/;

app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-setup-token', 'x-branch-id'],
  maxAge: 86400
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static uploads folder
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Serve exported Expo Web app if dist exists
const fs = require('fs');
const distPath = path.join(__dirname, '../../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
}

// Prevent stale 304 browser caching on authenticated admin/super-admin GET endpoints
app.use(['/api/branch-admin', '/api/admin', '/api/super-admin'], (req, res, next) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/admissions', applicationRoutes);
app.use('/api/academic', applicationRoutes); // alias for academic metadata
app.use('/api/portal-auth', portalAuthRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/branch-admin', branchAdminRoutes);
app.get(
  '/api/branch-admin/ptm',
  portalAuthMiddleware,
  commsRoutes.ptmHandlers.handleGetPtmEvents
);
app.post(
  '/api/branch-admin/ptm',
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'),
  commsRoutes.ptmHandlers.handleCreatePtmEvent
);
app.put(
  '/api/branch-admin/ptm/:id',
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'),
  commsRoutes.ptmHandlers.handleUpdatePtmEvent
);
app.patch(
  '/api/branch-admin/ptm/:ptmId/attendance',
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'),
  commsRoutes.ptmHandlers.handlePtmAttendance
);
app.post(
  '/api/branch-admin/ptm/:ptmId/notify-missed',
  portalAuthMiddleware,
  requireRole('SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'TEACHER'),
  commsRoutes.ptmHandlers.handleNotifyMissedPtm
);
app.post(
  '/api/parent/ptm/:ptmId/request-followup',
  portalAuthMiddleware,
  requireRole('PARENT', 'STUDENT'),
  commsRoutes.ptmHandlers.handleParentRequestFollowUp
);
app.delete(
  '/api/admin/admissions/:id',
  portalAuthMiddleware,
  requireRole('ADMIN', 'SUPER_ADMIN', 'ADMISSION_OFFICER'),
  branchAdminRoutes.deleteApplicationHandler
);
app.use('/api/portal', rolePortalRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/branch-admin/library', libraryRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/transport', transportRoutes);
app.use('/api/hostel', hostelRoutes);
app.use('/api/kiosk', kioskRoutes);
app.use('/api/admin/gate', gateRoutes);
app.use('/api/branch-admin/gate', gateRoutes);
app.use('/api/catalogue', catalogueRoutes);
app.use('/api/no-dues', noDuesRoutes);
app.use('/api/comms', commsRoutes);
app.post('/api/webhooks/whatsapp', whatsappRoutes.webhookHandler);
app.use('/api/webhooks/whatsapp', whatsappWebhookRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/system', systemBootstrapRoutes);
app.use('/api/labs', labRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/rollover', rolloverRoutes);
app.use('/api/academics-ext', academicsExtendedRoutes);
app.use('/api/finance-docs', financeDocRoutes);
app.use('/api/placement', placementRoutes);
app.use('/api/notifications', notificationsRouter);
app.use('/api/messages', messagesRouter);

// Public live branches endpoint (no auth required)
app.get('/api/public/branches', async (req, res) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      include: {
        syllabi: { where: { isEnabled: true } },
        gradesOrCourses: true
      }
    });
    return res.json({ success: true, branches });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load public campuses.' });
  }
});

// Public branch-specific configuration endpoint (no auth required)
app.get('/api/public/branches/:branchId/config', async (req, res) => {
  try {
    const branch = await prisma.branch.findUnique({
      where: { id: req.params.branchId },
      include: {
        syllabi: { where: { isEnabled: true } },
        gradesOrCourses: true,
        subjects: true,
        feeStructures: true
      }
    });
    if (!branch || !branch.isActive) {
      return res.status(404).json({ success: false, message: 'Campus branch not found or inactive.' });
    }
    return res.json({
      success: true,
      branch,
      syllabi: branch.syllabi,
      gradesOrCourses: branch.gradesOrCourses,
      subjects: branch.subjects,
      feeStructures: branch.feeStructures
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load branch configuration.' });
  }
});

// Public verified & published alumni endpoint (no auth required)
app.get('/api/public/alumni', async (req, res) => {
  try {
    const alumni = await prisma.alumniProfile.findMany({
      where: { status: 'VERIFIED', isPublished: true },
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, alumni });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load alumni.' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Skanda International School Admissions API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Single Page Application (SPA) fallback for client routes on Web
if (fs.existsSync(distPath)) {
  app.use((req, res, next) => {
    if (req.url.startsWith('/api') || req.url.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// 404 handler for API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `API Route not found: ${req.method} ${req.url}` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  if (err?.code === 'P2002') {
    return res.status(409).json({
      success: false,
      message: 'An account or record with this unique value already exists.'
    });
  }
  if (err?.code === 'P2003') {
    return res.status(400).json({
      success: false,
      message: 'Invalid branch or relational reference. Please verify the selected record exists.'
    });
  }
  const rawMessage = String(err?.message || '');
  const looksLikePrismaOrPathLeak =
    rawMessage.includes('prisma.') ||
    rawMessage.includes('invocation in') ||
    /[A-Za-z]:\\/.test(rawMessage) ||
    rawMessage.includes('node_modules');
  res.status(err?.status || 500).json({
    success: false,
    message: looksLikePrismaOrPathLeak || !rawMessage ? 'Internal server error occurred.' : rawMessage
  });
});

const isDirectExecution = require.main === module || (require.main && require.main.filename && (require.main.filename.endsWith('index.js') || require.main.filename.endsWith('server.js')));

if (process.env.NODE_ENV !== 'test' && isDirectExecution) {
  const HOST = '0.0.0.0';
  app.listen(PORT, HOST, () => {
    const lanIp = getNetworkIPv4();
    console.log(`====================================================`);
    console.log(`  Skanda International School Backend Server`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Network: http://${lanIp}:${PORT}`);
    console.log(`  Health:  http://${lanIp}:${PORT}/api/health`);
    console.log(`====================================================`);
    if (typeof whatsappRoutes.startGreenApiPolling === 'function') {
      whatsappRoutes.startGreenApiPolling();
    }
  });
}

module.exports = app;
