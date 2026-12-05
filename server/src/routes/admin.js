import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid, slugify } from '../utils/security.js';

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', async (_req, res, next) => {
  try {
    const [
      usersRes,
      collegesRes,
      gamesRes,
      reportsRes,
      tournamentsRes,
      auditRes,
      verifPendingRes,
    ] = await Promise.all([
      query(
        `SELECT u.id, u.email, u.display_name, u.status, u.email_verified, u.created_at,
                p.gamer_id,
                ARRAY(SELECT ur.role FROM user_roles ur WHERE ur.user_id = u.id) AS roles
         FROM users u
         LEFT JOIN player_profiles p ON p.user_id = u.id
         WHERE u.status != 'deleted'
         ORDER BY u.created_at DESC
         LIMIT 100`
      ),
      query(
        `SELECT c.*, u.display_name AS submitted_by_name
         FROM colleges c
         LEFT JOIN users u ON u.id = c.created_by
         ORDER BY CASE WHEN c.verification_status = 'pending' THEN 0 ELSE 1 END, c.created_at DESC`
      ),
      query(`SELECT * FROM games ORDER BY sort_order ASC, name ASC`),
      query(
        `SELECT r.*, u.display_name AS reporter_name
         FROM reports r
         JOIN users u ON u.id = r.reporter_id
         ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 60`
      ),
      query(
        `SELECT t.*, g.short_name AS game_name, u.display_name AS organiser_name
         FROM tournaments t
         JOIN games g ON g.id = t.game_id
         JOIN users u ON u.id = t.organiser_id
         ORDER BY t.created_at DESC
         LIMIT 50`
      ),
      query(
        `SELECT al.*, u.display_name AS actor_name
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
         ORDER BY al.created_at DESC
         LIMIT 80`
      ),
      query(
        `SELECT COUNT(*)::int AS cnt FROM verification_submissions WHERE status = 'pending_review'`
      ),
    ]);

    res.json({
      counts: {
        users: usersRes.rows.length,
        colleges: collegesRes.rows.length,
        pendingColleges: collegesRes.rows.filter((c) => c.verification_status === 'pending').length,
        pendingVerifications: verifPendingRes.rows[0]?.cnt || 0,
        openReports: reportsRes.rows.filter((r) => r.status === 'open').length,
      },
      users: usersRes.rows,
      colleges: collegesRes.rows,
      games: gamesRes.rows,
      reports: reportsRes.rows,
      tournaments: tournamentsRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Suspend or reactivate account
router.patch('/users/:id/status', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) return res.status(400).json({ error: 'Invalid user ID.' });
    const status = String(req.body?.status || '');
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Status must be active or suspended.' });
    }
    if (req.params.id === req.user.id && status === 'suspended') {
      return res.status(400).json({ error: 'Administrators cannot suspend their own account.' });
    }

    await withTransaction(async (tx) => {
      await tx.query(`UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2`, [
        status,
        req.params.id,
      ]);
      if (status === 'suspended') {
        await tx.query(
          `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [req.params.id]
        );
      }
      await recordAudit({
        actorId: req.user.id,
        action: `admin.user_${status}`,
        entityType: 'user',
        entityId: req.params.id,
        ipAddress: req.ip || '',
        tx,
      });
    });

    res.json({ message: `User status updated to ${status}.` });
  } catch (err) {
    next(err);
  }
});

// Assign or revoke privileged/platform roles
router.post('/users/:id/roles', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) return res.status(400).json({ error: 'Invalid user ID.' });
    const schema = z.object({
      role: z.enum(['player', 'team_captain', 'college_rep', 'organiser', 'reviewer', 'admin']),
      action: z.enum(['grant', 'revoke']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    if (parsed.data.action === 'grant') {
      await query(
        `INSERT INTO user_roles (user_id, role, granted_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [req.params.id, parsed.data.role, req.user.id]
      );
      await notifyUser({
        userId: req.params.id,
        type: 'role_granted',
        title: `Platform Role Assigned: ${parsed.data.role}`,
        body: `An administrator granted you the ${parsed.data.role} role.`,
        link: '/dashboard',
      });
    } else {
      if (req.params.id === req.user.id && parsed.data.role === 'admin') {
        return res.status(400).json({ error: 'You cannot revoke your own admin role.' });
      }
      await query(`DELETE FROM user_roles WHERE user_id = $1 AND role = $2`, [
        req.params.id,
        parsed.data.role,
      ]);
    }

    await recordAudit({
      actorId: req.user.id,
      action: `admin.role_${parsed.data.action}`,
      entityType: 'user',
      entityId: req.params.id,
      metadata: { role: parsed.data.role },
      ipAddress: req.ip || '',
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Verify or reject college status
router.patch('/colleges/:id/verify', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) return res.status(400).json({ error: 'Invalid college ID.' });
    const decision = String(req.body?.decision || '');
    if (!['verified', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be verified or rejected.' });
    }
    const colRes = await query(
      `UPDATE colleges
       SET verification_status = $1,
           verified_by = $2,
           verified_at = NOW(),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [decision, req.user.id, req.params.id]
    );
    if (colRes.rows.length === 0) return res.status(404).json({ error: 'College not found.' });
    const col = colRes.rows[0];

    if (col.created_by) {
      await notifyUser({
        userId: col.created_by,
        type: 'college_verification',
        title: `College Verification ${decision === 'verified' ? 'Approved' : 'Declined'}`,
        body: `${col.name} institutional status is now ${decision}.`,
        link: `/colleges/${col.slug}`,
      });
    }

    await recordAudit({
      actorId: req.user.id,
      action: `admin.college_${decision}`,
      entityType: 'college',
      entityId: col.id,
      metadata: { name: col.name },
      ipAddress: req.ip || '',
    });

    res.json({ college: col });
  } catch (err) {
    next(err);
  }
});

// Database-driven game configuration: add new game
router.post('/games', async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      shortName: z.string().trim().min(2).max(24),
      publisher: z.string().trim().min(2).max(80),
      platform: z.string().trim().min(2).max(60).default('Mobile'),
      description: z.string().trim().min(10).max(800),
      supportedFormats: z.array(z.string()).min(1),
      defaultSquadSize: z.coerce.number().int().min(1).max(12),
      minSquadSize: z.coerce.number().int().min(1).max(12),
      maxSquadSize: z.coerce.number().int().min(1).max(15),
      identifierLabel: z.string().trim().min(2).max(60),
      requiresUid: z.boolean().default(true),
      rulesSummary: z.string().trim().max(1200).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const slug = slugify(d.shortName || d.name);

    const ins = await query(
      `INSERT INTO games (
         slug, name, short_name, publisher, platform, description, supported_formats,
         default_squad_size, min_squad_size, max_squad_size, identifier_label, requires_uid, rules_summary, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,99)
       RETURNING *`,
      [
        slug,
        d.name,
        d.shortName,
        d.publisher,
        d.platform,
        d.description,
        JSON.stringify(d.supportedFormats),
        d.defaultSquadSize,
        d.minSquadSize,
        d.maxSquadSize,
        d.identifierLabel,
        d.requiresUid,
        d.rulesSummary,
      ]
    );

    await recordAudit({
      actorId: req.user.id,
      action: 'admin.game_created',
      entityType: 'game',
      entityId: ins.rows[0].id,
      metadata: { slug, name: d.name },
      ipAddress: req.ip || '',
    });

    res.status(201).json({ game: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Resolve moderation report
router.patch('/reports/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) return res.status(400).json({ error: 'Invalid report ID.' });
    const schema = z.object({
      status: z.enum(['reviewing', 'resolved', 'dismissed']),
      resolutionNote: z.string().trim().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const upd = await query(
      `UPDATE reports
       SET status = $1, resolution_note = $2, reviewed_by = $3,
           resolved_at = CASE WHEN $1 IN ('resolved', 'dismissed') THEN NOW() ELSE NULL END
       WHERE id = $4
       RETURNING *`,
      [parsed.data.status, parsed.data.resolutionNote, req.user.id, req.params.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Report not found.' });
    res.json({ report: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Moderate tournament status
router.patch('/tournaments/:id/moderate', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) return res.status(400).json({ error: 'Invalid tournament ID.' });
    const status = String(req.body?.status || '');
    if (!['open', 'registration_closed', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid tournament status.' });
    }
    const upd = await query(
      `UPDATE tournaments SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });

    await recordAudit({
      actorId: req.user.id,
      action: 'admin.tournament_moderated',
      entityType: 'tournament',
      entityId: req.params.id,
      metadata: { status },
      ipAddress: req.ip || '',
    });

    res.json({ tournament: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Read-only Database Explorer for Admin (strict allowlist + sensitive hash redaction)
const ALLOWED_INSPECT_TABLES = [
  'users',
  'user_roles',
  'sessions',
  'player_profiles',
  'games',
  'game_profiles',
  'verification_submissions',
  'verification_evidence',
  'verification_reviews',
  'colleges',
  'college_memberships',
  'teams',
  'team_members',
  'recruitment_posts',
  'applications',
  'recruitment_offers',
  'league_seasons',
  'league_events',
  'league_standings',
  'tournaments',
  'tournament_entries',
  'matches',
  'match_results',
  'match_evidence',
  'disputes',
  'player_achievements',
  'notifications',
  'reports',
  'audit_logs',
  'schema_migrations',
];

const REDACTED_FIELDS = new Set([
  'password_hash',
  'token_hash',
  'email_verification_token_hash',
  'password_reset_token_hash',
]);

router.get('/db-tables', async (_req, res, next) => {
  try {
    const { getDbMode } = await import('../db/index.js');
    const counts = [];
    for (const table of ALLOWED_INSPECT_TABLES) {
      const cRes = await query(`SELECT COUNT(*)::int AS count FROM ${table}`);
      counts.push({ table, count: cRes.rows[0].count });
    }
    res.json({ engine: getDbMode(), tables: counts });
  } catch (err) {
    next(err);
  }
});

router.get('/db-tables/:table', async (req, res, next) => {
  try {
    const table = String(req.params.table || '');
    if (!ALLOWED_INSPECT_TABLES.includes(table)) {
      return res.status(400).json({ error: 'Unknown or restricted table name.' });
    }
    const [colsRes, rowsRes] = await Promise.all([
      query(
        `SELECT column_name, data_type, is_nullable
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position ASC`,
        [table]
      ),
      query(`SELECT * FROM ${table} LIMIT 25`),
    ]);

    const safeRows = rowsRes.rows.map((r) => {
      const copy = { ...r };
      for (const k of Object.keys(copy)) {
        if (REDACTED_FIELDS.has(k) && copy[k]) {
          copy[k] = '[REDACTED]';
        }
      }
      return copy;
    });

    res.json({
      table,
      columns: colsRes.rows,
      rows: safeRows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
