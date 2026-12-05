import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid, slugify } from '../utils/security.js';

const router = express.Router();

// Searchable College Directory
router.get('/', async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const params = [];
    const conds = [];
    if (status && ['verified', 'pending', 'rejected'].includes(String(status))) {
      params.push(String(status));
      conds.push(`c.verification_status = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      conds.push(
        `(c.name ILIKE $${params.length} OR c.short_name ILIKE $${params.length} OR c.city ILIKE $${params.length} OR c.club_name ILIKE $${params.length})`
      );
    }
    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const resRows = await query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM teams t WHERE t.college_id = c.id) AS team_count,
              (SELECT COUNT(*)::int FROM college_memberships cm WHERE cm.college_id = c.id AND cm.status = 'active') AS member_count,
              (SELECT COUNT(*)::int FROM recruitment_posts rp WHERE rp.college_id = c.id AND rp.status = 'open') AS open_recruitments
       FROM colleges c
       ${where}
       ORDER BY CASE WHEN c.verification_status = 'verified' THEN 0 ELSE 1 END, c.name ASC`,
      params
    );
    res.json({ colleges: resRows.rows });
  } catch (err) {
    next(err);
  }
});

// College Representative Dashboard (colleges user manages)
router.get('/me/managed', requireAuth, async (req, res, next) => {
  try {
    const colRes = await query(
      `SELECT c.*
       FROM colleges c
       JOIN college_memberships cm ON cm.college_id = c.id
       WHERE cm.user_id = $1 AND cm.member_type = 'club_admin' AND cm.status = 'active'
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    res.json({ colleges: colRes.rows });
  } catch (err) {
    next(err);
  }
});

// College Detail Page
router.get('/:slug', async (req, res, next) => {
  try {
    const colRes = await query(`SELECT * FROM colleges WHERE slug = $1`, [req.params.slug]);
    if (colRes.rows.length === 0) {
      return res.status(404).json({ error: 'College not found.' });
    }
    const college = colRes.rows[0];

    const [teamsRes, membersRes, recruitmentsRes, standingsRes, tournamentsRes] = await Promise.all([
      query(
        `SELECT t.*, g.slug AS game_slug, g.short_name AS game_name, u.display_name AS captain_name,
                (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id AND tm.status = 'active') AS active_members
         FROM teams t
         JOIN games g ON g.id = t.game_id
         JOIN users u ON u.id = t.captain_user_id
         WHERE t.college_id = $1
         ORDER BY g.sort_order ASC`,
        [college.id]
      ),
      query(
        `SELECT cm.*, u.display_name, p.gamer_id
         FROM college_memberships cm
         JOIN users u ON u.id = cm.user_id
         LEFT JOIN player_profiles p ON p.user_id = u.id
         WHERE cm.college_id = $1 AND cm.status = 'active'
         ORDER BY cm.member_type ASC, u.display_name ASC`,
        [college.id]
      ),
      query(
        `SELECT rp.*, g.short_name AS game_name, g.slug AS game_slug
         FROM recruitment_posts rp
         JOIN games g ON g.id = rp.game_id
         WHERE rp.college_id = $1 AND rp.status = 'open'
         ORDER BY rp.created_at DESC`,
        [college.id]
      ),
      query(
        `SELECT ls.*, s.name AS season_name, s.academic_year, g.short_name AS game_name
         FROM league_standings ls
         JOIN league_seasons s ON s.id = ls.season_id
         LEFT JOIN games g ON g.id = ls.game_id
         WHERE ls.college_id = $1
         ORDER BY s.starts_at DESC, ls.total_points DESC`,
        [college.id]
      ),
      query(
        `SELECT DISTINCT tr.id, tr.slug, tr.title, tr.starts_at, tr.status, g.short_name AS game_name
         FROM tournament_entries te
         JOIN tournaments tr ON tr.id = te.tournament_id
         JOIN games g ON g.id = tr.game_id
         JOIN teams t ON t.id = te.team_id
         WHERE t.college_id = $1
         ORDER BY tr.starts_at DESC
         LIMIT 15`,
        [college.id]
      ),
    ]);

    res.json({
      college,
      teams: teamsRes.rows,
      members: membersRes.rows,
      recruitments: recruitmentsRes.rows,
      leagueStandings: standingsRes.rows,
      tournaments: tournamentsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Submit college for platform verification (never auto-verified)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(4).max(140),
      shortName: z.string().trim().min(2).max(24),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      clubName: z.string().trim().min(3).max(120),
      description: z.string().trim().max(700).optional().default(''),
      website: z.string().trim().max(200).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const slug = `${slugify(d.shortName || d.name)}-${Math.floor(100 + Math.random() * 900)}`;

    const college = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO colleges (
           slug, name, short_name, city, state, club_name, description, website,
           verification_status, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9)
         RETURNING *`,
        [slug, d.name, d.shortName, d.city, d.state, d.clubName, d.description, d.website, req.user.id]
      );
      const col = ins.rows[0];

      await tx.query(
        `INSERT INTO college_memberships (college_id, user_id, member_type, status)
         VALUES ($1, $2, 'club_admin', 'active')`,
        [col.id, req.user.id]
      );

      await tx.query(
        `INSERT INTO user_roles (user_id, role, granted_by)
         VALUES ($1, 'college_rep', $1) ON CONFLICT DO NOTHING`,
        [req.user.id]
      );

      await recordAudit({
        actorId: req.user.id,
        action: 'college.submitted_for_verification',
        entityType: 'college',
        entityId: col.id,
        metadata: { name: d.name },
        ipAddress: req.ip || '',
        tx,
      });

      return col;
    });

    res.status(201).json({ college });
  } catch (err) {
    next(err);
  }
});

