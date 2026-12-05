import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function GameDetailPage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get(`/games/${slug}`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading game circuit...</div>;
  }
  if (error || !data?.game) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="editorial-panel p-6 text-sm text-[#A65E3C]">{error || 'Game not found.'}</div>
      </div>
    );
  }

  const { game, tournaments, recruitments, teams, leaderboard, stats } = data;

  return (
    <div>
      {/* Dark Charcoal Header Plate */}
      <section className="bg-[#252923] text-[#F6F2E9] border-b border-[#3A4037]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-3 text-xs text-[#D4CCBD]">
              <span>{game.publisher}</span>
              <span>·</span>
              <span>{game.platform}</span>
              <span>·</span>
              <span className="font-mono text-[#A65E3C]">ID: {game.identifier_label}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold">{game.name}</h1>
            <p className="text-sm sm:text-base text-[#D4CCBD] leading-relaxed max-w-2xl">
              {game.description}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {(game.supported_formats || []).map((f) => (
                <span
                  key={f}
                  className="px-2.5 py-1 text-xs border border-[#3A4037] bg-[#1E211C] rounded-[2px]"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <img
              src={game.hero_image || '/images/game-efootball.svg'}
              alt={game.name}
              className="w-full aspect-[16/9] object-cover border border-[#3A4037] rounded-[3px]"
            />
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* Game-Specific Competitive Statistics (DB-backed) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Linked Player Profiles', value: stats?.linked_players ?? 0 },
            { label: 'Verified Game Identities', value: stats?.verified_players ?? 0 },
            { label: 'Registered Squads', value: stats?.total_teams ?? 0 },
            { label: 'Circuit Tournaments', value: stats?.total_tournaments ?? 0 },
          ].map((s) => (
            <div key={s.label} className="editorial-panel p-5">
              <p className="text-xs text-[#77776D]">{s.label}</p>
              <p className="font-display text-3xl font-bold mt-1">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Standard Rules Summary */}
        <div className="editorial-panel p-6 space-y-2">
          <h2 className="font-display text-lg font-bold">Official Competitive Ruleset</h2>
          <p className="text-sm text-[#77776D] leading-relaxed">{game.rules_summary}</p>
          <p className="text-xs text-[#77776D] pt-1">
            Squad Configuration: {game.min_squad_size}–{game.max_squad_size} players (default{' '}
            {game.default_squad_size}).
          </p>
        </div>

        {/* Tournaments + Recruitment */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-3">
              <h2 className="font-display text-2xl font-bold">Available Tournaments</h2>
              <Link to={`/tournaments?game=${game.slug}`} className="text-xs font-semibold text-[#A65E3C]">
                Filter in directory →
              </Link>
            </div>
            {tournaments.length === 0 ? (
              <div className="editorial-panel p-6 text-sm text-[#77776D]">
                No tournaments scheduled for {game.short_name} yet.
              </div>
            ) : (
              <div className="space-y-3">
                {tournaments.map((t) => (
                  <Link
                    key={t.id}
                    to={`/tournaments/${t.slug}`}
                    className="block editorial-panel p-4 hover:border-[#252923] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs text-[#77776D] capitalize">
                        {t.format === 'solo_1v1' ? '1v1 Solo' : `${t.squad_size}v Squad`} · {t.bracket_type.replace('_', ' ')}
                      </span>
                      <StatusBadge status={t.status} />
                    </div>
                    <h3 className="font-display font-semibold text-lg">{t.title}</h3>
                    <div className="mt-2 flex flex-wrap justify-between text-xs text-[#77776D]">
                      <span>Starts {formatISTDate(t.starts_at)}</span>
                      <span className="text-[#252923] font-medium">
                        Prize: {formatINR(t.prize_pool_inr)} · {t.entry_count}/{t.max_participants} Entries
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-3">
              <h2 className="font-display text-2xl font-bold">Recruitment Openings</h2>
              <Link to={`/recruitment?game=${game.slug}`} className="text-xs font-semibold text-[#A65E3C]">
                All openings →
              </Link>
            </div>
            {recruitments.length === 0 ? (
              <div className="editorial-panel p-6 text-sm text-[#77776D]">
                No open recruitment trials for {game.short_name} right now.
              </div>
            ) : (
              <div className="space-y-3">
                {recruitments.map((r) => (
                  <Link
                    key={r.id}
                    to={`/recruitment/${r.id}`}
                    className="block editorial-panel p-4 hover:border-[#252923] transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold">{r.team_name}</span>
                      <span className="text-[#A65E3C] font-medium">
                        {r.is_paid ? `Paid · ${formatINR(r.compensation_amount)}` : 'Unpaid / Prize Split'}
                      </span>
                    </div>
                    <h3 className="font-display font-semibold">{r.title}</h3>
                    <p className="text-xs text-[#77776D] mt-1">
                      Role: {r.required_role} · Deadline {formatISTDate(r.application_deadline)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Registered Teams */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Registered {game.short_name} Teams
          </h2>
          {teams.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              No registered teams for {game.short_name} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {teams.map((tm) => (
                <Link
                  key={tm.id}
                  to={`/teams/${tm.slug}`}
                  className="editorial-panel p-4 hover:border-[#252923] transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#77776D]">
                      <span className="font-mono font-semibold text-[#A65E3C]">[{tm.tag}]</span>
                      <span className="capitalize">{tm.team_type}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold mt-1">{tm.name}</h3>
                    {tm.college_name && (
                      <p className="text-xs text-[#77776D]">{tm.college_name}</p>
                    )}
                  </div>
                  <div className="pt-2 border-t border-[#D4CCBD] flex justify-between text-xs text-[#77776D]">
                    <span>Captain: {tm.captain_name}</span>
                    <span>{tm.member_count} Active</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Player Leaderboard */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            {game.short_name} Player Leaderboard
          </h2>
          <div className="editorial-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                  <th className="py-3 px-4">Gamer ID</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4">In-Game Name</th>
                  <th className="py-3 px-4">Peak Rank</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4 text-right">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4CCBD]">
                {leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-[#77776D]">
                      No players linked for {game.short_name} yet.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((p) => (
                    <tr key={p.gamer_id} className="hover:bg-[#E9E2D3]/60">
                      <td className="py-3 px-4 font-mono text-xs text-[#A65E3C]">
                        <Link to={`/passport/${p.gamer_id}`} className="hover:underline">
                          {p.gamer_id}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-medium">
                        <Link to={`/passport/${p.gamer_id}`} className="hover:underline">
                          {p.display_name}
                        </Link>
                      </td>
                      <td className="py-3 px-4">{p.in_game_username}</td>
                      <td className="py-3 px-4 text-[#77776D]">{p.peak_rank || '—'}</td>
                      <td className="py-3 px-4">
                        {p.verification_status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 text-xs text-[#777B63] font-medium">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <StatusBadge status={p.verification_status} />
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs">
                        {p.wins}W – {p.losses}L
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
