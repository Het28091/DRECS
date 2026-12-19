import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../models/User';

export interface JwtPayload {
  sessionVersion?: number;
  exp?: number;
  iat?: number;
  mfa?: boolean;
  id: string;
  email: string;
  role: UserRole;
}

/**
 * Generates a signed JWT access token with user payload.
 */
export const generateAccessToken = (payload: JwtPayload): string => {
  const privileged = ['admin', 'authority'].includes(payload.role);
  const maxAge = privileged ? 3600 : 28800;
  const expiry = /^(\d+)(s|m|h|d)$/.exec(env.JWT_EXPIRES_IN);
  const seconds = expiry ? Number(expiry[1]) * ({s:1,m:60,h:3600,d:86400} as Record<string,number>)[expiry[2]] : maxAge;
  return jwt.sign({id:payload.id, mfa:payload.mfa === true, sessionVersion:payload.sessionVersion ?? 0}, env.JWT_SECRET, {
    issuer: env.AGENCY_ID, audience: env.CLIENT_URL,
    expiresIn: Math.min(seconds, maxAge),
  });
};

/**
 * Verifies and decodes a JWT access token.
 * Throws an error if expired or invalid.
 */
export type SessionClaims = Pick<JwtPayload, 'id' | 'sessionVersion' | 'exp' | 'iat' | 'mfa'>;
export const verifyAccessToken = (token: string): SessionClaims => {
  const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: env.AGENCY_ID, audience: env.CLIENT_URL }) as SessionClaims;
  if (!/^[a-f0-9]{24}$/i.test(payload.id) || !payload.exp || !Number.isInteger(payload.iat)) throw Error('Invalid session');
  return payload;
};

// Aliases for compatibility with earlier scaffold declarations
export const signToken = generateAccessToken;
export const verifyToken = verifyAccessToken;

export const sessionCookie = env.NODE_ENV === 'production' ? '__Host-drecs' : 'drecs_session';
export const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/' };
export function readSession(cookie = '') {
  return cookie.split(';').map(part => part.trim()).find(part => part.startsWith(sessionCookie + '='))?.slice(sessionCookie.length + 1);
}
