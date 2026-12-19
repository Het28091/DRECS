import { env } from '../config/env';
import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JwtPayload, SessionClaims, readSession } from '../utils/jwt';
import { createError } from './errorHandler';
import { User } from '../models/User';

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

/**
 * JWT Authentication Middleware.
 * Reads the HttpOnly session cookie,
 * verifies it using verifyAccessToken(), and attaches req.user.
 * Returns 401 if token is missing, invalid, or expired.
 */
export const authenticate = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = readSession(req.headers.cookie);

  if (!token) {
    next(createError('Authentication token missing', 401));
    return;
  }

  try {
    let decodedPayload: SessionClaims;
    try { decodedPayload = verifyAccessToken(token); }
    catch { next(createError('Invalid or expired authentication token', 401)); return; }
    const user = await User.findById(decodedPayload.id).select('email role isActive sessionVersion +verifiedAt +demoAccount');

    // JWT claims can become stale after an account is deactivated or its role changes.
    // Authorize requests using the current account state instead.
    if (!user || !user.isActive ||
        (env.NODE_ENV === 'production' && (!user.verifiedAt || user.demoAccount ||
          (['admin','authority'].includes(user.role) && decodedPayload.mfa !== true))) || (decodedPayload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0) ||
        (req.headers['x-drecs-account'] && req.headers['x-drecs-account'] !== String(user._id))) {
      next(createError('Invalid or expired authentication token', 401));
      return;
    }

    req.user = {
      iat: decodedPayload.iat,
      id: user._id.toString(),
      sessionVersion: user.sessionVersion,
      email: user.email,
      role: user.role,
    };
    next();
  } catch (error) {
    next(error);
  }
};
