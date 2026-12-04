import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

/**
 * Hashes a plain-text password using bcrypt.
 */
export async function hashPassword(plainTextPassword) {
  if (typeof plainTextPassword !== 'string' || plainTextPassword.length < 8) {
    throw new Error('Password must be a string with at least 8 characters');
  }
  return bcrypt.hash(plainTextPassword, SALT_ROUNDS);
}

/**
 * Verifies a plain-text password against a stored bcrypt hash.
 */
export async function verifyPassword(plainTextPassword, passwordHash) {
  if (!plainTextPassword || !passwordHash) {
    return false;
  }
  return bcrypt.compare(plainTextPassword, passwordHash);
}
