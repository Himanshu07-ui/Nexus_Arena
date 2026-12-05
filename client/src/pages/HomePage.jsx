import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Trophy,
  Users,
  Building2,
  Briefcase,
} from 'lucide-react';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

const PASSPORT_SHOWCASE = {
  efootball: {
    game: 'eFootball',
    ign: 'Arjun_FC',
    uid: 'Konami ID: 849201736',
    rank: 'Division 1 (Top 400)',
    status: 'Verified',
    verified: true,
    note: '1v1 Quick-Counter · Verified via manual match-log review',
  },
  bgmi: {
    game: 'BGMI',
    ign: 'NX_ArjunM',
    uid: 'Character ID: 5194820134',
    rank: 'Ace Dominator',
    status: 'Pending Review',
    verified: false,
    note: 'Support / Anchor · Separate verification per title',
  },
  'free-fire': {
    game: 'Free Fire',
    ign: 'ArjunFF_IND',
    uid: 'UID: 2194857102',
    rank: 'Heroic CS',
    status: 'Not Submitted',
    verified: false,
    note: 'Connect & submit evidence independently',
  },
};

const ECOSYSTEM_TRACKS = {
  players: {
    eyebrow: '01 · FOR INDIVIDUAL PLAYERS',
    title: 'One Permanent Passport Across Every Title.',
    body: 'Claim your unique NX-IND Gamer ID, verify each game profile through manual evidence review without ever sharing passwords, and apply to paid independent squads or collegiate guest slots.',
    points: [
      'Permanent Universal Gamer ID (NX-IND-XXXXXX) with shareable public URL',
      'Per-game verification badges for eFootball, BGMI, and Free Fire',
      'Opt-in recruitment visibility for paid stipends or unpaid prize-split trials',
    ],
    ctaLabel: 'Create Your Gamer ID',
    ctaTo: '/register',
    secondaryLabel: 'Browse Player Passports',
    secondaryTo: '/players',
  },
  colleges: {
    eyebrow: '02 · FOR COLLEGES & UNIVERSITIES',
    title: 'Institutional Esports Clubs Built for Nexus League.',
    body: 'Verify your campus esports society, field official squads across multiple titles, and compete for the combined institutional Nexus League trophy while keeping enrolled students distinct from external guests.',
    points: [
      'Authorised verification badge for legitimate campus clubs',
      'Strict separation between enrolled students and external guest representatives',
      'Unified institutional leaderboard across 1v1 and squad divisions',
    ],
    ctaLabel: 'Open College Hub',
    ctaTo: '/college-hub',
    secondaryLabel: 'Explore Verified Colleges',
    secondaryTo: '/colleges',
  },
  teams: {
    eyebrow: '03 · FOR INDEPENDENT TEAMS',
    title: 'Scout Verified Talent & Issue Transparent Offers.',
    body: 'Manage game-specific squads with configurable roster sizes, publish structured recruitment openings with clear compensation and prize-split terms, and require explicit player acceptance.',
    points: [
      'Shortlist applicants, schedule trial rooms, and inspect Gamer Passports',
      'Formal written offers with stipend, duration, and prize-share clarity',
      'Full historical roster & tournament participation tracking',
    ],
    ctaLabel: 'Manage Teams & Trials',
    ctaTo: '/recruitment/manage',
    secondaryLabel: 'View Registered Teams',
    secondaryTo: '/teams',
  },
  organisers: {
    eyebrow: '04 · FOR TOURNAMENT ORGANISERS',
    title: 'End-to-End Brackets, Confirmations & Dispute Logs.',
    body: 'Host 1v1 knockout cups, round-robin groups, or points-based battle royale series. Every match outcome is confirmed by opponents or finalized by referees with an immutable audit trail.',
    points: [
      'Automatic fixture generation for Knockout, Round-Robin, and Points formats',
      'Opponent score confirmation + private match-evidence uploads',
      'Referee dispute resolution that preserves prior submission history',
    ],
    ctaLabel: 'Open Organiser Desk',
    ctaTo: '/organiser',
    secondaryLabel: 'Browse Live Tournaments',
    secondaryTo: '/tournaments',
  },
};

