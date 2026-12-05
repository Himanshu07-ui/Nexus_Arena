import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { evidenceUpload, persistPrivateEvidenceFile } from '../middleware/upload.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid, slugify } from '../utils/security.js';

const router = express.Router();

async function getEntryParticipantUserIds(entryId, runner = { query }) {
  if (!entryId) return [];
  const res = await runner.query(
    `SELECT te.user_id, tm.user_id AS member_user_id
     FROM tournament_entries te
     LEFT JOIN team_members tm ON tm.team_id = te.team_id AND tm.status = 'active'
     WHERE te.id = $1`,
    [entryId]
  );
  const ids = new Set();
  for (const r of res.rows) {
    if (r.user_id) ids.add(r.user_id);
    if (r.member_user_id) ids.add(r.member_user_id);
  }
  return Array.from(ids);
}

// Browse & filter tournaments
router.get('/', async (req, res, next) => {
  try {
    const { game, format, mode, status, search } = req.query;
    const params = [];
    const conds = [`t.status != 'cancelled'`];

    if (game) {
      params.push(String(game));
      conds.push(`g.slug = $${params.length}`);
    }
    if (format && ['solo_1v1', 'squad'].includes(String(format))) {
      params.push(String(format));
      conds.push(`t.format = $${params.length}`);
    }
    if (mode && ['online', 'offline', 'hybrid'].includes(String(mode))) {
      params.push(String(mode));
      conds.push(`t.participation_mode = $${params.length}`);
    }
    if (status && ['open', 'ongoing', 'completed', 'registration_closed'].includes(String(status))) {
      params.push(String(status));
      conds.push(`t.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      conds.push(`(t.title ILIKE $${params.length} OR t.location ILIKE $${params.length})`);
    }

    const resRows = await query(
      `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name,
              u.display_name AS organiser_name, c.name AS college_name, c.slug AS college_slug,
              (SELECT COUNT(*)::int FROM tournament_entries te WHERE te.tournament_id = t.id AND te.status IN ('pending', 'approved')) AS entry_count
       FROM tournaments t
       JOIN games g ON g.id = t.game_id
       JOIN users u ON u.id = t.organiser_id
       LEFT JOIN colleges c ON c.id = t.college_id
       WHERE ${conds.join(' AND ')}
       ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'ongoing' THEN 1 ELSE 2 END, t.starts_at ASC
       LIMIT 60`,
      params
    );

    res.json({ tournaments: resRows.rows });
  } catch (err) {
    next(err);
  }
});

// Organiser's managed tournaments
router.get('/me/managed', requireAuth, async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT t.*, g.short_name AS game_name, g.slug AS game_slug,
              (SELECT COUNT(*)::int FROM tournament_entries te WHERE te.tournament_id = t.id) AS entry_count,
              (SELECT COUNT(*)::int FROM disputes d JOIN matches m ON m.id = d.match_id WHERE m.tournament_id = t.id AND d.status IN ('open','under_review')) AS open_disputes
       FROM tournaments t
       JOIN games g ON g.id = t.game_id
       WHERE t.organiser_id = $1
       ORDER BY t.created_at DESC`,
      [req.user.id]
    );
    res.json({ tournaments: rows.rows });
  } catch (err) {
    next(err);
  }
});

// Tournament detail page
router.get('/:slug', async (req, res, next) => {
  try {
    const tRes = await query(
      `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name, g.name AS game_full_name,
              u.display_name AS organiser_name, c.name AS college_name, c.slug AS college_slug,
              le.name AS league_event_name
       FROM tournaments t
       JOIN games g ON g.id = t.game_id
       JOIN users u ON u.id = t.organiser_id
       LEFT JOIN colleges c ON c.id = t.college_id
       LEFT JOIN league_events le ON le.id = t.league_event_id
       WHERE t.slug = $1`,
      [req.params.slug]
    );
    if (tRes.rows.length === 0) {
      return res.status(404).json({ error: 'Tournament not found.' });
    }
    const tournament = tRes.rows[0];

    const [entriesRes, matchesRes, disputesRes] = await Promise.all([
      query(
        `SELECT te.*, u.display_name AS player_name, p.gamer_id,
                tm.name AS team_name, tm.tag AS team_tag, tm.slug AS team_slug,
                c.name AS college_name
         FROM tournament_entries te
         LEFT JOIN users u ON u.id = te.user_id
         LEFT JOIN player_profiles p ON p.id = te.player_id
         LEFT JOIN teams tm ON tm.id = te.team_id
         LEFT JOIN colleges c ON c.id = tm.college_id
         WHERE te.tournament_id = $1
         ORDER BY COALESCE(te.final_placement, 9999) ASC, te.total_points DESC, te.registered_at ASC`,
        [tournament.id]
      ),
      query(
        `SELECT m.*
         FROM matches m
         WHERE m.tournament_id = $1
         ORDER BY m.round_number ASC, m.match_number ASC`,
        [tournament.id]
      ),
      query(
        `SELECT d.*, u.display_name AS raised_by_name, ru.display_name AS resolved_by_name
         FROM disputes d
         JOIN matches m ON m.id = d.match_id
         JOIN users u ON u.id = d.raised_by
         LEFT JOIN users ru ON ru.id = d.resolved_by
         WHERE m.tournament_id = $1
         ORDER BY d.created_at DESC`,
        [tournament.id]
      ),
    ]);

    const matchIds = matchesRes.rows.map((m) => m.id);
    let resultsByMatch = {};
    let evidenceByMatch = {};
    if (matchIds.length > 0) {
      const [mrRes, meRes] = await Promise.all([
        query(
          `SELECT mr.*, su.display_name AS submitted_by_name, cu.display_name AS confirmed_by_name,
                  fu.display_name AS finalized_by_name
           FROM match_results mr
           JOIN users su ON su.id = mr.submitted_by
           LEFT JOIN users cu ON cu.id = mr.confirmed_by
           LEFT JOIN users fu ON fu.id = mr.finalized_by
           WHERE mr.match_id = ANY($1::uuid[])
           ORDER BY mr.created_at DESC`,
          [matchIds]
        ),
        query(
          `SELECT id, match_id, result_id, original_filename, mime_type, created_at
           FROM match_evidence
           WHERE match_id = ANY($1::uuid[])`,
          [matchIds]
        ),
      ]);
      for (const r of mrRes.rows) {
        if (!resultsByMatch[r.match_id]) resultsByMatch[r.match_id] = [];
        resultsByMatch[r.match_id].push(r);
      }
      for (const e of meRes.rows) {
        if (!evidenceByMatch[e.match_id]) evidenceByMatch[e.match_id] = [];
        evidenceByMatch[e.match_id].push(e);
      }
    }

    const matches = matchesRes.rows.map((m) => ({
      ...m,
      results: resultsByMatch[m.id] || [],
      evidence: evidenceByMatch[m.id] || [],
    }));

    res.json({
      tournament,
      entries: entriesRes.rows,
      matches,
      disputes: disputesRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Create tournament
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(4).max(140),
      gameSlug: z.string().trim().min(1),
      format: z.enum(['solo_1v1', 'squad']),
      bracketType: z.enum(['knockout', 'round_robin', 'points']),
      participationMode: z.enum(['online', 'offline', 'hybrid']),
      location: z.string().trim().min(2).max(140).default('Online (India)'),
      maxParticipants: z.coerce.number().int().min(2).max(256),
      squadSize: z.coerce.number().int().min(1).max(12).default(1),
      entryFeeInr: z.coerce.number().int().min(0).default(0),
      prizePoolInr: z.coerce.number().int().min(0).default(0),
      prizeBreakdown: z.string().trim().max(400).optional().default(''),
      rules: z.string().trim().max(3000).optional().default(''),
      registrationDeadline: z.string().min(4),
      startsAt: z.string().min(4),
      collegeId: z.string().uuid().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;

    const gameRes = await query(`SELECT * FROM games WHERE slug = $1 AND is_active = TRUE`, [
      d.gameSlug,
    ]);
    if (gameRes.rows.length === 0) return res.status(404).json({ error: 'Game not found.' });
    const game = gameRes.rows[0];

    const slug = `${slugify(d.title)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const tournament = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO tournaments (
           slug, title, game_id, organiser_id, college_id, format, bracket_type,
           participation_mode, location, max_participants, squad_size, entry_fee_inr,
           prize_pool_inr, prize_breakdown, rules, registration_deadline, starts_at, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'open')
         RETURNING *`,
        [
          slug,
          d.title,
          game.id,
          req.user.id,
          d.collegeId ?? null,
          d.format,
          d.bracketType,
          d.participationMode,
          d.location,
          d.maxParticipants,
          d.format === 'solo_1v1' ? 1 : d.squadSize,
          d.entryFeeInr,
          d.prizePoolInr,
          d.prizeBreakdown,
          d.rules,
          new Date(d.registrationDeadline).toISOString(),
          new Date(d.startsAt).toISOString(),
        ]
      );

      await tx.query(
        `INSERT INTO user_roles (user_id, role, granted_by)
         VALUES ($1, 'organiser', $1) ON CONFLICT DO NOTHING`,
        [req.user.id]
      );

      await recordAudit({
        actorId: req.user.id,
        action: 'tournament.created',
        entityType: 'tournament',
        entityId: ins.rows[0].id,
        metadata: { title: d.title, gameSlug: game.slug },
        ipAddress: req.ip || '',
        tx,
      });

      return ins.rows[0];
    });

    res.status(201).json({ tournament });
  } catch (err) {
    next(err);
  }
});

