import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function TeamsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [teams, setTeams] = useState([]);
  const [games, setGames] = useState([]);
  const [myColleges, setMyColleges] = useState([]);
  const [gameFilter, setGameFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    tag: '',
    gameSlug: 'bgmi',
    teamType: 'independent',
    collegeId: '',
    description: '',
    isRecruiting: true,
  });

  const loadTeams = useCallback(async () => {
    const qs = new URLSearchParams();
    if (gameFilter) qs.set('game', gameFilter);
    if (typeFilter) qs.set('type', typeFilter);
    const res = await api.get(`/teams?${qs.toString()}`);
    setTeams(res.teams || []);
  }, [gameFilter, typeFilter]);

  useEffect(() => {
    api.get('/games').then((r) => setGames(r.games || []));
    if (user) {
      api.get('/colleges/me/managed').then((r) => {
        setMyColleges(r.colleges || []);
        if (r.colleges?.length > 0) {
          setForm((prev) => ({ ...prev, collegeId: r.colleges[0].id }));
        }
      });
    }
  }, [user]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/teams', {
        ...form,
        collegeId: form.teamType === 'college' ? form.collegeId : null,
      });
      showToast('Team created cleanly.');
      setShowCreate(false);
      setForm({
        name: '',
        tag: '',
        gameSlug: 'bgmi',
        teamType: 'independent',
        collegeId: myColleges[0]?.id || '',
        description: '',
        isRecruiting: true,
      });
      await loadTeams();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Squads &amp; Organisations</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Teams Directory</h1>
          <p className="text-sm text-[#77776D] mt-1">
            Independent squads and official college esports teams organized by game title.
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> Create Team
          </button>
        )}
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Create a Game-Specific Team</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Team Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tag (2–10 chars)</label>
              <input
                type="text"
                value={form.tag}
                onChange={(e) => setForm({ ...form, tag: e.target.value })}
                className="input-editorial uppercase"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Game</label>
              <select
                value={form.gameSlug}
                onChange={(e) => setForm({ ...form, gameSlug: e.target.value })}
                className="input-editorial"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.short_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Team Category</label>
              <select
                value={form.teamType}
                onChange={(e) => setForm({ ...form, teamType: e.target.value })}
                className="input-editorial"
              >
                <option value="independent">Independent Team</option>
                {myColleges.length > 0 && <option value="college">College Team</option>}
              </select>
            </div>
          </div>
          {form.teamType === 'college' && myColleges.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1">College</label>
              <select
                value={form.collegeId}
                onChange={(e) => setForm({ ...form, collegeId: e.target.value })}
                className="input-editorial"
              >
                {myColleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input-editorial"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="btn-ghost px-4 py-2 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary px-5 py-2 text-sm">
              {busy ? 'Creating...' : 'Create Team'}
            </button>
          </div>
        </form>
      )}

      <div className="editorial-panel p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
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
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="input-editorial"
        >
          <option value="">Independent &amp; College Teams</option>
          <option value="independent">Independent Teams</option>
          <option value="college">College Teams</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {teams.map((tm) => (
          <Link
            key={tm.id}
            to={`/teams/${tm.slug}`}
            className="editorial-panel p-5 flex flex-col justify-between gap-4 hover:border-[#252923] transition-colors"
          >
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-[#A65E3C]">{tm.game_name}</span>
                <span className="capitalize text-[#77776D]">{tm.team_type}</span>
              </div>
              <h2 className="font-display text-xl font-bold">
                <span className="font-mono text-sm text-[#77776D] mr-2">[{tm.tag}]</span>
                {tm.name}
              </h2>
              {tm.college_name && <p className="text-xs text-[#77776D] mt-1">{tm.college_name}</p>}
              <p className="text-sm text-[#77776D] mt-2 line-clamp-2">{tm.description}</p>
            </div>
            <div className="pt-3 border-t border-[#D4CCBD] flex justify-between text-xs">
              <span>Captain: {tm.captain_name}</span>
              <span>{tm.active_members} Active</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
