import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { closeDb, initDb, query, withTransaction } from './index.js';
import { runMigrations } from './migrate.js';
import { getEvidenceStorageDir } from '../middleware/upload.js';
import { hashPassword, nextUniversalGamerId } from '../utils/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal valid PNG generator so seeded verification submissions have real inspectable PNG evidence files
function createSamplePngBuffer(r = 233, g = 226, b = 211) {
  const width = 320;
  const height = 180;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      const border = x < 12 || x > width - 13 || y < 12 || y > height - 13;
      const stripe = y > 52 && y < 74 && x > 24 && x < 220;
      const accent = y > 96 && y < 132 && x > 24 && x < 140;
      if (border) {
        raw[idx] = 37;
        raw[idx + 1] = 41;
        raw[idx + 2] = 35;
      } else if (stripe) {
        raw[idx] = 166;
        raw[idx + 1] = 94;
        raw[idx + 2] = 60;
      } else if (accent) {
        raw[idx] = 119;
        raw[idx + 1] = 123;
        raw[idx + 2] = 99;
      } else {
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
      }
    }
  }
  const compressed = zlib.deflateSync(raw);

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function seedDatabase() {
  await initDb();
  await runMigrations();

  const existingGames = await query(`SELECT COUNT(*)::int AS cnt FROM games`);
  if (existingGames.rows[0].cnt > 0 && !process.argv.includes('--force')) {
    console.log('[seed] Database already populated. Skipping seed.');
    return;
  }

  const passwordHash = await hashPassword('NexusArena@2026');
  const evidenceDir = getEvidenceStorageDir();

  await withTransaction(async (tx) => {
    // 1. Games (database-driven configuration)
    const gamesData = [
      {
        slug: 'efootball',
        name: 'eFootball',
        short_name: 'eFootball',
        publisher: 'KONAMI',
        platform: 'Mobile / Cross-Platform',
        description:
          'Precision 1v1 football simulation demanding tactical formation mastery, quick-counter discipline and composed finishing.',
        supported_formats: ['1v1 Knockout', 'Round-Robin League', 'Home & Away Aggregate'],
        default_squad_size: 1,
        min_squad_size: 1,
        max_squad_size: 1,
        identifier_label: 'Konami User ID',
        requires_uid: true,
        rules_summary:
          'Standard 10-minute match duration, Authentic or Dream Team squad caps as specified per event, stable ping check prior to kickoff, screenshot evidence required upon full time.',
        hero_image: '/images/game-efootball.svg',
        sort_order: 1,
      },
      {
        slug: 'bgmi',
        name: 'Battlegrounds Mobile India (BGMI)',
        short_name: 'BGMI',
        publisher: 'KRAFTON India',
        platform: 'Mobile (Android / iOS)',
        description:
          'India’s premier 4-player tactical battle royale circuit built on Erangel, Miramar, and Sanhok zone rotations and team survival.',
        supported_formats: ['Squad TPP (4v4x16)', 'Points Series', 'College Qualifiers'],
        default_squad_size: 4,
        min_squad_size: 4,
        max_squad_size: 6,
        identifier_label: 'BGMI Character ID',
        requires_uid: true,
        rules_summary:
          '4 active starters + up to 2 registered substitutes. Placement points + 1 point per finish. Strict emulator ban; mobile handheld devices only.',
        hero_image: '/images/game-bgmi.svg',
        sort_order: 2,
      },
      {
        slug: 'free-fire',
        name: 'Garena Free Fire',
        short_name: 'Free Fire',
        publisher: 'Garena',
        platform: 'Mobile (Android / iOS)',
        description:
          'Fast-tempo squad combat across Battle Royale and Clash Squad modes with explosive utility execution and sharp close-quarters discipline.',
        supported_formats: ['Squad Battle Royale', 'Clash Squad 4v4', 'Points Series'],
        default_squad_size: 4,
        min_squad_size: 4,
        max_squad_size: 5,
        identifier_label: 'Free Fire UID',
        requires_uid: true,
        rules_summary:
          'Registered Free Fire UID must match lobby entry. Clash Squad played Best-of-3 rounds; Battle Royale scored on official placement + kill matrix.',
        hero_image: '/images/game-freefire.svg',
        sort_order: 3,
      },
    ];

    const gameBySlug = {};
    for (const g of gamesData) {
      const res = await tx.query(
        `INSERT INTO games (
           slug, name, short_name, publisher, platform, description, supported_formats,
           default_squad_size, min_squad_size, max_squad_size, identifier_label, requires_uid,
           rules_summary, hero_image, sort_order
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING *`,
        [
          g.slug,
          g.name,
          g.short_name,
          g.publisher,
          g.platform,
          g.description,
          JSON.stringify(g.supported_formats),
          g.default_squad_size,
          g.min_squad_size,
          g.max_squad_size,
          g.identifier_label,
          g.requires_uid,
          g.rules_summary,
          g.hero_image,
          g.sort_order,
        ]
      );
      gameBySlug[g.slug] = res.rows[0];
    }

    // 2. Users across all roles
    async function createSeedUser({ email, displayName, city, state, primaryRole, roles, wins = 0, losses = 0, bio = '', recruitmentStatus = 'available' }) {
      const uRes = await tx.query(
        `INSERT INTO users (email, password_hash, display_name, email_verified, status)
         VALUES ($1, $2, $3, TRUE, 'active')
         RETURNING id, email, display_name`,
        [email, passwordHash, displayName]
      );
      const user = uRes.rows[0];
      for (const r of roles) {
        await tx.query(
          `INSERT INTO user_roles (user_id, role, granted_by) VALUES ($1, $2, $1) ON CONFLICT DO NOTHING`,
          [user.id, r]
        );
      }
      const gamerId = await nextUniversalGamerId(tx);
      const pRes = await tx.query(
        `INSERT INTO player_profiles (
           user_id, gamer_id, city, state, bio, primary_role, recruitment_status, recruitment_visible, wins, losses
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8,$9)
         RETURNING *`,
        [user.id, gamerId, city, state, bio, primaryRole, recruitmentStatus, wins, losses]
      );
      return { user, player: pRes.rows[0] };
    }

    const admin = await createSeedUser({
      email: 'admin@nexusarena.in',
      displayName: 'Vikramaditya Rao',
      city: 'Bengaluru',
      state: 'Karnataka',
      primaryRole: 'Platform Operations',
      roles: ['admin', 'reviewer', 'player'],
      bio: 'Nexus Arena platform governance and league operations.',
      recruitmentStatus: 'not_looking',
    });

    const reviewer = await createSeedUser({
      email: 'reviewer@nexusarena.in',
      displayName: 'Meera Deshmukh',
      city: 'Pune',
      state: 'Maharashtra',
      primaryRole: 'Verification Lead',
      roles: ['reviewer', 'player'],
      bio: 'Manual evidence reviewer for eFootball, BGMI, and Free Fire.',
      recruitmentStatus: 'not_looking',
    });

    const organiser = await createSeedUser({
      email: 'organiser@nexusarena.in',
      displayName: 'Siddharth Nair',
      city: 'Mumbai',
      state: 'Maharashtra',
      primaryRole: 'Tournament Director',
      roles: ['organiser', 'player'],
      bio: 'Independent tournament organiser hosting national online and Mumbai LAN brackets.',
      recruitmentStatus: 'not_looking',
    });

    const iitbRep = await createSeedUser({
      email: 'iitb.club@nexusarena.in',
      displayName: 'Aarav Kulkarni',
      city: 'Mumbai',
      state: 'Maharashtra',
      primaryRole: 'IGL / Club President',
      roles: ['college_rep', 'team_captain', 'player'],
      wins: 19,
      losses: 6,
      bio: 'President of IIT Bombay Gaming & Esports Society. Competing in BGMI & Nexus League.',
      recruitmentStatus: 'not_looking',
    });

    const dtuRep = await createSeedUser({
      email: 'dtu.club@nexusarena.in',
      displayName: 'Kabir Malhotra',
      city: 'New Delhi',
      state: 'Delhi',
      primaryRole: 'eFootball Captain',
      roles: ['college_rep', 'team_captain', 'player'],
      wins: 24,
      losses: 5,
      bio: 'DTU eSports Collective lead and Division 1 eFootball player.',
      recruitmentStatus: 'not_looking',
    });

    const nittRep = await createSeedUser({
      email: 'nitt.club@nexusarena.in',
      displayName: 'Karthik Subramanian',
      city: 'Tiruchirappalli',
      state: 'Tamil Nadu',
      primaryRole: 'Free Fire Strategist',
      roles: ['college_rep', 'team_captain', 'player'],
      wins: 16,
      losses: 7,
      bio: 'Coordinator at NIT Trichy Esports Wing.',
      recruitmentStatus: 'not_looking',
    });

    const captain = await createSeedUser({
      email: 'captain@nexusarena.in',
      displayName: 'Rohan Sharma',
      city: 'Hyderabad',
      state: 'Telangana',
      primaryRole: 'IGL & Assaulter',
      roles: ['team_captain', 'player'],
      wins: 28,
      losses: 8,
      bio: 'Captain of Deccan Five, semi-pro BGMI roster competing across South & West India.',
      recruitmentStatus: 'not_looking',
    });

    const player1 = await createSeedUser({
      email: 'player@nexusarena.in',
      displayName: 'Arjun Menon',
      city: 'Kochi',
      state: 'Kerala',
      primaryRole: 'eFootball 1v1 / BGMI Support',
      roles: ['player'],
      wins: 21,
      losses: 4,
      bio: 'Division 1 eFootball competitor and disciplined BGMI support player open to collegiate guest spots and paid rosters.',
      recruitmentStatus: 'available',
    });

    const player2 = await createSeedUser({
      email: 'ananya@nexusarena.in',
      displayName: 'Ananya Sen',
      city: 'Kolkata',
      state: 'West Bengal',
      primaryRole: 'Free Fire Rusher',
      roles: ['player'],
      wins: 17,
      losses: 6,
      bio: 'Aggressive entry fragger in Free Fire Clash Squad and BR. Consistent top-3 regional qualifier finishes.',
      recruitmentStatus: 'open_paid',
    });

    const player3 = await createSeedUser({
      email: 'devansh@nexusarena.in',
      displayName: 'Devansh Joshi',
      city: 'Ahmedabad',
      state: 'Gujarat',
      primaryRole: 'BGMI Sniper / Scout',
      roles: ['player'],
      wins: 14,
      losses: 9,
      bio: 'Long-range scout and DMR specialist seeking serious scrim squads.',
      recruitmentStatus: 'open_unpaid',
    });

    // 3. Game Profiles (showing per-game independent verification!)
    const gpArjunEfootball = (
      await tx.query(
        `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status, verified_at)
         VALUES ($1,$2,'Arjun_FC','849201736','India','Division 1 (Top 400)','Possession / 4-2-1-3','verified', NOW())
         RETURNING *`,
        [player1.player.id, gameBySlug['efootball'].id]
      )
    ).rows[0];

    const gpArjunBgmi = (
      await tx.query(
        `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status)
         VALUES ($1,$2,'NX_ArjunM','5194820134','India','Ace Dominator','Support / Medic','pending_review')
         RETURNING *`,
        [player1.player.id, gameBySlug['bgmi'].id]
      )
    ).rows[0];

    // Ananya verified in Free Fire
    await tx.query(
      `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status, verified_at)
       VALUES ($1,$2,'AnanyaFF','2194857102','India','Grandmaster CS','Primary Rusher','verified', NOW())`,
      [player2.player.id, gameBySlug['free-fire'].id]
    );

    const gpDevanshBgmi = (
      await tx.query(
        `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status)
         VALUES ($1,$2,'DevJoshi_IND','5391048219','India','Ace Master','Scout / Sniper','pending_review')
         RETURNING *`,
        [player3.player.id, gameBySlug['bgmi'].id]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status, verified_at)
       VALUES ($1,$2,'KabirDTU','772190441','India','Division 1','Quick Counter','verified', NOW())`,
      [dtuRep.player.id, gameBySlug['efootball'].id]
    );

    await tx.query(
      `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status, verified_at)
       VALUES ($1,$2,'Aarav_IITB','5129044112','India','Conqueror S3','IGL','verified', NOW())`,
      [iitbRep.player.id, gameBySlug['bgmi'].id]
    );

    await tx.query(
      `INSERT INTO game_profiles (player_id, game_id, in_game_username, public_player_id, region, peak_rank, preferred_role, verification_status, verified_at)
       VALUES ($1,$2,'RohanDeccan','5182940012','India','Ace Dominator','IGL / Entry','verified', NOW())`,
      [captain.player.id, gameBySlug['bgmi'].id]
    );

    // 4. Sample verification submissions + private PNG evidence files
    const png1 = createSamplePngBuffer(233, 226, 211);
    const png2 = createSamplePngBuffer(246, 242, 233);
    const evFiles = [
      { key: `seed-${crypto.randomUUID()}.png`, buf: png1 },
      { key: `seed-${crypto.randomUUID()}.png`, buf: png2 },
      { key: `seed-${crypto.randomUUID()}.png`, buf: png1 },
      { key: `seed-${crypto.randomUUID()}.png`, buf: png2 },
      { key: `seed-${crypto.randomUUID()}.png`, buf: png1 },
      { key: `seed-${crypto.randomUUID()}.png`, buf: png2 },
    ];
    for (const f of evFiles) {
      fs.writeFileSync(path.join(evidenceDir, f.key), f.buf);
    }

    // Verified submission for Arjun eFootball
    const subVerified = (
      await tx.query(
        `INSERT INTO verification_submissions (
           game_profile_id, player_id, game_id, submitted_username, submitted_player_id, notes, status, reviewed_at, reviewed_by
         ) VALUES ($1,$2,$3,'Arjun_FC','849201736','Division 1 season badge and recent 10-match log attached.','verified', NOW(), $4)
         RETURNING id`,
        [gpArjunEfootball.id, player1.player.id, gameBySlug['efootball'].id, reviewer.user.id]
      )
    ).rows[0];
    await tx.query(
      `INSERT INTO verification_evidence (submission_id, evidence_type, storage_key, original_filename, mime_type, file_size)
       VALUES ($1, 'profile_screenshot', $2, 'efootball-profile.png', 'image/png', $3),
              ($1, 'match_history', $4, 'efootball-matches.png', 'image/png', $5)`,
      [subVerified.id, evFiles[0].key, png1.length, evFiles[1].key, png2.length]
    );
    await tx.query(
      `INSERT INTO verification_reviews (submission_id, reviewer_id, decision, explanation)
       VALUES ($1, $2, 'verified', 'Konami User ID 849201736 and Division 1 match record confirmed.')`,
      [subVerified.id, reviewer.user.id]
    );

    // Pending review submissions for Reviewer Queue
    const subPending1 = (
      await tx.query(
        `INSERT INTO verification_submissions (
           game_profile_id, player_id, game_id, submitted_username, submitted_player_id, notes, status
         ) VALUES ($1,$2,$3,'NX_ArjunM','5194820134','BGMI Career results from recent collegiate scrims.','pending_review')
         RETURNING id`,
        [gpArjunBgmi.id, player1.player.id, gameBySlug['bgmi'].id]
      )
    ).rows[0];
    await tx.query(
      `INSERT INTO verification_evidence (submission_id, evidence_type, storage_key, original_filename, mime_type, file_size)
       VALUES ($1, 'profile_screenshot', $2, 'bgmi-arjun-profile.png', 'image/png', $3),
              ($1, 'match_history', $4, 'bgmi-arjun-history.png', 'image/png', $5)`,
      [subPending1.id, evFiles[2].key, png1.length, evFiles[3].key, png2.length]
    );

    const subPending2 = (
      await tx.query(
        `INSERT INTO verification_submissions (
           game_profile_id, player_id, game_id, submitted_username, submitted_player_id, notes, status
         ) VALUES ($1,$2,$3,'DevJoshi_IND','5391048219','Updated IGN after team transfer.','pending_review')
         RETURNING id`,
        [gpDevanshBgmi.id, player3.player.id, gameBySlug['bgmi'].id]
      )
    ).rows[0];
    await tx.query(
      `INSERT INTO verification_evidence (submission_id, evidence_type, storage_key, original_filename, mime_type, file_size)
       VALUES ($1, 'profile_screenshot', $2, 'bgmi-devansh-profile.png', 'image/png', $3),
              ($1, 'match_history', $4, 'bgmi-devansh-history.png', 'image/png', $5)`,
      [subPending2.id, evFiles[4].key, png1.length, evFiles[5].key, png2.length]
    );

    // 5. Colleges
    const iitb = (
      await tx.query(
        `INSERT INTO colleges (slug, name, short_name, city, state, club_name, description, website, verification_status, verified_by, verified_at, created_by)
         VALUES ('iit-bombay','Indian Institute of Technology Bombay','IIT Bombay','Mumbai','Maharashtra','IITB Gaming & Esports Society',
         'Student-led competitive esports wing fielding structured squads across BGMI, eFootball, and Free Fire in national intercollege circuits.',
         'https://iitb.ac.in','verified',$1,NOW(),$2)
         RETURNING *`,
        [admin.user.id, iitbRep.user.id]
      )
    ).rows[0];

    const dtu = (
      await tx.query(
        `INSERT INTO colleges (slug, name, short_name, city, state, club_name, description, website, verification_status, verified_by, verified_at, created_by)
         VALUES ('dtu-delhi','Delhi Technological University','DTU Delhi','New Delhi','Delhi','DTU Vanguard Esports',
         'Competitive collegiate club focused on disciplined 1v1 football simulation and North Zone battle royale qualifiers.',
         'https://dtu.ac.in','verified',$1,NOW(),$2)
         RETURNING *`,
        [admin.user.id, dtuRep.user.id]
      )
    ).rows[0];

    const nitt = (
      await tx.query(
        `INSERT INTO colleges (slug, name, short_name, city, state, club_name, description, website, verification_status, verified_by, verified_at, created_by)
         VALUES ('nit-trichy','National Institute of Technology Tiruchirappalli','NIT Trichy','Tiruchirappalli','Tamil Nadu','NITT Apex Esports Wing',
         'South India collegiate esports contingent competing across Pragyan LAN events and Nexus League seasons.',
         'https://nitt.edu','verified',$1,NOW(),$2)
         RETURNING *`,
        [admin.user.id, nittRep.user.id]
      )
    ).rows[0];

    const bits = (
      await tx.query(
        `INSERT INTO colleges (slug, name, short_name, city, state, club_name, description, website, verification_status, verified_by, verified_at, created_by)
         VALUES ('bits-pilani','BITS Pilani','BITS Pilani','Pilani','Rajasthan','BITS Arena Collective',
         'Collegiate gaming federation organizing annual BOSM esports invitational and Nexus League rosters.',
         'https://bits-pilani.ac.in','verified',$1,NOW(),$1)
         RETURNING *`,
        [admin.user.id]
      )
    ).rows[0];

    // Pending college for Admin verification queue
    await tx.query(
      `INSERT INTO colleges (slug, name, short_name, city, state, club_name, description, verification_status, created_by)
       VALUES ('mit-manipal','Manipal Institute of Technology','MIT Manipal','Manipal','Karnataka','MIT Vanguard Gaming Club',
       'Official campus esports collective seeking Nexus Arena institutional verification for Season 1.',
       'pending',$1)`,
      [organiser.user.id]
    );

    // College memberships (distinguishing club_admin/enrolled_student vs external_guest)
    await tx.query(
      `INSERT INTO college_memberships (college_id, user_id, member_type, student_id_ref, department, status)
       VALUES
         ($1, $2, 'club_admin', 'IITB-23B1042', 'Computer Science', 'active'),
         ($3, $4, 'club_admin', 'DTU-2K22-EC-089', 'Electronics', 'active'),
         ($5, $6, 'club_admin', 'NITT-106122041', 'Mechanical', 'active'),
         ($1, $7, 'external_guest', '', 'Invited Guest Representative', 'active')`,
      [iitb.id, iitbRep.user.id, dtu.id, dtuRep.user.id, nitt.id, nittRep.user.id, player1.user.id]
    );

    // 6. Teams (College + Independent)
    const teamIitbBgmi = (
      await tx.query(
        `INSERT INTO teams (slug, name, tag, team_type, college_id, game_id, captain_user_id, description, min_squad_size, max_squad_size, is_recruiting)
         VALUES ('iitb-phoenix-bgmi','IITB Phoenix','IITB','college',$1,$2,$3,'Official IIT Bombay BGMI squad competing in Nexus League and national qualifiers.',4,6,TRUE)
         RETURNING *`,
        [iitb.id, gameBySlug['bgmi'].id, iitbRep.user.id]
      )
    ).rows[0];

    const teamDtuEfootball = (
      await tx.query(
        `INSERT INTO teams (slug, name, tag, team_type, college_id, game_id, captain_user_id, description, min_squad_size, max_squad_size, is_recruiting)
         VALUES ('dtu-vanguard-efootball','DTU Vanguard 1v1','DTUV','college',$1,$2,$3,'DTU Delhi eFootball representative division.',1,2,FALSE)
         RETURNING *`,
        [dtu.id, gameBySlug['efootball'].id, dtuRep.user.id]
      )
    ).rows[0];

    const teamNittFf = (
      await tx.query(
        `INSERT INTO teams (slug, name, tag, team_type, college_id, game_id, captain_user_id, description, min_squad_size, max_squad_size, is_recruiting)
         VALUES ('nitt-apex-ff','NITT Apex Free Fire','NITT','college',$1,$2,$3,'NIT Trichy Free Fire Clash Squad and BR unit.',4,5,TRUE)
         RETURNING *`,
        [nitt.id, gameBySlug['free-fire'].id, nittRep.user.id]
      )
    ).rows[0];

    const teamDeccan = (
      await tx.query(
        `INSERT INTO teams (slug, name, tag, team_type, college_id, game_id, captain_user_id, description, min_squad_size, max_squad_size, is_recruiting)
         VALUES ('deccan-five-bgmi','Deccan Five','DC5','independent',NULL,$1,$2,'Hyderabad-based independent BGMI roster competing in Tier-1 Indian scrims and open majors.',4,6,TRUE)
         RETURNING *`,
        [gameBySlug['bgmi'].id, captain.user.id]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO team_members (team_id, user_id, role, affiliation_type, status)
       VALUES
         ($1, $2, 'captain', 'enrolled_student', 'active'),
         ($3, $4, 'captain', 'enrolled_student', 'active'),
         ($5, $6, 'captain', 'enrolled_student', 'active'),
         ($7, $8, 'captain', 'independent_free_agent', 'active'),
         ($7, $9, 'player', 'independent_free_agent', 'active')`,
      [
        teamIitbBgmi.id,
        iitbRep.user.id,
        teamDtuEfootball.id,
        dtuRep.user.id,
        teamNittFf.id,
        nittRep.user.id,
        teamDeccan.id,
        captain.user.id,
        player3.user.id,
      ]
    );

    // 7. Recruitment Posts (paid independent + college external guest + unpaid)
    const deadlineFuture = new Date(Date.now() + 21 * 24 * 3600 * 1000).toISOString();
    const post1 = (
      await tx.query(
        `INSERT INTO recruitment_posts (
           team_id, college_id, game_id, posted_by, title, team_name, required_role,
           vacancies, min_experience, eligibility_requirements, trial_requirements,
           application_deadline, participation_mode, is_paid, compensation_amount,
           compensation_currency, payment_frequency, prize_sharing_terms, duration, additional_conditions
         ) VALUES (
           $1, NULL, $2, $3, 'Support / Secondary Assaulter — Paid Roster Slot', 'Deccan Five',
           'Support / Assaulter', 1, 'Ace Dominator or 2+ Tier-2 scrim seasons',
           'Verified BGMI profile on Nexus Arena. Available 8:00 PM – 11:30 PM IST.',
           'Three evening custom lobby scrims evaluated on comms and survival utility.',
           $4, 'online', TRUE, 15000, 'INR', 'Monthly Stipend',
           '70% squad equal split / 30% org operations after event payout.',
           '6-Month Competitive Split', 'No emulator use. Recorded POV required during trials.'
         ) RETURNING *`,
        [teamDeccan.id, gameBySlug['bgmi'].id, captain.user.id, deadlineFuture]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO recruitment_posts (
         team_id, college_id, game_id, posted_by, title, team_name, required_role,
         vacancies, min_experience, eligibility_requirements, trial_requirements,
         application_deadline, participation_mode, is_paid, compensation_amount,
         compensation_currency, payment_frequency, prize_sharing_terms, duration, additional_conditions
       ) VALUES (
         $1, $2, $3, $4, 'BGMI Entry Fragger — College & External Guest Eligible', 'IITB Phoenix',
         'Entry Fragger', 1, 'Minimum 1 collegiate or open qualifier top-8 finish',
         'Open to IIT Bombay enrolled students and external guest representatives.',
         'Two Erangel/Miramar trial rooms scheduled with IITB Gaming captain.',
         $5, 'hybrid', FALSE, NULL, 'INR', '',
         '100% prize pool shared equally among active playing five.',
         'Nexus League Season 1', 'External guests represent the team with explicit Guest badge.'
       )`,
      [teamIitbBgmi.id, iitb.id, gameBySlug['bgmi'].id, iitbRep.user.id, deadlineFuture]
    );

    await tx.query(
      `INSERT INTO recruitment_posts (
         team_id, college_id, game_id, posted_by, title, team_name, required_role,
         vacancies, min_experience, eligibility_requirements, trial_requirements,
         application_deadline, participation_mode, is_paid, compensation_amount,
         compensation_currency, payment_frequency, prize_sharing_terms, duration, additional_conditions
       ) VALUES (
         $1, $2, $3, $4, 'Clash Squad Rusher — NITT Apex', 'NITT Apex Free Fire',
         'Primary Rusher', 2, 'Heroic / Grandmaster rank in Clash Squad',
         'Verified Free Fire UID required. Open to free agents across South India for guest slot.',
         'Best-of-3 Clash Squad evaluation match.',
         $5, 'online', TRUE, 6000, 'INR', 'Per Tournament Split',
         '80% player split / 20% college club equipment fund.',
         '3 Months', 'Must attend weekend practice sessions.'
       )`,
      [teamNittFf.id, nitt.id, gameBySlug['free-fire'].id, nittRep.user.id, deadlineFuture]
    );

    // Seed an application & formal offer for Arjun so player dashboard immediately demonstrates the offer workflow!
    const seedApp = (
      await tx.query(
        `INSERT INTO applications (post_id, player_id, user_id, message, status)
         VALUES ($1, $2, $3, 'Consistent support anchor with verified Nexus passport and evening scrim availability.', 'offer_sent')
         RETURNING id`,
        [post1.id, player1.player.id, player1.user.id]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO recruitment_offers (
         application_id, post_id, team_id, player_id, user_id, offered_by,
         role_offered, affiliation_type, is_paid, compensation_amount, compensation_currency,
         payment_frequency, duration, responsibilities, prize_distribution, additional_terms, status, expires_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6, 'Support', 'independent_free_agent', TRUE, 15000, 'INR',
         'Monthly Stipend', '6-Month Competitive Split',
         'Evening scrims 4 days/week, VOD review, Nexus Arena official qualifiers.',
         '70% split equally among active 4 starters.',
         'Manual stipend settlement handled directly between team and player (off-platform).',
         'sent', $7
       )`,
      [seedApp.id, post1.id, teamDeccan.id, player1.player.id, player1.user.id, captain.user.id, deadlineFuture]
    );

    // 8. Nexus League Season 1 (flagship intercollege championship)
    const pointsConfig = {
      efootball: { '1': 100, '2': 70, '3': 50, '4': 35, participation: 15 },
      bgmi: { '1': 150, '2': 110, '3': 80, '4': 55, participation: 20 },
      'free-fire': { '1': 150, '2': 110, '3': 80, '4': 55, participation: 20 },
    };

    const season1 = (
      await tx.query(
        `INSERT INTO league_seasons (slug, name, academic_year, description, status, points_config, starts_at, ends_at)
         VALUES ('nexus-league-season-1','Nexus League — Season 01','2026-27',
         'India’s unified intercollege championship combining 1v1 eFootball, BGMI Squads, and Free Fire Squads into one institutional points table.',
         'active', $1::jsonb, $2, $3)
         RETURNING *`,
        [
          JSON.stringify(pointsConfig),
          new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString(),
          new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString(),
        ]
      )
    ).rows[0];

    const evEfootball = (
      await tx.query(
        `INSERT INTO league_events (season_id, game_id, name, format, status, starts_at)
         VALUES ($1,$2,'Nexus League — eFootball 1v1 Championship','solo_1v1','ongoing', NOW())
         RETURNING *`,
        [season1.id, gameBySlug['efootball'].id]
      )
    ).rows[0];

    const evBgmi = (
      await tx.query(
        `INSERT INTO league_events (season_id, game_id, name, format, status, starts_at)
         VALUES ($1,$2,'Nexus League — BGMI Collegiate Squad Series','squad','ongoing', NOW())
         RETURNING *`,
        [season1.id, gameBySlug['bgmi'].id]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO league_events (season_id, game_id, name, format, status, starts_at)
       VALUES ($1,$2,'Nexus League — Free Fire Intercollege Cup','squad','upcoming', $3)`,
      [season1.id, gameBySlug['free-fire'].id, new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString()]
    );

    // Seed transparent season standings for verified colleges
    const standingsSeed = [
      { college: iitb, total: 220, played: 2, wins: 1, podiums: 2, rank: 1, breakdown: { bgmi: 150, efootball: 70 } },
      { college: dtu, total: 180, played: 2, wins: 1, podiums: 2, rank: 2, breakdown: { efootball: 100, bgmi: 80 } },
      { college: nitt, total: 165, played: 2, wins: 0, podiums: 1, rank: 3, breakdown: { bgmi: 110, 'free-fire': 55 } },
      { college: bits, total: 105, played: 2, wins: 0, podiums: 1, rank: 4, breakdown: { efootball: 50, bgmi: 55 } },
    ];
    for (const s of standingsSeed) {
      await tx.query(
        `INSERT INTO league_standings (season_id, college_id, game_id, total_points, events_played, wins, podiums, breakdown, rank)
         VALUES ($1, $2, NULL, $3, $4, $5, $6, $7::jsonb, $8)`,
        [season1.id, s.college.id, s.total, s.played, s.wins, s.podiums, JSON.stringify(s.breakdown), s.rank]
      );
    }

    // 9. Tournaments (eFootball 1v1 Knockout, BGMI Points Series, Free Fire Clash Squad)
    const regDeadline1 = new Date(Date.now() + 12 * 24 * 3600 * 1000).toISOString();
    const startsAt1 = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();

    const tEfootball = (
      await tx.query(
        `INSERT INTO tournaments (
           slug, title, game_id, organiser_id, league_event_id, format, bracket_type,
           participation_mode, location, max_participants, squad_size, entry_fee_inr,
           prize_pool_inr, prize_breakdown, rules, registration_deadline, starts_at, status
         ) VALUES (
           'india-efootball-masters-open','India eFootball Masters — 1v1 Knockout',
           $1, $2, $3, 'solo_1v1', 'knockout', 'online', 'Online (India Servers)',
           32, 1, 0, 25000, '1st: ₹15,000 | 2nd: ₹7,000 | 3rd: ₹3,000',
           '10-minute matches, Standard Pass Level, Screenshot evidence required within 15 minutes of full time.',
           $4, $5, 'ongoing'
         ) RETURNING *`,
        [gameBySlug['efootball'].id, organiser.user.id, evEfootball.id, regDeadline1, startsAt1]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO tournaments (
         slug, title, game_id, organiser_id, college_id, league_event_id, format, bracket_type,
         participation_mode, location, max_participants, squad_size, entry_fee_inr,
         prize_pool_inr, prize_breakdown, rules, registration_deadline, starts_at, status
       ) VALUES (
         'nexus-bgmi-collegiate-series','Nexus BGMI Collegiate Squad Series',
         $1, $2, $3, $4, 'squad', 'points', 'hybrid', 'Online Qualifiers + Mumbai LAN Finals',
         16, 4, 0, 75000, '1st: ₹40,000 | 2nd: ₹20,000 | 3rd: ₹15,000',
         '4-player mobile rosters only. Official placement + finish points matrix. Anti-cheat recording mandatory in finals.',
         $5, $6, 'open'
       )`,
      [gameBySlug['bgmi'].id, organiser.user.id, iitb.id, evBgmi.id, regDeadline1, startsAt1]
    );

    await tx.query(
      `INSERT INTO tournaments (
         slug, title, game_id, organiser_id, format, bracket_type,
         participation_mode, location, max_participants, squad_size, entry_fee_inr,
         prize_pool_inr, prize_breakdown, rules, registration_deadline, starts_at, status
       ) VALUES (
         'south-zone-free-fire-invitational','South Zone Free Fire Clash Squad Invitational',
         $1, $2, 'squad', 'round_robin', 'online', 'Online (India)',
         16, 4, 250, 30000, '1st: ₹18,000 | 2nd: ₹8,000 | 3rd: ₹4,000',
         'Clash Squad Best-of-3 group stage followed by top-4 single elimination.',
         $3, $4, 'open'
       )`,
      [gameBySlug['free-fire'].id, organiser.user.id, regDeadline1, startsAt1]
    );

    // Seed entries & match with confirmation workflow inside India eFootball Masters
    const entry1 = (
      await tx.query(
        `INSERT INTO tournament_entries (tournament_id, user_id, player_id, status, seed)
         VALUES ($1, $2, $3, 'approved', 1) RETURNING id`,
        [tEfootball.id, player1.user.id, player1.player.id]
      )
    ).rows[0];

    const entry2 = (
      await tx.query(
        `INSERT INTO tournament_entries (tournament_id, user_id, player_id, status, seed)
         VALUES ($1, $2, $3, 'approved', 2) RETURNING id`,
        [tEfootball.id, dtuRep.user.id, dtuRep.player.id]
      )
    ).rows[0];

    const m1 = (
      await tx.query(
        `INSERT INTO matches (tournament_id, round_number, round_label, match_number, entry_a_id, entry_b_id, scheduled_at, status)
         VALUES ($1, 1, 'Quarterfinal', 1, $2, $3, NOW(), 'awaiting_confirmation')
         RETURNING id`,
        [tEfootball.id, entry1.id, entry2.id]
      )
    ).rows[0];

    await tx.query(
      `INSERT INTO match_results (match_id, submitted_by, score_a, score_b, winner_entry_id, notes, confirmation_status, is_active)
       VALUES ($1, $2, 3, 2, $3, 'Full time 3-2 after 90+2 counter goal.', 'pending_opponent', TRUE)`,
      [m1.id, player1.user.id, entry1.id]
    );

    // 10. Achievements
    await tx.query(
      `INSERT INTO player_achievements (player_id, game_id, title, event_name, placement, verified)
       VALUES
         ($1, $2, 'Division 1 Regional Qualifier Winner', 'West-South eFootball Open', '1st Place', TRUE),
         ($3, $4, 'Clash Squad MVP', 'Kolkata Collegiate Open', '2nd Place', TRUE)`,
      [player1.player.id, gameBySlug['efootball'].id, player2.player.id, gameBySlug['free-fire'].id]
    );

    // 11. Notifications
    await tx.query(
      `INSERT INTO notifications (user_id, type, title, body, link)
       VALUES
         ($1, 'recruitment_offer', 'Roster Offer from Deccan Five', 'Deccan Five sent you a paid Support roster offer (INR 15,000/month). Review terms in your dashboard.', '/dashboard'),
         ($1, 'verification_approved', 'eFootball Profile Verified', 'Your Konami User ID 849201736 passed manual review.', '/dashboard'),
         ($2, 'match_result_submitted', 'Confirm Match Result: India eFootball Masters', 'Arjun Menon submitted score 3 - 2. Confirm or raise a dispute.', '/tournaments/india-efootball-masters-open')`,
      [player1.user.id, dtuRep.user.id]
    );
  });

  console.log('[seed] Seeded Nexus Arena database cleanly.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .then(async () => {
      await closeDb();
    })
    .catch(async (err) => {
      console.error('[seed] Error:', err);
      await closeDb();
      process.exit(1);
    });
}
