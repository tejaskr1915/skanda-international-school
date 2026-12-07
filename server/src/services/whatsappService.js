/**
 * Centralized Green API WhatsApp Service
 * Routes all OTPs, notifications, and Parent Chatbot replies to GREEN_API_GROUP_ID,
 * and runs the local receiveNotification polling loop.
 */

const whatsappLogBuffer = [];
const sentBotMessageIds = new Set();
let pollerRunning = false;

function trackSentBotMessageId(idMessage) {
  if (!idMessage) return;
  sentBotMessageIds.add(idMessage);
  if (sentBotMessageIds.size > 200) {
    const oldest = sentBotMessageIds.values().next().value;
    sentBotMessageIds.delete(oldest);
  }
}

function recordWhatsAppLog(entry) {
  whatsappLogBuffer.unshift({
    id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry
  });
  if (whatsappLogBuffer.length > 200) whatsappLogBuffer.pop();
}

function getWhatsAppLogs() {
  return whatsappLogBuffer;
}

function getGreenApiConfig() {
  const baseUrl = (process.env.GREEN_API_BASE_URL || 'https://7107.api.greenapi.com').replace(/\/+$/, '');
  const instanceId = process.env.GREEN_API_INSTANCE_ID || '';
  const token = process.env.GREEN_API_TOKEN || '';
  const groupId = process.env.GREEN_API_GROUP_ID || '';
  return { baseUrl, instanceId, token, groupId };
}

/**
 * Send a WhatsApp message to the configured Green API Group (GREEN_API_GROUP_ID)
 */
async function sendGroupWhatsAppMessage(message, meta = {}) {
  const { baseUrl, instanceId, token, groupId } = getGreenApiConfig();
  if (!instanceId || !token || !groupId) {
    console.warn('[GREEN API] Missing GREEN_API_INSTANCE_ID, GREEN_API_TOKEN, or GREEN_API_GROUP_ID. Skipping send.');
    recordWhatsAppLog({ direction: 'OUTBOUND', chatId: groupId || 'UNCONFIGURED', message, status: 'SKIPPED', ...meta });
    return { success: false, skipped: true, reason: 'Green API env vars not configured.' };
  }

  const url = `${baseUrl}/waInstance${instanceId}/sendMessage/${token}`;
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId: groupId,
        message
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('[GREEN API] sendMessage failed:', resp.status, data);
      recordWhatsAppLog({ direction: 'OUTBOUND', chatId: groupId, message, status: `HTTP_${resp.status}`, ...meta });
      return { success: false, status: resp.status, data };
    }
    if (data.idMessage) {
      trackSentBotMessageId(data.idMessage);
    }
    console.log('[GREEN API] Sent message to group:', groupId, '| idMessage:', data.idMessage || 'ok');
    recordWhatsAppLog({ direction: 'OUTBOUND', chatId: groupId, message, status: 'SENT', idMessage: data.idMessage, ...meta });
    return { success: true, data };
  } catch (err) {
    console.error('[GREEN API] Network/fetch error:', err.message);
    recordWhatsAppLog({ direction: 'OUTBOUND', chatId: groupId, message, status: 'ERROR', error: err.message, ...meta });
    return { success: false, error: err.message };
  }
}

/**
 * Send any OTP via Green API WhatsApp to GREEN_API_GROUP_ID
 */
async function sendOtpViaWhatsApp(arg1, arg2, arg3) {
  const isObj = arg1 && typeof arg1 === 'object';
  const rawPhone = isObj ? (arg1.mobileNumber || arg1.phone || '') : (arg1 || '');
  const resolvedPhone = String(rawPhone).replace(/\D/g, '').slice(-10) || String(rawPhone).trim();
  const resolvedOtp = String((isObj ? (arg1.otp || arg1.code) : arg2) || '').trim();
  const resolvedPurpose = String((isObj ? arg1.purpose : arg3) || 'Account Verification').trim();
  const reference = isObj ? arg1.reference : undefined;

  if (!resolvedPhone || !resolvedOtp) {
    console.warn('[WhatsApp OTP] Missing phone or OTP:', { resolvedPhone, hasOtp: Boolean(resolvedOtp) });
    return { sent: false, ok: false, error: 'Missing phone or OTP' };
  }

  const lines = [
    '🔐 *Skanda International School — OTP Verification*',
    `• Purpose: ${resolvedPurpose}`,
    `• Mobile: +91 ${resolvedPhone}`,
    `• OTP Code: *${resolvedOtp}*`,
    '• Valid for: 5 minutes'
  ];
  if (reference) {
    lines.splice(3, 0, `• Reference: ${reference}`);
  }
  const formatted = lines.join('\n');
  const result = await sendGroupWhatsAppMessage(formatted, { type: 'OTP', purpose: resolvedPurpose, phone: resolvedPhone, reference });
  console.log(`[WhatsApp OTP] Sent to group for +91 ${resolvedPhone} | ok=${Boolean(result?.sent || result?.ok)}`);
  return result;
}

