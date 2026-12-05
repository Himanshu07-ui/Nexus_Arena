import express from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';

const router = express.Router();

// Public directory of players (never exposes email, phone, or private evidence)
router.get('/', async (req, res, next) => {
  try {
    const { game, recruitment, search } = req.query;
    const params = [];
    const conditions = [`u.status = 'active'`];

    if (search) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(
        `(u.display_name ILIKE $${params.length} OR p.gamer_id ILIKE $${params.length} OR p.city ILIKE $${params.length})`
      );
    }
    if (recruitment === 'open') {
      conditions.push(`p.recruitment_visible = TRUE AND p.recruitment_status != 'not_looking'`);
    } else if (recruitment === 'paid') {
      conditions.push(`p.recruitment_visible = TRUE AND p.recruitment_status IN ('available', 'open_paid')`);
    }
    if (game) {
      params.push(String(game));
      conditions.push(
        `EXISTS (
           SELECT 1 FROM game_profiles gp
           JOIN games g ON g.id = gp.game_id
           WHERE gp.player_id = p.id AND g.slug = $${params.length}
         )`
      );
    }

    const resRows = await query(
      `SELECT p.id, p.gamer_id, p.avatar_url, p.city, p.state, p.bio, p.primary_role,
              CASE WHEN p.recruitment_visible THEN p.recruitment_status ELSE 'private' END AS public_recruitment_status,
              p.wins, p.losses, u.display_name, u.id AS user_id
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.wins DESC, p.created_at ASC
       LIMIT 60`,
      params
    );

    const playerIds = resRows.rows.map((r) => r.id);
    let gameProfilesByPlayer = {};
    if (playerIds.length > 0) {
      const gpRes = await query(
        `SELECT gp.player_id, gp.in_game_username, gp.verification_status, g.slug AS game_slug, g.short_name AS game_name
         FROM game_profiles gp
         JOIN games g ON g.id = gp.game_id
         WHERE gp.player_id = ANY($1::uuid[])`,
        [playerIds]
      );
      for (const gp of gpRes.rows) {
        if (!gameProfilesByPlayer[gp.player_id]) gameProfilesByPlayer[gp.player_id] = [];
        gameProfilesByPlayer[gp.player_id].push(gp);
      }
    }

    const players = resRows.rows.map((r) => ({
      id: r.id,
      gamerId: r.gamer_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      city: r.city,
      state: r.state,
      bio: r.bio,
      primaryRole: r.primary_role,
      recruitmentStatus: r.public_recruitment_status,
      wins: r.wins,
      losses: r.losses,
      games: gameProfilesByPlayer[r.id] || [],
    }));

    res.json({ players });
  } catch (err) {
    next(err);
  }
});

