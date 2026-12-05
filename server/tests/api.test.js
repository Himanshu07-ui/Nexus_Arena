import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import zlib from 'node:zlib';

import { createApp } from '../src/index.js';
import { closeDb, initDb } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';

let server;
let baseUrl;

function makeTinyPng() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.from([0, 233, 226, 211, 233, 226, 211, 0, 37, 41, 35, 37, 41, 35]);
  const compressed = zlib.deflateSync(raw);

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function apiReq(path, { method = 'GET', token = '', body = null } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}/api${path}`, { method, headers, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data };
}

before(async () => {
  await initDb();
  await runMigrations();
  await seedDatabase();
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await closeDb();
});

describe('NEXUS ARENA Core Security & Ecosystem Integration Tests', () => {
  let newPlayerToken = '';
  let newPlayerGamerId = '';
  let reviewerToken = '';
  let adminToken = '';

  it('GET /api/health returns database ok', async () => {
    const { status, data } = await apiReq('/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  it('rejects privileged role escalation on public registration', async () => {
    const { status, data } = await apiReq('/auth/register', {
      method: 'POST',
      body: {
        email: `escalate-${Date.now()}@test.in`,
        password: 'StrongPassword123',
        displayName: 'Test Escalator',
        roles: ['player', 'admin'],
      },
    });
    assert.equal(status, 403);
    assert.match(data.error, /Privileged roles/i);
  });

  it('registers a player, generates unique NX-IND Gamer ID, and keeps PII off public passport', async () => {
    const email = `integration-${Date.now()}@test.in`;
    const { status, data } = await apiReq('/auth/register', {
      method: 'POST',
      body: {
        email,
        password: 'StrongPassword123',
        displayName: 'Vikram Singh',
        phone: '+91-9999988888',
        city: 'Jaipur',
        state: 'Rajasthan',
      },
    });
    assert.equal(status, 201);
    assert.ok(data.token);
    assert.match(data.user.playerProfile.gamerId, /^NX-IND-\d{6}$/);
    newPlayerToken = data.token;
    newPlayerGamerId = data.user.playerProfile.gamerId;

    // Public Gamer Passport must NEVER expose email or phone
    const passportRes = await apiReq(`/players/passport/${newPlayerGamerId}`);
    assert.equal(passportRes.status, 200);
    const jsonStr = JSON.stringify(passportRes.data);
    assert.equal(jsonStr.includes(email), false);
    assert.equal(jsonStr.includes('9999988888'), false);
  });

  it('enforces per-game evidence upload & private evidence access control', async () => {
    const pngBlob = new Blob([makeTinyPng()], { type: 'image/png' });
    const fd = new FormData();
    fd.append('gameSlug', 'efootball');
    fd.append('inGameUsername', 'VikramFC');
    fd.append('publicPlayerId', '991122334');
    fd.append('notes', 'Test eFootball evidence');
    fd.append('profileScreenshot', pngBlob, 'profile.png');
    fd.append('matchHistory', pngBlob, 'history.png');

    const subRes = await apiReq('/verification/submit', {
      method: 'POST',
      token: newPlayerToken,
      body: fd,
    });
    assert.equal(subRes.status, 201);

    // Ordinary player cannot access reviewer queue
    const forbiddenQueue = await apiReq('/verification/queue', { token: newPlayerToken });
    assert.equal(forbiddenQueue.status, 403);

    // Sign in as reviewer
    const revLogin = await apiReq('/auth/login', {
      method: 'POST',
      body: { email: 'reviewer@nexusarena.in', password: 'NexusArena@2026' },
    });
    assert.equal(revLogin.status, 200);
    reviewerToken = revLogin.data.token;

    const queueRes = await apiReq('/verification/queue?status=pending_review', {
      token: reviewerToken,
    });
    assert.equal(queueRes.status, 200);
    const targetSub = queueRes.data.submissions.find((s) => s.gamer_id === newPlayerGamerId);
    assert.ok(targetSub);
    assert.equal(targetSub.evidence.length, 2);

    // Private evidence file is blocked without auth and accessible to reviewer
    const evId = targetSub.evidence[0].id;
    const unauthEv = await apiReq(`/evidence/verification/${evId}`);
    assert.equal(unauthEv.status, 401);

    const revEv = await apiReq(`/evidence/verification/${evId}`, { token: reviewerToken });
    assert.equal(revEv.status, 200);

    // Rejection requires mandatory explanation
    const badReject = await apiReq(`/verification/submissions/${targetSub.id}/review`, {
      method: 'POST',
      token: reviewerToken,
      body: { decision: 'rejected', explanation: '' },
    });
    assert.equal(badReject.status, 400);

    // Approve eFootball submission
    const approveRes = await apiReq(`/verification/submissions/${targetSub.id}/review`, {
      method: 'POST',
      token: reviewerToken,
      body: { decision: 'verified', explanation: 'Verified Konami ID' },
    });
    assert.equal(approveRes.status, 200);

    // Verify passport shows eFootball verified and BGMI NOT automatically verified
    const pRes = await apiReq(`/players/passport/${newPlayerGamerId}`);
    assert.equal(pRes.data.passport.gameProfiles.length, 1);
    assert.equal(pRes.data.passport.gameProfiles[0].game_slug, 'efootball');
    assert.equal(pRes.data.passport.gameProfiles[0].verification_status, 'verified');
  });

  it('prevents ordinary users from claiming verified college status and checks admin verification', async () => {
    const colRes = await apiReq('/colleges', {
      method: 'POST',
      token: newPlayerToken,
      body: {
        name: 'Test Engineering Institute',
        shortName: 'TEI',
        city: 'Pune',
        state: 'Maharashtra',
        clubName: 'TEI Esports',
      },
    });
    assert.equal(colRes.status, 201);
    assert.equal(colRes.data.college.verification_status, 'pending');

    // Non-admin cannot verify college
    const playerVerifyAttempt = await apiReq(`/admin/colleges/${colRes.data.college.id}/verify`, {
      method: 'PATCH',
      token: newPlayerToken,
      body: { decision: 'verified' },
    });
    assert.equal(playerVerifyAttempt.status, 403);

    // Admin can verify college
    const adminLogin = await apiReq('/auth/login', {
      method: 'POST',
      body: { email: 'admin@nexusarena.in', password: 'NexusArena@2026' },
    });
    adminToken = adminLogin.data.token;

    const adminVerify = await apiReq(`/admin/colleges/${colRes.data.college.id}/verify`, {
      method: 'PATCH',
      token: adminToken,
      body: { decision: 'verified' },
    });
    assert.equal(adminVerify.status, 200);
    assert.equal(adminVerify.data.college.verification_status, 'verified');

    // College club admin can update description cleanly
    const patchCol = await apiReq(`/colleges/${colRes.data.college.id}`, {
      method: 'PATCH',
      token: newPlayerToken,
      body: { description: 'Updated verified campus esports wing.' },
    });
    assert.equal(patchCol.status, 200);
    assert.equal(patchCol.data.college.description, 'Updated verified campus esports wing.');
  });

  it('recruits free agent into college squad strictly as external_guest (not enrolled_student)', async () => {
    const iitbLogin = await apiReq('/auth/login', {
      method: 'POST',
      body: { email: 'iitb.club@nexusarena.in', password: 'NexusArena@2026' },
    });
    assert.equal(iitbLogin.status, 200);
    const iitbToken = iitbLogin.data.token;

    // Register a brand-new external free agent
    const guestReg = await apiReq('/auth/register', {
      method: 'POST',
      body: {
        email: `guest-${Date.now()}@test.in`,
        password: 'StrongPassword123',
        displayName: 'Guest Prodigy',
      },
    });
    assert.equal(guestReg.status, 201);
    const guestToken = guestReg.data.token;
    const guestGamerId = guestReg.data.user.playerProfile.gamerId;

    // IITB team lookup
    const iitbTeamRes = await apiReq('/teams/iitb-phoenix-bgmi');
    assert.equal(iitbTeamRes.status, 200);
    const iitbTeamId = iitbTeamRes.data.team.id;

    // Send formal offer to non-enrolled free agent
    const offerRes = await apiReq('/recruitment/offers', {
      method: 'POST',
      token: iitbToken,
      body: {
        teamId: iitbTeamId,
        gamerId: guestGamerId,
        roleOffered: 'player',
        isPaid: false,
        duration: 'Season 1',
      },
    });
    assert.equal(offerRes.status, 201);
    assert.equal(offerRes.data.offer.affiliation_type, 'external_guest');

    // Guest explicitly accepts offer
    const acceptRes = await apiReq(`/recruitment/offers/${offerRes.data.offer.id}/respond`, {
      method: 'POST',
      token: guestToken,
      body: { action: 'accepted' },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.offer.status, 'accepted');

    // Confirm guest appears as external_guest on college roster, NOT enrolled_student
    const teamAfter = await apiReq('/teams/iitb-phoenix-bgmi');
    const joinedMember = teamAfter.data.activeMembers.find((m) => m.gamer_id === guestGamerId);
    assert.ok(joinedMember);
    assert.equal(joinedMember.affiliation_type, 'external_guest');
  });

  it('runs tournament registration, fixtures, match submission, dispute & referee audit trail', async () => {
    const orgLogin = await apiReq('/auth/login', {
      method: 'POST',
      body: { email: 'organiser@nexusarena.in', password: 'NexusArena@2026' },
    });
    const orgToken = orgLogin.data.token;

    const p2Reg = await apiReq('/auth/register', {
      method: 'POST',
      body: {
        email: `p2-${Date.now()}@test.in`,
        password: 'StrongPassword123',
        displayName: 'Tournament Rival',
      },
    });
    const p2Token = p2Reg.data.token;

    const tRes = await apiReq('/tournaments', {
      method: 'POST',
      token: orgToken,
      body: {
        title: `Automated Cup ${Date.now()}`,
        gameSlug: 'efootball',
        format: 'solo_1v1',
        bracketType: 'knockout',
        participationMode: 'online',
        maxParticipants: 8,
        prizePoolInr: 5000,
        registrationDeadline: new Date(Date.now() + 86400000).toISOString(),
        startsAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      },
    });
    assert.equal(tRes.status, 201);
    const t = tRes.data.tournament;

    const r1 = await apiReq(`/tournaments/${t.id}/register`, { method: 'POST', token: newPlayerToken });
    const r2 = await apiReq(`/tournaments/${t.id}/register`, { method: 'POST', token: p2Token });
    assert.equal(r1.status, 201);
    assert.equal(r2.status, 201);

    await apiReq(`/tournaments/${t.id}/entries/${r1.data.entry.id}`, {
      method: 'PATCH',
      token: orgToken,
      body: { status: 'approved' },
    });
    await apiReq(`/tournaments/${t.id}/entries/${r2.data.entry.id}`, {
      method: 'PATCH',
      token: orgToken,
      body: { status: 'approved' },
    });

    const fixRes = await apiReq(`/tournaments/${t.id}/generate-fixtures`, {
      method: 'POST',
      token: orgToken,
    });
    assert.equal(fixRes.status, 201);
    assert.equal(fixRes.data.matches.length, 1);
    const match = fixRes.data.matches[0];

    // Player 1 submits score 2-1
    const fd = new FormData();
    fd.append('scoreA', '2');
    fd.append('scoreB', '1');
    fd.append('notes', 'Clean match');
    const subRes = await apiReq(`/tournaments/${t.id}/matches/${match.id}/results`, {
      method: 'POST',
      token: newPlayerToken,
      body: fd,
    });
    assert.equal(subRes.status, 201);

    // Player 2 disputes
    const dispRes = await apiReq(`/tournaments/${t.id}/matches/${match.id}/dispute`, {
      method: 'POST',
      token: p2Token,
      body: { reason: 'Opponent disconnected before extra time.' },
    });
    assert.equal(dispRes.status, 201);

    // Referee resolves dispute
    const resolveRes = await apiReq(
      `/tournaments/${t.id}/disputes/${dispRes.data.dispute.id}/resolve`,
      {
        method: 'POST',
        token: orgToken,
        body: { scoreA: 3, scoreB: 1, resolutionNotes: 'Reviewed match replay screenshot.' },
      }
    );
    assert.equal(resolveRes.status, 200);

    // Verify result audit history preserves both the superseded submission and final ruling
    const tDetail = await apiReq(`/tournaments/${t.slug}`);
    assert.equal(tDetail.data.matches[0].results.length, 2);
    assert.equal(tDetail.data.matches[0].status, 'completed');

    // Player dashboard includes matchHistory
    const dash = await apiReq('/players/me/dashboard', { token: newPlayerToken });
    assert.equal(dash.status, 200);
    assert.ok(Array.isArray(dash.data.matchHistory));
    assert.ok(dash.data.matchHistory.length >= 1);
  });

  it('supports seeded Nexus League standings and transparent points rules', async () => {
    const res = await apiReq('/league');
    assert.equal(res.status, 200);
    assert.ok(res.data.currentSeason);
    assert.ok(res.data.overallStandings.length >= 4);
    assert.ok(res.data.currentSeason.points_config.efootball);
  });
});
