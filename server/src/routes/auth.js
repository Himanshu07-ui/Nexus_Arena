import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth, signSessionJwt } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import {
  generateRandomToken,
  hashPassword,
  nextUniversalGamerId,
  sha256,
  verifyPassword,
} from '../utils/security.js';

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
});

const PUBLIC_SELF_ROLES = ['player', 'team_captain', 'college_rep', 'organiser'];
const SESSION_HOURS = Number(process.env.SESSION_EXPIRY_HOURS || 168);

const registerSchema = z.object({
  email: z.string().trim().email('Valid email address is required.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters.').max(80),
  phone: z.string().trim().max(24).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  roles: z.array(z.string()).optional().default(['player']),
});

async function issueSession(tx, userId, req) {
  const jti = crypto.randomUUID();
  const expiresInSeconds = SESSION_HOURS * 3600;
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
  const token = signSessionJwt({ sub: userId, jti }, expiresInSeconds);
  const tokenHash = sha256(token);

  await tx.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      userId,
      tokenHash,
      expiresAt.toISOString(),
      String(req.headers['user-agent'] || '').slice(0, 240),
      req.ip || '',
    ]
  );

  return { token, expiresAt };
}

function setSessionCookie(res, token, expiresAt) {
  res.cookie('nexus_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: expiresAt,
    path: '/',
  });
}

