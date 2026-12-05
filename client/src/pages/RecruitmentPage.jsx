import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, CheckCircle2 } from 'lucide-react';
import { api, formatINR, formatISTDate } from '../lib/api.js';

export function RecruitmentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [games, setGames] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const game = searchParams.get('game') || '';
  const paid = searchParams.get('paid') || '';
  const mode = searchParams.get('mode') || '';

  useEffect(() => {
    api.get('/games').then((r) => setGames(r.games || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (game) qs.set('game', game);
    if (paid) qs.set('paid', paid);
    if (mode) qs.set('mode', mode);
    if (search.trim()) qs.set('search', search.trim());
    api
      .get(`/recruitment/posts?${qs.toString()}`)
      .then((r) => setPosts(r.posts || []))
      .finally(() => setLoading(false));
  }, [game, paid, mode, search]);

  const setFilter = (k, v) => {
    const next = new URLSearchParams(searchParams);
    if (v) next.set(k, v);
    else next.delete(k);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Player Marketplace</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            Recruitment Opportunities
          </h1>
          <p className="text-sm text-[#77776D] mt-1 max-w-2xl">
            Apply directly with your Universal Gamer Passport to independent squads and college
            esports teams. Free agents can represent colleges as guest players without enrolling.
          </p>
        </div>
        <Link to="/recruitment/manage" className="btn-secondary px-4 py-2 text-sm shrink-0">
          Post an Opening
        </Link>
      </div>

      <div className="editorial-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-[#77776D] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search role, team, or college..."
            className="input-editorial pl-9"
          />
        </div>
        <select value={game} onChange={(e) => setFilter('game', e.target.value)} className="input-editorial">
          <option value="">All Games</option>
          {games.map((g) => (
            <option key={g.id} value={g.slug}>
              {g.short_name}
            </option>
          ))}
        </select>
        <select value={paid} onChange={(e) => setFilter('paid', e.target.value)} className="input-editorial">
          <option value="">Paid &amp; Unpaid</option>
          <option value="true">Paid Opportunities Only</option>
          <option value="false">Unpaid / Prize Split</option>
        </select>
        <select value={mode} onChange={(e) => setFilter('mode', e.target.value)} className="input-editorial">
          <option value="">Online &amp; Offline</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
          <option value="hybrid">Hybrid</option>
        </select>
      </div>

      {loading ? (
        <div className="editorial-panel p-8 text-sm text-[#77776D]">Loading recruitment posts...</div>
      ) : posts.length === 0 ? (
        <div className="editorial-panel p-10 text-center text-sm text-[#77776D]">
          No open recruitment postings match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {posts.map((p) => (
            <Link
              key={p.id}
              to={`/recruitment/${p.id}`}
              className="editorial-panel p-6 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#A65E3C]">{p.game_name}</span>
                  <span
                    className={`px-2.5 py-0.5 border rounded-[2px] font-medium ${
                      p.is_paid
                        ? 'border-[#777B63] bg-[#777B63]/15 text-[#252923]'
                        : 'border-[#D4CCBD] bg-[#E9E2D3] text-[#77776D]'
                    }`}
                  >
                    {p.is_paid
                      ? `Paid · ${formatINR(p.compensation_amount)} (${p.payment_frequency || 'Agreed'})`
                      : 'Unpaid / Prize Split'}
                  </span>
                </div>

                <h2 className="font-display text-xl font-bold leading-snug">{p.title}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#77776D]">
                  <span className="font-semibold text-[#252923]">{p.team_name}</span>
                  {p.college_name && (
                    <span className="inline-flex items-center gap-1">
                      · {p.college_name}
                      {p.college_verified === 'verified' && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#777B63]" />
                      )}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-[#77776D] pt-1">
                  <div>Role: {p.required_role}</div>
                  <div>Vacancies: {p.vacancies}</div>
                  <div className="capitalize">Mode: {p.participation_mode}</div>
                  <div>Deadline: {formatISTDate(p.application_deadline)}</div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#D4CCBD] flex items-center justify-between text-xs">
                <span className="text-[#77776D]">{p.application_count} Applications</span>
                <span className="font-semibold text-[#A65E3C]">View Terms &amp; Apply →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
