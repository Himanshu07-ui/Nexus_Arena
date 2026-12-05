import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Upload, ExternalLink, CheckCircle2, Trash2 } from 'lucide-react';
import { api, formatINR, formatIST } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

export function PlayerDashboardPage() {
  const { user, refreshUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [dash, setDash] = useState(null);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');

  // Profile form
  const [profileForm, setProfileForm] = useState({
    displayName: '',
    city: '',
    state: '',
    primaryRole: '',
    bio: '',
    recruitmentStatus: 'available',
    recruitmentVisible: true,
  });

  // Game profile editor
  const [selectedGameSlug, setSelectedGameSlug] = useState('efootball');
  const [gpForm, setGpForm] = useState({
    inGameUsername: '',
    publicPlayerId: '',
    peakRank: '',
    preferredRole: '',
    region: 'India',
  });

  // Verification submission
  const [verifForm, setVerifForm] = useState({
    gameSlug: 'efootball',
    inGameUsername: '',
    publicPlayerId: '',
    notes: '',
  });
  const [profileShot, setProfileShot] = useState(null);
  const [historyShot, setHistoryShot] = useState(null);

  // Confirmations
  const [withdrawId, setWithdrawId] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [dRes, gRes] = await Promise.all([api.get('/players/me/dashboard'), api.get('/games')]);
      setDash(dRes);
      setGames(gRes.games || []);
      setProfileForm({
        displayName: user?.displayName || '',
        city: dRes.profile.city || '',
        state: dRes.profile.state || '',
        primaryRole: dRes.profile.primary_role || '',
        bio: dRes.profile.bio || '',
        recruitmentStatus: dRes.profile.recruitment_status || 'available',
        recruitmentVisible: Boolean(dRes.profile.recruitment_visible),
      });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.displayName, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Pre-fill game identity editor when switching games
  useEffect(() => {
    if (!dash) return;
    const existing = dash.gameProfiles.find((g) => g.game_slug === selectedGameSlug);
    if (existing) {
      setGpForm({
        inGameUsername: existing.in_game_username || '',
        publicPlayerId: existing.public_player_id || '',
        peakRank: existing.peak_rank || '',
        preferredRole: existing.preferred_role || '',
        region: existing.region || 'India',
      });
    } else {
      setGpForm({
        inGameUsername: '',
        publicPlayerId: '',
        peakRank: '',
        preferredRole: '',
        region: 'India',
      });
    }
  }, [selectedGameSlug, dash]);

  useEffect(() => {
    if (!dash) return;
    const existing = dash.gameProfiles.find((g) => g.game_slug === verifForm.gameSlug);
    if (existing) {
      setVerifForm((prev) => ({
        ...prev,
        inGameUsername: existing.in_game_username || '',
        publicPlayerId: existing.public_player_id || '',
      }));
    }
  }, [verifForm.gameSlug, dash]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch('/players/me', profileForm);
      await refreshUser();
      await loadDashboard();
      showToast('Player passport details updated.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGameProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put(`/players/me/game-profiles/${selectedGameSlug}`, gpForm);
      showToast('Game identity saved.');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    if (!profileShot || !historyShot) {
      showToast('Please attach both an in-game profile screenshot and match history evidence.', 'error');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('gameSlug', verifForm.gameSlug);
      fd.append('inGameUsername', verifForm.inGameUsername);
      fd.append('publicPlayerId', verifForm.publicPlayerId);
      fd.append('notes', verifForm.notes);
      fd.append('profileScreenshot', profileShot);
      fd.append('matchHistory', historyShot);
      await api.upload('/verification/submit', fd);
      showToast('Evidence submitted for manual verification review.');
      setProfileShot(null);
      setHistoryShot(null);
      setVerifForm((p) => ({ ...p, notes: '' }));
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOfferRespond = async (offerId, action) => {
    setBusy(true);
    try {
      await api.post(`/recruitment/offers/${offerId}/respond`, { action });
      showToast(action === 'accepted' ? 'Offer accepted! You have joined the roster.' : 'Offer declined.');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTeamInviteRespond = async (teamId, accept) => {
    try {
      await api.post(`/teams/${teamId}/invitation-respond`, { accept });
      showToast(accept ? 'Joined team roster.' : 'Invitation declined.');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleWithdrawApp = async () => {
    if (!withdrawId) return;
    setBusy(true);
    try {
      await api.post(`/recruitment/applications/${withdrawId}/withdraw`);
      showToast('Application withdrawn.');
      setWithdrawId(null);
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEnableRole = async (role) => {
    try {
      await api.post('/auth/roles', { role });
      await refreshUser();
      showToast(`Role ${role.replace('_', ' ')} enabled.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    try {
      await api.delete('/auth/account', { password: deletePassword });
      await logout();
      showToast('Account deleted and personal contact details anonymized.');
      navigate('/');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !dash) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading dashboard...</div>;
  }

  const pendingOffers = dash.offers.filter((o) => o.status === 'sent');
  const pendingInvites = dash.teams.filter((t) => t.status === 'invited');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Passport Summary Banner */}
      <div className="bg-[#252923] text-[#F6F2E9] border border-[#3A4037] rounded-[3px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm font-semibold px-2.5 py-0.5 bg-[#A65E3C] text-[#F6F2E9] rounded-[2px]">
              {dash.profile.gamer_id}
            </span>
            <span className="text-xs text-[#D4CCBD]">
              Profile Completion: <strong className="text-[#F6F2E9]">{dash.completionPct}%</strong>
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold">{user.displayName}</h1>
          <p className="text-xs text-[#D4CCBD]">
            Roles: {user.roles.map((r) => r.replace('_', ' ')).join(' · ')}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to={`/passport/${dash.profile.gamer_id}`}
            className="px-4 py-2 text-xs border border-[#77776D] hover:border-[#F6F2E9] rounded-[3px] inline-flex items-center gap-2"
          >
            <span>Public Gamer Passport</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <Link to="/recruitment" className="btn-primary px-4 py-2 text-xs">
            Find Opportunities
          </Link>
        </div>
      </div>

      {/* Urgent Action Banners (Offers / Team Invites) */}
      {(pendingOffers.length > 0 || pendingInvites.length > 0) && (
        <div className="space-y-3">
          {pendingOffers.map((o) => (
            <div
              key={o.id}
              className="editorial-panel p-5 border-[#A65E3C] flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[#A65E3C]">Formal Recruitment Offer</span>
                  <span>·</span>
                  <span>{o.game_name}</span>
                  <span>·</span>
                  <span className="capitalize">{o.affiliation_type.replace(/_/g, ' ')}</span>
                </div>
                <h2 className="font-display text-lg font-bold">
                  {o.team_name} — {o.role_offered}
                </h2>
                <p className="text-xs text-[#77776D]">
                  {o.is_paid
                    ? `Compensation: ${formatINR(o.compensation_amount)} (${o.payment_frequency || 'Agreed'}) · Duration: ${o.duration || 'Per terms'}`
                    : `Unpaid Roster · ${o.prize_distribution || 'Prize terms apply'}`}
                </p>
                {o.responsibilities && (
                  <p className="text-xs text-[#252923]">Responsibilities: {o.responsibilities}</p>
                )}
                {o.additional_terms && (
                  <p className="text-xs text-[#77776D]">Terms: {o.additional_terms}</p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOfferRespond(o.id, 'rejected')}
                  disabled={busy}
                  className="btn-ghost px-3.5 py-2 text-xs"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => handleOfferRespond(o.id, 'accepted')}
                  disabled={busy}
                  className="btn-primary px-4 py-2 text-xs"
                >
                  Accept Offer &amp; Join
                </button>
              </div>
            </div>
          ))}

          {pendingInvites.map((inv) => (
            <div
              key={inv.id}
              className="editorial-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs text-[#A65E3C] font-semibold">Team Roster Invitation</p>
                <p className="font-display font-bold">
                  [{inv.tag}] {inv.team_name} ({inv.game_name}) as {inv.role}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleTeamInviteRespond(inv.team_id, false)}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => handleTeamInviteRespond(inv.team_id, true)}
                  className="btn-primary px-3 py-1.5 text-xs"
                >
                  Accept Invitation
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D4CCBD] pb-3">
        {[
          { id: 'overview', label: 'Passport & Opportunities' },
          { id: 'games', label: 'Game Profiles & Verification' },
          { id: 'applications', label: `Applications (${dash.applications.length})` },
          { id: 'competitions', label: `Tournaments & Teams (${dash.tournamentEntries.length})` },
          { id: 'settings', label: 'Account Settings' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-[3px] border transition-colors ${
              tab === t.id
                ? 'bg-[#252923] text-[#F6F2E9] border-[#252923]'
                : 'bg-[#F6F2E9] text-[#252923] border-[#D4CCBD] hover:border-[#252923]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Passport & Find Opportunities */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleSaveProfile} className="lg:col-span-7 editorial-panel p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Passport &amp; Recruitment Availability</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Display Name</label>
                <input
                  type="text"
                  value={profileForm.displayName}
                  onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Primary Competitive Role</label>
                <input
                  type="text"
                  value={profileForm.primaryRole}
                  onChange={(e) => setProfileForm({ ...profileForm, primaryRole: e.target.value })}
                  placeholder="e.g. IGL / 1v1 Striker / Rusher"
                  className="input-editorial"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City</label>
                <input
                  type="text"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="input-editorial"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State</label>
                <input
                  type="text"
                  value={profileForm.state}
                  onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                  className="input-editorial"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Player Bio</label>
              <textarea
                rows={3}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                placeholder="Briefly describe your playstyle, availability in IST, and experience..."
                className="input-editorial"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#D4CCBD]">
              <div>
                <label className="block text-xs font-medium mb-1">Recruitment Status</label>
                <select
                  value={profileForm.recruitmentStatus}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, recruitmentStatus: e.target.value })
                  }
                  className="input-editorial"
                >
                  <option value="available">Available for recruitment</option>
                  <option value="open_paid">Open to paid opportunities</option>
                  <option value="open_unpaid">Open to unpaid opportunities</option>
                  <option value="not_looking">Not currently looking</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profileForm.recruitmentVisible}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, recruitmentVisible: e.target.checked })
                    }
                  />
                  <span>Show my recruitment status publicly on my Passport</span>
                </label>
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-primary px-5 py-2.5 text-sm">
              {busy ? 'Saving...' : 'Save Passport Details'}
            </button>
          </form>

          <div className="lg:col-span-5 space-y-5">
            <div className="editorial-panel p-6 space-y-4">
              <h2 className="font-display text-xl font-bold">Find Opportunities</h2>
              <p className="text-sm text-[#77776D] leading-relaxed">
                Your Gamer ID (<span className="font-mono text-[#252923]">{dash.profile.gamer_id}</span>)
                lets you apply to paid independent teams and collegiate guest openings across India.
              </p>
              <div className="space-y-2">
                <Link
                  to="/recruitment?paid=true"
                  className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
                >
                  Browse Paid Roster Openings →
                </Link>
                <Link
                  to="/recruitment"
                  className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
                >
                  Explore College &amp; Free-Agent Trials →
                </Link>
                <Link
                  to="/tournaments"
                  className="block p-3 bg-[#E9E2D3] border border-[#D4CCBD] hover:border-[#252923] text-sm font-medium rounded-[2px]"
                >
                  Register for Upcoming Tournaments →
                </Link>
              </div>
            </div>

            <div className="editorial-panel p-6 space-y-3">
              <h3 className="font-display text-lg font-bold">Per-Game Verification Summary</h3>
              {dash.gameProfiles.length === 0 ? (
                <p className="text-xs text-[#77776D]">
                  No game identities linked yet. Switch to the Game Profiles tab to connect eFootball, BGMI, or Free Fire.
                </p>
              ) : (
                <div className="space-y-2">
                  {dash.gameProfiles.map((gp) => (
                    <div
                      key={gp.id}
                      className="flex items-center justify-between p-2.5 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px]"
                    >
                      <div>
                        <p className="text-xs font-semibold">{gp.game_name}</p>
                        <p className="text-xs text-[#77776D]">{gp.in_game_username}</p>
                      </div>
                      <StatusBadge status={gp.verification_status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Game Profiles & Evidence-Based Manual Verification */}
      {tab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleSaveGameProfile} className="lg:col-span-5 editorial-panel p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Connect Game Identity</h2>
            <p className="text-xs text-[#77776D]">
              Each game is stored and verified separately. Nexus Arena never asks for game
              passwords or OTPs.
            </p>

            <div>
              <label className="block text-xs font-medium mb-1">Select Game</label>
              <select
                value={selectedGameSlug}
                onChange={(e) => setSelectedGameSlug(e.target.value)}
                className="input-editorial"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Exact In-Game Username</label>
              <input
                type="text"
                value={gpForm.inGameUsername}
                onChange={(e) => setGpForm({ ...gpForm, inGameUsername: e.target.value })}
                className="input-editorial"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                {games.find((g) => g.slug === selectedGameSlug)?.identifier_label || 'Public Player ID / UID'}
              </label>
              <input
                type="text"
                value={gpForm.publicPlayerId}
                onChange={(e) => setGpForm({ ...gpForm, publicPlayerId: e.target.value })}
                className="input-editorial"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Peak Rank</label>
                <input
                  type="text"
                  value={gpForm.peakRank}
                  onChange={(e) => setGpForm({ ...gpForm, peakRank: e.target.value })}
                  placeholder="e.g. Division 1 / Ace"
                  className="input-editorial"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Preferred Role</label>
                <input
                  type="text"
                  value={gpForm.preferredRole}
                  onChange={(e) => setGpForm({ ...gpForm, preferredRole: e.target.value })}
                  className="input-editorial"
                />
              </div>
            </div>

            <button type="submit" disabled={busy} className="btn-secondary w-full py-2 text-sm">
              Save Game Profile
            </button>
          </form>

          <form
            onSubmit={handleSubmitVerification}
            className="lg:col-span-7 editorial-panel p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold">Submit Manual Verification Evidence</h2>
                <p className="text-xs text-[#77776D] mt-1">
                  Verification is performed per game. Accepted formats: JPG, JPEG, PNG, WEBP (max 5 MB).
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#777B63] shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Game to Verify</label>
                <select
                  value={verifForm.gameSlug}
                  onChange={(e) => setVerifForm({ ...verifForm, gameSlug: e.target.value })}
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
                <label className="block text-xs font-medium mb-1">Exact In-Game Name</label>
                <input
                  type="text"
                  value={verifForm.inGameUsername}
                  onChange={(e) => setVerifForm({ ...verifForm, inGameUsername: e.target.value })}
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Public Player ID / UID</label>
                <input
                  type="text"
                  value={verifForm.publicPlayerId}
                  onChange={(e) => setVerifForm({ ...verifForm, publicPlayerId: e.target.value })}
                  className="input-editorial"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  In-Game Profile Screenshot *
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setProfileShot(e.target.files?.[0] || null)}
                  className="input-editorial text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Match History / Result Evidence *
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setHistoryShot(e.target.files?.[0] || null)}
                  className="input-editorial text-xs"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Explanatory Notes (Optional)</label>
              <input
                type="text"
                value={verifForm.notes}
                onChange={(e) => setVerifForm({ ...verifForm, notes: e.target.value })}
                placeholder="Context for reviewers..."
                className="input-editorial"
              />
            </div>

            <p className="text-[11px] text-[#77776D]">
              Evidence files are stored privately and visible only to you and authorised Nexus Arena
              reviewers. Verification confirms submitted evidence was reviewed under platform guidelines.
            </p>

            <button
              type="submit"
              disabled={busy}
              className="btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>{busy ? 'Uploading Evidence...' : 'Submit for Manual Review'}</span>
            </button>

            {/* Submission History */}
            {dash.verificationSubmissions.length > 0 && (
              <div className="pt-4 border-t border-[#D4CCBD] space-y-2">
                <p className="text-xs font-semibold text-[#77776D]">Verification History</p>
                {dash.verificationSubmissions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {s.game_name} — {s.submitted_username} ({s.submitted_player_id})
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="text-[#77776D]">Submitted {formatIST(s.submitted_at)}</p>
                    {s.latest_explanation && (
                      <p className="text-[#252923]">Reviewer Note: {s.latest_explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* Tab 3: Applications */}
      {tab === 'applications' && (
        <div className="space-y-4">
          {dash.applications.length === 0 ? (
            <div className="editorial-panel p-8 text-center space-y-3">
              <p className="font-display font-bold text-lg">No recruitment applications yet</p>
              <p className="text-sm text-[#77776D]">
                Explore open paid and college roster trials to apply with your Universal Gamer Passport.
              </p>
              <Link to="/recruitment" className="btn-primary inline-block px-4 py-2 text-sm">
                Browse Openings
              </Link>
            </div>
          ) : (
            <div className="editorial-panel divide-y divide-[#D4CCBD]">
              {dash.applications.map((a) => (
                <div key={a.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#A65E3C]">{a.game_name}</span>
                      <span>·</span>
                      <span>{a.team_name}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <h3 className="font-display text-lg font-bold">{a.post_title}</h3>
                    {a.trial_details && (
                      <p className="text-xs text-[#777B63] font-medium">
                        Trial Details: {a.trial_details}
                      </p>
                    )}
                    {a.reviewer_note && (
                      <p className="text-xs text-[#77776D]">Note: {a.reviewer_note}</p>
                    )}
                  </div>
                  {!['accepted', 'withdrawn', 'rejected'].includes(a.status) && (
                    <button
                      type="button"
                      onClick={() => setWithdrawId(a.id)}
                      className="btn-ghost px-3 py-1.5 text-xs shrink-0"
                    >
                      Withdraw Application
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Tournaments & Teams */}
      {tab === 'competitions' && (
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
                          <Link to={`/tournaments/${m.tournament_slug}`} className="font-semibold hover:text-[#A65E3C]">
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
      )}

      {/* Tab 5: Account Settings & Privacy */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="editorial-panel p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Enable Additional Platform Roles</h2>
            <p className="text-sm text-[#77776D]">
              Players can also act as team captains, college representatives, or tournament
              organisers. Privileged reviewer/admin permissions are granted only by platform admins.
            </p>
            <div className="space-y-2">
              {['team_captain', 'college_rep', 'organiser'].map((r) => {
                const active = user.roles.includes(r);
                return (
                  <div
                    key={r}
                    className="flex items-center justify-between p-3 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px]"
                  >
                    <span className="text-sm font-medium capitalize">{r.replace('_', ' ')}</span>
                    {active ? (
                      <span className="text-xs text-[#777B63] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Enabled
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleEnableRole(r)}
                        className="btn-ghost px-3 py-1 text-xs"
                      >
                        Enable Role
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="editorial-panel p-6 border-[#A65E3C] space-y-4">
            <h2 className="font-display text-xl font-bold text-[#A65E3C]">
              Account Deletion &amp; Data Retention
            </h2>
            <p className="text-sm text-[#77776D] leading-relaxed">
              Deleting your account revokes all active sessions, removes your personal contact
              details (email, phone, bio), and hides your Gamer Passport while preserving immutable
              historical tournament match records.
            </p>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="px-4 py-2 text-xs bg-[#A65E3C] text-[#F6F2E9] rounded-[3px] font-semibold inline-flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete My Account
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(withdrawId)}
        title="Withdraw Recruitment Application?"
        message="Your Gamer Passport application will be withdrawn from this opening. You can reapply later if the opening remains active."
        confirmLabel="Withdraw Application"
        destructive
        busy={busy}
        onConfirm={handleWithdrawApp}
        onCancel={() => setWithdrawId(null)}
      />

      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <div className="editorial-panel max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#A65E3C]">
              Confirm Account Deletion
            </h3>
            <p className="text-xs text-[#77776D]">
              Enter your current password to permanently delete and anonymize your account.
            </p>
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Current password"
              className="input-editorial"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={busy || !deletePassword}
                className="px-4 py-2 text-sm bg-[#A65E3C] text-[#F6F2E9] rounded-[3px] font-semibold"
              >
                {busy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
