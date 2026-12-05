import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { recordAudit } from '../services/audit.js';
import { notifyUser } from '../services/notifications.js';
import { isValidUuid } from '../utils/security.js';

const router = express.Router();

async function canManageTeam(teamId, userId, userRoles) {
  if (userRoles.includes('admin')) return true;
  const res = await query(
    `SELECT t.captain_user_id, t.college_id,
            EXISTS (
              SELECT 1 FROM team_members tm
              WHERE tm.team_id = t.id AND tm.user_id = $2
                AND tm.status = 'active' AND tm.role IN ('captain', 'coach', 'manager')
            ) AS is_team_staff,
            EXISTS (
              SELECT 1 FROM college_memberships cm
              WHERE cm.college_id = t.college_id AND cm.user_id = $2
                AND cm.status = 'active' AND cm.member_type = 'club_admin'
            ) AS is_college_admin
     FROM teams t
     WHERE t.id = $1`,
    [teamId, userId]
  );
  if (res.rows.length === 0) return false;
  const r = res.rows[0];
  return r.captain_user_id === userId || r.is_team_staff || r.is_college_admin;
}

// Public discovery of recruitment posts
router.get('/posts', async (req, res, next) => {
  try {
    const { game, paid, mode, search, status } = req.query;
    const params = [];
    const conditions = [];

    if (status === 'all') {
      // show all
    } else {
      conditions.push(`rp.status = 'open'`);
    }

    if (game) {
      params.push(String(game));
      conditions.push(`g.slug = $${params.length}`);
    }
    if (paid === 'true') {
      conditions.push(`rp.is_paid = TRUE`);
    } else if (paid === 'false') {
      conditions.push(`rp.is_paid = FALSE`);
    }
    if (mode && ['online', 'offline', 'hybrid'].includes(String(mode))) {
      params.push(String(mode));
      conditions.push(`rp.participation_mode = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(
        `(rp.title ILIKE $${params.length} OR rp.team_name ILIKE $${params.length} OR rp.required_role ILIKE $${params.length} OR COALESCE(c.name, '') ILIKE $${params.length})`
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const postsRes = await query(
      `SELECT rp.*, g.slug AS game_slug, g.short_name AS game_name, g.name AS game_full_name,
              t.slug AS team_slug, t.team_type,
              c.name AS college_name, c.slug AS college_slug, c.verification_status AS college_verified,
              u.display_name AS posted_by_name,
              (SELECT COUNT(*)::int FROM applications a WHERE a.post_id = rp.id AND a.status != 'withdrawn') AS application_count
       FROM recruitment_posts rp
       JOIN games g ON g.id = rp.game_id
       JOIN teams t ON t.id = rp.team_id
       LEFT JOIN colleges c ON c.id = rp.college_id
       JOIN users u ON u.id = rp.posted_by
       ${where}
       ORDER BY rp.created_at DESC
       LIMIT 60`,
      params
    );

    res.json({ posts: postsRes.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/posts/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recruitment post ID.' });
    }
    const postRes = await query(
      `SELECT rp.*, g.slug AS game_slug, g.short_name AS game_name, g.name AS game_full_name,
              t.slug AS team_slug, t.team_type, t.description AS team_description,
              c.name AS college_name, c.slug AS college_slug, c.city AS college_city,
              c.state AS college_state, c.verification_status AS college_verified,
              u.display_name AS posted_by_name
       FROM recruitment_posts rp
       JOIN games g ON g.id = rp.game_id
       JOIN teams t ON t.id = rp.team_id
       LEFT JOIN colleges c ON c.id = rp.college_id
       JOIN users u ON u.id = rp.posted_by
       WHERE rp.id = $1`,
      [req.params.id]
    );
    if (postRes.rows.length === 0) {
      return res.status(404).json({ error: 'Recruitment post not found.' });
    }
    res.json({ post: postRes.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Create recruitment post (team captain, coach, manager, or college admin)
router.post('/posts', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      teamId: z.string().uuid('Valid team selection is required.'),
      title: z.string().trim().min(4).max(120),
      requiredRole: z.string().trim().min(2).max(60),
      vacancies: z.coerce.number().int().min(1).max(15),
      minExperience: z.string().trim().max(240).optional().default(''),
      eligibilityRequirements: z.string().trim().max(400).optional().default(''),
      trialRequirements: z.string().trim().max(400).optional().default(''),
      applicationDeadline: z.string().min(4),
      participationMode: z.enum(['online', 'offline', 'hybrid']),
      isPaid: z.boolean(),
      compensationAmount: z.coerce.number().int().min(0).nullable().optional(),
      compensationCurrency: z.string().trim().max(8).optional().default('INR'),
      paymentFrequency: z.string().trim().max(60).optional().default(''),
      prizeSharingTerms: z.string().trim().max(300).optional().default(''),
      duration: z.string().trim().max(120).optional().default(''),
      additionalConditions: z.string().trim().max(600).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const allowed = await canManageTeam(d.teamId, req.user.id, req.user.roles);
    if (!allowed) {
      return res.status(403).json({
        error: 'Only team captains, staff, or college club admins can publish recruitment posts.',
      });
    }

    const teamRes = await query(`SELECT * FROM teams WHERE id = $1`, [d.teamId]);
    if (teamRes.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found.' });
    }
    const team = teamRes.rows[0];

    const ins = await query(
      `INSERT INTO recruitment_posts (
         team_id, college_id, game_id, posted_by, title, team_name, required_role,
         vacancies, min_experience, eligibility_requirements, trial_requirements,
         application_deadline, participation_mode, is_paid, compensation_amount,
         compensation_currency, payment_frequency, prize_sharing_terms, duration,
         additional_conditions
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING *`,
      [
        team.id,
        team.college_id,
        team.game_id,
        req.user.id,
        d.title,
        team.name,
        d.requiredRole,
        d.vacancies,
        d.minExperience,
        d.eligibilityRequirements,
        d.trialRequirements,
        new Date(d.applicationDeadline).toISOString(),
        d.participationMode,
        d.isPaid,
        d.isPaid ? d.compensationAmount ?? 0 : null,
        d.compensationCurrency,
        d.paymentFrequency,
        d.prizeSharingTerms,
        d.duration,
        d.additionalConditions,
      ]
    );

    await recordAudit({
      actorId: req.user.id,
      action: 'recruitment.post_created',
      entityType: 'recruitment_post',
      entityId: ins.rows[0].id,
      metadata: { teamId: team.id, title: d.title },
      ipAddress: req.ip || '',
    });

    res.status(201).json({ post: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Close or edit recruitment post
router.patch('/posts/:id', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid post ID.' });
    }
    const postRes = await query(`SELECT * FROM recruitment_posts WHERE id = $1`, [req.params.id]);
    if (postRes.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found.' });
    }
    const post = postRes.rows[0];
    const allowed = await canManageTeam(post.team_id, req.user.id, req.user.roles);
    if (!allowed) {
      return res.status(403).json({ error: 'Not authorised to modify this recruitment post.' });
    }

    const schema = z.object({
      status: z.enum(['open', 'closed', 'filled']).optional(),
      vacancies: z.coerce.number().int().min(1).max(15).optional(),
      title: z.string().trim().min(4).max(120).optional(),
      additionalConditions: z.string().trim().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const upd = await query(
      `UPDATE recruitment_posts
       SET status = COALESCE($1, status),
           vacancies = COALESCE($2, vacancies),
           title = COALESCE($3, title),
           additional_conditions = COALESCE($4, additional_conditions),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        parsed.data.status ?? null,
        parsed.data.vacancies ?? null,
        parsed.data.title ?? null,
        parsed.data.additionalConditions ?? null,
        post.id,
      ]
    );
    res.json({ post: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Player applies to a recruitment post using their Gamer Passport
router.post('/posts/:id/apply', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid recruitment post ID.' });
    }
    const postRes = await query(
      `SELECT rp.*, g.short_name AS game_name
       FROM recruitment_posts rp
       JOIN games g ON g.id = rp.game_id
       WHERE rp.id = $1`,
      [req.params.id]
    );
    if (postRes.rows.length === 0) {
      return res.status(404).json({ error: 'Recruitment post not found.' });
    }
    const post = postRes.rows[0];
    if (post.status !== 'open') {
      return res.status(400).json({ error: 'This recruitment opening is no longer accepting applications.' });
    }

    const playerRes = await query(`SELECT id, gamer_id FROM player_profiles WHERE user_id = $1`, [
      req.user.id,
    ]);
    if (playerRes.rows.length === 0) {
      return res.status(400).json({ error: 'Player Gamer Passport is required to apply.' });
    }
    const player = playerRes.rows[0];

    // Prevent duplicate active applications
    const dupRes = await query(
      `SELECT id FROM applications
       WHERE post_id = $1 AND player_id = $2 AND status != 'withdrawn'`,
      [post.id, player.id]
    );
    if (dupRes.rows.length > 0) {
      return res.status(409).json({
        error: 'You already have an active application for this recruitment opening.',
      });
    }

    const message = String(req.body?.message || '').trim().slice(0, 600);
    const ins = await query(
      `INSERT INTO applications (post_id, player_id, user_id, message)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [post.id, player.id, req.user.id, message]
    );

    await notifyUser({
      userId: post.posted_by,
      type: 'recruitment_application',
      title: `New Application for ${post.title}`,
      body: `${req.user.displayName} (${player.gamer_id}) applied using their Gamer Passport.`,
      link: '/recruitment/manage',
    });

    res.status(201).json({ application: ins.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Player withdraws own application
router.post('/applications/:id/withdraw', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid application ID.' });
    }
    const appRes = await query(`SELECT * FROM applications WHERE id = $1`, [req.params.id]);
    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    const appRow = appRes.rows[0];
    if (appRow.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only withdraw your own applications.' });
    }
    if (['accepted', 'withdrawn'].includes(appRow.status)) {
      return res.status(400).json({ error: `Cannot withdraw an application that is ${appRow.status}.` });
    }
    const upd = await query(
      `UPDATE applications SET status = 'withdrawn', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [appRow.id]
    );
    res.json({ application: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Organisation Recruitment Management Dashboard
router.get('/manage', requireAuth, async (req, res, next) => {
  try {
    const teamsRes = await query(
      `SELECT t.*, g.short_name AS game_name, c.name AS college_name
       FROM teams t
       JOIN games g ON g.id = t.game_id
       LEFT JOIN colleges c ON c.id = t.college_id
       WHERE t.captain_user_id = $1
          OR EXISTS (
            SELECT 1 FROM team_members tm
            WHERE tm.team_id = t.id AND tm.user_id = $1 AND tm.status = 'active'
              AND tm.role IN ('captain', 'coach', 'manager')
          )
          OR EXISTS (
            SELECT 1 FROM college_memberships cm
            WHERE cm.college_id = t.college_id AND cm.user_id = $1 AND cm.status = 'active'
              AND cm.member_type = 'club_admin'
          )
       ORDER BY t.created_at DESC`,
      [req.user.id]
    );

    const teamIds = teamsRes.rows.map((t) => t.id);
    let posts = [];
    let applications = [];
    let offers = [];

    if (teamIds.length > 0) {
      const [pRes, aRes, oRes] = await Promise.all([
        query(
          `SELECT rp.*, g.short_name AS game_name
           FROM recruitment_posts rp
           JOIN games g ON g.id = rp.game_id
           WHERE rp.team_id = ANY($1::uuid[])
           ORDER BY rp.created_at DESC`,
          [teamIds]
        ),
        query(
          `SELECT a.*, rp.title AS post_title, rp.team_id, rp.team_name, rp.game_id,
                  g.short_name AS game_name, p.gamer_id, p.city, p.state, p.wins, p.losses,
                  u.display_name AS player_name,
                  gp.in_game_username, gp.verification_status AS game_verification_status
           FROM applications a
           JOIN recruitment_posts rp ON rp.id = a.post_id
           JOIN games g ON g.id = rp.game_id
           JOIN player_profiles p ON p.id = a.player_id
           JOIN users u ON u.id = a.user_id
           LEFT JOIN game_profiles gp ON gp.player_id = p.id AND gp.game_id = rp.game_id
           WHERE rp.team_id = ANY($1::uuid[])
           ORDER BY a.created_at DESC`,
          [teamIds]
        ),
        query(
          `SELECT ro.*, t.name AS team_name, p.gamer_id, u.display_name AS player_name, g.short_name AS game_name
           FROM recruitment_offers ro
           JOIN teams t ON t.id = ro.team_id
           JOIN games g ON g.id = t.game_id
           JOIN player_profiles p ON p.id = ro.player_id
           JOIN users u ON u.id = ro.user_id
           WHERE ro.team_id = ANY($1::uuid[])
           ORDER BY ro.created_at DESC`,
          [teamIds]
        ),
      ]);
      posts = pRes.rows;
      applications = aRes.rows;
      offers = oRes.rows;
    }

    res.json({ teams: teamsRes.rows, posts, applications, offers });
  } catch (err) {
    next(err);
  }
});

// Organisation shortlists, schedules trials, or rejects application
router.patch('/applications/:id/status', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid application ID.' });
    }
    const schema = z.object({
      status: z.enum(['shortlisted', 'trial_scheduled', 'rejected']),
      reviewerNote: z.string().trim().max(400).optional().default(''),
      trialDetails: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const appRes = await query(
      `SELECT a.*, rp.team_id, rp.title AS post_title, rp.team_name
       FROM applications a
       JOIN recruitment_posts rp ON rp.id = a.post_id
       WHERE a.id = $1`,
      [req.params.id]
    );
    if (appRes.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }
    const appRow = appRes.rows[0];
    const allowed = await canManageTeam(appRow.team_id, req.user.id, req.user.roles);
    if (!allowed) {
      return res.status(403).json({ error: 'Not authorised to manage applications for this team.' });
    }

    const upd = await query(
      `UPDATE applications
       SET status = $1, reviewer_note = $2, trial_details = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [parsed.data.status, parsed.data.reviewerNote, parsed.data.trialDetails, appRow.id]
    );

    const statusTitles = {
      shortlisted: `Shortlisted by ${appRow.team_name}`,
      trial_scheduled: `Trial Invitation from ${appRow.team_name}`,
      rejected: `Application Update from ${appRow.team_name}`,
    };
    const bodyText =
      parsed.data.status === 'trial_scheduled' && parsed.data.trialDetails
        ? `Trial scheduled for ${appRow.post_title}: ${parsed.data.trialDetails}`
        : parsed.data.reviewerNote || `Your application for ${appRow.post_title} is now ${parsed.data.status.replace('_', ' ')}.`;

    await notifyUser({
      userId: appRow.user_id,
      type: `application_${parsed.data.status}`,
      title: statusTitles[parsed.data.status],
      body: bodyText,
      link: '/dashboard',
    });

    res.json({ application: upd.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Send formal recruitment offer (player must explicitly accept before joining roster)
router.post('/offers', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      applicationId: z.string().uuid().nullable().optional(),
      postId: z.string().uuid().nullable().optional(),
      teamId: z.string().uuid(),
      gamerId: z.string().trim().min(4),
      roleOffered: z.string().trim().min(2).max(40).default('player'),
      isPaid: z.boolean().default(false),
      compensationAmount: z.coerce.number().int().min(0).nullable().optional(),
      compensationCurrency: z.string().trim().max(8).default('INR'),
      paymentFrequency: z.string().trim().max(60).optional().default(''),
      duration: z.string().trim().max(120).optional().default(''),
      responsibilities: z.string().trim().max(500).optional().default(''),
      prizeDistribution: z.string().trim().max(300).optional().default(''),
      additionalTerms: z.string().trim().max(500).optional().default(''),
      status: z.enum(['draft', 'sent']).default('sent'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const d = parsed.data;
    const allowed = await canManageTeam(d.teamId, req.user.id, req.user.roles);
    if (!allowed) {
      return res.status(403).json({ error: 'Not authorised to send offers for this team.' });
    }

    const teamRes = await query(`SELECT * FROM teams WHERE id = $1`, [d.teamId]);
    if (teamRes.rows.length === 0) return res.status(404).json({ error: 'Team not found.' });
    const team = teamRes.rows[0];

    const playerRes = await query(
      `SELECT p.id AS player_id, p.user_id, p.gamer_id
       FROM player_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE UPPER(p.gamer_id) = $1 AND u.status = 'active'`,
      [d.gamerId.toUpperCase()]
    );
    if (playerRes.rows.length === 0) {
      return res.status(404).json({ error: 'Player with that Universal Gamer ID was not found.' });
    }
    const targetPlayer = playerRes.rows[0];

    // Distinguish enrolled student vs external guest vs independent free agent
    let affiliationType = 'independent_free_agent';
    if (team.team_type === 'college' && team.college_id) {
      const memRes = await query(
        `SELECT member_type FROM college_memberships
         WHERE college_id = $1 AND user_id = $2 AND status = 'active'`,
        [team.college_id, targetPlayer.user_id]
      );
      if (memRes.rows.length > 0 && memRes.rows[0].member_type === 'enrolled_student') {
        affiliationType = 'enrolled_student';
      } else {
        // Recruited non-student never automatically becomes enrolled student!
        affiliationType = 'external_guest';
      }
    }

    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    const offer = await withTransaction(async (tx) => {
      const ins = await tx.query(
        `INSERT INTO recruitment_offers (
           application_id, post_id, team_id, player_id, user_id, offered_by,
           role_offered, affiliation_type, is_paid, compensation_amount,
           compensation_currency, payment_frequency, duration, responsibilities,
           prize_distribution, additional_terms, status, expires_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         RETURNING *`,
        [
          d.applicationId ?? null,
          d.postId ?? null,
          team.id,
          targetPlayer.player_id,
          targetPlayer.user_id,
          req.user.id,
          d.roleOffered,
          affiliationType,
          d.isPaid,
          d.isPaid ? d.compensationAmount ?? 0 : null,
          d.compensationCurrency,
          d.paymentFrequency,
          d.duration,
          d.responsibilities,
          d.prizeDistribution,
          d.additionalTerms,
          d.status,
          expiresAt,
        ]
      );

      if (d.applicationId && d.status === 'sent') {
        await tx.query(
          `UPDATE applications SET status = 'offer_sent', updated_at = NOW() WHERE id = $1`,
          [d.applicationId]
        );
      }

      if (d.status === 'sent') {
        await notifyUser({
          userId: targetPlayer.user_id,
          type: 'recruitment_offer',
          title: `Roster Offer from ${team.name}`,
          body: d.isPaid
            ? `You received a paid ${d.roleOffered} offer (${d.compensationCurrency} ${d.compensationAmount || 0}). Review terms before accepting.`
            : `You received a ${d.roleOffered} roster offer (${affiliationType.replace(/_/g, ' ')}).`,
          link: '/dashboard',
          tx,
        });
      }

      return ins.rows[0];
    });

    res.status(201).json({ offer });
  } catch (err) {
    next(err);
  }
});

// Player accepts/rejects offer OR team withdraws offer
router.post('/offers/:id/respond', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid offer ID.' });
    }
    const action = String(req.body?.action || '');
    if (!['accepted', 'rejected', 'withdrawn', 'sent'].includes(action)) {
      return res.status(400).json({ error: 'Invalid offer action.' });
    }

    const offerRes = await query(
      `SELECT ro.*, t.name AS team_name, t.team_type, t.college_id
       FROM recruitment_offers ro
       JOIN teams t ON t.id = ro.team_id
       WHERE ro.id = $1`,
      [req.params.id]
    );
    if (offerRes.rows.length === 0) {
      return res.status(404).json({ error: 'Offer not found.' });
    }
    const offer = offerRes.rows[0];

    if (action === 'withdrawn' || action === 'sent') {
      const canManage = await canManageTeam(offer.team_id, req.user.id, req.user.roles);
      if (!canManage) {
        return res.status(403).json({ error: 'Only the offering team can send or withdraw offers.' });
      }
      const upd = await query(
        `UPDATE recruitment_offers SET status = $1 WHERE id = $2 RETURNING *`,
        [action, offer.id]
      );
      if (action === 'sent') {
        await notifyUser({
          userId: offer.user_id,
          type: 'recruitment_offer',
          title: `Roster Offer from ${offer.team_name}`,
          body: 'An official roster offer has been sent to your dashboard for review.',
          link: '/dashboard',
        });
      }
      return res.json({ offer: upd.rows[0] });
    }

    // Player response (accepted / rejected)
    if (offer.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the invited player can accept or reject this offer.' });
    }
    if (offer.status !== 'sent') {
      return res.status(400).json({ error: `This offer is currently ${offer.status} and cannot be answered.` });
    }
    if (offer.expires_at && new Date(offer.expires_at) < new Date()) {
      await query(`UPDATE recruitment_offers SET status = 'expired' WHERE id = $1`, [offer.id]);
      return res.status(400).json({ error: 'This offer has expired.' });
    }

    const updatedOffer = await withTransaction(async (tx) => {
      const upd = await tx.query(
        `UPDATE recruitment_offers
         SET status = $1, responded_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [action, offer.id]
      );

      if (offer.application_id) {
        await tx.query(
          `UPDATE applications SET status = $1, updated_at = NOW() WHERE id = $2`,
          [action === 'accepted' ? 'accepted' : 'rejected', offer.application_id]
        );
      }

      if (action === 'accepted') {
        const mappedTeamRole = ['captain', 'player', 'substitute', 'coach', 'manager'].includes(
          offer.role_offered.toLowerCase()
        )
          ? offer.role_offered.toLowerCase()
          : 'player';

        // Check existing active membership in team
        const existingTm = await tx.query(
          `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND status = 'active'`,
          [offer.team_id, req.user.id]
        );
        if (existingTm.rows.length === 0) {
          await tx.query(
            `INSERT INTO team_members (team_id, user_id, role, affiliation_type, status)
             VALUES ($1, $2, $3, $4, 'active')`,
            [offer.team_id, req.user.id, mappedTeamRole, offer.affiliation_type]
          );
        }

        // If college team & player has no college membership yet, add strictly as external_guest (never enrolled_student)
        if (offer.team_type === 'college' && offer.college_id && offer.affiliation_type === 'external_guest') {
          await tx.query(
            `INSERT INTO college_memberships (college_id, user_id, member_type, status)
             VALUES ($1, $2, 'external_guest', 'active')
             ON CONFLICT (college_id, user_id) DO NOTHING`,
            [offer.college_id, req.user.id]
          );
        }

        await notifyUser({
          userId: offer.offered_by,
          type: 'offer_accepted',
          title: `Offer Accepted: ${offer.team_name}`,
          body: `${req.user.displayName} accepted your roster offer and joined ${offer.team_name}.`,
          link: '/recruitment/manage',
          tx,
        });

        await recordAudit({
          actorId: req.user.id,
          action: 'recruitment.offer_accepted',
          entityType: 'recruitment_offer',
          entityId: offer.id,
          metadata: { teamId: offer.team_id, affiliationType: offer.affiliation_type },
          ipAddress: req.ip || '',
          tx,
        });
      }

      return upd.rows[0];
    });

    res.json({ offer: updatedOffer });
  } catch (err) {
    next(err);
  }
});

export default router;
