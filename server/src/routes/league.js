import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { isValidUuid, slugify } from '../utils/security.js';

const router = express.Router();

// Recompute overall rankings transparently for a season
async function recomputeSeasonRanks(tx, seasonId) {
  const rows = await tx.query(
    `SELECT id FROM league_standings
     WHERE season_id = $1 AND game_id IS NULL
     ORDER BY total_points DESC, wins DESC, podiums DESC, updated_at ASC`,
    [seasonId]
  );
  let rank = 1;
  for (const r of rows.rows) {
    await tx.query(`UPDATE league_standings SET rank = $1 WHERE id = $2`, [rank++, r.id]);
  }
}

router.get('/', async (req, res, next) => {
  try {
    const seasonsRes = await query(
      `SELECT ls.*, c.name AS champion_college_name, c.slug AS champion_college_slug
       FROM league_seasons ls
       LEFT JOIN colleges c ON c.id = ls.champion_college_id
       ORDER BY CASE WHEN ls.status = 'active' THEN 0 WHEN ls.status = 'upcoming' THEN 1 ELSE 2 END, ls.starts_at DESC`
    );
    const seasons = seasonsRes.rows;
    const selectedSeasonId =
      (req.query.seasonId && isValidUuid(req.query.seasonId) ? String(req.query.seasonId) : null) ||
      seasons[0]?.id ||
      null;

    if (!selectedSeasonId) {
      return res.json({ seasons: [], currentSeason: null, events: [], overallStandings: [], gameStandings: [] });
    }

    const currentSeason = seasons.find((s) => s.id === selectedSeasonId) || seasons[0];

    const [eventsRes, overallRes, gameRes, verifiedCollegesRes] = await Promise.all([
      query(
        `SELECT le.*, g.slug AS game_slug, g.short_name AS game_name, g.name AS game_full_name
         FROM league_events le
         JOIN games g ON g.id = le.game_id
         WHERE le.season_id = $1
         ORDER BY g.sort_order ASC`,
        [selectedSeasonId]
      ),
      query(
        `SELECT ls.*, c.name AS college_name, c.short_name AS college_short_name,
                c.slug AS college_slug, c.city, c.state, c.verification_status
         FROM league_standings ls
         JOIN colleges c ON c.id = ls.college_id
         WHERE ls.season_id = $1 AND ls.game_id IS NULL
         ORDER BY COALESCE(ls.rank, 999) ASC, ls.total_points DESC`,
        [selectedSeasonId]
      ),
      query(
        `SELECT ls.*, c.name AS college_name, c.short_name AS college_short_name,
                c.slug AS college_slug, g.slug AS game_slug, g.short_name AS game_name
         FROM league_standings ls
         JOIN colleges c ON c.id = ls.college_id
         JOIN games g ON g.id = ls.game_id
         WHERE ls.season_id = $1 AND ls.game_id IS NOT NULL
         ORDER BY g.sort_order ASC, ls.total_points DESC`,
        [selectedSeasonId]
      ),
      query(
        `SELECT id, name, short_name, slug, city, state
         FROM colleges
         WHERE verification_status = 'verified'
         ORDER BY name ASC`
      ),
    ]);

    res.json({
      seasons,
      currentSeason,
      events: eventsRes.rows,
      overallStandings: overallRes.rows,
      gameStandings: gameRes.rows,
      eligibleColleges: verifiedCollegesRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Admin creates a new Nexus League season
router.post('/seasons', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(4).max(120),
      academicYear: z.string().trim().min(4).max(20),
      description: z.string().trim().max(500).optional().default(''),
      status: z.enum(['upcoming', 'active', 'completed']).default('upcoming'),
      pointsConfig: z.record(z.any()),
      startsAt: z.string().min(4),
      endsAt: z.string().min(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const slug = `${slugify(d.name)}-${Math.floor(100 + Math.random() * 900)}`;

    const season = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO league_seasons (slug, name, academic_year, description, status, points_config, starts_at, ends_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)
         RETURNING *`,
        [
          slug,
          d.name,
          d.academicYear,
          d.description,
          d.status,
          JSON.stringify(d.pointsConfig),
          new Date(d.startsAt).toISOString(),
          new Date(d.endsAt).toISOString(),
        ]
      );
      await recordAudit({
        actorId: req.user.id,
        action: 'league.season_created',
        entityType: 'league_season',
        entityId: ins.rows[0].id,
        metadata: { name: d.name },
        ipAddress: req.ip || '',
        tx,
      });
      return ins.rows[0];
    });
    res.status(201).json({ season });
  } catch (err) {
    next(err);
  }
});

// Admin updates transparent configurable points table
router.patch('/seasons/:id/points-config', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid season ID.' });
    }
    const pointsConfig = req.body?.pointsConfig;
    if (!pointsConfig || typeof pointsConfig !== 'object') {
      return res.status(400).json({ error: 'Valid pointsConfig object is required.' });
    }
    const upd = await query(
      `UPDATE league_seasons SET points_config = $1::jsonb WHERE id = $2 RETURNING *`,
      [JSON.stringify(pointsConfig), req.params.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Season not found.' });

    await recordAudit({
      actorId: req.user.id,
      action: 'league.points_config_updated',
      entityType: 'league_season',
      entityId: req.params.id,
      metadata: { pointsConfig },
      ipAddress: req.ip || '',
    });

    res.json({ season: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Admin/Organiser awards verified college placement points according to published rules
router.post(
  '/seasons/:id/record-placement',
  requireAuth,
  requireRole('admin', 'organiser'),
  async (req, res, next) => {
    try {
      const schema = z.object({
        collegeId: z.string().uuid(),
        gameSlug: z.string().min(1),
        placement: z.coerce.number().int().min(1).max(32),
        eventLabel: z.string().trim().min(2).max(120),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0].message });
      }
      const { collegeId, gameSlug, placement, eventLabel } = parsed.data;

      const [seasonRes, gameRes, collegeRes] = await Promise.all([
        query(`SELECT * FROM league_seasons WHERE id = $1`, [req.params.id]),
        query(`SELECT * FROM games WHERE slug = $1`, [gameSlug]),
        query(`SELECT * FROM colleges WHERE id = $1 AND verification_status = 'verified'`, [collegeId]),
      ]);
      if (seasonRes.rows.length === 0) return res.status(404).json({ error: 'Season not found.' });
      if (gameRes.rows.length === 0) return res.status(404).json({ error: 'Game not found.' });
      if (collegeRes.rows.length === 0) {
        return res.status(400).json({ error: 'Only verified colleges can earn Nexus League points.' });
      }

      const season = seasonRes.rows[0];
      const game = gameRes.rows[0];
      const rules = season.points_config?.[game.slug] || {
        '1': 100,
        '2': 70,
        '3': 50,
        '4': 30,
        participation: 10,
      };
      const awarded = Number(rules[String(placement)] ?? rules.participation ?? 10);
      const isWin = placement === 1 ? 1 : 0;
      const isPodium = placement <= 3 ? 1 : 0;

      await withTransaction(async (tx) => {
        // Update game-specific standing
        const gsRes = await tx.query(
          `SELECT * FROM league_standings
           WHERE season_id = $1 AND college_id = $2 AND game_id = $3`,
          [season.id, collegeId, game.id]
        );
        if (gsRes.rows.length === 0) {
          await tx.query(
            `INSERT INTO league_standings (season_id, college_id, game_id, total_points, events_played, wins, podiums, breakdown)
             VALUES ($1,$2,$3,$4,1,$5,$6,$7::jsonb)`,
            [
              season.id,
              collegeId,
              game.id,
              awarded,
              isWin,
              isPodium,
              JSON.stringify([{ eventLabel, placement, points: awarded }]),
            ]
          );
        } else {
          const prev = gsRes.rows[0];
          const history = Array.isArray(prev.breakdown) ? prev.breakdown : [];
          history.push({ eventLabel, placement, points: awarded });
          await tx.query(
            `UPDATE league_standings
             SET total_points = total_points + $1,
                 events_played = events_played + 1,
                 wins = wins + $2,
                 podiums = podiums + $3,
                 breakdown = $4::jsonb,
                 updated_at = NOW()
             WHERE id = $5`,
            [awarded, isWin, isPodium, JSON.stringify(history), prev.id]
          );
        }

        // Update overall institutional standing (game_id IS NULL)
        const ovRes = await tx.query(
          `SELECT * FROM league_standings
           WHERE season_id = $1 AND college_id = $2 AND game_id IS NULL`,
          [season.id, collegeId]
        );
        if (ovRes.rows.length === 0) {
          await tx.query(
            `INSERT INTO league_standings (season_id, college_id, game_id, total_points, events_played, wins, podiums, breakdown)
             VALUES ($1,$2,NULL,$3,1,$4,$5,$6::jsonb)`,
            [
              season.id,
              collegeId,
              awarded,
              isWin,
              isPodium,
              JSON.stringify({ [game.slug]: awarded }),
            ]
          );
        } else {
          const prev = ovRes.rows[0];
          const b = prev.breakdown && typeof prev.breakdown === 'object' ? { ...prev.breakdown } : {};
          b[game.slug] = Number(b[game.slug] || 0) + awarded;
          await tx.query(
            `UPDATE league_standings
             SET total_points = total_points + $1,
                 events_played = events_played + 1,
                 wins = wins + $2,
                 podiums = podiums + $3,
                 breakdown = $4::jsonb,
                 updated_at = NOW()
             WHERE id = $5`,
            [awarded, isWin, isPodium, JSON.stringify(b), prev.id]
          );
        }

        await recomputeSeasonRanks(tx, season.id);

        await recordAudit({
          actorId: req.user.id,
          action: 'league.points_awarded',
          entityType: 'league_season',
          entityId: season.id,
          metadata: { collegeId, gameSlug: game.slug, placement, awarded, eventLabel },
          ipAddress: req.ip || '',
          tx,
        });
      });

      res.json({ message: `Awarded ${awarded} points based on published season rules.` });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
