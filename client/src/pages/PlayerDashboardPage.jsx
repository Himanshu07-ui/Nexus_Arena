import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { api, formatINR } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { OverviewTab } from '../components/dashboard/OverviewTab.jsx';
import { GameVerificationTab } from '../components/dashboard/GameVerificationTab.jsx';
import { ApplicationsTab } from '../components/dashboard/ApplicationsTab.jsx';
import { CompetitionsTab } from '../components/dashboard/CompetitionsTab.jsx';
import { SettingsTab } from '../components/dashboard/SettingsTab.jsx';

export function PlayerDashboardPage() {
  const { user, refreshUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [dash, setDash] = useState(null);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    city: '',
    state: '',
    primaryRole: '',
    bio: '',
    recruitmentStatus: 'available',
    recruitmentVisible: true,
  });

  const [selectedGameSlug, setSelectedGameSlug] = useState('efootball');
  const [gpForm, setGpForm] = useState({
    inGameUsername: '',
    publicPlayerId: '',
    peakRank: '',
    preferredRole: '',
    region: 'India',
  });

  const [verifForm, setVerifForm] = useState({
    gameSlug: 'efootball',
    inGameUsername: '',
    publicPlayerId: '',
    notes: '',
  });
  const [profileShot, setProfileShot] = useState(null);
  const [historyShot, setHistoryShot] = useState(null);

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
      showToast(
        'Please attach both an in-game profile screenshot and match history evidence.',
        'error'
      );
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
      showToast(
        action === 'accepted' ? 'Offer accepted! You have joined the roster.' : 'Offer declined.'
      );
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
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">
        Loading dashboard...
      </div>
    );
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

      {tab === 'overview' && (
        <OverviewTab
          dash={dash}
          profileForm={profileForm}
          setProfileForm={setProfileForm}
          onSaveProfile={handleSaveProfile}
          busy={busy}
        />
      )}

      {tab === 'games' && (
        <GameVerificationTab
          dash={dash}
          games={games}
          selectedGameSlug={selectedGameSlug}
          setSelectedGameSlug={setSelectedGameSlug}
          gpForm={gpForm}
          setGpForm={setGpForm}
          onSaveGameProfile={handleSaveGameProfile}
          verifForm={verifForm}
          setVerifForm={setVerifForm}
          setProfileShot={setProfileShot}
          setHistoryShot={setHistoryShot}
          onSubmitVerification={handleSubmitVerification}
          busy={busy}
        />
      )}

      {tab === 'applications' && (
        <ApplicationsTab applications={dash.applications} onWithdrawClick={setWithdrawId} />
      )}

      {tab === 'competitions' && <CompetitionsTab dash={dash} />}

      {tab === 'settings' && (
        <SettingsTab
          userRoles={user.roles}
          onEnableRole={handleEnableRole}
          onOpenDelete={() => setDeleteOpen(true)}
        />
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
