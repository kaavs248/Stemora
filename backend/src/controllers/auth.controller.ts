
import { Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value);

const isValidEmail = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const generateToken = (id: string, role: string) => {
  return jwt.sign(
    { id, role },
    (() => {
      const secret = process.env.JWT_SECRET?.trim();
      if (!secret) throw new Error('JWT_SECRET must be configured before issuing tokens');
      return secret;
    })(),
    { expiresIn: '1d' }
  );
};

// Register a new user.
// Donor registrations create a linked Donor profile atomically.
export const register = async (req: AuthRequest, res: Response) => {
  try {
    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(req.body).some(
        (key) => !['email', 'password', 'role'].includes(key)
      )
    ) {
      return res.status(400).json({
        error: 'Request contains unsupported fields',
      });
    }

    const { email, password, role } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        error: 'A valid email address is required',
      });
    }

    const passwordBytes =
      typeof password === 'string'
        ? Buffer.byteLength(password, 'utf8')
        : 0;

    if (
      typeof password !== 'string' ||
      passwordBytes < 8 ||
      passwordBytes > 72
    ) {
      return res.status(400).json({
        error: 'Password must be between 8 and 72 bytes',
      });
    }

    if (
      role !== undefined &&
      role !== Role.DONOR &&
      role !== Role.RESEARCHER
    ) {
      return res.status(400).json({
        error:
          'Public registration is limited to donor and researcher accounts',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        error: 'User already exists',
      });
    }

    const userRole = role ?? Role.DONOR;
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          role: userRole,
        },
      });

      if (userRole === Role.DONOR) {
        await tx.donor.create({
          data: {
            userId: createdUser.id,
            donorCode: `DONOR-${randomUUID().toUpperCase()}`,
          },
        });
      }

      return createdUser;
    });

    const token = generateToken(user.id, user.role);

    return res.status(201).json({
      message: 'Registration successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        error: 'User already exists',
      });
    }

    console.error('Registration error:', error);

    return res.status(500).json({
      error: 'Unable to register user',
    });
  }
};

// Login an existing user.
export const login = async (req: AuthRequest, res: Response) => {
  try {
    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    const { email, password } = req.body;

    if (
      typeof email !== 'string' ||
      !isValidEmail(email) ||
      typeof password !== 'string' ||
      password.length === 0
    ) {
      return res.status(400).json({
        error: 'Valid email and password are required',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    // Bank applicants cannot enter the workspace before administrator approval.
    if (user.role === Role.BANK) {
      const approvedBank = await prisma.bank.findUnique({
        where: { userId: user.id },
        select: { verificationStatus: true },
      });
      if (!approvedBank || approvedBank.verificationStatus !== 'VERIFIED') {
        return res.status(403).json({ error: 'Your bank application is awaiting administrator approval. Access is unavailable until it is approved.' });
      }
    }

    const token = generateToken(user.id, user.role);

    return res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('Login error:', error);

    return res.status(500).json({
      error: 'Unable to log in',
    });
  }
};

// Get the currently authenticated user's profile.
export const getMe = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        error: 'Authentication required',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        donor: true,
        researcher: {
          include: {
            organization: true,
          },
        },
        bank: { include: { organization: true } },
        bankApplication: { select: { id: true, status: true, reviewedAt: true, reviewNote: true } },
      },
    });

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
      });
    }

    return res.json(user);
  } catch (error: any) {
    console.error('Get current user error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve user profile',
    });
  }
};
