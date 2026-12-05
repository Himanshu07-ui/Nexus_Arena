import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid, slugify } from '../utils/security.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { game, type, search } = req.query;
    const params = [];
    const conds = [];
    if (game) {
      params.push(String(game));
      conds.push(`g.slug = $${params.length}`);
    }
    if (type && ['independent', 'college'].includes(String(type))) {
      params.push(String(type));
      conds.push(`t.team_type = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      conds.push(`(t.name ILIKE $${params.length} OR t.tag ILIKE $${params.length})`);
    }
    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const teamsRes = await query(
      `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name,
              c.name AS college_name, c.slug AS college_slug, c.verification_status AS college_verified,
              u.display_name AS captain_name,
              (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id AND tm.status = 'active') AS active_members
       FROM teams t
       JOIN games g ON g.id = t.game_id
       LEFT JOIN colleges c ON c.id = t.college_id
       JOIN users u ON u.id = t.captain_user_id
       ${where}
       ORDER BY t.created_at DESC
       LIMIT 60`,
      params
    );
    res.json({ teams: teamsRes.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const teamRes = await query(
      `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name, g.name AS game_full_name,
              c.name AS college_name, c.slug AS college_slug, c.verification_status AS college_verified,
              u.display_name AS captain_name
       FROM teams t
       JOIN games g ON g.id = t.game_id
       LEFT JOIN colleges c ON c.id = t.college_id
       JOIN users u ON u.id = t.captain_user_id
       WHERE t.slug = $1`,
      [req.params.slug]
    );
    if (teamRes.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found.' });
    }
    const team = teamRes.rows[0];

    const [membersRes, historyRes, openPostsRes] = await Promise.all([
      query(
        `SELECT tm.*, u.display_name, p.gamer_id, p.city, p.state,
                gp.in_game_username, gp.verification_status AS game_verified
         FROM team_members tm
         JOIN users u ON u.id = tm.user_id
         LEFT JOIN player_profiles p ON p.user_id = u.id
         LEFT JOIN game_profiles gp ON gp.player_id = p.id AND gp.game_id = $2
         WHERE tm.team_id = $1
         ORDER BY CASE WHEN tm.status = 'active' THEN 0 ELSE 1 END, tm.joined_at ASC`,
        [team.id, team.game_id]
      ),
      query(
        `SELECT te.id, te.status, te.final_placement, te.total_points,
                tr.slug AS tournament_slug, tr.title AS tournament_title, tr.starts_at, tr.status AS tournament_status
         FROM tournament_entries te
         JOIN tournaments tr ON tr.id = te.tournament_id
         WHERE te.team_id = $1
         ORDER BY tr.starts_at DESC`,
        [team.id]
      ),
      query(
        `SELECT * FROM recruitment_posts WHERE team_id = $1 AND status = 'open' ORDER BY created_at DESC`,
        [team.id]
      ),
    ]);

    res.json({
      team,
      activeMembers: membersRes.rows.filter((m) => m.status === 'active'),
      invitedMembers: membersRes.rows.filter((m) => m.status === 'invited'),
      previousMembers: membersRes.rows.filter((m) => m.status === 'left' || m.status === 'removed'),
      tournamentHistory: historyRes.rows,
      openRecruitments: openPostsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(3).max(80),
      tag: z.string().trim().min(2).max(10).toUpperCase(),
      gameSlug: z.string().trim().min(1),
      teamType: z.enum(['independent', 'college']).default('independent'),
      collegeId: z.string().uuid().nullable().optional(),
      description: z.string().trim().max(500).optional().default(''),
      minSquadSize: z.coerce.number().int().min(1).max(12).optional(),
      maxSquadSize: z.coerce.number().int().min(1).max(15).optional(),
      isRecruiting: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;

    const gameRes = await query(`SELECT * FROM games WHERE slug = $1 AND is_active = TRUE`, [
      d.gameSlug,
    ]);
    if (gameRes.rows.length === 0) {
      return res.status(404).json({ error: 'Selected game not found.' });
    }
    const game = gameRes.rows[0];

    let affiliationType = 'independent_free_agent';
    if (d.teamType === 'college') {
      if (!d.collegeId) {
        return res.status(400).json({ error: 'College selection is required for a college team.' });
      }
      const memRes = await query(
        `SELECT member_type FROM college_memberships
         WHERE college_id = $1 AND user_id = $2 AND status = 'active'`,
        [d.collegeId, req.user.id]
      );
      const isClubAdmin =
        memRes.rows.some((r) => r.member_type === 'club_admin') ||
        req.user.roles.includes('admin');
      if (!isClubAdmin) {
        return res.status(403).json({
          error: 'Only verified/assigned college club admins can create an official college team.',
        });
      }
      affiliationType = 'enrolled_student';
    }

    const baseSlug = slugify(`${d.name}-${game.slug}`) || 'team';
    const slug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
    const minSize = d.minSquadSize ?? game.min_squad_size;
    const maxSize = Math.max(minSize, d.maxSquadSize ?? game.max_squad_size);

    const team = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO teams (
           slug, name, tag, team_type, college_id, game_id, captain_user_id,
           description, min_squad_size, max_squad_size, is_recruiting
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          slug,
          d.name,
          d.tag,
          d.teamType,
          d.teamType === 'college' ? d.collegeId : null,
          game.id,
          req.user.id,
          d.description,
          minSize,
          maxSize,
          d.isRecruiting,
        ]
      );
      const createdTeam = ins.rows[0];

      await tx.query(
        `INSERT INTO team_members (team_id, user_id, role, affiliation_type, status)
         VALUES ($1, $2, 'captain', $3, 'active')`,
        [createdTeam.id, req.user.id, affiliationType]
      );

      await tx.query(
        `INSERT INTO user_roles (user_id, role, granted_by)
         VALUES ($1, 'team_captain', $1) ON CONFLICT DO NOTHING`,
        [req.user.id]
      );

      await recordAudit({
        actorId: req.user.id,
        action: 'team.created',
        entityType: 'team',
        entityId: createdTeam.id,
        metadata: { name: d.name, gameSlug: game.slug, teamType: d.teamType },
        ipAddress: req.ip || '',
        tx,
      });

      return createdTeam;
    });

    res.status(201).json({ team });
  } catch (err) {
    next(err);
  }
});

// Invite player by Universal Gamer ID
router.post('/:id/invite', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid team ID.' });
    }
    const schema = z.object({
      gamerId: z.string().trim().min(4),
      role: z.enum(['player', 'substitute', 'coach', 'manager']).default('player'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const teamRes = await query(`SELECT * FROM teams WHERE id = $1`, [req.params.id]);
    if (teamRes.rows.length === 0) return res.status(404).json({ error: 'Team not found.' });
    const team = teamRes.rows[0];

    if (team.captain_user_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the team captain can invite players.' });
    }

    const playerRes = await query(
      `SELECT p.user_id, p.gamer_id, u.display_name
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE UPPER(p.gamer_id) = $1 AND u.status = 'active'`,
      [parsed.data.gamerId.toUpperCase()]
    );
    if (playerRes.rows.length === 0) {
      return res.status(404).json({ error: 'No active player found with that Gamer ID.' });
    }
    const target = playerRes.rows[0];

    const existing = await query(
      `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND status IN ('active', 'invited')`,
      [team.id, target.user_id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Player is already on this roster or has a pending invite.' });
    }

    let affiliation = 'independent_free_agent';
    if (team.team_type === 'college' && team.college_id) {
      const mem = await query(
        `SELECT member_type FROM college_memberships WHERE college_id = $1 AND user_id = $2 AND status = 'active'`,
        [team.college_id, target.user_id]
      );
      affiliation =
        mem.rows[0]?.member_type === 'enrolled_student' ? 'enrolled_student' : 'external_guest';
    }

    const ins = await query(
      `INSERT INTO team_members (team_id, user_id, role, affiliation_type, status)
       VALUES ($1, $2, $3, $4, 'invited')
       RETURNING *`,
      [team.id, target.user_id, parsed.data.role, affiliation]
    );

    await notifyUser({
      userId: target.user_id,
      type: 'team_invitation',
      title: `Team Invitation: ${team.name}`,
      body: `You were invited to join ${team.name} as ${parsed.data.role}. Accept or decline from your dashboard.`,
      link: `/teams/${team.slug}`,
    });

    res.status(201).json({ membership: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Invited player responds to team invitation
router.post('/:id/invitation-respond', requireAuth, async (req, res, next) => {
  try {
    const accept = Boolean(req.body?.accept);
    const invRes = await query(
      `SELECT * FROM team_members WHERE team_id = $1 AND user_id = $2 AND status = 'invited'`,
      [req.params.id, req.user.id]
    );
    if (invRes.rows.length === 0) {
      return res.status(404).json({ error: 'Pending team invitation not found.' });
    }
    const nextStatus = accept ? 'active' : 'left';
    const upd = await query(
      `UPDATE team_members
       SET status = $1,
           joined_at = CASE WHEN $1 = 'active' THEN NOW() ELSE joined_at END,
           left_at = CASE WHEN $1 = 'left' THEN NOW() ELSE NULL END
       WHERE id = $2
       RETURNING *`,
      [nextStatus, invRes.rows[0].id]
    );
    res.json({ membership: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Captain updates member role or removes member (preserving historical row)
router.patch('/:id/members/:memberId', requireAuth, async (req, res, next) => {
  try {
    const teamRes = await query(`SELECT * FROM teams WHERE id = $1`, [req.params.id]);
    if (teamRes.rows.length === 0) return res.status(404).json({ error: 'Team not found.' });
    const team = teamRes.rows[0];
    if (team.captain_user_id !== req.user.id && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only the team captain can manage roster members.' });
    }

    const schema = z.object({
      role: z.enum(['captain', 'player', 'substitute', 'coach', 'manager']).optional(),
      status: z.enum(['active', 'removed']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const upd = await query(
      `UPDATE team_members
       SET role = COALESCE($1, role),
           status = COALESCE($2, status),
           left_at = CASE WHEN $2 = 'removed' THEN NOW() ELSE left_at END
       WHERE id = $3 AND team_id = $4
       RETURNING *`,
      [parsed.data.role ?? null, parsed.data.status ?? null, req.params.memberId, team.id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Roster entry not found.' });
    res.json({ member: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
