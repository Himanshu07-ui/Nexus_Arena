import express from 'express';
import { query } from '../db/index.js';

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const gamesRes = await query(
      `SELECT g.*,
              (SELECT COUNT(*)::int FROM tournaments t WHERE t.game_id = g.id AND t.status IN ('open', 'ongoing')) AS active_tournaments,
              (SELECT COUNT(*)::int FROM recruitment_posts rp WHERE rp.game_id = g.id AND rp.status = 'open') AS open_recruitments,
              (SELECT COUNT(*)::int FROM teams tm WHERE tm.game_id = g.id) AS registered_teams
       FROM games g
       WHERE g.is_active = TRUE
       ORDER BY g.sort_order ASC, g.name ASC`
    );
    res.json({ games: gamesRes.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const gameRes = await query(`SELECT * FROM games WHERE slug = $1 AND is_active = TRUE`, [
      req.params.slug,
    ]);
    if (gameRes.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found.' });
    }
    const game = gameRes.rows[0];

    const [tournamentsRes, recruitmentsRes, teamsRes, leaderboardRes, statsRes] = await Promise.all([
      query(
        `SELECT t.*, u.display_name AS organiser_name, c.name AS college_name,
                (SELECT COUNT(*)::int FROM tournament_entries te WHERE te.tournament_id = t.id AND te.status IN ('pending', 'approved')) AS entry_count
         FROM tournaments t
         JOIN users u ON u.id = t.organiser_id
         LEFT JOIN colleges c ON c.id = t.college_id
         WHERE t.game_id = $1 AND t.status != 'cancelled'
         ORDER BY t.starts_at ASC
         LIMIT 20`,
        [game.id]
      ),
      query(
        `SELECT rp.*, c.name AS college_name, c.slug AS college_slug, c.verification_status AS college_verified,
                t.slug AS team_slug, t.team_type
         FROM recruitment_posts rp
         JOIN teams t ON t.id = rp.team_id
         LEFT JOIN colleges c ON c.id = rp.college_id
         WHERE rp.game_id = $1 AND rp.status = 'open'
         ORDER BY rp.created_at DESC
         LIMIT 20`,
        [game.id]
      ),
      query(
        `SELECT t.*, c.name AS college_name, c.slug AS college_slug, u.display_name AS captain_name,
                (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id AND tm.status = 'active') AS member_count
         FROM teams t
         LEFT JOIN colleges c ON c.id = t.college_id
         JOIN users u ON u.id = t.captain_user_id
         WHERE t.game_id = $1
         ORDER BY t.created_at DESC
         LIMIT 24`,
        [game.id]
      ),
      query(
        `SELECT p.gamer_id, u.display_name, p.city, p.state, p.wins, p.losses,
                gp.in_game_username, gp.peak_rank, gp.verification_status
         FROM game_profiles gp
         JOIN player_profiles p ON p.id = gp.player_id
         JOIN users u ON u.id = p.user_id
         WHERE gp.game_id = $1 AND u.status = 'active'
         ORDER BY CASE WHEN gp.verification_status = 'verified' THEN 0 ELSE 1 END, p.wins DESC
         LIMIT 20`,
        [game.id]
      ),
      query(
        `SELECT
           (SELECT COUNT(*)::int FROM game_profiles gp WHERE gp.game_id = $1) AS linked_players,
           (SELECT COUNT(*)::int FROM game_profiles gp WHERE gp.game_id = $1 AND gp.verification_status = 'verified') AS verified_players,
           (SELECT COUNT(*)::int FROM teams tm WHERE tm.game_id = $1) AS total_teams,
           (SELECT COUNT(*)::int FROM tournaments tr WHERE tr.game_id = $1) AS total_tournaments`,
        [game.id]
      ),
    ]);

    res.json({
      game,
      tournaments: tournamentsRes.rows,
      recruitments: recruitmentsRes.rows,
      teams: teamsRes.rows,
      leaderboard: leaderboardRes.rows,
      stats: statsRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

export default router;