// College club admin updates college club details (never verification status)
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid college ID.' });
    }
    const adminCheck = await query(
      `SELECT 1 FROM college_memberships
       WHERE college_id = $1 AND user_id = $2 AND member_type = 'club_admin' AND status = 'active'`,
      [req.params.id, req.user.id]
    );
    if (adminCheck.rows.length === 0 && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only college club admins can update college information.' });
    }
    const schema = z.object({
      clubName: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().max(700).optional(),
      website: z.string().trim().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const upd = await query(
      `UPDATE colleges
       SET club_name = COALESCE($1, club_name),
           description = COALESCE($2, description),
           website = COALESCE($3, website),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [
        parsed.data.clubName ?? null,
        parsed.data.description ?? null,
        parsed.data.website ?? null,
        req.params.id,
      ]
    );
    res.json({ college: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Add enrolled student or external guest representative to college
router.post('/:id/members', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid college ID.' });
    }
    const adminCheck = await query(
      `SELECT 1 FROM college_memberships
       WHERE college_id = $1 AND user_id = $2 AND member_type = 'club_admin' AND status = 'active'`,
      [req.params.id, req.user.id]
    );
    if (adminCheck.rows.length === 0 && !req.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Only college club admins can manage college members.' });
    }

    const schema = z.object({
      gamerId: z.string().trim().min(4),
      memberType: z.enum(['enrolled_student', 'external_guest', 'club_admin']),
      studentIdRef: z.string().trim().max(60).optional().default(''),
      department: z.string().trim().max(80).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    if (parsed.data.memberType === 'enrolled_student' && !parsed.data.studentIdRef) {
      return res.status(400).json({
        error: 'Student roll / ID reference is required when adding an enrolled college student.',
      });
    }

    const playerRes = await query(
      `SELECT p.user_id, u.display_name
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE UPPER(p.gamer_id) = $1 AND u.status = 'active'`,
      [parsed.data.gamerId.toUpperCase()]
    );
    if (playerRes.rows.length === 0) {
      return res.status(404).json({ error: 'No player found with that Universal Gamer ID.' });
    }
    const target = playerRes.rows[0];

    const colRes = await query(`SELECT name, slug FROM colleges WHERE id = $1`, [req.params.id]);
    const col = colRes.rows[0];

    const upserted = await query(
      `INSERT INTO college_memberships (college_id, user_id, member_type, student_id_ref, department, status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       ON CONFLICT (college_id, user_id)
       DO UPDATE SET member_type = EXCLUDED.member_type,
                     student_id_ref = EXCLUDED.student_id_ref,
                     department = EXCLUDED.department,
                     status = 'active',
                     updated_at = NOW()
       RETURNING *`,
      [
        req.params.id,
        target.user_id,
        parsed.data.memberType,
        parsed.data.studentIdRef,
        parsed.data.department,
      ]
    );

    await notifyUser({
      userId: target.user_id,
      type: 'college_membership',
      title: `College Affiliation Added: ${col.name}`,
      body: `You were added to ${col.name} as ${parsed.data.memberType.replace(/_/g, ' ')}.`,
      link: `/colleges/${col.slug}`,
    });

    res.status(201).json({ membership: upserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
