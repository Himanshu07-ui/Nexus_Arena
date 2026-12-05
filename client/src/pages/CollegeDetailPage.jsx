import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, MapPin, Globe } from 'lucide-react';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function CollegeDetailPage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/colleges/${slug}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading college profile...</div>;
  }
  if (!data?.college) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#A65E3C]">College not found.</div>;
  }

  const { college, teams, members, recruitments, leagueStandings, tournaments } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="editorial-panel p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {college.verification_status === 'verified' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#777B63]">
              <CheckCircle2 className="w-4 h-4" /> Verified Institution on Nexus Arena
            </span>
          ) : (
            <StatusBadge status={college.verification_status} />
          )}
          <span className="text-xs text-[#77776D] inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" /> {college.city}, {college.state}
          </span>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold">{college.name}</h1>
        <p className="text-base font-medium text-[#A65E3C]">{college.club_name}</p>
        <p className="text-sm text-[#77776D] max-w-3xl leading-relaxed">{college.description}</p>

        {college.website && (
          <a
            href={college.website}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs underline text-[#252923]"
          >
            <Globe className="w-3.5 h-3.5" /> Official Institution Website
          </a>
        )}
      </div>

      {/* Active Rosters & Nexus League Standings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Active Collegiate Squads
          </h2>
          {teams.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">No active squads yet.</div>
          ) : (
            <div className="space-y-3">
              {teams.map((tm) => (
                <Link
                  key={tm.id}
                  to={`/teams/${tm.slug}`}
                  className="block editorial-panel p-4 hover:border-[#252923] transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#A65E3C]">{tm.game_name}</span>
                    <span className="font-mono">[{tm.tag}]</span>
                  </div>
                  <h3 className="font-display text-lg font-bold">{tm.name}</h3>
                  <p className="text-xs text-[#77776D] mt-1">
                    Captain: {tm.captain_name} · {tm.active_members} Active Members
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Nexus League Standings
          </h2>
          {leagueStandings.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              No Nexus League points recorded yet.
            </div>
          ) : (
            <div className="editorial-panel divide-y divide-[#D4CCBD]">
              {leagueStandings.map((ls) => (
                <div key={ls.id} className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm">{ls.season_name}</p>
                    <p className="text-xs text-[#77776D]">
                      {ls.game_name ? ls.game_name : 'Overall Institutional Table'} · {ls.events_played} Events
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-bold text-[#A65E3C]">{ls.total_points} pts</p>
                    {ls.rank && <p className="text-xs text-[#77776D]">Rank #{ls.rank}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recruitment & Member Distinction */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Open Recruitment Trials
          </h2>
          {recruitments.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              No open recruitment slots right now.
            </div>
          ) : (
            <div className="space-y-3">
              {recruitments.map((r) => (
                <Link
                  key={r.id}
                  to={`/recruitment/${r.id}`}
                  className="block editorial-panel p-4 hover:border-[#252923]"
                >
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-[#A65E3C]">{r.game_name}</span>
                    <span>{r.is_paid ? `Paid · ${formatINR(r.compensation_amount)}` : 'Unpaid / Prize Split'}</span>
                  </div>
                  <h3 className="font-display font-bold">{r.title}</h3>
                  <p className="text-xs text-[#77776D] mt-1">
                    Role: {r.required_role} · Deadline {formatISTDate(r.application_deadline)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Club Members &amp; Affiliation Status
          </h2>
          <div className="editorial-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                  <th className="py-2.5 px-4">Player</th>
                  <th className="py-2.5 px-4">Gamer ID</th>
                  <th className="py-2.5 px-4">Affiliation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4CCBD]">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-medium">{m.display_name}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#A65E3C]">
                      {m.gamer_id ? (
                        <Link to={`/passport/${m.gamer_id}`} className="hover:underline">
                          {m.gamer_id}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs capitalize">
                      <span
                        className={`px-2 py-0.5 border rounded-[2px] ${
                          m.member_type === 'external_guest'
                            ? 'border-[#A65E3C]/60 text-[#A65E3C]'
                            : 'border-[#777B63] text-[#252923]'
                        }`}
                      >
                        {m.member_type.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Tournament Participation */}
      {tournaments.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Recent Tournament Participation
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {tournaments.map((tr) => (
              <Link key={tr.id} to={`/tournaments/${tr.slug}`} className="editorial-panel p-4">
                <span className="text-xs text-[#A65E3C] font-semibold">{tr.game_name}</span>
                <h3 className="font-display font-bold mt-1">{tr.title}</h3>
                <p className="text-xs text-[#77776D] mt-1">{formatISTDate(tr.starts_at)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
