import { Link } from 'react-router-dom';
import { formatIST } from '../../lib/api.js';
import { StatusBadge } from '../StatusBadge.jsx';

export function CompetitionsTab({ dash }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold">Tournament Registrations</h2>
        {dash.tournamentEntries.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            You have not registered for any tournaments yet.
          </div>
        ) : (
          <div className="editorial-panel divide-y divide-[#D4CCBD]">
            {dash.tournamentEntries.map((te) => (
              <Link
                key={te.id}
                to={`/tournaments/${te.tournament_slug}`}
                className="block p-4 hover:bg-[#E9E2D3]/60"
              >
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#A65E3C]">{te.game_name}</span>
                  <StatusBadge status={te.status} />
                </div>
                <p className="font-display font-bold">{te.tournament_title}</p>
                <p className="text-xs text-[#77776D] mt-0.5">
                  {formatIST(te.starts_at)} {te.team_name ? `· Squad: ${te.team_name}` : ''}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Team Memberships</h2>
          <Link to="/teams" className="text-xs font-semibold text-[#A65E3C]">
            Manage / Create Team →
          </Link>
        </div>
        {dash.teams.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            You are currently competing as an independent free agent.
          </div>
        ) : (
          <div className="editorial-panel divide-y divide-[#D4CCBD]">
            {dash.teams.map((tm) => (
              <Link
                key={tm.id}
                to={`/teams/${tm.team_slug}`}
                className="block p-4 hover:bg-[#E9E2D3]/60"
              >
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-mono text-[#A65E3C]">[{tm.tag}]</span>
                  <span className="capitalize">{tm.affiliation_type.replace(/_/g, ' ')}</span>
                </div>
                <p className="font-display font-bold">{tm.team_name}</p>
                <p className="text-xs text-[#77776D] mt-0.5 capitalize">
                  {tm.game_name} · Role: {tm.role} · Status: {tm.status}
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-2 space-y-4 pt-4 border-t border-[#D4CCBD]">
        <h2 className="font-display text-xl font-bold">Recent Match History</h2>
        {!dash.matchHistory || dash.matchHistory.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            No scheduled or completed tournament matches recorded yet.
          </div>
        ) : (
          <div className="editorial-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                  <th className="py-3 px-4">Tournament</th>
                  <th className="py-3 px-4">Matchup</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Schedule (IST)</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4CCBD]">
                {dash.matchHistory.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4">
                      <Link
                        to={`/tournaments/${m.tournament_slug}`}
                        className="font-semibold hover:text-[#A65E3C]"
                      >
                        {m.tournament_title}
                      </Link>
                      <p className="text-xs text-[#77776D]">
                        {m.game_name} · {m.round_label} #{m.match_number}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {m.side_a_name || 'TBA'} vs {m.side_b_name || 'BYE'}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold">
                      {m.score_a !== null && m.score_a !== undefined
                        ? `${m.score_a} — ${m.score_b}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#77776D]">
                      {formatIST(m.scheduled_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <StatusBadge status={m.confirmation_status || m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
