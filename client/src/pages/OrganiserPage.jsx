import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function OrganiserPage() {
  const { showToast } = useToast();
  const [tournaments, setTournaments] = useState([]);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    title: '',
    gameSlug: 'efootball',
    format: 'solo_1v1',
    bracketType: 'knockout',
    participationMode: 'online',
    location: 'Online (India)',
    maxParticipants: 32,
    squadSize: 1,
    entryFeeInr: 0,
    prizePoolInr: 15000,
    prizeBreakdown: '1st: ₹9,000 | 2nd: ₹4,000 | 3rd: ₹2,000',
    rules: '',
    registrationDeadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    startsAt: new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 16),
  });

  const loadData = useCallback(async () => {
    try {
      const [tRes, gRes] = await Promise.all([api.get('/tournaments/me/managed'), api.get('/games')]);
      setTournaments(tRes.tournaments || []);
      setGames(gRes.games || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/tournaments', form);
      showToast(`Tournament "${res.tournament.title}" published.`);
      setForm((prev) => ({ ...prev, title: '', rules: '' }));
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="border-b border-[#D4CCBD] pb-6">
        <p className="text-xs font-medium text-[#A65E3C] mb-1">Tournament Management System</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">Organiser Desk</h1>
        <p className="text-sm text-[#77776D] mt-1">
          Create brackets, approve entries, generate fixtures, reschedule matches, and resolve disputes.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handleCreate} className="lg:col-span-6 editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Create New Tournament</h2>
          <div>
            <label className="block text-xs font-medium mb-1">Tournament Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Mumbai Monsoon eFootball Cup"
              className="input-editorial"
              required
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
              <label className="block text-xs font-medium mb-1">Format</label>
              <select
                value={form.format}
                onChange={(e) =>
                  setForm({
                    ...form,
                    format: e.target.value,
                    squadSize: e.target.value === 'solo_1v1' ? 1 : 4,
                  })
                }
                className="input-editorial"
              >
                <option value="solo_1v1">Solo 1v1</option>
                <option value="squad">Squad</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Competition Type</label>
              <select
                value={form.bracketType}
                onChange={(e) => setForm({ ...form, bracketType: e.target.value })}
                className="input-editorial"
              >
                <option value="knockout">Knockout</option>
                <option value="round_robin">Round-Robin</option>
                <option value="points">Points Series</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Mode</label>
              <select
                value={form.participationMode}
                onChange={(e) => setForm({ ...form, participationMode: e.target.value })}
                className="input-editorial"
              >
                <option value="online">Online</option>
                <option value="offline">Offline LAN</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Max Slots</label>
              <input
                type="number"
                min="2"
                max="256"
                value={form.maxParticipants}
                onChange={(e) => setForm({ ...form, maxParticipants: e.target.value })}
                className="input-editorial"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Prize Pool (INR)</label>
              <input
                type="number"
                min="0"
                value={form.prizePoolInr}
                onChange={(e) => setForm({ ...form, prizePoolInr: e.target.value })}
                className="input-editorial"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Registration Deadline (IST)</label>
              <input
                type="datetime-local"
                value={form.registrationDeadline}
                onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })}
                className="input-editorial text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tournament Kickoff (IST)</label>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="input-editorial text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Location / Server</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="input-editorial"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Official Rules</label>
            <textarea
              rows={3}
              value={form.rules}
              onChange={(e) => setForm({ ...form, rules: e.target.value })}
              placeholder="Specify match length, check-in window, and evidence requirements..."
              className="input-editorial"
            />
          </div>

          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 text-sm">
            {busy ? 'Publishing...' : 'Publish Tournament'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Your Hosted Tournaments</h2>
          {loading ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">Loading...</div>
          ) : tournaments.length === 0 ? (
            <div className="editorial-panel p-6 text-sm text-[#77776D]">
              You have not created any tournaments yet.
            </div>
          ) : (
            <div className="space-y-3">
              {tournaments.map((t) => (
                <Link
                  key={t.id}
                  to={`/tournaments/${t.slug}`}
                  className="block editorial-panel p-5 hover:border-[#252923] transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#A65E3C]">{t.game_name}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="font-display text-lg font-bold">{t.title}</h3>
                  <div className="mt-2 flex flex-wrap justify-between text-xs text-[#77776D]">
                    <span>Starts {formatISTDate(t.starts_at)}</span>
                    <span>
                      {t.entry_count}/{t.max_participants} Entries · Prize {formatINR(t.prize_pool_inr)}
                    </span>
                  </div>
                  {t.open_disputes > 0 && (
                    <p className="text-xs text-[#A65E3C] font-semibold mt-1">
                      {t.open_disputes} open dispute(s) require referee review
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
