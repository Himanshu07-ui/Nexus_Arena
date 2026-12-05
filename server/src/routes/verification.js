import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { evidenceUpload, persistPrivateEvidenceFile } from '../middleware/upload.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid } from '../utils/security.js';

const router = express.Router();

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification uploads. Please wait before trying again.' },
});

// Player submits evidence for manual verification of a specific game profile
router.post(
  '/submit',
  requireAuth,
  uploadLimiter,
  evidenceUpload.fields([
    { name: 'profileScreenshot', maxCount: 1 },
    { name: 'matchHistory', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const schema = z.object({
        gameSlug: z.string().trim().min(1),
        inGameUsername: z.string().trim().min(2, 'Exact in-game username is required.').max(64),
        publicPlayerId: z.string().trim().max(64).optional().default(''),
        notes: z.string().trim().max(500).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message });
      }

      const profileFiles = req.files?.profileScreenshot || [];
      const historyFiles = req.files?.matchHistory || [];
      if (profileFiles.length === 0) {
        return res.status(400).json({
          error: 'An in-game profile screenshot (JPG, PNG, or WEBP) is required.',
        });
      }
      if (historyFiles.length === 0) {
        return res.status(400).json({
          error: 'Match history or result evidence screenshot is required.',
        });
      }

      const gameRes = await query(`SELECT * FROM games WHERE slug = $1 AND is_active = TRUE`, [
        parsed.data.gameSlug,
      ]);
      if (gameRes.rows.length === 0) {
        return res.status(404).json({ error: 'Selected game was not found.' });
      }
      const game = gameRes.rows[0];
      if (game.requires_uid && !parsed.data.publicPlayerId) {
        return res.status(400).json({
          error: `${game.identifier_label} is required for ${game.short_name} verification.`,
        });
      }

      const playerRes = await query(`SELECT id, gamer_id FROM player_profiles WHERE user_id = $1`, [
        req.user.id,
      ]);
      if (playerRes.rows.length === 0) {
        return res.status(404).json({ error: 'Player profile not found.' });
      }
      const player = playerRes.rows[0];

      // Persist validated private evidence files before DB commit
      const savedProfileFile = persistPrivateEvidenceFile(profileFiles[0]);
      const savedHistoryFile = persistPrivateEvidenceFile(historyFiles[0]);

      const submission = await withTransaction(async (tx) => {
        // Upsert game profile for this single game only
        const existingGp = await tx.query(
          `SELECT id FROM game_profiles WHERE player_id = $1 AND game_id = $2`,
          [player.id, game.id]
        );
        let gameProfileId;
        if (existingGp.rows.length === 0) {
          const ins = await tx.query(
            `INSERT INTO game_profiles (
               player_id, game_id, in_game_username, public_player_id, verification_status
             ) VALUES ($1, $2, $3, $4, 'pending_review')
             RETURNING id`,
            [player.id, game.id, parsed.data.inGameUsername, parsed.data.publicPlayerId]
          );
          gameProfileId = ins.rows[0].id;
        } else {
          gameProfileId = existingGp.rows[0].id;
          await tx.query(
            `UPDATE game_profiles
             SET in_game_username = $1,
                 public_player_id = $2,
                 verification_status = 'pending_review',
                 verified_at = NULL,
                 updated_at = NOW()
             WHERE id = $3`,
            [parsed.data.inGameUsername, parsed.data.publicPlayerId, gameProfileId]
          );
        }

        const subIns = await tx.query(
          `INSERT INTO verification_submissions (
             game_profile_id, player_id, game_id, submitted_username, submitted_player_id, notes, status
           ) VALUES ($1, $2, $3, $4, $5, $6, 'pending_review')
           RETURNING *`,
          [
            gameProfileId,
            player.id,
            game.id,
            parsed.data.inGameUsername,
            parsed.data.publicPlayerId,
            parsed.data.notes,
          ]
        );
        const subRow = subIns.rows[0];

        await tx.query(
          `INSERT INTO verification_evidence (
             submission_id, evidence_type, storage_key, original_filename, mime_type, file_size
           ) VALUES
             ($1, 'profile_screenshot', $2, $3, $4, $5),
             ($1, 'match_history', $6, $7, $8, $9)`,
          [
            subRow.id,
            savedProfileFile.storageKey,
            savedProfileFile.originalFilename,
            savedProfileFile.mimeType,
            savedProfileFile.fileSize,
            savedHistoryFile.storageKey,
            savedHistoryFile.originalFilename,
            savedHistoryFile.mimeType,
            savedHistoryFile.fileSize,
          ]
        );

        await notifyUser({
          userId: req.user.id,
          type: 'verification_submitted',
          title: `${game.short_name} Verification Submitted`,
          body: `Your evidence for ${parsed.data.inGameUsername} is queued for manual review.`,
          link: '/dashboard',
          tx,
        });

        await recordAudit({
          actorId: req.user.id,
          action: 'verification.submitted',
          entityType: 'verification_submission',
          entityId: subRow.id,
          metadata: { gameSlug: game.slug, gamerId: player.gamer_id },
          ipAddress: req.ip || '',
          tx,
        });

        return subRow;
      });

      res.status(201).json({
        submission,
        disclaimer:
          'Verification indicates that submitted evidence has been reviewed according to Nexus Arena rules.',
      });
    } catch (err) {
      next(err);
    }
  }
);

