import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShieldCheck, MapPin } from 'lucide-react';
import { api } from '../lib/api.js';

export function PlayersDirectoryPage() {
  const [players, setPlayers] = useState([]);
  const [games, setGames] = useState([]);
  const [search, setSearch] = useState('');
  const [game, setGame] = useState('');
  const [recruitment, setRecruitment] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/games').then((r) => setGames(r.games || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (game) qs.set('game', game);
    if (recruitment) qs.set('recruitment', recruitment);
    api
      .get(`/players?${qs.toString()}`)
      .then((r) => setPlayers(r.players || []))
      .finally(() => setLoading(false));
  }, [search, game, recruitment]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Universal Gamer ID Registry</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Players &amp; Passports</h1>
          <p className="text-sm text-[#77776D] mt-1">
            Discover verified competitors across India by Universal Gamer ID, game discipline, and
            recruitment availability.
          </p>
        </div>
        <Link to="/register" className="btn-primary px-4 py-2 text-sm shrink-0">
          Claim Your Gamer ID
        </Link>
      </div>

      <div className="editorial-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-[#77776D] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Gamer ID (NX-IND-...), name, or city..."
            className="input-editorial pl-9"
          />
        </div>
        <select value={game} onChange={(e) => setGame(e.target.value)} className="input-editorial">
          <option value="">All Games</option>
          {games.map((g) => (
            <option key={g.id} value={g.slug}>
              {g.short_name}
            </option>
          ))}
        </select>
        <select
          value={recruitment}
          onChange={(e) => setRecruitment(e.target.value)}
          className="input-editorial"
        >
          <option value="">Any Availability</option>
          <option value="open">Open to Recruitment</option>
          <option value="paid">Open to Paid Offers</option>
        </select>
      </div>

      {loading ? (
        <div className="editorial-panel p-8 text-sm text-[#77776D]">Loading players...</div>
      ) : players.length === 0 ? (
        <div className="editorial-panel p-10 text-center text-sm text-[#77776D]">
          No players match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {players.map((p) => (
            <Link
              key={p.gamerId}
              to={`/passport/${p.gamerId}`}
              className="editorial-panel p-5 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#A65E3C]">
                    {p.gamerId}
                  </span>
                  <span className="text-xs font-mono">
                    {p.wins}W – {p.losses}L
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold">{p.displayName}</h2>
                <p className="text-xs text-[#77776D]">{p.primaryRole || 'Competitive Player'}</p>
                <p className="text-xs text-[#77776D] inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {p.city || 'India'}
                  {p.state ? `, ${p.state}` : ''}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-2">
                  {(p.games || []).map((g) => (
                    <span
                      key={g.game_slug}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border rounded-[2px] ${
                        g.verification_status === 'verified'
                          ? 'border-[#777B63] bg-[#777B63]/15 text-[#252923]'
                          : 'border-[#D4CCBD] bg-[#E9E2D3] text-[#77776D]'
                      }`}
                    >
                      {g.verification_status === 'verified' && (
                        <ShieldCheck className="w-3 h-3 text-[#777B63]" />
                      )}
                      {g.game_name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs">
                <span className="capitalize text-[#77776D]">
                  {p.recruitmentStatus === 'private'
                    ? 'Availability Private'
                    : p.recruitmentStatus.replace(/_/g, ' ')}
                </span>
                <span className="font-semibold text-[#252923]">View Passport →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
