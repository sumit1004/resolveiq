import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { createEmailService } from '../src/services/emailService.js';

test('GET /api/auth/session returns 200 without 401 when unauthenticated', async () => {
  const app = createApp({ dbReady: true });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/auth/session`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.authenticated, false);
    assert.equal(body.data.user, null);
    assert.deepEqual(body.data.permissions, []);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('emailService skips gracefully when RESEND_API_KEY is not configured and sends via Resend when configured', async () => {
  const unconfigured = createEmailService({ apiKey: '' });
  assert.equal(unconfigured.isConfigured(), false);
  const skipped = await unconfigured.sendEmail({
    to: 'qa@example.com',
    subject: 'Test',
    text: 'Body'
  });
  assert.equal(skipped.sent, false);
  assert.equal(skipped.skipped, true);

  const sentPayloads = [];
  const mockResend = {
    emails: {
      async send(payload) {
        sentPayloads.push(payload);
        return { data: { id: 're_mock_123' }, error: null };
      }
    }
  };

  const configured = createEmailService({
    from: 'ResolveIQ <onboarding@resend.dev>',
    resendClient: mockResend
  });
  assert.equal(configured.isConfigured(), true);

  const portalRes = await configured.sendPortalConfirmationEmail({
    to: 'customer@example.com',
    customerName: 'Alex',
    caseNumber: 'CMP-2026-0001',
    partNumber: 'PN-100',
    batchNumber: 'B-20',
    statusUrl: 'http://localhost:5173/portal/status/tok123'
  });
  assert.equal(portalRes.sent, true);
  assert.equal(portalRes.id, 're_mock_123');
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].to, 'customer@example.com');
  assert.match(sentPayloads[0].subject, /CMP-2026-0001/);

  const notifRes = await configured.sendNotificationEmail({
    to: 'qm@example.com',
    recipientName: 'Priya',
    title: 'Investigation Ready',
    body: 'Case CMP-2026-0001 is ready for review.',
    actionUrl: '/cases/case-1',
    caseNumber: 'CMP-2026-0001'
  });
  assert.equal(notifRes.sent, true);
  assert.equal(sentPayloads.length, 2);
  assert.equal(sentPayloads[1].to, 'qm@example.com');
  assert.match(sentPayloads[1].html, /Investigation Ready/);

  const inviteRes = await configured.sendInvitationEmail({
    to: 'invitee@example.com',
    organizationName: 'Precision Auto',
    inviterName: 'Admin',
    role: 'quality_manager',
    inviteToken: 'tok_abc_123'
  });
  assert.equal(inviteRes.sent, true);
  assert.equal(sentPayloads.length, 3);
  assert.equal(sentPayloads[2].to, 'invitee@example.com');
  assert.match(sentPayloads[2].html, /tok_abc_123/);
});
