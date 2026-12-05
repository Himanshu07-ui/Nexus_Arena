import express from 'express';
import { query } from '../db/index.js';

const router = express.Router();

// Real DB-backed public showcase data for Home Page (no fabricated live metrics)
router.get('/', async (_req, res, next) => {
  try {
    const [gamesRes, tournamentsRes, recruitmentsRes, playersRes, collegesRes, leagueRes] =
      await Promise.all([
        query(
          `SELECT g.*,
                  (SELECT COUNT(*)::int FROM tournaments t WHERE t.game_id = g.id AND t.status IN ('open','ongoing')) AS open_tournaments,
                  (SELECT COUNT(*)::int FROM recruitment_posts rp WHERE rp.game_id = g.id AND rp.status = 'open') AS open_recruitments
           FROM games g
           WHERE g.is_active = TRUE
           ORDER BY g.sort_order ASC`
        ),
        query(
          `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name, c.name AS college_name,
                  (SELECT COUNT(*)::int FROM tournament_entries te WHERE te.tournament_id = t.id AND te.status IN ('pending','approved')) AS entry_count
           FROM tournaments t
           JOIN games g ON g.id = t.game_id
           LEFT JOIN colleges c ON c.id = t.college_id
           WHERE t.status IN ('open', 'ongoing')
           ORDER BY t.starts_at ASC
           LIMIT 4`
        ),
        query(
          `SELECT rp.*, g.slug AS game_slug, g.short_name AS game_name,
                  c.name AS college_name, c.verification_status AS college_verified,
                  t.team_type
           FROM recruitment_posts rp
           JOIN games g ON g.id = rp.game_id
           JOIN teams t ON t.id = rp.team_id
           LEFT JOIN colleges c ON c.id = rp.college_id
           WHERE rp.status = 'open'
           ORDER BY rp.created_at DESC
           LIMIT 4`
        ),
        query(
          `SELECT p.gamer_id, u.display_name, p.city, p.state, p.primary_role, p.wins, p.losses,
                  p.recruitment_status, p.recruitment_visible,
                  ARRAY(
                    SELECT g.short_name FROM game_profiles gp
                    JOIN games g ON g.id = gp.game_id
                    WHERE gp.player_id = p.id AND gp.verification_status = 'verified'
                  ) AS verified_games
           FROM player_profiles p
           JOIN users u ON u.id = p.user_id
           WHERE u.status = 'active'
           ORDER BY p.wins DESC, p.created_at ASC
           LIMIT 4`
        ),
        query(
          `SELECT c.*,
                  (SELECT COUNT(*)::int FROM teams t WHERE t.college_id = c.id) AS team_count,
                  (SELECT COUNT(*)::int FROM recruitment_posts rp WHERE rp.college_id = c.id AND rp.status = 'open') AS open_recruitments
           FROM colleges c
           WHERE c.verification_status = 'verified'
           ORDER BY c.name ASC
           LIMIT 4`
        ),
        query(
          `SELECT ls.*, c.name AS college_name, c.short_name AS college_short_name, c.slug AS college_slug
           FROM league_standings ls
           JOIN colleges c ON c.id = ls.college_id
           JOIN league_seasons s ON s.id = ls.season_id
           WHERE s.status = 'active' AND ls.game_id IS NULL
           ORDER BY COALESCE(ls.rank, 999) ASC, ls.total_points DESC
           LIMIT 5`
        ),
      ]);

    res.json({
      games: gamesRes.rows,
      featuredTournaments: tournamentsRes.rows,
      openRecruitments: recruitmentsRes.rows,
      featuredPlayers: playersRes.rows.map((p) => ({
        ...p,
        recruitment_status: p.recruitment_visible ? p.recruitment_status : 'private',
      })),
      colleges: collegesRes.rows,
      leagueTopStandings: leagueRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
