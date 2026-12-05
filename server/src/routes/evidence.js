import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { query } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { getEvidenceStorageDir } from '../middleware/upload.js';
import { isValidUuid } from '../utils/security.js';

const router = express.Router();

function sendPrivateFile(res, row) {
  const fullPath = path.join(getEvidenceStorageDir(), row.storage_key);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Evidence file not found on storage.' });
  }
  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${row.original_filename.replace(/"/g, '')}"`
  );
  fs.createReadStream(fullPath).pipe(res);
}

// Access-controlled delivery of verification evidence (owner or reviewer/admin ONLY)
router.get('/verification/:evidenceId', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.evidenceId)) {
      return res.status(400).json({ error: 'Invalid evidence ID.' });
    }
    const evRes = await query(
      `SELECT ve.*, p.user_id AS owner_user_id
       FROM verification_evidence ve
       JOIN verification_submissions vs ON vs.id = ve.submission_id
       JOIN player_profiles p ON p.id = vs.player_id
       WHERE ve.id = $1`,
      [req.params.evidenceId]
    );
    if (evRes.rows.length === 0) {
      return res.status(404).json({ error: 'Evidence not found.' });
    }
    const row = evRes.rows[0];
    const isOwner = row.owner_user_id === req.user.id;
    const isPrivileged =
      req.user.roles.includes('reviewer') || req.user.roles.includes('admin');
    if (!isOwner && !isPrivileged) {
      return res.status(403).json({
        error: 'Private verification evidence is restricted to the player and authorised reviewers.',
      });
    }
    sendPrivateFile(res, row);
  } catch (err) {
    next(err);
  }
});

// Access-controlled delivery of match evidence (match participants, organiser, reviewer, admin)
router.get('/match/:evidenceId', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.evidenceId)) {
      return res.status(400).json({ error: 'Invalid evidence ID.' });
    }
    const evRes = await query(
      `SELECT me.*, m.tournament_id, t.organiser_id
       FROM match_evidence me
       JOIN matches m ON m.id = me.match_id
       JOIN tournaments t ON t.id = m.tournament_id
       WHERE me.id = $1`,
      [req.params.evidenceId]
    );
    if (evRes.rows.length === 0) {
      return res.status(404).json({ error: 'Match evidence not found.' });
    }
    const row = evRes.rows[0];
    const isPrivileged =
      row.uploaded_by === req.user.id ||
      row.organiser_id === req.user.id ||
      req.user.roles.includes('reviewer') ||
      req.user.roles.includes('admin');

    let isParticipant = false;
    if (!isPrivileged) {
      const partRes = await query(
        `SELECT 1 FROM matches m
         JOIN tournament_entries te ON te.id IN (m.entry_a_id, m.entry_b_id)
         LEFT JOIN team_members tm ON tm.team_id = te.team_id AND tm.status = 'active'
         WHERE m.id = $1 AND (te.user_id = $2 OR tm.user_id = $2)
         LIMIT 1`,
        [row.match_id, req.user.id]
      );
      isParticipant = partRes.rows.length > 0;
    }

    if (!isPrivileged && !isParticipant) {
      return res.status(403).json({ error: 'Access denied to private match evidence.' });
    }
    sendPrivateFile(res, row);
  } catch (err) {
    next(err);
  }
});

export default router;
