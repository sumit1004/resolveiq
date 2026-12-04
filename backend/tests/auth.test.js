import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';

// Set required env vars before importing app modules
process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '3306';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password_123';
process.env.DB_NAME = 'resolveiq_test';
process.env.SESSION_SECRET = 'test_session_secret_at_least_32_chars_long';
process.env.STORAGE_PATH = './storage';

const { createApp } = await import('../src/app.js');
const { createApiRoutes } = await import('../src/routes/index.js');
const { createAuthRoutes } = await import('../src/routes/authRoutes.js');
const { createUserRoutes } = await import('../src/routes/userRoutes.js');
const { createAuthController } = await import('../src/controllers/authController.js');
const { createUserController } = await import('../src/controllers/userController.js');
const { createAuthMiddleware } = await import('../src/middleware/auth.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createUserService } = await import('../src/services/userService.js');
const { createSessionService } = await import('../src/services/sessionService.js');
const { hashPassword } = await import('../src/utils/password.js');
const { getSessionCookieOptions, getCsrfCookieOptions } = await import('../src/utils/cookies.js');

/**
 * In-memory MySQL query simulator for users & sessions tables.
 */
function createInMemoryDb() {
  const users = new Map();
  const sessions = new Map();

  return {
    users,
    sessions,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT INTO sessions')) {
        const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
        sessions.set(id, {
          id,
          user_id,
          session_token_hash,
          csrf_token_hash,
          expires_at,
          revoked_at: null,
          created_at: new Date(),
          last_activity_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.includes('FROM sessions s INNER JOIN users u')) {
        const [tokenHash] = params;
        const session = [...sessions.values()].find((s) => s.session_token_hash === tokenHash);
        if (!session) return [[]];
        const user = users.get(session.user_id);
        if (!user) return [[]];
        return [
          [
            {
              session_id: session.id,
              user_id: session.user_id,
              csrf_token_hash: session.csrf_token_hash,
              expires_at: session.expires_at,
              revoked_at: session.revoked_at,
              last_activity_at: session.last_activity_at,
              u_id: user.id,
              full_name: user.full_name,
              email: user.email,
              role: user.role,
              department: user.department,
              designation: user.designation,
              status: user.status,
              last_login_at: user.last_login_at,
              created_at: user.created_at,
              updated_at: user.updated_at
            }
          ]
        ];
      }

      if (normalized.startsWith('UPDATE sessions SET last_activity_at')) {
        const [id] = params;
        const s = sessions.get(id);
        if (s) s.last_activity_at = new Date();
        return [{ affectedRows: s ? 1 : 0 }];
      }

      if (normalized.startsWith('UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE id = ?')) {
        const [id] = params;
        const s = sessions.get(id);
        if (s && s.revoked_at === null) {
          s.revoked_at = new Date();
          return [{ affectedRows: 1 }];
        }
        return [{ affectedRows: 0 }];
      }

      if (
        normalized.startsWith(
          'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND id <> ?'
        )
      ) {
        const [userId, exceptId] = params;
        let count = 0;
        for (const s of sessions.values()) {
          if (s.user_id === userId && s.id !== exceptId && s.revoked_at === null) {
            s.revoked_at = new Date();
            count += 1;
          }
        }
        return [{ affectedRows: count }];
      }

      if (
        normalized.startsWith(
          'UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL'
        )
      ) {
        const [userId] = params;
        let count = 0;
        for (const s of sessions.values()) {
          if (s.user_id === userId && s.revoked_at === null) {
            s.revoked_at = new Date();
            count += 1;
          }
        }
        return [{ affectedRows: count }];
      }

      if (normalized.startsWith('DELETE FROM sessions')) {
        return [{ affectedRows: 0 }];
      }

      if (normalized.includes('FROM users WHERE email = ?')) {
        const [email] = params;
        const user = [...users.values()].find((u) => u.email === email);
        return [user ? [user] : []];
      }

      if (normalized.includes('FROM users WHERE email = ? AND id <> ?')) {
        const [email, id] = params;
        const user = [...users.values()].find((u) => u.email === email && u.id !== id);
        return [user ? [user] : []];
      }

      if (normalized.includes('FROM users WHERE id = ?')) {
        const [id] = params;
        const user = users.get(id);
        return [user ? [user] : []];
      }

      if (normalized.includes('FROM users') && normalized.includes('ORDER BY created_at DESC')) {
        return [[...users.values()]];
      }

      if (normalized.startsWith('INSERT INTO users')) {
        const [id, full_name, email, password_hash, role, department, designation] = params;
        users.set(id, {
          id,
          full_name,
          email,
          password_hash,
          role,
          department,
          designation,
          status: 'active',
          last_login_at: null,
          created_at: new Date(),
          updated_at: new Date()
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET last_login_at')) {
        const [id] = params;
        const u = users.get(id);
        if (u) u.last_login_at = new Date();
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET password_hash = ?')) {
        const [hash, id] = params;
        const u = users.get(id);
        if (u) u.password_hash = hash;
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET status = ?')) {
        const [status, id] = params;
        const u = users.get(id);
        if (u) u.status = status;
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET')) {
        const id = params[params.length - 1];
        const u = users.get(id);
        if (!u) return [{ affectedRows: 0 }];
        const setClause = normalized.slice('UPDATE users SET '.length, normalized.indexOf(' WHERE id = ?'));
        const assignments = setClause.split(',').map((s) => s.trim().split(' = ')[0]);
        assignments.forEach((col, idx) => {
          u[col] = params[idx];
        });
        u.updated_at = new Date();
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unhandled mock SQL: ${normalized}`);
    }
  };
}

function extractCookiesFromResponse(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const jar = {};
  for (const header of setCookie) {
    const [pair] = header.split(';');
    const idx = pair.indexOf('=');
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    jar[name] = { value, raw: header };
  }
  return jar;
}

describe('Phase 1B Authentication, Sessions, CSRF & RBAC', () => {
  let db;
  let server;
  let baseUrl;
  let adminId;
  let qualityId;
  let productionId;
  let inactiveId;

  before(async () => {
    db = createInMemoryDb();
    const passwordHash = await hashPassword('Password@123');

    adminId = crypto.randomUUID();
    qualityId = crypto.randomUUID();
    productionId = crypto.randomUUID();
    inactiveId = crypto.randomUUID();

    db.users.set(adminId, {
      id: adminId,
      full_name: 'Admin User',
      email: 'admin@resolveiq.demo',
      password_hash: passwordHash,
      role: 'admin',
      department: 'Operations',
      designation: 'Admin',
      status: 'active',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    db.users.set(qualityId, {
      id: qualityId,
      full_name: 'Quality Manager',
      email: 'quality@resolveiq.demo',
      password_hash: passwordHash,
      role: 'quality_manager',
      department: 'Quality',
      designation: 'QM',
      status: 'active',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    db.users.set(productionId, {
      id: productionId,
      full_name: 'Production Manager',
      email: 'production@resolveiq.demo',
      password_hash: passwordHash,
      role: 'production_manager',
      department: 'Production',
      designation: 'PM',
      status: 'active',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    db.users.set(inactiveId, {
      id: inactiveId,
      full_name: 'Inactive User',
      email: 'inactive@resolveiq.demo',
      password_hash: passwordHash,
      role: 'inspection_engineer',
      department: 'Lab',
      designation: 'Engineer',
      status: 'inactive',
      last_login_at: null,
      created_at: new Date(),
      updated_at: new Date()
    });

    const sessionService = createSessionService(db);
    const authService = createAuthService(db, sessionService);
    const userService = createUserService(db, sessionService);
    const authMw = createAuthMiddleware(sessionService);

    const authController = createAuthController(authService);
    const userController = createUserController(userService);

    // Use a higher limit for normal test suite, and test rate limiter separately
    const noopLimiter = (_req, _res, next) => next();

    const authRoutes = createAuthRoutes({
      authController,
      requireAuth: authMw.requireAuth,
      loginLimiter: noopLimiter
    });
    const userRoutes = createUserRoutes({
      userController,
      requireAuth: authMw.requireAuth,
      requirePermission: authMw.requirePermission
    });

    const app = createApp({
      customApiRoutes: createApiRoutes({ authRoutes, userRoutes })
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  async function loginAs(email, password = 'Password@123') {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await res.json();
    const cookies = extractCookiesFromResponse(res);
    return { res, body, cookies };
  }

  it('verifies cookie security options for dev and prod', () => {
    const prodSession = getSessionCookieOptions(true);
    assert.equal(prodSession.httpOnly, true);
    assert.equal(prodSession.secure, true);
    assert.equal(prodSession.sameSite, 'lax');

    const devCsrf = getCsrfCookieOptions(false);
    assert.equal(devCsrf.httpOnly, false);
    assert.equal(devCsrf.sameSite, 'lax');
  });

  it('rejects unknown email and wrong password with identical generic 401 error', async () => {
    const unknown = await loginAs('nobody@resolveiq.demo', 'Password@123');
    assert.equal(unknown.res.status, 401);
    assert.equal(unknown.body.error.message, 'Invalid email or password');

    const wrongPw = await loginAs('admin@resolveiq.demo', 'WrongPassword!');
    assert.equal(wrongPw.res.status, 401);
    assert.equal(wrongPw.body.error.message, 'Invalid email or password');
  });

  it('rejects inactive user login with 403 ACCOUNT_INACTIVE', async () => {
    const res = await loginAs('inactive@resolveiq.demo', 'Password@123');
    assert.equal(res.res.status, 403);
    assert.equal(res.body.error.code, 'ACCOUNT_INACTIVE');
  });

  it('logs in valid user, sets HttpOnly session cookie, and never exposes password_hash', async () => {
    const { res, body, cookies } = await loginAs('admin@resolveiq.demo');
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.user.email, 'admin@resolveiq.demo');
    assert.equal(body.data.user.password_hash, undefined);
    assert.ok(cookies.resolveiq_session.raw.includes('HttpOnly'));
    assert.ok(cookies.resolveiq_session.raw.includes('SameSite=Lax'));
    assert.ok(cookies.resolveiq_csrf.value.length > 10);

    // /api/auth/me succeeds with cookie
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: `resolveiq_session=${cookies.resolveiq_session.value}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.data.user.id, adminId);
    assert.equal(meBody.data.user.password_hash, undefined);
  });

  it('rejects unauthenticated, expired, and revoked sessions', async () => {
    const unauth = await fetch(`${baseUrl}/auth/me`);
    assert.equal(unauth.status, 401);

    // Login and then force session expiration in DB
    const { cookies } = await loginAs('quality@resolveiq.demo');
    const cookieHeader = `resolveiq_session=${cookies.resolveiq_session.value}`;
    for (const s of db.sessions.values()) {
      if (s.user_id === qualityId) {
        s.expires_at = new Date(Date.now() - 60_000);
      }
    }
    const expiredRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal(expiredRes.status, 401);

    // Login again, logout, and verify session cannot be reused
    const login2 = await loginAs('quality@resolveiq.demo');
    const cookie2 = `resolveiq_session=${login2.cookies.resolveiq_session.value}`;
    const csrf2 = login2.cookies.resolveiq_csrf.value;

    // Missing CSRF should fail with 403
    const badLogout = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie2 }
    });
    assert.equal(badLogout.status, 403);

    // Valid logout
    const goodLogout = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie2, 'X-CSRF-Token': csrf2 }
    });
    assert.equal(goodLogout.status, 200);

    // Reuse after logout fails
    const reuseRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: cookie2 }
    });
    assert.equal(reuseRes.status, 401);
  });

  it('enforces RBAC permissions and prevents privilege escalation', async () => {
    const pmLogin = await loginAs('production@resolveiq.demo');
    const pmCookie = `resolveiq_session=${pmLogin.cookies.resolveiq_session.value}`;
    const pmCsrf = pmLogin.cookies.resolveiq_csrf.value;

    // Production manager cannot list or create users
    const listRes = await fetch(`${baseUrl}/users`, { headers: { Cookie: pmCookie } });
    assert.equal(listRes.status, 403);

    const createRes = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: {
        Cookie: pmCookie,
        'X-CSRF-Token': pmCsrf,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        full_name: 'Escalated',
        email: 'escalated@resolveiq.demo',
        password: 'Password@123',
        role: 'admin'
      })
    });
    assert.equal(createRes.status, 403);
  });

  it('allows admin user CRUD, validates inputs, prevents duplicate/invalid roles, and safely deactivates', async () => {
    const adminLogin = await loginAs('admin@resolveiq.demo');
    const cookie = `resolveiq_session=${adminLogin.cookies.resolveiq_session.value}`;
    const csrf = adminLogin.cookies.resolveiq_csrf.value;

    // Invalid role
    const badRole = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Bad Role',
        email: 'badrole@resolveiq.demo',
        password: 'Password@123',
        role: 'super_hacker'
      })
    });
    assert.equal(badRole.status, 400);

    // Invalid email
    const badEmail = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Bad Email',
        email: 'not-an-email',
        password: 'Password@123',
        role: 'inspection_engineer'
      })
    });
    assert.equal(badEmail.status, 400);

    // Duplicate email
    const dupEmail = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Dup',
        email: 'quality@resolveiq.demo',
        password: 'Password@123',
        role: 'inspection_engineer'
      })
    });
    assert.equal(dupEmail.status, 409);

    // Create valid user
    const created = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'New Inspector',
        email: 'inspector2@resolveiq.demo',
        password: 'Password@123',
        role: 'inspection_engineer',
        department: 'Metrology'
      })
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    const newUserId = createdBody.data.user.id;
    assert.equal(createdBody.data.user.password_hash, undefined);

    // Self-demotion blocked
    const selfDemote = await fetch(`${baseUrl}/users/${adminId}`, {
      method: 'PATCH',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'quality_manager' })
    });
    assert.equal(selfDemote.status, 400);

    // Safe deactivation via DELETE revokes user's sessions and preserves record
    const inspectorLogin = await loginAs('inspector2@resolveiq.demo');
    const inspectorCookie = `resolveiq_session=${inspectorLogin.cookies.resolveiq_session.value}`;

    const delRes = await fetch(`${baseUrl}/users/${newUserId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf }
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.data.user.status, 'inactive');

    // Inspector's existing session is immediately invalidated
    const inspectorMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: inspectorCookie }
    });
    assert.equal(inspectorMe.status, 401);
  });

  it('changes password and revokes other active sessions', async () => {
    const session1 = await loginAs('quality@resolveiq.demo');
    const session2 = await loginAs('quality@resolveiq.demo');

    const res = await fetch(`${baseUrl}/auth/change-password`, {
      method: 'POST',
      headers: {
        Cookie: `resolveiq_session=${session1.cookies.resolveiq_session.value}`,
        'X-CSRF-Token': session1.cookies.resolveiq_csrf.value,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        currentPassword: 'Password@123',
        newPassword: 'NewPassword@456'
      })
    });
    assert.equal(res.status, 200);

    // Session 2 should be revoked
    const s2Me = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: `resolveiq_session=${session2.cookies.resolveiq_session.value}` }
    });
    assert.equal(s2Me.status, 401);

    // Login with new password works
    const newLogin = await loginAs('quality@resolveiq.demo', 'NewPassword@456');
    assert.equal(newLogin.res.status, 200);
  });
});
