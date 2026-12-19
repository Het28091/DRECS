import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { env } from '../config/env';
import { redeem, reserveAttempt, verifyFactor } from '../utils/identity';
import { Request, Response } from 'express';
import { User } from '../models/User';
import { getIO } from '../socket';
import { sessionCookie, cookieOptions, generateAccessToken } from '../utils/jwt';
import { asyncHandler } from '../utils/asyncHandler';
import { createError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/authMiddleware';

import { validatePasswordSecurity } from '../utils/passwordSecurity';

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw createError('Name, email, and password are required', 400);
  }

  // Validate password complexity
  const passwordCheck = validatePasswordSecurity(password);
  if (!passwordCheck.isValid) {
    throw createError(
      `Password does not meet security requirements: ${passwordCheck.errors.join('; ')}`,
      400,
    );
  }

  const production = env.NODE_ENV === 'production';
  if (production && Array.from(password).length < 15)
    throw createError('Use a password of at least 15 characters.', 400);
  const makeAccount = () => new User({ name, email, password, role: 'citizen' });
  let user;
  if (production) {
    user = await User.db.transaction(async session => {
      await redeem(email, req.body.invitation || '', session);
      const account = makeAccount();
      account.verifiedAt = new Date();
      return account.save({ session });
    });
  } else {
    if (await User.exists({ email })) throw createError('This account already exists.', 400);
    user = await makeAccount().save();
  }

  // Generate JWT access token
  const token = generateAccessToken({
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion,
  });
  res.cookie(sessionCookie, token, cookieOptions);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  });
});

/**
 * @desc    Authenticate user & get JWT token
 * @route   POST /api/auth/login
 * @access  Public
 */
const dummyHash = bcrypt.hashSync(randomBytes(24).toString('hex'), 12);
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password, otp } = req.body;
  const clear = await reserveAttempt(email);
  const user = await User.findOne({ email }).select('+password +verifiedAt +factor +demoAccount +staffActiveAt');
  const matches = await bcrypt.compare(password, user?.password || dummyHash);
  const production = env.NODE_ENV === 'production';
  if (!user || !matches || !user.isActive || (production && (!user.verifiedAt || user.demoAccount)))
    throw createError('Invalid credentials or inactive account.', 401);

  const privileged = ['admin', 'authority'].includes(user.role);
  if (production && privileged && (!user.staffActiveAt ||
      Date.now() - user.staffActiveAt.getTime() > 90 * 86400000)) {
    throw createError('Contact your agency to renew staff access.', 403);
  }
  const requireFactor = !!user.factor || (production && privileged);
  if (requireFactor && (!user.factor || !otp || !(await verifyFactor(String(user._id), user.factor, otp))))
    throw createError('Enter a fresh authenticator code or contact your agency for enrollment.', 401);
  if (production && privileged) {
    const updated = await User.updateOne(
      { _id: user._id, sessionVersion: user.sessionVersion, isActive: true, role: user.role },
      { $currentDate: { staffActiveAt: true } },
    );
    if (!updated.matchedCount) throw createError('Account access changed. Sign in again.', 401);
  }
  await clear();
  const token = generateAccessToken({
    mfa: requireFactor,
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    sessionVersion: user.sessionVersion,
  });
  res.cookie(sessionCookie, token, cookieOptions);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  });
});

/**
 * @desc    Get currently authenticated user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getCurrentUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.user?.id) {
    throw createError('Unauthorized — Authentication required', 401);
  }

  const user = await User.findById(req.user.id);

  if (!user) {
    throw createError('User not found', 404);
  }

  if (!user.isActive) {
    throw createError('Your account has been deactivated.', 403);
  }

  res.status(200).json({
    success: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
  });
});

export const getMe = getCurrentUser;

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  await User.updateOne({ _id: req.user!.id }, { $inc: { sessionVersion: 1 } });
  getIO()?.in('user:' + req.user!.id).disconnectSockets(true);
  res.clearCookie(sessionCookie, cookieOptions);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});