async function loadFullUser(userId) {
  const userRes = await query(
    `SELECT u.id, u.email, u.display_name, u.phone, u.email_verified, u.status, u.created_at,
            p.id AS player_profile_id, p.gamer_id, p.avatar_url, p.city, p.state, p.bio,
            p.primary_role, p.recruitment_status, p.recruitment_visible, p.wins, p.losses
     FROM users u
     LEFT JOIN player_profiles p ON p.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );
  if (userRes.rows.length === 0) return null;
  const u = userRes.rows[0];
  const rolesRes = await query(`SELECT role FROM user_roles WHERE user_id = $1`, [userId]);
  const unreadRes = await query(
    `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    phone: u.phone || '',
    emailVerified: u.email_verified,
    status: u.status,
    createdAt: u.created_at,
    roles: rolesRes.rows.map((r) => r.role),
    unreadNotifications: unreadRes.rows[0]?.count || 0,
    playerProfile: u.player_profile_id
      ? {
          id: u.player_profile_id,
          gamerId: u.gamer_id,
          avatarUrl: u.avatar_url,
          city: u.city,
          state: u.state,
          bio: u.bio,
          primaryRole: u.primary_role,
          recruitmentStatus: u.recruitment_status,
          recruitmentVisible: u.recruitment_visible,
          wins: u.wins,
          losses: u.losses,
        }
      : null,
  };
}

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { email, password, displayName, phone, city, state, roles } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    // Never allow privileged roles via public registration
    const invalidPrivileged = roles.filter((r) => !PUBLIC_SELF_ROLES.includes(r));
    if (invalidPrivileged.length > 0) {
      return res.status(403).json({
        error: 'Privileged roles (admin, reviewer) cannot be requested through public registration.',
      });
    }
    const assignedRoles = Array.from(new Set(['player', ...roles]));

    const existing = await query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(password);
    const verifyToken = generateRandomToken(24);
    const verifyTokenHash = sha256(verifyToken);
    const verifyExpires = new Date(Date.now() + 24 * 3600 * 1000);

    const created = await withTransaction(async (tx) => {
      const userInsert = await tx.query(
        `INSERT INTO users (
           email, password_hash, display_name, phone,
           email_verification_token_hash, email_verification_expires
         ) VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          normalizedEmail,
          passwordHash,
          displayName,
          phone,
          verifyTokenHash,
          verifyExpires.toISOString(),
        ]
      );
      const userId = userInsert.rows[0].id;

      for (const role of assignedRoles) {
        await tx.query(
          `INSERT INTO user_roles (user_id, role) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [userId, role]
        );
      }

      const gamerId = await nextUniversalGamerId(tx);
      await tx.query(
        `INSERT INTO player_profiles (user_id, gamer_id, city, state)
         VALUES ($1, $2, $3, $4)`,
        [userId, gamerId, city, state]
      );

      const session = await issueSession(tx, userId, req);

      await notifyUser({
        userId,
        type: 'welcome',
        title: `Universal Gamer ID Assigned: ${gamerId}`,
        body: 'Your Nexus Arena passport is live. Connect your game profiles and submit evidence to earn verification.',
        link: '/dashboard',
        tx,
      });

      await recordAudit({
        actorId: userId,
        action: 'user.registered',
        entityType: 'user',
        entityId: userId,
        metadata: { gamerId, roles: assignedRoles },
        ipAddress: req.ip || '',
        tx,
      });

      return { userId, gamerId, session };
    });

    setSessionCookie(res, created.session.token, created.session.expiresAt);
    const user = await loadFullUser(created.userId);
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const responsePayload = {
      token: created.session.token,
      user,
    };
    if (!process.env.SMTP_HOST) {
      responsePayload.devPreviewVerificationToken = verifyToken;
      responsePayload.devPreviewVerificationUrl = `${clientUrl}/verify-email?token=${verifyToken}`;
    }

    res.status(201).json(responsePayload);
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().trim().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const normalizedEmail = parsed.data.email.toLowerCase();

    const userRes = await query(
      `SELECT id, password_hash, status FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const row = userRes.rows[0];
    if (row.status === 'suspended') {
      return res.status(403).json({
        error: 'This account has been suspended by Nexus Arena moderation.',
      });
    }
    if (row.status === 'deleted') {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await verifyPassword(parsed.data.password, row.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const session = await withTransaction(async (tx) => {
      const s = await issueSession(tx, row.id, req);
      await recordAudit({
        actorId: row.id,
        action: 'user.login',
        entityType: 'user',
        entityId: row.id,
        ipAddress: req.ip || '',
        tx,
      });
      return s;
    });

    setSessionCookie(res, session.token, session.expiresAt);
    const user = await loadFullUser(row.id);
    res.json({ token: session.token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await query(`UPDATE sessions SET revoked_at = NOW() WHERE id = $1`, [req.user.sessionId]);
    res.clearCookie('nexus_session', { path: '/' });
    res.json({ message: 'Signed out cleanly.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await loadFullUser(req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-email', authLimiter, async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) {
      return res.status(400).json({ error: 'Verification token is required.' });
    }
    const tokenHash = sha256(token);
    const userRes = await query(
      `SELECT id FROM users
       WHERE email_verification_token_hash = $1
         AND email_verification_expires > NOW()
         AND status = 'active'`,
      [tokenHash]
    );
    if (userRes.rows.length === 0) {
      return res.status(400).json({ error: 'Verification link is invalid or has expired.' });
    }
    const userId = userRes.rows[0].id;
    await query(
      `UPDATE users
       SET email_verified = TRUE,
           email_verification_token_hash = NULL,
           email_verification_expires = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [userId]
    );
    await recordAudit({
      actorId: userId,
      action: 'user.email_verified',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip || '',
    });
    res.json({ message: 'Email address verified successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }
    const userRes = await query(
      `SELECT id FROM users WHERE email = $1 AND status = 'active'`,
      [email]
    );
    const payload = {
      message: 'If an active account exists for that email, a reset link has been generated.',
    };
    if (userRes.rows.length > 0) {
      const resetToken = generateRandomToken(24);
      const resetHash = sha256(resetToken);
      const expires = new Date(Date.now() + 2 * 3600 * 1000);
      await query(
        `UPDATE users
         SET password_reset_token_hash = $1,
             password_reset_expires = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [resetHash, expires.toISOString(), userRes.rows[0].id]
      );
      if (!process.env.SMTP_HOST) {
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
        payload.devPreviewResetToken = resetToken;
        payload.devPreviewResetUrl = `${clientUrl}/reset-password?token=${resetToken}`;
      }
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      token: z.string().min(10),
      password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const tokenHash = sha256(parsed.data.token);
    const userRes = await query(
      `SELECT id FROM users
       WHERE password_reset_token_hash = $1
         AND password_reset_expires > NOW()
         AND status = 'active'`,
      [tokenHash]
    );
    if (userRes.rows.length === 0) {
      return res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    }
    const userId = userRes.rows[0].id;
    const passwordHash = await hashPassword(parsed.data.password);

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE users
         SET password_hash = $1,
             password_reset_token_hash = NULL,
             password_reset_expires = NULL,
             updated_at = NOW()
         WHERE id = $2`,
        [passwordHash, userId]
      );
      await tx.query(
        `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId]
      );
      await recordAudit({
        actorId: userId,
        action: 'user.password_reset',
        entityType: 'user',
        entityId: userId,
        ipAddress: req.ip || '',
        tx,
      });
    });

    res.json({ message: 'Password updated. Please sign in with your new password.' });
  } catch (err) {
    next(err);
  }
});

router.post('/roles', requireAuth, async (req, res, next) => {
  try {
    const role = String(req.body?.role || '').trim();
    if (!PUBLIC_SELF_ROLES.includes(role)) {
      return res.status(403).json({
        error: 'Only player, team_captain, college_rep, or organiser roles can be enabled by self-service.',
      });
    }
    await query(
      `INSERT INTO user_roles (user_id, role, granted_by)
       VALUES ($1, $2, $1) ON CONFLICT DO NOTHING`,
      [req.user.id, role]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'user.role_enabled',
      entityType: 'user',
      entityId: req.user.id,
      metadata: { role },
      ipAddress: req.ip || '',
    });
    const user = await loadFullUser(req.user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.delete('/account', requireAuth, async (req, res, next) => {
  try {
    const password = String(req.body?.password || '');
    if (!password) {
      return res.status(400).json({ error: 'Current password is required to delete your account.' });
    }
    const userRes = await query(`SELECT password_hash FROM users WHERE id = $1`, [req.user.id]);
    const ok = await verifyPassword(password, userRes.rows[0].password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    await withTransaction(async (tx) => {
      const anonymizedEmail = `deleted-${req.user.id}@anonymized.nexusarena.local`;
      await tx.query(
        `UPDATE users
         SET email = $1,
             display_name = 'Deleted Player',
             phone = '',
             status = 'deleted',
             deleted_at = NOW(),
             updated_at = NOW()
         WHERE id = $2`,
        [anonymizedEmail, req.user.id]
      );
      await tx.query(
        `UPDATE player_profiles
         SET bio = '', city = '', state = '', avatar_url = NULL,
             recruitment_status = 'not_looking', recruitment_visible = FALSE,
             updated_at = NOW()
         WHERE user_id = $1`,
        [req.user.id]
      );
      await tx.query(
        `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [req.user.id]
      );
      await recordAudit({
        actorId: req.user.id,
        action: 'user.account_deleted',
        entityType: 'user',
        entityId: req.user.id,
        ipAddress: req.ip || '',
        tx,
      });
    });

    res.clearCookie('nexus_session', { path: '/' });
    res.json({ message: 'Account deleted and personal contact details anonymized.' });
  } catch (err) {
    next(err);
  }
});

export default router;