// Register solo player or team
router.post('/:id/register', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid tournament ID.' });
    }
    const tRes = await query(`SELECT * FROM tournaments WHERE id = $1`, [req.params.id]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });
    const t = tRes.rows[0];

    if (t.status !== 'open') {
      return res.status(400).json({ error: 'Registration is closed for this tournament.' });
    }
    if (new Date(t.registration_deadline) < new Date()) {
      return res.status(400).json({ error: 'The registration deadline has passed.' });
    }

    const countRes = await query(
      `SELECT COUNT(*)::int AS cnt FROM tournament_entries WHERE tournament_id = $1 AND status IN ('pending', 'approved')`,
      [t.id]
    );
    if (countRes.rows[0].cnt >= t.max_participants) {
      return res.status(400).json({ error: 'Tournament capacity is full.' });
    }

    const notes = String(req.body?.notes || '').trim().slice(0, 300);

    if (t.format === 'solo_1v1') {
      const playerRes = await query(`SELECT id FROM player_profiles WHERE user_id = $1`, [
        req.user.id,
      ]);
      if (playerRes.rows.length === 0) {
        return res.status(400).json({ error: 'Player Gamer ID is required.' });
      }
      const playerId = playerRes.rows[0].id;
      const dup = await query(
        `SELECT id FROM tournament_entries
         WHERE tournament_id = $1 AND player_id = $2 AND status IN ('pending', 'approved')`,
        [t.id, playerId]
      );
      if (dup.rows.length > 0) {
        return res.status(409).json({ error: 'You are already registered for this tournament.' });
      }

      const ins = await query(
        `INSERT INTO tournament_entries (tournament_id, user_id, player_id, status, notes)
         VALUES ($1, $2, $3, 'pending', $4)
         RETURNING *`,
        [t.id, req.user.id, playerId, notes]
      );

      await notifyUser({
        userId: req.user.id,
        type: 'tournament_registration',
        title: `Registration Received: ${t.title}`,
        body: 'Your 1v1 entry is pending organiser approval.',
        link: `/tournaments/${t.slug}`,
      });

      return res.status(201).json({ entry: ins.rows[0] });
    }

    // Squad format
    const teamId = String(req.body?.teamId || '');
    if (!isValidUuid(teamId)) {
      return res.status(400).json({ error: 'Please select a valid team for this squad tournament.' });
    }
    const teamRes = await query(`SELECT * FROM teams WHERE id = $1`, [teamId]);
    if (teamRes.rows.length === 0) return res.status(404).json({ error: 'Team not found.' });
    const team = teamRes.rows[0];
    if (team.game_id !== t.game_id) {
      return res.status(400).json({ error: 'Selected team must play the same game as the tournament.' });
    }
    if (team.captain_user_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the team captain can register a squad.' });
    }

    const dup = await query(
      `SELECT id FROM tournament_entries
       WHERE tournament_id = $1 AND team_id = $2 AND status IN ('pending', 'approved')`,
      [t.id, team.id]
    );
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: 'This team is already registered for this tournament.' });
    }

    const ins = await query(
      `INSERT INTO tournament_entries (tournament_id, user_id, team_id, status, notes)
       VALUES ($1, $2, $3, 'pending', $4)
       RETURNING *`,
      [t.id, req.user.id, team.id, notes]
    );

    await notifyUser({
      userId: req.user.id,
      type: 'tournament_registration',
      title: `Squad Registered: ${t.title}`,
      body: `${team.name} entry submitted and pending organiser approval.`,
      link: `/tournaments/${t.slug}`,
    });

    res.status(201).json({ entry: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Organiser approves/rejects entry
router.patch('/:id/entries/:entryId', requireAuth, async (req, res, next) => {
  try {
    const tRes = await query(`SELECT * FROM tournaments WHERE id = $1`, [req.params.id]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });
    const t = tRes.rows[0];
    if (t.organiser_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the tournament organiser can manage entries.' });
    }
    const status = String(req.body?.status || '');
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected.' });
    }
    const upd = await query(
      `UPDATE tournament_entries SET status = $1, updated_at = NOW()
       WHERE id = $2 AND tournament_id = $3
       RETURNING *`,
      [status, req.params.entryId, t.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Entry not found.' });

    const participantIds = await getEntryParticipantUserIds(upd.rows[0].id);
    for (const uid of participantIds) {
      await notifyUser({
        userId: uid,
        type: 'tournament_entry_status',
        title: `Tournament Registration ${status === 'approved' ? 'Approved' : 'Declined'}`,
        body: `Your entry for ${t.title} has been ${status}.`,
        link: `/tournaments/${t.slug}`,
      });
    }

    res.json({ entry: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Organiser generates fixtures (knockout, round_robin, or points)
router.post('/:id/generate-fixtures', requireAuth, async (req, res, next) => {
  try {
    const tRes = await query(`SELECT * FROM tournaments WHERE id = $1`, [req.params.id]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });
    const t = tRes.rows[0];
    if (t.organiser_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the tournament organiser can generate fixtures.' });
    }

    const entriesRes = await query(
      `SELECT id FROM tournament_entries
       WHERE tournament_id = $1 AND status = 'approved'
       ORDER BY COALESCE(seed, 9999) ASC, registered_at ASC`,
      [t.id]
    );
    const entries = entriesRes.rows;
    if (entries.length < 2) {
      return res.status(400).json({
        error: 'At least 2 approved participants are required to generate fixtures.',
      });
    }

    const existingMatches = await query(
      `SELECT COUNT(*)::int AS cnt FROM matches WHERE tournament_id = $1`,
      [t.id]
    );
    if (existingMatches.rows[0].cnt > 0) {
      return res.status(409).json({ error: 'Fixtures have already been generated for this tournament.' });
    }

    const createdMatches = await withTransaction(async (tx) => {
      const inserted = [];
      const baseTime = new Date(t.starts_at).getTime();

      if (t.bracket_type === 'round_robin') {
        let matchNum = 1;
        for (let i = 0; i < entries.length; i++) {
          for (let j = i + 1; j < entries.length; j++) {
            const sched = new Date(baseTime + matchNum * 45 * 60 * 1000).toISOString();
            const m = await tx.query(
              `INSERT INTO matches (tournament_id, round_number, round_label, match_number, group_name, entry_a_id, entry_b_id, scheduled_at, status)
               VALUES ($1, 1, 'Group Stage', $2, 'Group A', $3, $4, $5, 'scheduled')
               RETURNING *`,
              [t.id, matchNum++, entries[i].id, entries[j].id, sched]
            );
            inserted.push(m.rows[0]);
          }
        }
      } else if (t.bracket_type === 'points') {
        // Points lobbies / matchdays pairing entries into scheduled lobby rounds
        for (let round = 1; round <= 3; round++) {
          const sched = new Date(baseTime + (round - 1) * 90 * 60 * 1000).toISOString();
          for (let i = 0; i < entries.length; i += 2) {
            const a = entries[i];
            const b = entries[i + 1] || null;
            const m = await tx.query(
              `INSERT INTO matches (tournament_id, round_number, round_label, match_number, group_name, entry_a_id, entry_b_id, scheduled_at, status)
               VALUES ($1, $2, $3, $4, 'Lobby A', $5, $6, $7, $8)
               RETURNING *`,
              [
                t.id,
                round,
                `Matchday ${round}`,
                Math.floor(i / 2) + 1,
                a.id,
                b ? b.id : null,
                sched,
                b ? 'scheduled' : 'bye',
              ]
            );
            inserted.push(m.rows[0]);
          }
        }
      } else {
        // Knockout bracket Round 1
        let matchNum = 1;
        for (let i = 0; i < entries.length; i += 2) {
          const a = entries[i];
          const b = entries[i + 1] || null;
          const sched = new Date(baseTime + matchNum * 30 * 60 * 1000).toISOString();
          const m = await tx.query(
            `INSERT INTO matches (
               tournament_id, round_number, round_label, match_number, entry_a_id, entry_b_id,
               scheduled_at, status, winner_entry_id
             ) VALUES ($1, 1, 'Round 1', $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [
              t.id,
              matchNum++,
              a.id,
              b ? b.id : null,
              sched,
              b ? 'scheduled' : 'bye',
              b ? null : a.id,
            ]
          );
          inserted.push(m.rows[0]);
        }
      }

      await tx.query(
        `UPDATE tournaments SET status = 'ongoing', updated_at = NOW() WHERE id = $1`,
        [t.id]
      );

      await recordAudit({
        actorId: req.user.id,
        action: 'tournament.fixtures_generated',
        entityType: 'tournament',
        entityId: t.id,
        metadata: { bracketType: t.bracket_type, matchCount: inserted.length },
        ipAddress: req.ip || '',
        tx,
      });

      return inserted;
    });

    res.status(201).json({ matches: createdMatches });
  } catch (err) {
    next(err);
  }
});

// Organiser updates match schedule
router.patch('/:id/matches/:matchId/schedule', requireAuth, async (req, res, next) => {
  try {
    const tRes = await query(`SELECT * FROM tournaments WHERE id = $1`, [req.params.id]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });
    const t = tRes.rows[0];
    if (t.organiser_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the tournament organiser can reschedule matches.' });
    }
    const scheduledAt = req.body?.scheduledAt;
    if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt is required.' });

    const upd = await query(
      `UPDATE matches SET scheduled_at = $1, updated_at = NOW()
       WHERE id = $2 AND tournament_id = $3
       RETURNING *`,
      [new Date(scheduledAt).toISOString(), req.params.matchId, t.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Match not found.' });
    const m = upd.rows[0];

    const uids = [
      ...(await getEntryParticipantUserIds(m.entry_a_id)),
      ...(await getEntryParticipantUserIds(m.entry_b_id)),
    ];
    for (const uid of new Set(uids)) {
      await notifyUser({
        userId: uid,
        type: 'match_rescheduled',
        title: `Schedule Updated: ${t.title}`,
        body: `${m.round_label} Match #${m.match_number} schedule has been updated.`,
        link: `/tournaments/${t.slug}`,
      });
    }

    res.json({ match: m });
  } catch (err) {
    next(err);
  }
});

// Submit match result (with optional private evidence upload)
router.post(
  '/:id/matches/:matchId/results',
  requireAuth,
  evidenceUpload.single('evidence'),
  async (req, res, next) => {
    try {
      const schema = z.object({
        scoreA: z.coerce.number().int().min(0).max(999),
        scoreB: z.coerce.number().int().min(0).max(999),
        winnerEntryId: z.string().uuid().nullable().optional(),
        notes: z.string().trim().max(400).optional().default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message });
      }

      const mRes = await query(
        `SELECT m.*, t.organiser_id, t.title AS tournament_title, t.slug AS tournament_slug
         FROM matches m
         JOIN tournaments t ON t.id = m.tournament_id
         WHERE m.id = $1 AND m.tournament_id = $2`,
        [req.params.matchId, req.params.id]
      );
      if (mRes.rows.length === 0) return res.status(404).json({ error: 'Match not found.' });
      const m = mRes.rows[0];

      // Never silently overwrite already-confirmed matches
      const confirmedCheck = await query(
        `SELECT id FROM match_results
         WHERE match_id = $1 AND is_active = TRUE AND confirmation_status IN ('confirmed', 'referee_finalized')`,
        [m.id]
      );
      if (confirmedCheck.rows.length > 0) {
        return res.status(409).json({
          error: 'This match already has a confirmed result. Raise or resolve a formal dispute instead of overwriting.',
        });
      }

      const aUsers = await getEntryParticipantUserIds(m.entry_a_id);
      const bUsers = await getEntryParticipantUserIds(m.entry_b_id);
      const isA = aUsers.includes(req.user.id);
      const isB = bUsers.includes(req.user.id);
      const isOrganiser =
        m.organiser_id === req.user.id ||
        req.user.roles.includes('admin') ||
        req.user.roles.includes('reviewer');

      if (!isA && !isB && !isOrganiser) {
        return res.status(403).json({
          error: 'Only match participants or the tournament organiser can submit results.',
        });
      }

      const savedEvidence = req.file ? persistPrivateEvidenceFile(req.file) : null;
      const inferredWinner =
        parsed.data.winnerEntryId ||
        (parsed.data.scoreA > parsed.data.scoreB
          ? m.entry_a_id
          : parsed.data.scoreB > parsed.data.scoreA
            ? m.entry_b_id
            : null);

      const confirmationStatus = isOrganiser ? 'referee_finalized' : 'pending_opponent';

      const resultRow = await withTransaction(async (tx) => {
        await tx.query(
          `UPDATE match_results SET is_active = FALSE, confirmation_status = 'superseded'
           WHERE match_id = $1 AND is_active = TRUE`,
          [m.id]
        );

        const ins = await tx.query(
          `INSERT INTO match_results (
             match_id, submitted_by, score_a, score_b, winner_entry_id, notes,
             confirmation_status, finalized_by, is_active
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)
           RETURNING *`,
          [
            m.id,
            req.user.id,
            parsed.data.scoreA,
            parsed.data.scoreB,
            inferredWinner,
            parsed.data.notes,
            confirmationStatus,
            isOrganiser ? req.user.id : null,
          ]
        );
        const mr = ins.rows[0];

        if (savedEvidence) {
          await tx.query(
            `INSERT INTO match_evidence (
               match_id, result_id, uploaded_by, storage_key, original_filename, mime_type, file_size
             ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              m.id,
              mr.id,
              req.user.id,
              savedEvidence.storageKey,
              savedEvidence.originalFilename,
              savedEvidence.mimeType,
              savedEvidence.fileSize,
            ]
          );
        }

        await tx.query(
          `UPDATE matches
           SET status = $1,
               winner_entry_id = CASE WHEN $1 = 'completed' THEN $2 ELSE winner_entry_id END,
               updated_at = NOW()
           WHERE id = $3`,
          [isOrganiser ? 'completed' : 'awaiting_confirmation', inferredWinner, m.id]
        );

        const notifyTargets = isOrganiser
          ? [...new Set([...aUsers, ...bUsers])]
          : isA
            ? bUsers
            : aUsers;

        for (const uid of notifyTargets) {
          await notifyUser({
            userId: uid,
            type: 'match_result_submitted',
            title: isOrganiser
              ? `Official Result Recorded: ${m.tournament_title}`
              : `Confirm Match Result: ${m.tournament_title}`,
            body: isOrganiser
              ? `Score recorded: ${parsed.data.scoreA} - ${parsed.data.scoreB}.`
              : `Opponent submitted score ${parsed.data.scoreA} - ${parsed.data.scoreB}. Please confirm or raise a dispute.`,
            link: `/tournaments/${m.tournament_slug}`,
            tx,
          });
        }

        await recordAudit({
          actorId: req.user.id,
          action: 'match_result.submitted',
          entityType: 'match',
          entityId: m.id,
          metadata: {
            scoreA: parsed.data.scoreA,
            scoreB: parsed.data.scoreB,
            confirmationStatus,
          },
          ipAddress: req.ip || '',
          tx,
        });

        return mr;
      });

      res.status(201).json({ result: resultRow });
    } catch (err) {
      next(err);
    }
  }
);

// Opponent confirms pending result
router.post('/:id/matches/:matchId/confirm', requireAuth, async (req, res, next) => {
  try {
    const mRes = await query(
      `SELECT m.*, t.title AS tournament_title, t.slug AS tournament_slug
       FROM matches m
       JOIN tournaments t ON t.id = m.tournament_id
       WHERE m.id = $1 AND m.tournament_id = $2`,
      [req.params.matchId, req.params.id]
    );
    if (mRes.rows.length === 0) return res.status(404).json({ error: 'Match not found.' });
    const m = mRes.rows[0];

    const activeRes = await query(
      `SELECT * FROM match_results WHERE match_id = $1 AND is_active = TRUE LIMIT 1`,
      [m.id]
    );
    if (activeRes.rows.length === 0 || activeRes.rows[0].confirmation_status !== 'pending_opponent') {
      return res.status(400).json({ error: 'No pending match result awaiting opponent confirmation.' });
    }
    const mr = activeRes.rows[0];
    if (mr.submitted_by === req.user.id) {
      return res.status(403).json({ error: 'You cannot confirm your own submission; the opponent must confirm.' });
    }

    const aUsers = await getEntryParticipantUserIds(m.entry_a_id);
    const bUsers = await getEntryParticipantUserIds(m.entry_b_id);
    if (!aUsers.includes(req.user.id) && !bUsers.includes(req.user.id)) {
      return res.status(403).json({ error: 'Only the opposing participant can confirm this match result.' });
    }

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE match_results
         SET confirmation_status = 'confirmed', confirmed_by = $1, updated_at = NOW()
         WHERE id = $2`,
        [req.user.id, mr.id]
      );
      await tx.query(
        `UPDATE matches
         SET status = 'completed', winner_entry_id = $1, updated_at = NOW()
         WHERE id = $2`,
        [mr.winner_entry_id, m.id]
      );

      // Update player W/L counters for winner & loser entries
      if (mr.winner_entry_id) {
        const loserEntryId =
          mr.winner_entry_id === m.entry_a_id ? m.entry_b_id : m.entry_a_id;
        await tx.query(
          `UPDATE player_profiles SET wins = wins + 1
           WHERE user_id IN (
             SELECT user_id FROM tournament_entries WHERE id = $1 AND user_id IS NOT NULL
           )`,
          [mr.winner_entry_id]
        );
        if (loserEntryId) {
          await tx.query(
            `UPDATE player_profiles SET losses = losses + 1
             WHERE user_id IN (
               SELECT user_id FROM tournament_entries WHERE id = $1 AND user_id IS NOT NULL
             )`,
            [loserEntryId]
          );
        }
      }

      await notifyUser({
        userId: mr.submitted_by,
        type: 'match_result_confirmed',
        title: `Result Confirmed: ${m.tournament_title}`,
        body: `Your opponent confirmed the score ${mr.score_a} - ${mr.score_b}.`,
        link: `/tournaments/${m.tournament_slug}`,
        tx,
      });

      await recordAudit({
        actorId: req.user.id,
        action: 'match_result.confirmed',
        entityType: 'match',
        entityId: m.id,
        metadata: { resultId: mr.id },
        ipAddress: req.ip || '',
        tx,
      });
    });

    res.json({ message: 'Match result confirmed.' });
  } catch (err) {
    next(err);
  }
});

// Raise dispute on a match
router.post('/:id/matches/:matchId/dispute', requireAuth, async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 8) {
      return res.status(400).json({ error: 'Please explain the dispute reason (at least 8 characters).' });
    }
    const mRes = await query(
      `SELECT m.*, t.organiser_id, t.title AS tournament_title, t.slug AS tournament_slug
       FROM matches m
       JOIN tournaments t ON t.id = m.tournament_id
       WHERE m.id = $1 AND m.tournament_id = $2`,
      [req.params.matchId, req.params.id]
    );
    if (mRes.rows.length === 0) return res.status(404).json({ error: 'Match not found.' });
    const m = mRes.rows[0];

    const aUsers = await getEntryParticipantUserIds(m.entry_a_id);
    const bUsers = await getEntryParticipantUserIds(m.entry_b_id);
    if (!aUsers.includes(req.user.id) && !bUsers.includes(req.user.id)) {
      return res.status(403).json({ error: 'Only match participants can raise a dispute.' });
    }

    const dispute = await withTransaction(async (tx) => {
      const activeRes = await tx.query(
        `SELECT id FROM match_results WHERE match_id = $1 AND is_active = TRUE LIMIT 1`,
        [m.id]
      );
      const resultId = activeRes.rows[0]?.id || null;
      if (resultId) {
        await tx.query(
          `UPDATE match_results SET confirmation_status = 'disputed', updated_at = NOW() WHERE id = $1`,
          [resultId]
        );
      }
      await tx.query(`UPDATE matches SET status = 'disputed', updated_at = NOW() WHERE id = $1`, [
        m.id,
      ]);

      const dIns = await tx.query(
        `INSERT INTO disputes (match_id, result_id, raised_by, reason, status)
         VALUES ($1, $2, $3, $4, 'open')
         RETURNING *`,
        [m.id, resultId, req.user.id, reason]
      );

      await notifyUser({
        userId: m.organiser_id,
        type: 'match_dispute_raised',
        title: `Match Dispute Raised: ${m.tournament_title}`,
        body: `${req.user.displayName} disputed ${m.round_label} Match #${m.match_number}: ${reason}`,
        link: `/tournaments/${m.tournament_slug}`,
        tx,
      });

      await recordAudit({
        actorId: req.user.id,
        action: 'match_dispute.raised',
        entityType: 'dispute',
        entityId: dIns.rows[0].id,
        metadata: { matchId: m.id, reason },
        ipAddress: req.ip || '',
        tx,
      });

      return dIns.rows[0];
    });

    res.status(201).json({ dispute });
  } catch (err) {
    next(err);
  }
});

// Referee / Organiser resolves dispute (preserves prior result history)
router.post('/:id/disputes/:disputeId/resolve', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      scoreA: z.coerce.number().int().min(0).max(999),
      scoreB: z.coerce.number().int().min(0).max(999),
      winnerEntryId: z.string().uuid().nullable().optional(),
      resolutionNotes: z.string().trim().min(5, 'Resolution explanation is required.').max(600),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const dRes = await query(
      `SELECT d.*, m.tournament_id, m.entry_a_id, m.entry_b_id, t.organiser_id,
              t.title AS tournament_title, t.slug AS tournament_slug
       FROM disputes d
       JOIN matches m ON m.id = d.match_id
       JOIN tournaments t ON t.id = m.tournament_id
       WHERE d.id = $1 AND m.tournament_id = $2`,
      [req.params.disputeId, req.params.id]
    );
    if (dRes.rows.length === 0) return res.status(404).json({ error: 'Dispute not found.' });
    const d = dRes.rows[0];

    const canResolve =
      d.organiser_id === req.user.id ||
      req.user.roles.includes('admin') ||
      req.user.roles.includes('reviewer');
    if (!canResolve) {
      return res.status(403).json({ error: 'Only the tournament organiser, referee, or admin can resolve disputes.' });
    }

    const winnerId =
      parsed.data.winnerEntryId ||
      (parsed.data.scoreA > parsed.data.scoreB
        ? d.entry_a_id
        : parsed.data.scoreB > parsed.data.scoreA
          ? d.entry_b_id
          : null);

    await withTransaction(async (tx) => {
      // Supersede prior result without deleting history
      await tx.query(
        `UPDATE match_results SET is_active = FALSE, confirmation_status = 'superseded', updated_at = NOW()
         WHERE match_id = $1 AND is_active = TRUE`,
        [d.match_id]
      );

      await tx.query(
        `INSERT INTO match_results (
           match_id, submitted_by, score_a, score_b, winner_entry_id, notes,
           confirmation_status, finalized_by, is_active
         ) VALUES ($1,$2,$3,$4,$5,$6,'referee_finalized',$2,TRUE)`,
        [
          d.match_id,
          req.user.id,
          parsed.data.scoreA,
          parsed.data.scoreB,
          winnerId,
          `Referee Ruling: ${parsed.data.resolutionNotes}`,
        ]
      );

      await tx.query(
        `UPDATE matches SET status = 'completed', winner_entry_id = $1, updated_at = NOW() WHERE id = $2`,
        [winnerId, d.match_id]
      );

      await tx.query(
        `UPDATE disputes
         SET status = 'resolved', resolution_notes = $1, resolved_by = $2, resolved_at = NOW()
         WHERE id = $3`,
        [parsed.data.resolutionNotes, req.user.id, d.id]
      );

      const notifyIds = new Set([
        ...(await getEntryParticipantUserIds(d.entry_a_id, tx)),
        ...(await getEntryParticipantUserIds(d.entry_b_id, tx)),
      ]);
      for (const uid of notifyIds) {
        await notifyUser({
          userId: uid,
          type: 'dispute_resolved',
          title: `Dispute Resolved: ${d.tournament_title}`,
          body: `Referee finalized score ${parsed.data.scoreA} - ${parsed.data.scoreB}. ${parsed.data.resolutionNotes}`,
          link: `/tournaments/${d.tournament_slug}`,
          tx,
        });
      }

      await recordAudit({
        actorId: req.user.id,
        action: 'match_dispute.resolved',
        entityType: 'dispute',
        entityId: d.id,
        metadata: {
          matchId: d.match_id,
          scoreA: parsed.data.scoreA,
          scoreB: parsed.data.scoreB,
          resolutionNotes: parsed.data.resolutionNotes,
        },
        ipAddress: req.ip || '',
        tx,
      });
    });

    res.json({ message: 'Dispute resolved and final result recorded.' });
  } catch (err) {
    next(err);
  }
});

// Organiser publishes final standings
router.post('/:id/standings', requireAuth, async (req, res, next) => {
  try {
    const tRes = await query(`SELECT * FROM tournaments WHERE id = $1`, [req.params.id]);
    if (tRes.rows.length === 0) return res.status(404).json({ error: 'Tournament not found.' });
    const t = tRes.rows[0];
    if (t.organiser_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the tournament organiser can publish final standings.' });
    }
    const placements = Array.isArray(req.body?.placements) ? req.body.placements : [];
    await withTransaction(async (tx) => {
      for (const item of placements) {
        await tx.query(
          `UPDATE tournament_entries
           SET final_placement = $1, total_points = $2, updated_at = NOW()
           WHERE id = $3 AND tournament_id = $4`,
          [Number(item.placement), Number(item.points || 0), item.entryId, t.id]
        );
      }
      await tx.query(
        `UPDATE tournaments SET status = 'completed', ends_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [t.id]
      );
      await recordAudit({
        actorId: req.user.id,
        action: 'tournament.standings_published',
        entityType: 'tournament',
        entityId: t.id,
        metadata: { count: placements.length },
        ipAddress: req.ip || '',
        tx,
      });
    });
    res.json({ message: 'Final standings published.' });
  } catch (err) {
    next(err);
  }
});

export default router;
