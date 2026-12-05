import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { UserPlus, ShieldCheck } from 'lucide-react';
import { api, formatISTDate } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function TeamDetailPage() {
  const { slug } = useParams();
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [inviteGamerId, setInviteGamerId] = useState('');
  const [inviteRole, setInviteRole] = useState('player');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadTeam = useCallback(async () => {
    try {
      const res = await api.get(`/teams/${slug}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  if (loading) {
    return <div className="max-w-6xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading team...</div>;
  }
  if (!data?.team) {
    return <div className="max-w-6xl mx-auto px-4 py-12 text-sm text-[#A65E3C]">Team not found.</div>;
  }

  const { team, activeMembers, invitedMembers, previousMembers, tournamentHistory, openRecruitments } =
    data;
  const isCaptain = user && (team.captain_user_id === user.id || hasRole('admin'));

  const handleInvite = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/teams/${team.id}/invite`, { gamerId: inviteGamerId, role: inviteRole });
      showToast('Invitation sent to player.');
      setInviteGamerId('');
      await loadTeam();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      await api.patch(`/teams/${team.id}/members/${memberId}`, { status: 'removed' });
      showToast('Member moved to historical roster.');
      await loadTeam();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="editorial-panel p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#A65E3C]">{team.game_full_name}</span>
          <span className="capitalize px-2.5 py-0.5 border border-[#D4CCBD] rounded-[2px]">
            {team.team_type} Squad · Size {team.min_squad_size}–{team.max_squad_size}
          </span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">
          <span className="font-mono text-2xl text-[#A65E3C] mr-3">[{team.tag}]</span>
          {team.name}
        </h1>
        {team.college_name && (
          <p className="text-sm">
            College Affiliation:{' '}
            <Link to={`/colleges/${team.college_slug}`} className="font-semibold underline">
              {team.college_name}
            </Link>
          </p>
        )}
        <p className="text-sm text-[#77776D] max-w-3xl">{team.description}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Active Roster ({activeMembers.length})
          </h2>
          <div className="editorial-panel divide-y divide-[#D4CCBD]">
            {activeMembers.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={m.gamer_id ? `/passport/${m.gamer_id}` : '#'}
                      className="font-display font-bold hover:text-[#A65E3C]"
                    >
                      {m.display_name}
                    </Link>
                    {m.game_verified === 'verified' && (
                      <ShieldCheck className="w-4 h-4 text-[#777B63]" />
                    )}
                  </div>
                  <p className="text-xs text-[#77776D] mt-0.5 capitalize">
                    <span className="font-mono text-[#A65E3C] mr-2">{m.gamer_id}</span>
                    Role: {m.role} · {m.affiliation_type.replace(/_/g, ' ')}
                  </p>
                </div>
                {isCaptain && m.user_id !== team.captain_user_id && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.id)}
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          {invitedMembers.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-[#77776D]">Pending Invitations</p>
              {invitedMembers.map((im) => (
                <div key={im.id} className="editorial-panel-sand p-3 text-xs flex justify-between">
                  <span>
                    {im.display_name} ({im.gamer_id}) — {im.role}
                  </span>
                  <span className="text-[#A65E3C]">Awaiting Acceptance</span>
                </div>
              ))}
            </div>
          )}

          {previousMembers.length > 0 && (
            <div className="space-y-2 pt-4">
              <h3 className="font-display text-lg font-bold">Previous Members</h3>
              <div className="editorial-panel divide-y divide-[#D4CCBD] text-xs">
                {previousMembers.map((pm) => (
                  <div key={pm.id} className="p-3 flex justify-between text-[#77776D]">
                    <span>
                      {pm.display_name} ({pm.role})
                    </span>
                    <span>Left {formatISTDate(pm.left_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          {isCaptain && (
            <form onSubmit={handleInvite} className="editorial-panel p-5 space-y-3">
              <h3 className="font-display text-lg font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#A65E3C]" /> Invite Player by Gamer ID
              </h3>
              <div>
                <label className="block text-xs font-medium mb-1">Universal Gamer ID</label>
                <input
                  type="text"
                  value={inviteGamerId}
                  onChange={(e) => setInviteGamerId(e.target.value)}
                  placeholder="NX-IND-000108"
                  className="input-editorial font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Roster Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="input-editorial"
                >
                  <option value="player">Player</option>
                  <option value="substitute">Substitute</option>
                  <option value="coach">Coach</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full py-2 text-sm">
                {busy ? 'Sending...' : 'Send Roster Invitation'}
              </button>
            </form>
          )}

          <div className="space-y-3">
            <h3 className="font-display text-xl font-bold">Open Recruitment Posts</h3>
            {openRecruitments.length === 0 ? (
              <div className="editorial-panel p-4 text-xs text-[#77776D]">
                No open recruitment slots right now.
              </div>
            ) : (
              openRecruitments.map((r) => (
                <Link key={r.id} to={`/recruitment/${r.id}`} className="block editorial-panel p-4">
                  <p className="font-display font-bold">{r.title}</p>
                  <p className="text-xs text-[#77776D] mt-1">Role: {r.required_role}</p>
                </Link>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-xl font-bold">Tournament History</h3>
            {tournamentHistory.length === 0 ? (
              <div className="editorial-panel p-4 text-xs text-[#77776D]">
                No tournament entries recorded yet.
              </div>
            ) : (
              <div className="editorial-panel divide-y divide-[#D4CCBD]">
                {tournamentHistory.map((th) => (
                  <Link
                    key={th.id}
                    to={`/tournaments/${th.tournament_slug}`}
                    className="block p-3.5 hover:bg-[#E9E2D3]/60 text-sm"
                  >
                    <p className="font-semibold">{th.tournament_title}</p>
                    <p className="text-xs text-[#77776D]">
                      {formatISTDate(th.starts_at)} ·{' '}
                      {th.final_placement ? `Placed #${th.final_placement}` : th.status}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
