import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { validateEnv } from '../src/config/env.js';
import { getCsrfCookieOptions, getSessionCookieOptions } from '../src/utils/cookies.js';
import createApp from '../src/app.js';
import { getHealth, getLiveness, getReadiness } from '../src/controllers/healthController.js';
import { createApiRoutes } from '../src/routes/index.js';
import { Router } from 'express';

async function startTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/api` });
    });
  });
}

describe('Phase 4A Production Hardening & Configuration', () => {
  it('validates production environment variables and rejects missing or insecure values', () => {
    const missingRes = validateEnv({ NODE_ENV: 'production' });
    assert.equal(missingRes.ok, false);
    assert.ok(missingRes.errors.some((e) => e.includes('FRONTEND_URL')));
    assert.ok(missingRes.errors.some((e) => e.includes('DB_HOST')));

    const insecureProd = validateEnv({
      NODE_ENV: 'production',
      PORT: '5000',
      FRONTEND_URL: 'http://app.resolveiq.example',
      PUBLIC_APP_URL: 'http://app.resolveiq.example',
      DB_HOST: 'db.internal',
      DB_PORT: '3306',
      DB_USER: 'resolveiq_app',
      DB_PASSWORD: 'replace_me',
      DB_NAME: 'resolveiq',
      SESSION_SECRET: 'short_16char_val',
      STORAGE_PATH: '/var/lib/resolveiq/storage',
      GEMINI_API_KEY: 'replace_with_gemini_api_key',
      GEMINI_MODEL: 'gemini-3.5-flash-lite'
    });
    assert.equal(insecureProd.ok, false);
    assert.ok(insecureProd.errors.some((e) => e.includes('SESSION_SECRET')));
    assert.ok(insecureProd.errors.some((e) => e.includes('DB_PASSWORD')));
    assert.ok(insecureProd.errors.some((e) => e.includes('GEMINI_API_KEY')));
    assert.ok(insecureProd.errors.some((e) => e.includes('FRONTEND_URL')));

    const validProd = validateEnv({
      NODE_ENV: 'production',
      PORT: '5000',
      FRONTEND_URL: 'https://app.resolveiq.example',
      PUBLIC_APP_URL: 'https://app.resolveiq.example',
      ALLOWED_ORIGINS: 'https://admin.resolveiq.example',
      DB_HOST: 'db.internal',
      DB_PORT: '3306',
      DB_USER: 'resolveiq_app',
      DB_PASSWORD: 'StrongProdDbPassword!987',
      DB_NAME: 'resolveiq',
      SESSION_SECRET: 'a_very_long_random_production_session_secret_value_12345',
      STORAGE_PATH: '/var/lib/resolveiq/storage',
      GEMINI_API_KEY: 'AIzaSyFakeValidLookingKeyForEnvValidationTestOnly12345',
      GEMINI_MODEL: 'gemini-3.5-flash-lite'
    });
    assert.equal(validProd.ok, true);
    assert.ok(validProd.value.ALLOWED_ORIGINS_LIST.includes('https://app.resolveiq.example'));
    assert.ok(validProd.value.ALLOWED_ORIGINS_LIST.includes('https://admin.resolveiq.example'));
  });

  it('configures Secure, HttpOnly, and SameSite cookie flags for production', () => {
    const prodSession = getSessionCookieOptions(true);
    assert.equal(prodSession.httpOnly, true);
    assert.equal(prodSession.secure, true);
    assert.equal(prodSession.sameSite, 'lax');

    const prodCsrf = getCsrfCookieOptions(true);
    assert.equal(prodCsrf.httpOnly, false);
    assert.equal(prodCsrf.secure, true);
    assert.equal(prodCsrf.sameSite, 'lax');
  });

  it('rejects untrusted CORS origins, enforces request correlation, sanitizes 500 errors, and prevents health info leakage', async () => {
    const healthRouter = Router();
    healthRouter.get('/', getHealth);
    healthRouter.get('/live', getLiveness);
    healthRouter.get('/ready', getReadiness);

    const testRouter = Router();
    testRouter.get('/boom', () => {
      throw new Error('Sensitive internal DB host secret failure');
    });

    const customApi = createApiRoutes({
      healthRoutes: healthRouter,
      caseRoutes: testRouter
    });

    const app = createApp({
      customApiRoutes: customApi,
      allowedOrigins: ['https://trusted.resolveiq.example'],
      enableRateLimiting: false
    });

    const { server, baseUrl } = await startTestServer(app);
    try {
      // 1. Untrusted CORS origin is rejected with 403
      const corsReject = await fetch(`${baseUrl}/health/live`, {
        headers: { Origin: 'https://evil.attacker.example' }
      });
      assert.equal(corsReject.status, 403);
      const corsBody = await corsReject.json();
      assert.equal(corsBody.error.code, 'CORS_ORIGIN_DENIED');

      // 2. Trusted CORS origin succeeds and echoes X-Request-Id correlation header
      const liveRes = await fetch(`${baseUrl}/health/live`, {
        headers: {
          Origin: 'https://trusted.resolveiq.example',
          'X-Request-Id': 'req-phase4a-001'
        }
      });
      assert.equal(liveRes.status, 200);
      assert.equal(liveRes.headers.get('x-request-id'), 'req-phase4a-001');
      assert.equal(liveRes.headers.get('access-control-allow-origin'), 'https://trusted.resolveiq.example');

      // 3. Health readiness never leaks credentials, API keys, or filesystem paths
      const readyRes = await fetch(`${baseUrl}/health/ready`);
      const readyText = await readyRes.text();
      assert.ok([200, 503].includes(readyRes.status));
      assert.ok(!readyText.includes('DB_PASSWORD'));
      assert.ok(!readyText.includes('GEMINI_API_KEY'));
      assert.ok(!readyText.includes('AIza'));
      assert.ok(!readyText.includes('SESSION_SECRET'));
      assert.ok(!readyText.includes('storage_path'));

      // 4. Unhandled 500 error never leaks stack traces or raw internal error messages
      const boomRes = await fetch(`${baseUrl}/cases/boom`);
      assert.equal(boomRes.status, 500);
      const boomBody = await boomRes.json();
      assert.equal(boomBody.error.code, 'INTERNAL_SERVER_ERROR');
      assert.equal(boomBody.error.message, 'An unexpected internal error occurred');
      assert.equal(boomBody.error.stack, undefined);
      assert.ok(!JSON.stringify(boomBody).includes('Sensitive internal DB host secret failure'));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('enforces rate limiting with 429 response when threshold is exceeded', async () => {
    const app = express();
    app.use(
      '/limited',
      rateLimit({
        windowMs: 60_000,
        max: 2,
        standardHeaders: true,
        legacyHeaders: false
      })
    );
    app.get('/limited', (_req, res) => res.json({ ok: true }));

    const { server, baseUrl } = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => {
        const addr = s.address();
        resolve({ server: s, baseUrl: `http://127.0.0.1:${addr.port}` });
      });
    });

    try {
      assert.equal((await fetch(`${baseUrl}/limited`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/limited`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/limited`)).status, 429);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
