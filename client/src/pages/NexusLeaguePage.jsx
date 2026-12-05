import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2 } from 'lucide-react';
import { api, formatISTDate } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function NexusLeaguePage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [seasonId, setSeasonId] = useState('');
  const [divisionTab, setDivisionTab] = useState('overall');
  const [loading, setLoading] = useState(true);

  // Admin / Organiser placement recording
  const [placementForm, setPlacementForm] = useState({
    collegeId: '',
    gameSlug: 'efootball',
    placement: '1',
    eventLabel: '',
  });
  const [busy, setBusy] = useState(false);

  const loadLeague = useCallback(async (selectedId = '') => {
    setLoading(true);
    try {
      const qs = selectedId ? `?seasonId=${selectedId}` : '';
      const res = await api.get(`/league${qs}`);
      setData(res);
      if (res.currentSeason) setSeasonId(res.currentSeason.id);
      if (res.eligibleColleges?.length > 0) {
        setPlacementForm((prev) => ({
          ...prev,
          collegeId: prev.collegeId || res.eligibleColleges[0].id,
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeague();
  }, [loadLeague]);

  const handleRecordPlacement = async (e) => {
    e.preventDefault();
    if (!data?.currentSeason) return;
    setBusy(true);
    try {
      const res = await api.post(`/league/seasons/${data.currentSeason.id}/record-placement`, placementForm);
      showToast(res.message);
      setPlacementForm((p) => ({ ...p, eventLabel: '' }));
      await loadLeague(data.currentSeason.id);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading Nexus League...</div>;
  }

  const season = data?.currentSeason;
  const pointsConfig = season?.points_config || {};

  const displayedStandings =
    divisionTab === 'overall'
      ? data?.overallStandings || []
      : (data?.gameStandings || []).filter((gs) => gs.game_slug === divisionTab);

  const handleEditPointsConfig = async () => {
    if (!season) return;
    const raw = window.prompt(
      'Update points configuration JSON:',
      JSON.stringify(pointsConfig, null, 2)
    );
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      await api.patch(`/league/seasons/${season.id}/points-config`, { pointsConfig: parsed });
      showToast('Season points rules updated.');
      await loadLeague(season.id);
    } catch (err) {
      showToast(err.message || 'Invalid JSON configuration.', 'error');
    }
  };

  return (
    <div>
      {/* Dark Charcoal Flagship Header */}
      <section className="bg-[#252923] text-[#F6F2E9] border-b border-[#3A4037]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="px-3 py-1 bg-[#A65E3C] text-[#F6F2E9] text-xs font-semibold rounded-[2px]">
              Flagship Intercollege Championship
            </span>
            {data?.seasons?.length > 1 && (
              <select
                value={seasonId}
                onChange={(e) => loadLeague(e.target.value)}
                className="bg-[#1E211C] border border-[#3A4037] px-3 py-1.5 text-xs rounded-[3px]"
              >
                {data.seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.academic_year})
                  </option>
                ))}
              </select>
            )}
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-bold">
            {season?.name || 'Nexus League'}
          </h1>
          <p className="text-sm sm:text-base text-[#D4CCBD] max-w-3xl leading-relaxed">
            {season?.description}
          </p>
          {season && (
            <div className="flex flex-wrap gap-6 text-xs text-[#D4CCBD] pt-2">
              <span>Academic Year: {season.academic_year}</span>
              <span>Window: {formatISTDate(season.starts_at)} — {formatISTDate(season.ends_at)}</span>
              {season.champion_college_name && (
                <span className="text-[#A65E3C] font-semibold inline-flex items-center gap-1">
                  <Award className="w-4 h-4" /> Champion: {season.champion_college_name}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
        {/* Game Events */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Season Game Divisions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {(data?.events || []).map((ev) => (
              <div key={ev.id} className="editorial-panel p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#A65E3C]">{ev.game_name}</span>
                  <StatusBadge status={ev.status} />
                </div>
                <h3 className="font-display text-lg font-bold">{ev.name}</h3>
                <p className="text-xs text-[#77776D]">
                  Format: {ev.format === 'solo_1v1' ? 'Individual 1v1' : 'Squad-Based'}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Overall Institutional Standings */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#D4CCBD] pb-3">
            <div>
              <h2 className="font-display text-2xl font-bold">
                {divisionTab === 'overall'
                  ? 'Combined Institutional Leaderboard'
                  : `${divisionTab.toUpperCase()} Division Standings`}
              </h2>
              <span className="text-xs text-[#77776D]">
                Verified colleges only · Calculated from published rules
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'overall', label: 'Overall' },
                { id: 'efootball', label: 'eFootball' },
                { id: 'bgmi', label: 'BGMI' },
                { id: 'free-fire', label: 'Free Fire' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDivisionTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium border rounded-[3px] ${
                    divisionTab === t.id
                      ? 'bg-[#252923] text-[#F6F2E9] border-[#252923]'
                      : 'bg-[#F6F2E9] text-[#252923] border-[#D4CCBD]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="editorial-panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                  <th className="py-3.5 px-4">Rank</th>
                  <th className="py-3.5 px-4">College / University</th>
                  <th className="py-3.5 px-4">City</th>
                  <th className="py-3.5 px-4 text-right">Events</th>
                  <th className="py-3.5 px-4 text-right">Wins</th>
                  <th className="py-3.5 px-4 text-right">Podiums</th>
                  <th className="py-3.5 px-4 text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D4CCBD]">
                {displayedStandings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 px-4 text-center text-[#77776D]">
                      No standings recorded yet for this division.
                    </td>
                  </tr>
                ) : (
                  displayedStandings.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#E9E2D3]/60">
                      <td className="py-3.5 px-4 font-mono font-bold text-[#A65E3C]">
                        #{row.rank || idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/colleges/${row.college_slug}`}
                          className="font-display font-bold hover:text-[#A65E3C] inline-flex items-center gap-1.5"
                        >
                          {row.college_name}
                          {row.verification_status === 'verified' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#777B63]" />
                          )}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#77776D]">{row.city}</td>
                      <td className="py-3.5 px-4 text-right">{row.events_played}</td>
                      <td className="py-3.5 px-4 text-right">{row.wins}</td>
                      <td className="py-3.5 px-4 text-right">{row.podiums}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-base">
                        {row.total_points}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Transparent Points Matrix */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-3">
              <h2 className="font-display text-2xl font-bold">
                Published Points Scoring Rules
              </h2>
              {hasRole('admin') && (
                <button
                  type="button"
                  onClick={handleEditPointsConfig}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  Configure Points Rules
                </button>
              )}
            </div>
            <div className="editorial-panel overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4 text-right">1st</th>
                    <th className="py-3 px-4 text-right">2nd</th>
                    <th className="py-3 px-4 text-right">3rd</th>
                    <th className="py-3 px-4 text-right">4th</th>
                    <th className="py-3 px-4 text-right">Participation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4CCBD]">
                  {Object.entries(pointsConfig).map(([slug, rules]) => (
                    <tr key={slug}>
                      <td className="py-3 px-4 font-semibold uppercase text-xs">{slug}</td>
                      <td className="py-3 px-4 text-right font-mono">{rules['1'] ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono">{rules['2'] ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono">{rules['3'] ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono">{rules['4'] ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono">{rules.participation ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {hasRole('admin', 'organiser') && (
            <form
              onSubmit={handleRecordPlacement}
              className="lg:col-span-5 editorial-panel p-6 space-y-4"
            >
              <h3 className="font-display text-lg font-bold">
                Record Official Event Placement (Admin / Organiser)
              </h3>
              <p className="text-xs text-[#77776D]">
                Points are calculated automatically from the published season rules above.
              </p>
              <div>
                <label className="block text-xs font-medium mb-1">Verified College</label>
                <select
                  value={placementForm.collegeId}
                  onChange={(e) => setPlacementForm({ ...placementForm, collegeId: e.target.value })}
                  className="input-editorial"
                  required
                >
                  {(data?.eligibleColleges || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Game Division</label>
                  <select
                    value={placementForm.gameSlug}
                    onChange={(e) => setPlacementForm({ ...placementForm, gameSlug: e.target.value })}
                    className="input-editorial"
                  >
                    <option value="efootball">eFootball</option>
                    <option value="bgmi">BGMI</option>
                    <option value="free-fire">Free Fire</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Placement</label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={placementForm.placement}
                    onChange={(e) => setPlacementForm({ ...placementForm, placement: e.target.value })}
                    className="input-editorial"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Event / Stage Label</label>
                <input
                  type="text"
                  value={placementForm.eventLabel}
                  onChange={(e) => setPlacementForm({ ...placementForm, eventLabel: e.target.value })}
                  placeholder="e.g. West Zone Qualifier"
                  className="input-editorial"
                  required
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full py-2 text-sm">
                {busy ? 'Calculating...' : 'Award Rule-Based Points'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
