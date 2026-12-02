const express = require('express');
const router = express.Router();
const { portalAuthMiddleware, requireRole } = require('../middleware/rbac');
const {
  getGreenApiConfig,
  sendGroupWhatsAppMessage,
  getWhatsAppLogs,
  sentBotMessageIds,
  startGreenApiPolling
} = require('../services/whatsappService');
const { handleBotMessage } = require('../services/whatsappBotEngine');

async function webhookHandler(req, res) {
  try {
    const body = req.body || {};
    let text = '';
    let senderName = 'Parent';
    let senderKey = '';
    let isGreenApiIncoming = false;

    if (body.typeWebhook === 'incomingMessageReceived' || body.typeWebhook === 'outgoingMessageReceived') {
      isGreenApiIncoming = true;
      const msgId = body.idMessage;
      if (msgId && sentBotMessageIds.has(msgId)) {
        return res.json({ success: true, ignored: true });
      }
      if (body.senderData?.chatId !== getGreenApiConfig().groupId) {
        return res.json({ success: true, ignored: true });
      }
      text = (
        body.messageData?.textMessageData?.textMessage ||
        body.messageData?.extendedTextMessageData?.textMessage ||
        body.messageData?.extendedTextMessageData?.text ||
        body.messageData?.quotedMessage?.textMessage ||
        ''
      ).trim();
      senderName = body.senderData?.senderName || body.senderData?.sender || 'Group Member';
      const chatId = body.senderData?.chatId || getGreenApiConfig().groupId;
      senderKey = body.senderData?.sender || chatId;
    } else if (body.typeWebhook === 'outgoingAPIMessageReceived') {
      return res.json({ success: true, ignored: true });
    } else {
      text = body.message || body.text || '';
      const phone = String(body.phone || 'default').replace(/\D/g, '') || 'default';
      senderKey = body.sessionKey || `simulator:${phone}`;
      senderName = `Simulator (${phone})`;
    }

    const fallbackPhone = !isGreenApiIncoming ? String(body.phone || '').trim() : '';
    const { reply, upiLink, leaveRequestId, student } = await handleBotMessage(senderKey, text, senderName, fallbackPhone);
    if (reply && isGreenApiIncoming) {
      await sendGroupWhatsAppMessage(reply, { type: 'CHATBOT_REPLY', command: text });
    }

    return res.json({
      success: true,
      processed: Boolean(reply),
      reply: reply || '',
      ...(upiLink ? { upiLink } : {}),
      ...(leaveRequestId ? { leaveRequestId } : {}),
      student: student || null
    });
  } catch (err) {
    console.error('[WHATSAPP WEBHOOK] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Webhook processing failed.' });
  }
}

/**
 * POST /api/whatsapp/webhook (and mounted at POST /api/webhooks/whatsapp)
 */
router.post('/webhook', webhookHandler);

/**
 * POST /api/whatsapp/test
 */
router.post('/test', portalAuthMiddleware, requireRole('ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  const { groupId } = getGreenApiConfig();
  const customMsg = req.body?.message;
  const text =
    customMsg ||
    `✅ *Skanda International School — Green API Test*\n• Triggered by: ${req.portalUser?.fullName || 'Admin'} (${req.portalUser?.role})\n• Timestamp: ${new Date().toLocaleString()}`;
  const result = await sendGroupWhatsAppMessage(text, { type: 'ADMIN_TEST', actor: req.portalUser?.email });
  if (result?.data?.idMessage) recentSentIds.add(result.data.idMessage);
  return res.json({
    success: Boolean(result.success),
    groupId,
    result,
    message: result.success
      ? `Test WhatsApp message delivered to ${groupId}`
      : `Green API delivery returned error: ${result.error || result.reason || result.status || 'Unknown'}`
  });
});

/**
 * GET /api/whatsapp/logs
 */
router.get('/logs', portalAuthMiddleware, requireRole('ADMIN', 'SUPER_ADMIN'), (req, res) => {
  return res.json({ success: true, logs: getWhatsAppLogs() });
});

router.webhookHandler = webhookHandler;
router.startGreenApiPolling = startGreenApiPolling;
module.exports = router;
