const express = require('express');
const prisma = require('../db');
const { portalAuthMiddleware, resolveBranchId } = require('../middleware/rbac');

const notificationsRouter = express.Router();
notificationsRouter.use(portalAuthMiddleware);

notificationsRouter.get('/', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const items = await prisma.notification.findMany({
      where: { userId: req.portalUser.id },
      orderBy: { createdAt: 'desc' },
      take: 30
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    return res.json({ success: true, notifications: items, unreadCount });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load notifications.' });
  }
});

notificationsRouter.patch('/read-all', async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.portalUser.id, isRead: false },
      data: { isRead: true }
    });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to mark all notifications read.' });
  }
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.portalUser.id },
      data: { isRead: true }
    });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to mark notification read.' });
  }
});

const messagesRouter = express.Router();
messagesRouter.use(portalAuthMiddleware);

messagesRouter.get('/', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const threads = await prisma.messageThread.findMany({
      where: {
        branchId: branchId || undefined,
        OR: [{ senderId: req.portalUser.id }, { recipientId: req.portalUser.id }, { recipientId: null }]
      },
      orderBy: { createdAt: 'desc' },
      take: 40
    });
    return res.json({ success: true, threads });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load message threads.' });
  }
});

messagesRouter.post('/', async (req, res) => {
  try {
    const branchId = await resolveBranchId(req);
    const { recipientId, recipientName, subject, body } = req.body || {};
    if (!subject || !body) {
      return res.status(400).json({ success: false, message: 'Subject and message body are required.' });
    }
    const thread = await prisma.messageThread.create({
      data: {
        branchId: branchId || req.portalUser.branchId || 'global',
        senderId: req.portalUser.id,
        senderName: req.portalUser.fullName,
        senderRole: req.portalUser.role,
        recipientId: recipientId || null,
        recipientName: recipientName || 'Class Teacher / Office',
        subject: subject.trim(),
        body: body.trim(),
        replies: []
      }
    });
    return res.status(201).json({ success: true, thread });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
});

messagesRouter.post('/:id/reply', async (req, res) => {
  try {
    const { body } = req.body || {};
    if (!body) return res.status(400).json({ success: false, message: 'Reply text is required.' });
    const existing = await prisma.messageThread.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Message thread not found.' });
    const nextReplies = [
      ...(Array.isArray(existing.replies) ? existing.replies : []),
      {
        id: `rep-${Date.now()}`,
        senderId: req.portalUser.id,
        senderName: req.portalUser.fullName,
        senderRole: req.portalUser.role,
        body: body.trim(),
        createdAt: new Date().toISOString()
      }
    ];
    const updated = await prisma.messageThread.update({
      where: { id: existing.id },
      data: { replies: nextReplies }
    });
    return res.json({ success: true, thread: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to post reply.' });
  }
});

module.exports = { notificationsRouter, messagesRouter };
