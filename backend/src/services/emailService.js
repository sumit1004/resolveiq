import { Resend } from 'resend';

const PLACEHOLDER_KEYS = ['replace_with', 'replace_me', 're_your_', 'example'];

function isValidKey(apiKey) {
  const trimmed = String(apiKey || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_KEYS.some((token) => lower.includes(token));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getAppBaseUrl() {
  const raw = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
  return String(raw).replace(/\/+$/, '');
}

export function createEmailService({
  apiKey,
  from = process.env.EMAIL_FROM || 'ResolveIQ <onboarding@resend.dev>',
  resendClient = null
} = {}) {
  function resolveKey() {
    return apiKey !== undefined ? apiKey : process.env.RESEND_API_KEY;
  }

  function getClient() {
    if (resendClient) return resendClient;
    const currentKey = resolveKey();
    if (!isValidKey(currentKey)) return null;
    return new Resend(currentKey.trim());
  }

  function isConfigured() {
    if (resendClient) return true;
    return isValidKey(resolveKey());
  }

  async function sendEmail({ to, subject, html, text }) {
    const recipient = String(to || '').trim();
    if (!recipient) {
      return { sent: false, skipped: true, reason: 'Missing recipient email' };
    }

    const client = getClient();
    if (!client) {
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          severity: 'warn',
          event: 'EMAIL_DELIVERY_NOT_CONFIGURED',
          message: 'RESEND_API_KEY is not configured; skipping outbound email.'
        })
      );
      return { sent: false, skipped: true, reason: 'RESEND_API_KEY not configured' };
    }

    try {
      const sender = process.env.EMAIL_FROM || from;
      const result = await client.emails.send({
        from: sender,
        to: recipient,
        subject,
        html,
        text
      });

      if (result?.error) {
        console.error(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            severity: 'error',
            event: 'RESEND_EMAIL_FAILED',
            message: result.error.message || 'Resend API returned an error'
          })
        );
        return { sent: false, error: result.error.message || 'Resend send failed' };
      }

      return { sent: true, id: result?.data?.id || null };
    } catch (error) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          severity: 'error',
          event: 'RESEND_EMAIL_EXCEPTION',
          message: error?.message || 'Unexpected Resend error'
        })
      );
      return { sent: false, error: error?.message || 'Unexpected Resend error' };
    }
  }

  async function sendPortalConfirmationEmail({
    to,
    customerName,
    caseNumber,
    partNumber,
    batchNumber,
    statusUrl
  }) {
    const safeName = escapeHtml(customerName || 'Customer');
    const safeCase = escapeHtml(caseNumber);
    const safePart = escapeHtml(partNumber);
    const safeBatch = escapeHtml(batchNumber);
    const safeUrl = escapeHtml(statusUrl);

    const subject = `[ResolveIQ] Complaint Received — ${caseNumber}`;
    const text = [
      `Hello ${customerName || 'Customer'},`,
      '',
      `Your supplier quality complaint (${caseNumber}) has been received and logged.`,
      `Part Number: ${partNumber}`,
      `Batch Number: ${batchNumber}`,
      '',
      `Track live status here: ${statusUrl}`,
      '',
      '— ResolveIQ Quality Operations'
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
        <h2 style="margin-bottom: 8px;">Complaint Received: ${safeCase}</h2>
        <p>Hello ${safeName},</p>
        <p>Your supplier quality complaint has been logged and routed for autonomous triage and quality review.</p>
        <table style="border-collapse: collapse; margin: 16px 0; width: 100%;">
          <tr><td style="padding: 6px 0; color: #475569;">Case Reference</td><td style="padding: 6px 0; font-weight: 600;">${safeCase}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Part Number</td><td style="padding: 6px 0;">${safePart}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Batch Number</td><td style="padding: 6px 0;">${safeBatch}</td></tr>
        </table>
        <p style="margin: 20px 0;">
          <a href="${safeUrl}" style="background: #2563eb; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 600;">Track Complaint Status</a>
        </p>
        <p style="font-size: 12px; color: #64748b;">Or open this link: ${safeUrl}</p>
      </div>
    `;

    return sendEmail({ to, subject, html, text });
  }

  async function sendNotificationEmail({
    to,
    recipientName,
    title,
    body,
    actionUrl,
    caseNumber
  }) {
    const fullUrl = actionUrl
      ? `${getAppBaseUrl()}${actionUrl.startsWith('/') ? actionUrl : `/${actionUrl}`}`
      : getAppBaseUrl();
    const safeTitle = escapeHtml(title);
    const safeBody = escapeHtml(body || '');
    const safeName = escapeHtml(recipientName || 'Team Member');
    const safeUrl = escapeHtml(fullUrl);
    const prefix = caseNumber ? `[ResolveIQ ${caseNumber}]` : '[ResolveIQ]';

    const subject = `${prefix} ${title}`;
    const text = [
      `Hello ${recipientName || 'Team Member'},`,
      '',
      title,
      body || '',
      '',
      `Open in ResolveIQ: ${fullUrl}`
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
        <h3 style="margin-bottom: 8px;">${safeTitle}</h3>
        <p>Hello ${safeName},</p>
        <p>${safeBody}</p>
        <p style="margin: 20px 0;">
          <a href="${safeUrl}" style="background: #2563eb; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 600;">Open in ResolveIQ</a>
        </p>
      </div>
    `;

    return sendEmail({ to, subject, html, text });
  }

  async function sendInvitationEmail({
    to,
    organizationName,
    inviterName,
    role,
    inviteToken,
    acceptUrl
  }) {
    const resolvedAcceptUrl = acceptUrl || `${getAppBaseUrl()}/organization`;
    const safeOrg = escapeHtml(organizationName || 'your organization');
    const safeInviter = escapeHtml(inviterName || 'An administrator');
    const safeRole = escapeHtml(role);
    const safeToken = escapeHtml(inviteToken);
    const safeUrl = escapeHtml(resolvedAcceptUrl);

    const subject = `[ResolveIQ] You have been invited to ${organizationName || 'an organization'}`;
    const text = [
      `Hello,`,
      '',
      `${inviterName || 'An administrator'} has invited you to join ${organizationName || 'an organization'} on ResolveIQ as ${role}.`,
      '',
      `One-time invitation token: ${inviteToken}`,
      `Accept your invitation at: ${resolvedAcceptUrl}`,
      '',
      '— ResolveIQ Quality Operations'
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto;">
        <h2 style="margin-bottom: 8px;">Invitation to ${safeOrg}</h2>
        <p>${safeInviter} has invited you to join <strong>${safeOrg}</strong> on ResolveIQ with the role <strong>${safeRole}</strong>.</p>
        <p style="margin: 16px 0; padding: 12px; background: #f1f5f9; border-radius: 6px; font-family: monospace; word-break: break-all;">
          ${safeToken}
        </p>
        <p style="margin: 20px 0;">
          <a href="${safeUrl}" style="background: #2563eb; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 600;">Open ResolveIQ Organization</a>
        </p>
      </div>
    `;

    return sendEmail({ to, subject, html, text });
  }

  return {
    isConfigured,
    sendEmail,
    sendPortalConfirmationEmail,
    sendNotificationEmail,
    sendInvitationEmail
  };
}

export default createEmailService();
