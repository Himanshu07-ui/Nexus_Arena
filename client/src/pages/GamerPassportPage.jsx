import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Copy, Check, MapPin, ShieldCheck, Award } from 'lucide-react';
import { api, formatISTDate } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ReportButton } from '../components/ReportModal.jsx';

export function GamerPassportPage() {
  const { gamerId } = useParams();
  const [passport, setPassport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/players/passport/${gamerId}`)
      .then((res) => setPassport(res.passport))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [gamerId]);

  const handleCopy = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading Gamer Passport...</div>;
  }
  if (error || !passport) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="editorial-panel p-6 text-sm text-[#A65E3C]">{error || 'Passport not found.'}</div>
      </div>
    );
  }

  const activeTeams = (passport.teamHistory || []).filter((t) => t.status === 'active');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Dark Charcoal Universal Passport Card */}
      <section className="bg-[#252923] text-[#F6F2E9] border border-[#3A4037] rounded-[3px] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#A65E3C] text-[#F6F2E9] flex items-center justify-center font-display font-bold text-2xl rounded-[3px] shrink-0">
              {passport.displayName?.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm font-semibold px-2.5 py-0.5 bg-[#1E211C] border border-[#A65E3C] text-[#E9E2D3] rounded-[2px]">
                  {passport.gamerId}
                </span>
                <span className="text-xs text-[#D4CCBD]">Universal Gamer Passport</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold">{passport.displayName}</h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#D4CCBD]">
                <span>{passport.primaryRole || 'Competitive Player'}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {passport.city || 'India'}
                  {passport.state ? `, ${passport.state}` : ''}
                </span>
                <span>·</span>
                <span>Member since {formatISTDate(passport.memberSince)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 text-xs border border-[#77776D] hover:border-[#F6F2E9] rounded-[3px] inline-flex items-center gap-2 shrink-0 self-start"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#777B63]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Passport URL Copied' : 'Share Passport URL'}</span>
          </button>
        </div>

        {passport.bio && (
          <p className="mt-6 pt-5 border-t border-[#3A4037] text-sm text-[#D4CCBD] leading-relaxed max-w-3xl">
            {passport.bio}
          </p>
        )}

        <div className="mt-6 pt-5 border-t border-[#3A4037] grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-[#77776D]">Recorded Wins</p>
            <p className="font-display text-2xl font-bold">{passport.wins}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Recorded Losses</p>
            <p className="font-display text-2xl font-bold">{passport.losses}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Active Team</p>
            <p className="font-medium mt-1">
              {activeTeams.length > 0 ? (
                <Link to={`/teams/${activeTeams[0].team_slug}`} className="underline text-[#E9E2D3]">
                  {activeTeams[0].team_name}
                </Link>
              ) : (
                'Free Agent'
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Recruitment Status</p>
            <p className="font-medium mt-1 capitalize text-[#E9E2D3]">
              {passport.recruitmentVisible
                ? passport.recruitmentStatus.replace(/_/g, ' ')
                : 'Private'}
            </p>
          </div>
        </div>
      </section>

      {/* Per-Game Identities & Independent Verification Status */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#D4CCBD] pb-3">
          <h2 className="font-display text-2xl font-bold">Game Identities &amp; Verification</h2>
          <p className="text-xs text-[#77776D]">{passport.verificationNote}</p>
        </div>

        {passport.gameProfiles.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            No game profiles connected to this passport yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {passport.gameProfiles.map((gp) => (
              <div key={gp.id} className="editorial-panel p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/games/${gp.game_slug}`}
                    className="font-display text-lg font-bold hover:text-[#A65E3C]"
                  >
                    {gp.game_name}
                  </Link>
                  <StatusBadge status={gp.verification_status} />
                </div>
                <div className="text-sm space-y-1 pt-2 border-t border-[#D4CCBD]">
                  <p>
                    <span className="text-xs text-[#77776D]">In-Game Name: </span>
                    <span className="font-semibold">{gp.in_game_username}</span>
                  </p>
                  {gp.public_player_id && (
                    <p>
                      <span className="text-xs text-[#77776D]">Public ID: </span>
                      <span className="font-mono text-xs">{gp.public_player_id}</span>
                    </p>
                  )}
                  {gp.peak_rank && (
                    <p>
                      <span className="text-xs text-[#77776D]">Peak Rank: </span>
                      <span>{gp.peak_rank}</span>
                    </p>
                  )}
                  {gp.preferred_role && (
                    <p>
                      <span className="text-xs text-[#77776D]">Role: </span>
                      <span>{gp.preferred_role}</span>
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Team Affiliations & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Team Affiliations &amp; History
          </h2>
          {passport.teamHistory.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              Competing as an independent free agent.
            </div>
          ) : (
            <div className="editorial-panel divide-y divide-[#D4CCBD]">
              {passport.teamHistory.map((tm, idx) => (
                <div key={`${tm.team_id}-${idx}`} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <Link
                      to={`/teams/${tm.team_slug}`}
                      className="font-display font-bold hover:text-[#A65E3C]"
                    >
                      [{tm.tag}] {tm.team_name}
                    </Link>
                    <p className="text-xs text-[#77776D] mt-0.5 capitalize">
                      {tm.game_name} · Role: {tm.role} · {tm.affiliation_type.replace(/_/g, ' ')}
                    </p>
                    {tm.college_name && (
                      <p className="text-xs text-[#77776D]">College: {tm.college_name}</p>
                    )}
                  </div>
                  <StatusBadge status={tm.status === 'active' ? 'open' : 'completed'} customLabel={tm.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Verified Achievements
          </h2>
          {passport.achievements.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              No achievements recorded yet.
            </div>
          ) : (
            <div className="editorial-panel divide-y divide-[#D4CCBD]">
              {passport.achievements.map((a) => (
                <div key={a.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Award className="w-4 h-4 text-[#A65E3C] mt-1 shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">{a.title}</p>
                      <p className="text-xs text-[#77776D]">
                        {a.event_name} · {a.game_name || 'Esports'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#777B63] shrink-0">
                    {a.placement}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Tournament History */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
          Tournament History
        </h2>
        <div className="editorial-panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                <th className="py-3 px-4">Tournament</th>
                <th className="py-3 px-4">Game</th>
                <th className="py-3 px-4">Date (IST)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Placement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4CCBD]">
              {passport.tournamentHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-[#77776D]">
                    No tournament entries recorded yet.
                  </td>
                </tr>
              ) : (
                passport.tournamentHistory.map((th) => (
                  <tr key={th.id}>
                    <td className="py-3 px-4 font-medium">
                      <Link to={`/tournaments/${th.tournament_slug}`} className="hover:text-[#A65E3C]">
                        {th.tournament_title}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-xs">{th.game_name}</td>
                    <td className="py-3 px-4 text-xs text-[#77776D]">{formatISTDate(th.starts_at)}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={th.tournament_status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs">
                      {th.final_placement ? `#${th.final_placement}` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#77776D] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#777B63]" />
          Private email addresses, phone numbers, and verification evidence screenshots are never
          exposed on public Gamer Passports.
        </p>
        <ReportButton targetType="user" targetId={passport.userId} label="Report Player" />
      </div>
    </div>
  );
}
