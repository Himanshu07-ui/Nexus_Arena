import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function TournamentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [games, setGames] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');

  const game = searchParams.get('game') || '';
  const format = searchParams.get('format') || '';
  const mode = searchParams.get('mode') || '';

  useEffect(() => {
    api.get('/games').then((res) => setGames(res.games || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (game) qs.set('game', game);
    if (format) qs.set('format', format);
    if (mode) qs.set('mode', mode);
    if (searchInput.trim()) qs.set('search', searchInput.trim());

    api
      .get(`/tournaments?${qs.toString()}`)
      .then((res) => setTournaments(res.tournaments || []))
      .finally(() => setLoading(false));
  }, [game, format, mode, searchInput]);

  const updateFilter = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Competitive Schedule</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Tournament Directory</h1>
          <p className="text-sm text-[#77776D] mt-1">
            Solo 1v1 brackets, squad qualifiers, round-robin groups, and points-based series.
          </p>
        </div>
        <Link to="/organiser" className="btn-secondary px-4 py-2 text-sm shrink-0">
          Host a Tournament
        </Link>
      </div>

      {/* Filters Bar */}
      <div className="editorial-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#77776D] absolute left-3 top-3" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search tournaments or city..."
            className="input-editorial pl-9"
          />
        </div>
        <select
          value={game}
          onChange={(e) => updateFilter('game', e.target.value)}
          className="input-editorial"
        >
          <option value="">All Games</option>
          {games.map((g) => (
            <option key={g.id} value={g.slug}>
              {g.short_name}
            </option>
          ))}
        </select>
        <select
          value={format}
          onChange={(e) => updateFilter('format', e.target.value)}
          className="input-editorial"
        >
          <option value="">Solo &amp; Squad</option>
          <option value="solo_1v1">Solo 1v1</option>
          <option value="squad">Squad</option>
        </select>
        <select
          value={mode}
          onChange={(e) => updateFilter('mode', e.target.value)}
          className="input-editorial"
        >
          <option value="">Online &amp; Offline</option>
          <option value="online">Online</option>
          <option value="offline">Offline LAN</option>
          <option value="hybrid">Hybrid</option>
        </select>
      </div>

      {loading ? (
        <div className="editorial-panel p-8 text-sm text-[#77776D]">Loading tournaments...</div>
      ) : tournaments.length === 0 ? (
        <div className="editorial-panel p-10 text-center space-y-2">
          <p className="font-display text-lg font-semibold">No matching tournaments found</p>
          <p className="text-sm text-[#77776D]">
            Try clearing your game or format filters to explore all scheduled competitions.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Editorial Table */}
          <div className="hidden md:block editorial-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                  <th className="py-3.5 px-4">Competition</th>
                  <th className="py-3.5 px-4">Game</th>
                  <th className="py-3.5 px-4">Format</th>
                  <th className="py-3.5 px-4">Mode / Venue</th>
                  <th className="py-3.5 px-4">Deadline (IST)</th>
                  <th className="py-3.5 px-4">Prize Pool</th>
                  <th className="py-3.5 px-4">Entries</th>
                  <th className="py-3.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4CCBD]">
                {tournaments.map((t) => (
                  <tr key={t.id} className="hover:bg-[#E9E2D3]/60">
                    <td className="py-4 px-4">
                      <Link
                        to={`/tournaments/${t.slug}`}
                        className="font-display font-semibold text-base hover:text-[#A65E3C]"
                      >
                        {t.title}
                      </Link>
                      <p className="text-xs text-[#77776D] mt-0.5">
                        Organiser: {t.organiser_name}
                      </p>
                    </td>
                    <td className="py-4 px-4 font-medium">{t.game_name}</td>
                    <td className="py-4 px-4 text-xs capitalize">
                      {t.format === 'solo_1v1' ? '1v1 Solo' : `${t.squad_size}v Squad`} ·{' '}
                      {t.bracket_type.replace('_', ' ')}
                    </td>
                    <td className="py-4 px-4 text-xs">
                      <span className="capitalize font-medium">{t.participation_mode}</span>
                      <div className="text-[#77776D]">{t.location}</div>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#77776D]">
                      {formatISTDate(t.registration_deadline)}
                    </td>
                    <td className="py-4 px-4 font-medium">{formatINR(t.prize_pool_inr)}</td>
                    <td className="py-4 px-4 font-mono text-xs">
                      {t.entry_count}/{t.max_participants}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Redesigned Card Stack */}
          <div className="md:hidden space-y-3">
            {tournaments.map((t) => (
              <Link
                key={t.id}
                to={`/tournaments/${t.slug}`}
                className="block editorial-panel p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#A65E3C]">{t.game_name}</span>
                  <StatusBadge status={t.status} />
                </div>
                <h2 className="font-display text-lg font-bold">{t.title}</h2>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#77776D] pt-1">
                  <div>Format: {t.format === 'solo_1v1' ? '1v1 Solo' : `${t.squad_size}v Squad`}</div>
                  <div>Mode: {t.participation_mode}</div>
                  <div>Prize: {formatINR(t.prize_pool_inr)}</div>
                  <div>Entries: {t.entry_count}/{t.max_participants}</div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
