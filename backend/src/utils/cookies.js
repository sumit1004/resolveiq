import crypto from 'node:crypto';
import env from '../config/env.js';

export const SESSION_COOKIE_NAME = 'resolveiq_session';
export const CSRF_COOKIE_NAME = 'resolveiq_csrf';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseCookies(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return {};
  }

  const cookies = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function getSessionCookieOptions(isProduction = env.NODE_ENV === 'production') {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS
  };
}

export function getCsrfCookieOptions(isProduction = env.NODE_ENV === 'production') {
  return {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS
  };
}

export function setAuthCookies(res, { sessionToken, csrfToken }, isProduction = env.NODE_ENV === 'production') {
  res.cookie(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions(isProduction));
  res.cookie(CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions(isProduction));
}

export function clearAuthCookies(res, isProduction = env.NODE_ENV === 'production') {
  const sessionOpts = getSessionCookieOptions(isProduction);
  const csrfOpts = getCsrfCookieOptions(isProduction);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: sessionOpts.httpOnly,
    secure: sessionOpts.secure,
    sameSite: sessionOpts.sameSite,
    path: sessionOpts.path
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: csrfOpts.httpOnly,
    secure: csrfOpts.secure,
    sameSite: csrfOpts.sameSite,
    path: csrfOpts.path
  });
}