export function HomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passportTab, setPassportTab] = useState('efootball');
  const [trackTab, setTrackTab] = useState('players');

  useEffect(() => {
    api
      .get('/home')
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const activeShowcase = PASSPORT_SHOWCASE[passportTab];
  const activeTrack = ECOSYSTEM_TRACKS[trackTab];

  return (
    <div>
      {/* 1. DRAMATIC ARCHITECTURAL HERO STAGE */}
      <section className="bg-[#252923] text-[#F6F2E9] border-b border-[#3A4037]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src="/images/nexus-logo.jpg"
                  alt="Nexus Academy Emblem"
                  className="w-10 h-10 object-cover rounded-[3px] border border-[#A65E3C]"
                />
                <span className="px-3 py-1 border border-[#3A4037] bg-[#1E211C] text-xs font-mono tracking-wider text-[#D4CCBD] rounded-[2px]">
                  ONE PLATFORM · EVERY PLAYER · EVERY GAME · EVERY OPPORTUNITY
                </span>
              </div>

              <h1 className="font-display text-5xl sm:text-6xl lg:text-[4.5rem] font-bold tracking-tight leading-[0.95] text-[#F6F2E9]">
                Your Game.
                <br />
                <span className="text-[#E9E2D3]">Your Arena.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#D4CCBD] max-w-2xl leading-relaxed">
                India&apos;s growing competitive gaming ecosystem. Find tournaments, build your team,
                represent your college and turn your gaming journey into an opportunity.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/tournaments"
                  className="btn-primary px-6 py-3.5 text-sm inline-flex items-center gap-2"
                >
                  <span>Explore Tournaments</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/register"
                  className="px-6 py-3.5 text-sm font-semibold border border-[#E9E2D3] text-[#F6F2E9] hover:bg-[#F6F2E9] hover:text-[#252923] rounded-[3px] transition-colors"
                >
                  Create Gamer ID
                </Link>
              </div>

              <div className="pt-5 border-t border-[#3A4037] flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <Link
                  to="/players"
                  className="text-[#D4CCBD] hover:text-[#A65E3C] inline-flex items-center gap-1"
                >
                  For Players <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/colleges"
                  className="text-[#D4CCBD] hover:text-[#A65E3C] inline-flex items-center gap-1"
                >
                  For Colleges <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/organiser"
                  className="text-[#D4CCBD] hover:text-[#A65E3C] inline-flex items-center gap-1"
                >
                  For Organisers <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/recruitment"
                  className="text-[#D4CCBD] hover:text-[#A65E3C] inline-flex items-center gap-1"
                >
                  Recruitment Marketplace <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Column: Editorial Photography + Interactive Gamer Passport Specimen */}
            <div className="lg:col-span-5 space-y-4">
              <div className="border border-[#3A4037] bg-[#1E211C] p-2 rounded-[3px]">
                <img
                  src="/images/hero-arena.jpg"
                  alt="Indian collegiate esports competitors in studio lighting"
                  className="w-full aspect-[16/10] object-cover rounded-[2px]"
                />
                <div className="px-2.5 pt-2.5 pb-1 flex items-center justify-between text-[11px] text-[#D4CCBD]">
                  <span>COLLEGIATE &amp; INDEPENDENT CIRCUIT · INDIA</span>
                  <span className="font-mono text-[#A65E3C]">IST SCHEDULED</span>
                </div>
              </div>

              {/* Interactive Universal Gamer ID Specimen Card */}
              <div className="border border-[#3A4037] bg-[#1E211C] p-4 rounded-[3px] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-mono text-[#77776D] uppercase tracking-wider">
                      Sample Gamer Passport
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#A65E3C]">
                      NX-IND-000108 · Arjun Menon
                    </p>
                  </div>
                  <Link
                    to="/passport/NX-IND-000108"
                    className="text-[11px] font-medium text-[#E9E2D3] underline hover:text-[#A65E3C]"
                  >
                    Open Passport →
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'efootball', label: 'eFootball' },
                    { id: 'bgmi', label: 'BGMI' },
                    { id: 'free-fire', label: 'Free Fire' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setPassportTab(g.id)}
                      className={`py-1.5 text-xs font-medium rounded-[2px] border transition-colors ${
                        passportTab === g.id
                          ? 'bg-[#A65E3C] border-[#A65E3C] text-[#F6F2E9]'
                          : 'bg-[#252923] border-[#3A4037] text-[#D4CCBD] hover:border-[#77776D]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="p-3 bg-[#252923] border border-[#3A4037] rounded-[2px] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F6F2E9] truncate">
                      {activeShowcase.ign}{' '}
                      <span className="font-normal text-[#77776D]">· {activeShowcase.rank}</span>
                    </p>
                    <p className="font-mono text-[11px] text-[#D4CCBD] truncate">
                      {activeShowcase.uid}
                    </p>
                    <p className="text-[11px] text-[#77776D] mt-0.5 truncate">
                      {activeShowcase.note}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] border shrink-0 ${
                      activeShowcase.verified
                        ? 'border-[#777B63] bg-[#777B63]/20 text-[#E9E2D3]'
                        : 'border-[#3A4037] bg-[#1E211C] text-[#D4CCBD]'
                    }`}
                  >
                    {activeShowcase.status}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Kinetic Editorial Ticker */}
        <div className="border-t border-[#3A4037] bg-[#1E211C] py-2.5 overflow-hidden">
          <div className="animate-ticker text-xs font-mono tracking-wider text-[#D4CCBD]">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-8 pr-8 shrink-0">
                <span>eFOOTBALL 1V1 CIRCUIT</span>
                <span className="text-[#A65E3C]">◆</span>
                <span>BGMI SQUAD SERIES</span>
                <span className="text-[#A65E3C]">◆</span>
                <span>GARENA FREE FIRE CLASH SQUAD</span>
                <span className="text-[#A65E3C]">◆</span>
                <span>UNIVERSAL GAMER ID · NX-IND</span>
                <span className="text-[#A65E3C]">◆</span>
                <span>EVIDENCE-REVIEWED PROFILES</span>
                <span className="text-[#A65E3C]">◆</span>
                <span>NEXUS LEAGUE INTERCOLLEGE CHAMPIONSHIP</span>
                <span className="text-[#A65E3C]">◆</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="editorial-panel p-4 border-[#A65E3C] text-sm text-[#A65E3C]">{error}</div>
        </div>
      )}

      {/* 2. SUPPORTED GAMES — EDITORIAL NUMBERED PLATES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D4CCBD]">
          <div>
            <p className="text-xs font-mono text-[#A65E3C] mb-1">SUPPORTED TITLES</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold">
              Three Flagship Circuits. One Ecosystem.
            </h2>
          </div>
          <Link
            to="/games"
            className="text-sm font-semibold text-[#252923] hover:text-[#A65E3C] inline-flex items-center gap-1.5"
          >
            Open Games Directory <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="editorial-panel h-72 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
            {(data?.games || []).map((g, idx) => (
              <Link
                key={g.id}
                to={`/games/${g.slug}`}
                className="editorial-panel group overflow-hidden flex flex-col hover:border-[#252923] hover:-translate-y-0.5 transition-all"
              >
                <div className="aspect-[16/9] bg-[#252923] overflow-hidden border-b border-[#D4CCBD] relative">
                  <img
                    src={g.hero_image || '/images/game-efootball.svg'}
                    alt={g.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 right-3 font-mono text-xs px-2 py-0.5 bg-[#252923]/90 text-[#F6F2E9] border border-[#3A4037] rounded-[2px]">
                    0{idx + 1}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs text-[#77776D]">{g.publisher}</span>
                      <span className="font-mono text-xs text-[#A65E3C]">
                        {g.default_squad_size === 1 ? '1v1 Solo' : `${g.default_squad_size}-Player Squad`}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold group-hover:text-[#A65E3C] transition-colors">
                      {g.name}
                    </h3>
                    <p className="text-sm text-[#77776D] mt-2 line-clamp-2">{g.description}</p>
                  </div>
                  <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs text-[#252923]">
                    <span>{g.open_tournaments} Active Tournaments</span>
                    <span className="font-semibold group-hover:text-[#A65E3C]">
                      {g.open_recruitments} Open Roles →
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 3. INTERACTIVE ECOSYSTEM ROLE SWITCHER */}
      <section className="bg-[#F6F2E9] border-y border-[#D4CCBD] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-mono text-[#A65E3C]">BUILT FOR EVERY ROLE</p>
            <h2 className="font-display text-3xl font-bold leading-tight">
              Choose Your Role Inside the Arena.
            </h2>
            <p className="text-sm text-[#77776D]">
              Users can hold multiple legitimate roles—a player can also captain an independent
              squad or represent a verified college club.
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 pt-2">
              {[
                { id: 'players', label: 'Individual Players', icon: ShieldCheck },
                { id: 'colleges', label: 'Colleges & Clubs', icon: Building2 },
                { id: 'teams', label: 'Independent Teams', icon: Briefcase },
                { id: 'organisers', label: 'Tournament Organisers', icon: Trophy },
              ].map((item) => {
                const Icon = item.icon;
                const active = trackTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTrackTab(item.id)}
                    className={`flex items-center justify-between px-4 py-3 text-sm font-semibold border rounded-[3px] text-left transition-colors ${
                      active
                        ? 'bg-[#252923] text-[#F6F2E9] border-[#252923]'
                        : 'bg-[#E9E2D3]/60 text-[#252923] border-[#D4CCBD] hover:border-[#252923]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#A65E3C]' : 'text-[#77776D]'}`} />
                      <span>{item.label}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-70" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8 editorial-panel-sand p-6 sm:p-8 space-y-6">
            <p className="font-mono text-xs text-[#A65E3C] font-semibold">{activeTrack.eyebrow}</p>
            <h3 className="font-display text-2xl sm:text-3xl font-bold">{activeTrack.title}</h3>
            <p className="text-sm sm:text-base text-[#77776D] leading-relaxed">
              {activeTrack.body}
            </p>
            <ul className="space-y-2.5 pt-2 border-t border-[#D4CCBD]">
              {activeTrack.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-[#777B63] mt-0.5 shrink-0" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to={activeTrack.ctaTo} className="btn-primary px-5 py-2.5 text-sm">
                {activeTrack.ctaLabel}
              </Link>
              <Link to={activeTrack.secondaryTo} className="btn-secondary px-5 py-2.5 text-sm">
                {activeTrack.secondaryLabel}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. FEATURED TOURNAMENTS + OPEN RECRUITMENT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-end justify-between border-b border-[#D4CCBD] pb-4">
            <div>
              <p className="text-xs font-mono text-[#A65E3C] mb-1">COMPETITIVE SCHEDULE</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">
                Featured &amp; Upcoming Tournaments
              </h2>
            </div>
            <Link to="/tournaments" className="text-sm font-semibold hover:text-[#A65E3C]">
              All tournaments →
            </Link>
          </div>

          <div className="divide-y divide-[#D4CCBD] border border-[#D4CCBD] bg-[#F6F2E9] rounded-[3px]">
            {(data?.featuredTournaments || []).length === 0 ? (
              <p className="p-6 text-sm text-[#77776D]">No active tournaments published yet.</p>
            ) : (
              data.featuredTournaments.map((t) => (
                <Link
                  key={t.id}
                  to={`/tournaments/${t.slug}`}
                  className="block p-4 sm:p-5 hover:bg-[#E9E2D3]/70 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#A65E3C]">{t.game_name}</span>
                      <span className="text-[#77776D]">·</span>
                      <span className="text-[#77776D] capitalize">
                        {t.format === 'solo_1v1' ? '1v1 Solo' : `${t.squad_size}v Squad`}
                      </span>
                      <span className="text-[#77776D]">·</span>
                      <span className="text-[#77776D] capitalize">{t.participation_mode}</span>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#252923]">{t.title}</h3>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#77776D]">
                    <span>Starts {formatISTDate(t.starts_at)}</span>
                    <span className="font-semibold text-[#252923]">
                      Prize Pool: {formatINR(t.prize_pool_inr)} · {t.entry_count}/{t.max_participants} Entries
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="flex items-end justify-between border-b border-[#D4CCBD] pb-4">
            <div>
              <p className="text-xs font-mono text-[#A65E3C] mb-1">PLAYER MARKETPLACE</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">Open Roster Trials</h2>
            </div>
            <Link to="/recruitment" className="text-sm font-semibold hover:text-[#A65E3C]">
              Browse all →
            </Link>
          </div>

          <div className="space-y-3">
            {(data?.openRecruitments || []).map((r) => (
              <Link
                key={r.id}
                to={`/recruitment/${r.id}`}
                className="block editorial-panel p-4 hover:border-[#252923] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="font-semibold text-[#252923]">
                    {r.team_name} {r.college_name ? `· ${r.college_name}` : ''}
                  </span>
                  <span
                    className={`px-2 py-0.5 border rounded-[2px] font-medium ${
                      r.is_paid
                        ? 'border-[#777B63] bg-[#777B63]/15 text-[#252923]'
                        : 'border-[#D4CCBD] bg-[#E9E2D3] text-[#77776D]'
                    }`}
                  >
                    {r.is_paid ? `Paid · ${formatINR(r.compensation_amount)}` : 'Unpaid / Prize Split'}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base">{r.title}</h3>
                <p className="text-xs text-[#77776D] mt-1.5">
                  {r.game_name} · Role: {r.required_role} · {r.participation_mode}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. FEATURED PLAYERS & VERIFIED COLLEGES */}
      <section className="bg-[#F6F2E9] border-t border-[#D4CCBD] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#D4CCBD]">
              <div>
                <p className="text-xs font-mono text-[#A65E3C] mb-1">UNIVERSAL GAMER ID</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold">
                  Sample &amp; Registered Player Passports
                </h2>
              </div>
              <Link to="/players" className="text-sm font-semibold hover:text-[#A65E3C]">
                Directory of players →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-7">
              {(data?.featuredPlayers || []).map((p) => (
                <Link
                  key={p.gamer_id}
                  to={`/passport/${p.gamer_id}`}
                  className="editorial-panel-sand p-5 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-xs font-semibold text-[#A65E3C]">
                        {p.gamer_id}
                      </span>
                      {p.verified_games?.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#777B63]">
                          <ShieldCheck className="w-3.5 h-3.5" /> Verified
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-bold">{p.display_name}</h3>
                    <p className="text-xs text-[#77776D] mt-0.5">{p.primary_role || 'Competitor'}</p>
                    <p className="text-xs text-[#77776D] mt-2 inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {p.city || 'India'}
                      {p.state ? `, ${p.state}` : ''}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {p.wins}W – {p.losses}L
                    </span>
                    <span className="text-[#77776D]">
                      {p.verified_games?.length ? p.verified_games.join(', ') : 'Passport Active'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#D4CCBD]">
              <div>
                <p className="text-xs font-mono text-[#A65E3C] mb-1">CAMPUS ECOSYSTEM</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold">
                  Verified College Esports Clubs
                </h2>
              </div>
              <Link to="/colleges" className="text-sm font-semibold hover:text-[#A65E3C]">
                Explore college directory →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-7">
              {(data?.colleges || []).map((c) => (
                <Link
                  key={c.id}
                  to={`/colleges/${c.slug}`}
                  className="editorial-panel-sand p-5 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-[#777B63] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified Club
                      </span>
                      <span className="text-xs text-[#77776D]">{c.city}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold leading-snug">{c.short_name}</h3>
                    <p className="text-xs text-[#77776D] mt-1">{c.club_name}</p>
                  </div>
                  <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs text-[#252923]">
                    <span>{c.team_count} Squads</span>
                    <span>{c.open_recruitments} Trials Open</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. FLAGSHIP NEXUS LEAGUE BAND */}
      <section className="bg-[#252923] text-[#F6F2E9] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block px-3 py-1 bg-[#A65E3C] text-[#F6F2E9] text-xs font-mono font-semibold rounded-[2px]">
              FLAGSHIP INTERCOLLEGE CHAMPIONSHIP
            </span>
            <h2 className="font-display text-4xl sm:text-5xl font-bold leading-[1.02]">
              Nexus League
              <br />
              Season 01
            </h2>
            <p className="text-sm sm:text-base text-[#D4CCBD] leading-relaxed">
              Colleges compete across 1v1 eFootball, BGMI Squads, and Free Fire Squads under one
              transparent institutional scoring system. Every point is calculated from published
              competition rules.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/league" className="btn-primary px-5 py-3 text-sm inline-flex items-center gap-2">
                View Full Standings <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/college-hub"
                className="px-5 py-3 text-sm border border-[#77776D] text-[#E9E2D3] hover:border-[#F6F2E9] rounded-[3px]"
              >
                Register a College Club
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="border border-[#3A4037] bg-[#1E211C] rounded-[3px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#3A4037] flex items-center justify-between text-xs text-[#D4CCBD]">
                <span className="font-semibold inline-flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-[#A65E3C]" />
                  Institutional Standings Snapshot
                </span>
                <span className="font-mono">SEASON 01</span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#3A4037] text-left text-xs text-[#77776D]">
                    <th className="py-2.5 px-4">Pos</th>
                    <th className="py-2.5 px-4">Institution</th>
                    <th className="py-2.5 px-4 text-right">Events</th>
                    <th className="py-2.5 px-4 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3A4037]">
                  {(data?.leagueTopStandings || []).map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#2A2F28]">
                      <td className="py-3.5 px-4 font-mono text-xs text-[#A65E3C] font-bold">
                        #{String(row.rank || idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4 font-medium">
                        <Link to={`/colleges/${row.college_slug}`} className="hover:underline">
                          {row.college_name}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 text-right text-[#D4CCBD]">{row.events_played}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#F6F2E9]">
                        {row.total_points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
