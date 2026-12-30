
import { Response } from 'express';
import { Role } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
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

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]!));

const sendInvitationEmail = async (input: {
  email: string;
  fullName: string;
  invitationUrl: string;
}): Promise<boolean> => {
  const apiKey = process.env.MAILJET_API_KEY;
  const secretKey = process.env.MAILJET_SECRET_KEY;
  const fromEmail = process.env.MAILJET_FROM_EMAIL;
  if (!apiKey || !secretKey || !fromEmail) return false;

  try {
    const safeName = escapeHtml(input.fullName);
    const safeUrl = escapeHtml(input.invitationUrl);
    const credentials = Buffer.from(apiKey + ':' + secretKey).toString('base64');
    const response = await fetch('https://api.mailjet.com/v3.1/send', {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + credentials,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        Messages: [{
          From: { Email: fromEmail, Name: 'STEMORA' },
          To: [{ Email: input.email, Name: input.fullName }],
          Subject: 'Your STEMORA family access invitation',
          TextPart: 'Hello ' + input.fullName + ',\\n\\nYou have been invited to verify your family account with STEMORA. Open this one-time link to set your password: ' + input.invitationUrl + '\\n\\nThis link expires in 24 hours.',
          HTMLPart: '<p>Hello ' + safeName + ',</p><p>You have been invited to verify your family account with STEMORA.</p><p><a href="' + safeUrl + '">Verify your family account</a></p><p>This one-time link expires in 24 hours.</p>',
        }],
      }),
    });
    const responseBody = await response.text();
    if (!response.ok) {
      console.error('Mailjet invitation delivery failed with status', response.status, 'response:', responseBody);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Mailjet invitation delivery failed', error);
    return false;
  }
};

const isInvitationUsable = (invitation: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  familyMember: { userId: string | null };
}): boolean => {
  return (
    !invitation.acceptedAt &&
    !invitation.revokedAt &&
    invitation.expiresAt.getTime() > Date.now() &&
    !invitation.familyMember.userId
  );
};

// =====================================================
// CREATE FAMILY INVITATION — DONOR ONLY
// =====================================================

export const createFamilyInvitation = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const familyMemberId = req.params.familyMemberId;

    if (!userId) {
      return res.status(401).json({
        error: 'Authentication required',
      });
    }

    if (
      typeof familyMemberId !== 'string' ||
      familyMemberId.trim().length === 0
    ) {
      return res.status(400).json({
        error: 'A valid family member ID is required',
      });
    }

    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(req.body).some((key) => key !== 'email')
    ) {
      return res.status(400).json({
        error: 'Unsupported request fields',
      });
    }

    const { email } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        error: 'A valid email address is required',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      return res.status(409).json({
        error: 'An account with this email already exists',
      });
    }

    const emailConfigured = Boolean(
      process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY && process.env.MAILJET_FROM_EMAIL
    );
// Generate a cryptographically secure, one-time token.
    const invitationToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(invitationToken);

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 24 * 60 * 60 * 1000
    );

    const invitation = await prisma.$transaction(async (tx) => {
      // Verify the donor owns this family profile.
      const member = await tx.familyMember.findFirst({
        where: {
          id: familyMemberId,
          donor: { userId },
          userId: null,
        },
        select: { id: true },
      });

      if (!member) {
        throw new Error('FAMILY_MEMBER_NOT_AVAILABLE');
      }

      // Supersede previous pending invitations.
      await tx.familyInvitation.updateMany({
        where: {
          familyMemberId: member.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          revokedAt: now,
        },
      });

      const created = await tx.familyInvitation.create({
        data: {
          familyMemberId: member.id,
          invitedByUserId: userId,
          email: normalizedEmail,
          tokenHash,
          expiresAt,
        },
        include: { familyMember: { select: { fullName: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'FAMILY_INVITATION_CREATED',
          entityType: 'FAMILY_INVITATION',
          entityId: created.id,
          metadata: {
            familyMemberId: member.id,
            email: normalizedEmail,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });

      return created;
    });

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const invitationUrl = frontendUrl + '/?familyInvite=' + encodeURIComponent(invitationToken);
    const emailSent = emailConfigured
      ? await sendInvitationEmail({
          email: invitation.email,
          fullName: invitation.familyMember.fullName,
          invitationUrl,
        })
      : false;
    return res.status(emailSent || !emailConfigured ? 201 : 202).json({
      message: emailSent
        ? 'Family invitation email sent successfully'
        : 'Invitation created, but no email was sent. Check Mailjet configuration or sender verification.',
      emailSent,
      invitation: {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
      },
      ...( !emailSent && process.env.NODE_ENV !== 'production' ? { invitationToken } : {}),
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'FAMILY_MEMBER_NOT_AVAILABLE') {
        return res.status(404).json({
          error: 'Family member not found or already linked to an account',
        });
      }

      if (error.message === 'ACTIVE_FAMILY_GRANT_REQUIRED') {
        return res.status(409).json({
          error: 'Grant active family permissions before sending an invitation',
        });
      }
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      return res.status(409).json({
        error: 'An account or invitation already exists',
      });
    }

    console.error('Create family invitation error:', error);

    return res.status(500).json({
      error: 'Unable to create family invitation',
    });
  }
};

// =====================================================
// REVOKE FAMILY INVITATION — DONOR ONLY
// =====================================================

export const revokeFamilyInvitation = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const invitationId = req.params.invitationId;

    if (!userId) {
      return res.status(401).json({
        error: 'Authentication required',
      });
    }

    if (typeof invitationId !== 'string') {
      return res.status(400).json({
        error: 'A valid invitation ID is required',
      });
    }

    const invitation = await prisma.familyInvitation.findFirst({
      where: {
        id: invitationId,
        familyMember: {
          donor: { userId },
        },
      },
      select: {
        id: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });

    if (!invitation) {
      return res.status(404).json({
        error: 'Invitation not found',
      });
    }

    if (invitation.acceptedAt) {
      return res.status(409).json({
        error: 'This invitation has already been accepted',
      });
    }

    if (invitation.revokedAt) {
      return res.status(409).json({
        error: 'This invitation has already been revoked',
      });
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const update = await tx.familyInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      if (update.count !== 1) {
        throw new Error('INVITATION_ALREADY_CHANGED');
      }

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'FAMILY_INVITATION_REVOKED',
          entityType: 'FAMILY_INVITATION',
          entityId: invitation.id,
        },
      });

      return true;
    });

    return res.json({
      message: 'Family invitation revoked successfully',
      revoked: result,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'INVITATION_ALREADY_CHANGED'
    ) {
      return res.status(409).json({
        error: 'Invitation changed concurrently; reload and retry',
      });
    }

    console.error('Revoke family invitation error:', error);

    return res.status(500).json({
      error: 'Unable to revoke family invitation',
    });
  }
};