// Public Universal Gamer Passport by Gamer ID (e.g. NX-IND-000101)
router.get('/passport/:gamerId', async (req, res, next) => {
  try {
    const gamerId = String(req.params.gamerId || '').trim().toUpperCase();
    const profileRes = await query(
      `SELECT p.id, p.user_id, p.gamer_id, p.avatar_url, p.city, p.state, p.bio,
              p.primary_role, p.recruitment_status, p.recruitment_visible, p.wins, p.losses,
              p.created_at, u.display_name, u.status
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE UPPER(p.gamer_id) = $1 AND u.status = 'active'`,
      [gamerId]
    );
    if (profileRes.rows.length === 0) {
      return res.status(404).json({ error: 'Gamer Passport not found.' });
    }
    const p = profileRes.rows[0];

    const [gamesRes, teamsRes, achievementsRes, tournamentsRes] = await Promise.all([
      query(
        `SELECT gp.id, gp.in_game_username, gp.public_player_id, gp.region, gp.peak_rank,
                gp.preferred_role, gp.verification_status, gp.verified_at,
                g.id AS game_id, g.slug AS game_slug, g.name AS game_name, g.short_name
         FROM game_profiles gp
         JOIN games g ON g.id = gp.game_id
         WHERE gp.player_id = $1
         ORDER BY g.sort_order ASC`,
        [p.id]
      ),
      query(
        `SELECT tm.role, tm.affiliation_type, tm.status, tm.joined_at, tm.left_at,
                t.id AS team_id, t.slug AS team_slug, t.name AS team_name, t.tag, t.team_type,
                g.short_name AS game_name, c.name AS college_name, c.slug AS college_slug
         FROM team_members tm
         JOIN teams t ON t.id = tm.team_id
         JOIN games g ON g.id = t.game_id
         LEFT JOIN colleges c ON c.id = t.college_id
         WHERE tm.user_id = $1
         ORDER BY tm.status ASC, tm.joined_at DESC`,
        [p.user_id]
      ),
      query(
        `SELECT pa.id, pa.title, pa.event_name, pa.placement, pa.achieved_at, pa.verified,
                g.short_name AS game_name
         FROM player_achievements pa
         LEFT JOIN games g ON g.id = pa.game_id
         WHERE pa.player_id = $1
         ORDER BY pa.achieved_at DESC`,
        [p.id]
      ),
      query(
        `SELECT te.id, te.status, te.final_placement, te.registered_at,
                tr.id AS tournament_id, tr.slug AS tournament_slug, tr.title AS tournament_title,
                tr.format, tr.starts_at, tr.status AS tournament_status,
                g.short_name AS game_name
         FROM tournament_entries te
         JOIN tournaments tr ON tr.id = te.tournament_id
         JOIN games g ON g.id = tr.game_id
         LEFT JOIN team_members tm ON tm.team_id = te.team_id AND tm.user_id = $2 AND tm.status = 'active'
         WHERE te.player_id = $1 OR tm.user_id = $2
         ORDER BY tr.starts_at DESC
         LIMIT 20`,
        [p.id, p.user_id]
      ),
    ]);

    res.json({
      passport: {
        userId: p.user_id,
        gamerId: p.gamer_id,
        displayName: p.display_name,
        avatarUrl: p.avatar_url,
        city: p.city,
        state: p.state,
        bio: p.bio,
        primaryRole: p.primary_role,
        recruitmentVisible: p.recruitment_visible,
        recruitmentStatus: p.recruitment_visible ? p.recruitment_status : 'hidden',
        wins: p.wins,
        losses: p.losses,
        memberSince: p.created_at,
        verificationNote:
          'Verification indicates submitted evidence was reviewed under Nexus Arena guidelines.',
        gameProfiles: gamesRes.rows,
        teamHistory: teamsRes.rows,
        achievements: achievementsRes.rows,
        tournamentHistory: tournamentsRes.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Authenticated Player Dashboard summary
router.get('/me/dashboard', requireAuth, async (req, res, next) => {
  try {
    const profileRes = await query(
      `SELECT * FROM player_profiles WHERE user_id = $1`,
      [req.user.id]
    );
    if (profileRes.rows.length === 0) {
      return res.status(404).json({ error: 'Player profile not found.' });
    }
    const profile = profileRes.rows[0];

    const [
      gameProfilesRes,
      submissionsRes,
      teamsRes,
      applicationsRes,
      offersRes,
      entriesRes,
      achievementsRes,
      collegeMemRes,
      matchHistoryRes,
    ] = await Promise.all([
      query(
        `SELECT gp.*, g.slug AS game_slug, g.name AS game_name, g.short_name, g.identifier_label, g.requires_uid
         FROM game_profiles gp
         JOIN games g ON g.id = gp.game_id
         WHERE gp.player_id = $1
         ORDER BY g.sort_order ASC`,
        [profile.id]
      ),
      query(
        `SELECT vs.*, g.short_name AS game_name, g.slug AS game_slug,
                vr.explanation AS latest_explanation, vr.reviewed_at AS review_timestamp,
                ru.display_name AS reviewer_name
         FROM verification_submissions vs
         JOIN games g ON g.id = vs.game_id
         LEFT JOIN LATERAL (
           SELECT explanation, reviewed_at, reviewer_id
           FROM verification_reviews
           WHERE submission_id = vs.id
           ORDER BY reviewed_at DESC
           LIMIT 1
         ) vr ON TRUE
         LEFT JOIN users ru ON ru.id = vr.reviewer_id
         WHERE vs.player_id = $1
         ORDER BY vs.submitted_at DESC`,
        [profile.id]
      ),
      query(
        `SELECT tm.*, t.name AS team_name, t.slug AS team_slug, t.tag, t.team_type,
                g.short_name AS game_name, c.name AS college_name
         FROM team_members tm
         JOIN teams t ON t.id = tm.team_id
         JOIN games g ON g.id = t.game_id
         LEFT JOIN colleges c ON c.id = t.college_id
         WHERE tm.user_id = $1
         ORDER BY tm.joined_at DESC`,
        [req.user.id]
      ),
      query(
        `SELECT a.*, rp.title AS post_title, rp.team_name, rp.is_paid, rp.compensation_amount,
                g.short_name AS game_name, c.name AS college_name
         FROM applications a
         JOIN recruitment_posts rp ON rp.id = a.post_id
         JOIN games g ON g.id = rp.game_id
         LEFT JOIN colleges c ON c.id = rp.college_id
         WHERE a.user_id = $1
         ORDER BY a.created_at DESC`,
        [req.user.id]
      ),
      query(
        `SELECT ro.*, t.name AS team_name, t.slug AS team_slug, t.team_type,
                g.short_name AS game_name, c.name AS college_name, u.display_name AS offered_by_name
         FROM recruitment_offers ro
         JOIN teams t ON t.id = ro.team_id
         JOIN games g ON g.id = t.game_id
         LEFT JOIN colleges c ON c.id = t.college_id
         JOIN users u ON u.id = ro.offered_by
         WHERE ro.user_id = $1
         ORDER BY ro.created_at DESC`,
        [req.user.id]
      ),
      query(
        `SELECT te.*, tr.title AS tournament_title, tr.slug AS tournament_slug, tr.starts_at,
                tr.status AS tournament_status, tr.format, g.short_name AS game_name, t.name AS team_name
         FROM tournament_entries te
         JOIN tournaments tr ON tr.id = te.tournament_id
         JOIN games g ON g.id = tr.game_id
         LEFT JOIN teams t ON t.id = te.team_id
         LEFT JOIN team_members tm ON tm.team_id = te.team_id AND tm.user_id = $1 AND tm.status = 'active'
         WHERE te.user_id = $1 OR tm.user_id = $1
         ORDER BY tr.starts_at DESC`,
        [req.user.id]
      ),
      query(
        `SELECT pa.*, g.short_name AS game_name
         FROM player_achievements pa
         LEFT JOIN games g ON g.id = pa.game_id
         WHERE pa.player_id = $1
         ORDER BY pa.achieved_at DESC`,
        [profile.id]
      ),
      query(
        `SELECT cm.*, c.name AS college_name, c.slug AS college_slug, c.verification_status
         FROM college_memberships cm
         JOIN colleges c ON c.id = cm.college_id
         WHERE cm.user_id = $1`,
        [req.user.id]
      ),
      query(
        `SELECT m.id, m.round_label, m.match_number, m.scheduled_at, m.status, m.winner_entry_id,
                tr.title AS tournament_title, tr.slug AS tournament_slug, g.short_name AS game_name,
                mr.score_a, mr.score_b, mr.confirmation_status,
                ea.id AS entry_a_id, eb.id AS entry_b_id,
                COALESCE(ta.name, ua.display_name) AS side_a_name,
                COALESCE(tb.name, ub.display_name) AS side_b_name
         FROM matches m
         JOIN tournaments tr ON tr.id = m.tournament_id
         JOIN games g ON g.id = tr.game_id
         LEFT JOIN tournament_entries ea ON ea.id = m.entry_a_id
         LEFT JOIN tournament_entries eb ON eb.id = m.entry_b_id
         LEFT JOIN teams ta ON ta.id = ea.team_id
         LEFT JOIN teams tb ON tb.id = eb.team_id
         LEFT JOIN users ua ON ua.id = ea.user_id
         LEFT JOIN users ub ON ub.id = eb.user_id
         LEFT JOIN match_results mr ON mr.match_id = m.id AND mr.is_active = TRUE
         WHERE ea.user_id = $1 OR eb.user_id = $1
            OR EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id IN (ea.team_id, eb.team_id) AND tm.user_id = $1 AND tm.status = 'active')
         ORDER BY COALESCE(m.scheduled_at, m.created_at) DESC
         LIMIT 25`,
        [req.user.id]
      ),
    ]);

    const checks = [
      Boolean(profile.city && profile.state),
      Boolean(profile.bio && profile.bio.length >= 15),
      Boolean(profile.primary_role),
      gameProfilesRes.rows.length > 0,
      gameProfilesRes.rows.some((g) => g.verification_status === 'verified'),
    ];
    const completionPct = Math.round((checks.filter(Boolean).length / checks.length) * 100);

    res.json({
      profile,
      completionPct,
      gameProfiles: gameProfilesRes.rows,
      verificationSubmissions: submissionsRes.rows,
      teams: teamsRes.rows,
      applications: applicationsRes.rows,
      offers: offersRes.rows,
      tournamentEntries: entriesRes.rows,
      achievements: achievementsRes.rows,
      collegeMemberships: collegeMemRes.rows,
      matchHistory: matchHistoryRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Update player profile & recruitment visibility
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      displayName: z.string().trim().min(2).max(80).optional(),
      city: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).optional(),
      bio: z.string().trim().max(600).optional(),
      primaryRole: z.string().trim().max(60).optional(),
      recruitmentStatus: z
        .enum(['available', 'open_paid', 'open_unpaid', 'not_looking'])
        .optional(),
      recruitmentVisible: z.boolean().optional(),
      avatarUrl: z.string().trim().max(400).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;

    if (d.displayName !== undefined) {
      await query(
        `UPDATE users SET display_name = $1, updated_at = NOW() WHERE id = $2`,
        [d.displayName, req.user.id]
      );
    }

    const updated = await query(
      `UPDATE player_profiles
       SET city = COALESCE($1, city),
           state = COALESCE($2, state),
           bio = COALESCE($3, bio),
           primary_role = COALESCE($4, primary_role),
           recruitment_status = COALESCE($5, recruitment_status),
           recruitment_visible = COALESCE($6, recruitment_visible),
           avatar_url = CASE WHEN $7::boolean THEN $8 ELSE avatar_url END,
           updated_at = NOW()
       WHERE user_id = $9
       RETURNING *`,
      [
        d.city ?? null,
        d.state ?? null,
        d.bio ?? null,
        d.primaryRole ?? null,
        d.recruitmentStatus ?? null,
        d.recruitmentVisible ?? null,
        d.avatarUrl !== undefined,
        d.avatarUrl ?? null,
        req.user.id,
      ]
    );

    res.json({ profile: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Create or update game-specific profile (strictly no password/OTP fields)
router.put('/me/game-profiles/:gameSlug', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      inGameUsername: z.string().trim().min(2, 'In-game username is required.').max(64),
      publicPlayerId: z.string().trim().max(64).optional().default(''),
      region: z.string().trim().max(40).optional().default('India'),
      peakRank: z.string().trim().max(64).optional().default(''),
      preferredRole: z.string().trim().max(64).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const gameRes = await query(`SELECT * FROM games WHERE slug = $1 AND is_active = TRUE`, [
      req.params.gameSlug,
    ]);
    if (gameRes.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found.' });
    }
    const game = gameRes.rows[0];
    if (game.requires_uid && !parsed.data.publicPlayerId) {
      return res.status(400).json({
        error: `${game.identifier_label} is required for ${game.short_name}.`,
      });
    }

    const playerRes = await query(`SELECT id FROM player_profiles WHERE user_id = $1`, [
      req.user.id,
    ]);
    const playerId = playerRes.rows[0].id;

    const existingGp = await query(
      `SELECT * FROM game_profiles WHERE player_id = $1 AND game_id = $2`,
      [playerId, game.id]
    );

    let gpRow;
    if (existingGp.rows.length === 0) {
      const ins = await query(
        `INSERT INTO game_profiles (
           player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          playerId,
          game.id,
          parsed.data.inGameUsername,
          parsed.data.publicPlayerId,
          parsed.data.region,
          parsed.data.peakRank,
          parsed.data.preferredRole,
        ]
      );
      gpRow = ins.rows[0];
    } else {
      const prev = existingGp.rows[0];
      const identityChanged =
        prev.in_game_username !== parsed.data.inGameUsername ||
        prev.public_player_id !== parsed.data.publicPlayerId;
      // Changing verified username/UID requires re-verification for that game only
      const nextStatus =
        identityChanged && prev.verification_status === 'verified'
          ? 'not_submitted'
          : prev.verification_status;
      const upd = await query(
        `UPDATE game_profiles
         SET in_game_username = $1,
             public_player_id = $2,
             region = $3,
             peak_rank = $4,
             preferred_role = $5,
             verification_status = $6,
             verified_at = CASE WHEN $6 = 'not_submitted' THEN NULL ELSE verified_at END,
             updated_at = NOW()
         WHERE id = $7
         RETURNING *`,
        [
          parsed.data.inGameUsername,
          parsed.data.publicPlayerId,
          parsed.data.region,
          parsed.data.peakRank,
          parsed.data.preferredRole,
          nextStatus,
          prev.id,
        ]
      );
      gpRow = upd.rows[0];
    }

    await recordAudit({
      actorId: req.user.id,
      action: 'game_profile.upserted',
      entityType: 'game_profile',
      entityId: gpRow.id,
      metadata: { gameSlug: game.slug },
      ipAddress: req.ip || '',
    });

    res.json({ gameProfile: gpRow });
  } catch (err) {
    next(err);
  }
});

export default router;