// Reviewer dashboard queue & past decisions
router.get('/queue', requireAuth, requireRole('reviewer', 'admin'), async (req, res, next) => {
  try {
    const statusFilter = req.query.status ? String(req.query.status) : '';
    const params = [];
    let whereClause = '';
    if (['pending_review', 'verified', 'rejected'].includes(statusFilter)) {
      params.push(statusFilter);
      whereClause = `WHERE vs.status = $1`;
    }

    const submissionsRes = await query(
      `SELECT vs.*, p.gamer_id, p.city, p.state, u.display_name AS player_name, u.id AS player_user_id,
              g.slug AS game_slug, g.short_name AS game_name, g.identifier_label,
              ru.display_name AS reviewer_name
       FROM verification_submissions vs
       JOIN player_profiles p ON p.id = vs.player_id
       JOIN users u ON u.id = p.user_id
       JOIN games g ON g.id = vs.game_id
       LEFT JOIN users ru ON ru.id = vs.reviewed_by
       ${whereClause}
       ORDER BY CASE WHEN vs.status = 'pending_review' THEN 0 ELSE 1 END, vs.submitted_at DESC
       LIMIT 100`,
      params
    );

    const ids = submissionsRes.rows.map((s) => s.id);
    let evidenceMap = {};
    let reviewsMap = {};
    if (ids.length > 0) {
      const [evRes, revRes] = await Promise.all([
        query(
          `SELECT id, submission_id, evidence_type, original_filename, mime_type, file_size, created_at
           FROM verification_evidence
           WHERE submission_id = ANY($1::uuid[])`,
          [ids]
        ),
        query(
          `SELECT vr.*, u.display_name AS reviewer_name
           FROM verification_reviews vr
           JOIN users u ON u.id = vr.reviewer_id
           WHERE vr.submission_id = ANY($1::uuid[])
           ORDER BY vr.reviewed_at DESC`,
          [ids]
        ),
      ]);
      for (const e of evRes.rows) {
        if (!evidenceMap[e.submission_id]) evidenceMap[e.submission_id] = [];
        evidenceMap[e.submission_id].push(e);
      }
      for (const r of revRes.rows) {
        if (!reviewsMap[r.submission_id]) reviewsMap[r.submission_id] = [];
        reviewsMap[r.submission_id].push(r);
      }
    }

    const submissions = submissionsRes.rows.map((s) => ({
      ...s,
      evidence: evidenceMap[s.id] || [],
      reviews: reviewsMap[s.id] || [],
    }));

    res.json({ submissions });
  } catch (err) {
    next(err);
  }
});

// Reviewer approves or rejects a specific game verification submission
router.post(
  '/submissions/:id/review',
  requireAuth,
  requireRole('reviewer', 'admin'),
  async (req, res, next) => {
    try {
      if (!isValidUuid(req.params.id)) {
        return res.status(400).json({ error: 'Invalid submission ID.' });
      }
      const schema = z.object({
        decision: z.enum(['verified', 'rejected']),
        explanation: z.string().trim().max(600).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message });
      }
      if (parsed.data.decision === 'rejected' && parsed.data.explanation.length < 5) {
        return res.status(400).json({
          error: 'A clear rejection explanation is mandatory when rejecting a submission.',
        });
      }

      const subRes = await query(
        `SELECT vs.*, p.user_id AS player_user_id, p.gamer_id, g.short_name AS game_name
         FROM verification_submissions vs
         JOIN player_profiles p ON p.id = vs.player_id
         JOIN games g ON g.id = vs.game_id
         WHERE vs.id = $1`,
        [req.params.id]
      );
      if (subRes.rows.length === 0) {
        return res.status(404).json({ error: 'Verification submission not found.' });
      }
      const sub = subRes.rows[0];

      await withTransaction(async (tx) => {
        await tx.query(
          `UPDATE verification_submissions
           SET status = $1, reviewed_at = NOW(), reviewed_by = $2
           WHERE id = $3`,
          [parsed.data.decision, req.user.id, sub.id]
        );

        // Update ONLY the specific game profile (never other games)
        await tx.query(
          `UPDATE game_profiles
           SET verification_status = $1,
               verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE NULL END,
               updated_at = NOW()
           WHERE id = $2`,
          [parsed.data.decision, sub.game_profile_id]
        );

        await tx.query(
          `INSERT INTO verification_reviews (submission_id, reviewer_id, decision, explanation)
           VALUES ($1, $2, $3, $4)`,
          [sub.id, req.user.id, parsed.data.decision, parsed.data.explanation]
        );

        await notifyUser({
          userId: sub.player_user_id,
          type:
            parsed.data.decision === 'verified'
              ? 'verification_approved'
              : 'verification_rejected',
          title:
            parsed.data.decision === 'verified'
              ? `${sub.game_name} Profile Verified`
              : `${sub.game_name} Verification Rejected`,
          body:
            parsed.data.decision === 'verified'
              ? `Your ${sub.game_name} evidence (${sub.submitted_username}) passed manual review.`
              : `Resubmission required for ${sub.game_name}: ${parsed.data.explanation}`,
          link: '/dashboard',
          tx,
        });

        await recordAudit({
          actorId: req.user.id,
          action: `verification.${parsed.data.decision}`,
          entityType: 'verification_submission',
          entityId: sub.id,
          metadata: {
            gamerId: sub.gamer_id,
            gameName: sub.game_name,
            explanation: parsed.data.explanation,
          },
          ipAddress: req.ip || '',
          tx,
        });
      });

      res.json({
        message: `Submission marked as ${parsed.data.decision}.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