/**
 * Auto-configure Green API instance for local polling on server startup
 */
async function configureGreenApiForPolling() {
  const { baseUrl, instanceId, token } = getGreenApiConfig();
  if (!instanceId || !token) return;
  const url = `${baseUrl}/waInstance${instanceId}/setSettings/${token}`;
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: '',
        incomingWebhook: 'yes',
        outgoingWebhook: 'yes',
        outgoingMessageWebhook: 'yes',
        outgoingAPIMessageWebhook: 'no',
        stateWebhook: 'no'
      })
    });
    const data = await resp.json().catch(() => ({}));
    console.log('[GREEN API] setSettings response:', resp.status, JSON.stringify(data));
  } catch (err) {
    console.error('[GREEN API] setSettings error:', err.message);
  }
}

async function deleteGreenApiNotification(receiptId) {
  if (!receiptId) return;
  const { baseUrl, instanceId, token } = getGreenApiConfig();
  const deleteUrl = `${baseUrl}/waInstance${instanceId}/deleteNotification/${token}/${receiptId}`;
  try {
    await fetch(deleteUrl, { method: 'DELETE' });
  } catch (err) {
    console.error('[WhatsApp Poller] deleteNotification error:', err.message);
  }
}

/**
 * Continuous while(true) local polling loop for Green API group messages
 */
async function startGreenApiPolling() {
  if (pollerRunning || process.env.NODE_ENV === 'test') return;
  const { baseUrl, instanceId, token, groupId } = getGreenApiConfig();
  if (!instanceId || !token || !groupId) {
    console.warn('[WhatsApp Poller] Missing Green API env vars. Poller disabled.');
    return;
  }

  pollerRunning = true;
  await configureGreenApiForPolling();
  console.log(`[WhatsApp Poller] Listening for group ${groupId}...`);

  // Lazy require to avoid circular dependency with whatsappBotEngine
  const { handleBotMessage } = require('./whatsappBotEngine');

  while (pollerRunning) {
    try {
      const receiveUrl = `${baseUrl}/waInstance${instanceId}/receiveNotification/${token}?receiveTimeout=5`;
      const resp = await fetch(receiveUrl);
      if (!resp.ok) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      const notification = await resp.json().catch(() => null);
      if (!notification || !notification.receiptId) {
        continue;
      }

      const receiptId = notification.receiptId;
      try {
        const body = notification.body || {};
        const typeWebhook = body.typeWebhook;
        const chatId = body.senderData?.chatId;
        const msgId = body.idMessage;

        const isAcceptedType =
          typeWebhook === 'incomingMessageReceived' || typeWebhook === 'outgoingMessageReceived';

        if (
          isAcceptedType &&
          typeWebhook !== 'outgoingAPIMessageReceived' &&
          !sentBotMessageIds.has(msgId) &&
          chatId === groupId
        ) {
          const text = (
            body.messageData?.textMessageData?.textMessage ||
            body.messageData?.extendedTextMessageData?.textMessage ||
            body.messageData?.extendedTextMessageData?.text ||
            body.messageData?.quotedMessage?.textMessage ||
            ''
          ).trim();

          if (text) {
            const senderKey = body.senderData?.sender || body.senderData?.chatId;
            const senderName = body.senderData?.senderName || senderKey || 'Group Member';
            console.log(`[WhatsApp Poller] Raw group message (${typeWebhook}) from ${senderKey}: "${text}"`);
            const { reply } = await handleBotMessage(senderKey, text, senderName);
            if (reply) {
              const sent = await sendGroupWhatsAppMessage(reply, { type: 'CHATBOT_POLL_REPLY', command: text });
              const outId = sent?.data?.idMessage || 'n/a';
              console.log(`[WhatsApp Bot] Received "${text}" from ${senderKey} -> Replied (id: ${outId}).`);
            }
          }
        }
      } catch (innerErr) {
        console.error('[WhatsApp Poller] Error processing notification:', innerErr.message);
      } finally {
        await deleteGreenApiNotification(receiptId);
      }
    } catch (loopErr) {
      console.error('[WhatsApp Poller] Loop error:', loopErr.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

function stopGreenApiPolling() {
  pollerRunning = false;
}

module.exports = {
  getGreenApiConfig,
  sendGroupWhatsAppMessage,
  sendOtpViaWhatsApp,
  recordWhatsAppLog,
  getWhatsAppLogs,
  sentBotMessageIds,
  trackSentBotMessageId,
  configureGreenApiForPolling,
  startGreenApiPolling,
  stopGreenApiPolling
};
