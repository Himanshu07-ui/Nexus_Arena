import express from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { isValidUuid } from '../utils/security.js';

const router = express.Router();

router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const [rowsRes, unreadRes] = await Promise.all([
      query(
        `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 60`,
        [req.user.id]
      ),
      query(
        `SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [req.user.id]
      ),
    ]);
    res.json({
      notifications: rowsRes.rows,
      unreadCount: unreadRes.rows[0]?.count || 0,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/notifications/read-all', requireAuth, async (req, res, next) => {
  try {
    await query(`UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`, [
      req.user.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/reports', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      targetType: z.enum(['user', 'team', 'tournament', 'recruitment_post', 'college']),
      targetId: z.string().uuid(),
      reason: z.string().trim().min(4).max(160),
      details: z.string().trim().max(800).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const ins = await query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        req.user.id,
        parsed.data.targetType,
        parsed.data.targetId,
        parsed.data.reason,
        parsed.data.details,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'report.submitted',
      entityType: parsed.data.targetType,
      entityId: parsed.data.targetId,
      metadata: { reason: parsed.data.reason },
      ipAddress: req.ip || '',
    });
    res.status(201).json({ report: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
