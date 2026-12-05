# NEXUS ARENA

**One platform. Every player. Every game. Every opportunity.**

*More than a game. A place to compete, connect and get discovered.*

NEXUS ARENA is a full-stack esports ecosystem connecting individual competitors, independent squads, college esports clubs, tournament organisers, and platform verification reviewers across India. It supports **eFootball**, **Battlegrounds Mobile India (BGMI)**, and **Garena Free Fire** initially via database-driven game configurations.

---

## Key Modules Implemented

1. **Universal Gamer ID & Shareable Passport (`/passport/:gamerId`)**
   - Unique sequential `NX-IND-XXXXXX` IDs generated transactionally on the backend.
   - Public passports expose verified game identities, tournament history, wins/losses, achievements, team affiliations, and opt-in recruitment status—while strictly hiding private email, phone, and verification evidence.

2. **Per-Game Manual Verification (`/dashboard`, `/reviewer`)**
   - Separate identities and verification states per game (`not_submitted`, `pending_review`, `verified`, `rejected`).
   - Private evidence uploads (`JPG`, `JPEG`, `PNG`, `WEBP`, signature-checked) stored outside static routes and streamed only to the owner or authorised `reviewer`/`admin` users via `/api/evidence/...`.
   - Full audit log (`audit_logs`, `verification_reviews`) and instant notifications.

3. **Recruitment Marketplace & Affiliation Separation (`/recruitment`, `/recruitment/manage`)**
   - Structured paid and unpaid recruitment openings with explicit terms, deadlines, and trials.
   - Players apply with their Gamer Passport, track status, withdraw applications, and must explicitly accept formal offers before joining a roster.
   - Enforces distinction between **Enrolled College Students**, **External Guest Representatives**, and **Independent Free Agents**.

4. **Teams & College Management (`/teams`, `/colleges`, `/college-hub`)**
   - Independent and college squads with configurable squad size bounds, captain invitations, role assignments, and preserved historical rosters.
   - Institutional college verification gated by platform administrators.

5. **Tournaments, Match Results & Disputes (`/tournaments`, `/organiser`)**
   - Solo 1v1 and Squad competitions across Knockout, Round-Robin, and Points brackets.
   - Traceable match results with opponent confirmation, evidence uploads, dispute escalation, and referee rulings that preserve prior result audit history.

6. **Nexus League — Flagship Intercollege Championship (`/league`)**
   - Multi-game intercollege seasons combining eFootball (1v1), BGMI (Squad), and Free Fire (Squad) into one transparent institutional leaderboard powered by configurable `points_config` rules.

7. **Platform Administration (`/admin`)**
   - Account suspension (with session revocation), privileged role assignment (`reviewer`, `admin`), college verification, database-driven game onboarding, report moderation, and full audit logs.

---

## Local Setup & Run Instructions

### Prerequisites
- Node.js `v20+` (verified on `v22.19.0`)
- npm `v10+`
- Optional: PostgreSQL 15+ (if `DATABASE_URL` is omitted or `USE_PGLITE=true`, the server automatically runs embedded PostgreSQL 16 locally via `@electric-sql/pglite` using the exact same SQL migrations).

### 1. Environment Variables
Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Update `JWT_SECRET` (and `DATABASE_URL` if using an external PostgreSQL server).

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Run Database Migrations & Seed Data

```bash
npm run migrate
npm run seed
```

### 4. Start Development Servers (API + Socket.IO + Vite React)

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`

### 5. Run Automated Integration Tests

```bash
npm test
```

### Seeded Demo Accounts (Password: `NexusArena@2026`)
- **Player**: `player@nexusarena.in` (`NX-IND-000108`)
- **Team Captain**: `captain@nexusarena.in`
- **College Rep (IIT Bombay)**: `iitb.club@nexusarena.in`
- **Organiser**: `organiser@nexusarena.in`
- **Reviewer**: `reviewer@nexusarena.in`
- **Admin**: `admin@nexusarena.in`