// =====================================================
// ACCEPT FAMILY INVITATION — PUBLIC
// Creates a FAMILY_MEMBER account and links the profile
// =====================================================

export const acceptFamilyInvitation = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(req.body).some(
        (key) => !['token', 'password'].includes(key)
      )
    ) {
      return res.status(400).json({
        error: 'Unsupported request fields',
      });
    }

    const { token, password } = req.body;

    if (
      typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return res.status(400).json({
        error: 'A valid invitation token is required',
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

    const tokenHash = hashToken(token);

    const invitationSnapshot =
      await prisma.familyInvitation.findUnique({
        where: { tokenHash },
        include: {
          familyMember: {
            select: {
              id: true,
              userId: true,
            },
          },
        },
      });

    if (!invitationSnapshot) {
      return res.status(404).json({
        error: 'Invalid invitation token',
      });
    }

    if (invitationSnapshot.revokedAt) {
      return res.status(410).json({
        error: 'This invitation has been revoked',
      });
    }

    if (invitationSnapshot.acceptedAt) {
      return res.status(409).json({
        error: 'This invitation has already been accepted',
      });
    }

    if (invitationSnapshot.expiresAt.getTime() <= Date.now()) {
      return res.status(410).json({
        error: 'This invitation has expired',
      });
    }

    if (invitationSnapshot.familyMember.userId) {
      return res.status(409).json({
        error: 'This family profile is already linked to an account',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();

    const user = await prisma.$transaction(async (tx) => {
      // Recheck the invitation inside the transaction.
      const invitation = await tx.familyInvitation.findUnique({
        where: { id: invitationSnapshot.id },
        include: {
          familyMember: {
            select: {
              id: true,
              userId: true,
            },
          },
        },
      });

      if (!invitation || !isInvitationUsable(invitation)) {
        throw new Error('INVITATION_NO_LONGER_VALID');
      }

      const existingUser = await tx.user.findUnique({
        where: { email: invitation.email },
        select: { id: true },
      });

      if (existingUser) {
        throw new Error('EMAIL_ALREADY_REGISTERED');
      }

      // Create the family account.
      const createdUser = await tx.user.create({
        data: {
          email: invitation.email,
          passwordHash,
          role: Role.FAMILY_MEMBER,
        },
        select: {
          id: true,
          email: true,
          role: true,
        },
      });

      // Link the account to the existing family profile.
      const linked = await tx.familyMember.updateMany({
        where: {
          id: invitation.familyMemberId,
          userId: null,
        },
        data: {
          userId: createdUser.id,
        },
      });

      if (linked.count !== 1) {
        throw new Error('INVITATION_NO_LONGER_VALID');
      }

      // Mark invitation as accepted, only once.
      const accepted = await tx.familyInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          acceptedAt: now,
        },
      });

      if (accepted.count !== 1) {
        throw new Error('INVITATION_NO_LONGER_VALID');
      }

      await tx.auditLog.create({
        data: {
          actorId: createdUser.id,
          action: 'FAMILY_INVITATION_ACCEPTED',
          entityType: 'FAMILY_INVITATION',
          entityId: invitation.id,
          metadata: {
            familyMemberId: invitation.familyMemberId,
          },
        },
      });

      return createdUser;
    });

    return res.status(201).json({
      message: 'Invitation accepted. You can now log in to Stemora.',
      user,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'INVITATION_NO_LONGER_VALID') {
        return res.status(409).json({
          error: 'Invitation is no longer valid or has already been used',
        });
      }

      if (error.message === 'EMAIL_ALREADY_REGISTERED') {
        return res.status(409).json({
          error: 'An account with this email already exists',
        });
      }
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      return res.status(409).json({
        error: 'An account with this email already exists',
      });
    }

    console.error('Accept family invitation error:', error);

    return res.status(500).json({
      error: 'Unable to accept family invitation',
    });
  }
};


