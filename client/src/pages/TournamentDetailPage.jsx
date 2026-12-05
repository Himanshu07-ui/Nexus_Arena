import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, Upload, Shield, Calendar } from 'lucide-react';
import { api, formatINR, formatIST } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ReportButton } from '../components/ReportModal.jsx';

export function TournamentDetailPage() {
  const { slug } = useParams();
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [myTeams, setMyTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [regNotes, setRegNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Match result submission state
  const [activeMatch, setActiveMatch] = useState(null);
  const [scoreA, setScoreA] = useState('0');
  const [scoreB, setScoreB] = useState('0');
  const [resultNotes, setResultNotes] = useState('');
  const [evidenceFile, setEvidenceFile] = useState(null);

  // Dispute modal state
  const [disputeMatch, setDisputeMatch] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Resolve dispute modal state
  const [resolvingDispute, setResolvingDispute] = useState(null);
  const [resScoreA, setResScoreA] = useState('0');
  const [resScoreB, setResScoreB] = useState('0');
  const [resNotes, setResNotes] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await api.get(`/tournaments/${slug}`);
      setData(res);
      if (user && res.tournament.format === 'squad') {
        const manage = await api.get('/recruitment/manage');
        const matching = (manage.teams || []).filter((tm) => tm.game_id === res.tournament.game_id);
        setMyTeams(matching);
        if (matching.length > 0) setSelectedTeamId((prev) => prev || matching[0].id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [slug, user, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading tournament...</div>;
  }
  if (!data?.tournament) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#A65E3C]">Tournament not found.</div>;
  }

  const { tournament, entries, matches, disputes } = data;
  const isOrganiser = user && (tournament.organiser_id === user.id || hasRole('admin'));
  const entryMap = Object.fromEntries(entries.map((e) => [e.id, e]));

  const entryLabel = (entryId) => {
    if (!entryId) return 'BYE / TBA';
    const e = entryMap[entryId];
    if (!e) return 'Participant';
    return e.team_name ? `[${e.team_tag}] ${e.team_name}` : `${e.player_name} (${e.gamer_id || ''})`;
  };

  const myRegisteredEntry = user
    ? entries.find(
        (e) =>
          (e.user_id === user.id || myTeams.some((mt) => mt.id === e.team_id)) &&
          ['pending', 'approved'].includes(e.status)
      )
    : null;

  const handleRegister = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/tournaments/${tournament.id}/register`, {
        teamId: tournament.format === 'squad' ? selectedTeamId : undefined,
        notes: regNotes,
      });
      showToast('Tournament registration submitted.');
      setRegNotes('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEntryStatus = async (entryId, status) => {
    try {
      await api.patch(`/tournaments/${tournament.id}/entries/${entryId}`, { status });
      showToast(`Entry marked ${status}.`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleGenerateFixtures = async () => {
    setBusy(true);
    try {
      await api.post(`/tournaments/${tournament.id}/generate-fixtures`);
      showToast('Fixtures generated cleanly.');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitResult = async (e) => {
    e.preventDefault();
    if (!activeMatch) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('scoreA', scoreA);
      fd.append('scoreB', scoreB);
      fd.append('notes', resultNotes);
      if (evidenceFile) fd.append('evidence', evidenceFile);
      await api.upload(`/tournaments/${tournament.id}/matches/${activeMatch.id}/results`, fd);
      showToast('Match result recorded.');
      setActiveMatch(null);
      setEvidenceFile(null);
      setResultNotes('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResult = async (matchId) => {
    try {
      await api.post(`/tournaments/${tournament.id}/matches/${matchId}/confirm`);
      showToast('Match outcome confirmed.');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRescheduleMatch = async (match) => {
    const nextIso = window.prompt(
      'Enter new match date/time (YYYY-MM-DDTHH:MM in local time):',
      new Date(match.scheduled_at || Date.now() + 86400000).toISOString().slice(0, 16)
    );
    if (!nextIso) return;
    try {
      await api.patch(`/tournaments/${tournament.id}/matches/${match.id}/schedule`, {
        scheduledAt: new Date(nextIso).toISOString(),
      });
      showToast('Match schedule updated and participants notified.');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handlePublishStandings = async () => {
    const approved = entries.filter((e) => e.status === 'approved');
    if (approved.length === 0) return;
    const placements = approved.map((e, idx) => ({
      entryId: e.id,
      placement: idx + 1,
      points: Math.max(0, 100 - idx * 20),
    }));
    try {
      await api.post(`/tournaments/${tournament.id}/standings`, { placements });
      showToast('Final tournament standings published.');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRaiseDispute = async (e) => {
    e.preventDefault();
    if (!disputeMatch) return;
    setBusy(true);
    try {
      await api.post(`/tournaments/${tournament.id}/matches/${disputeMatch.id}/dispute`, {
        reason: disputeReason,
      });
      showToast('Dispute logged for organiser/referee review.');
      setDisputeMatch(null);
      setDisputeReason('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveDispute = async (e) => {
    e.preventDefault();
    if (!resolvingDispute) return;
    setBusy(true);
    try {
      await api.post(`/tournaments/${tournament.id}/disputes/${resolvingDispute.id}/resolve`, {
        scoreA: resScoreA,
        scoreB: resScoreB,
        resolutionNotes: resNotes,
      });
      showToast('Dispute resolved with immutable referee ruling.');
      setResolvingDispute(null);
      setResNotes('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Header Summary */}
      <div className="editorial-panel p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#A65E3C]">{tournament.game_name}</span>
            <span className="text-[#77776D]">·</span>
            <span className="capitalize">{tournament.format === 'solo_1v1' ? '1v1 Solo' : `${tournament.squad_size}-Player Squad`}</span>
            <span className="text-[#77776D]">·</span>
            <span className="capitalize">{tournament.bracket_type.replace('_', ' ')}</span>
            <span className="text-[#77776D]">·</span>
            <span className="capitalize">{tournament.participation_mode}</span>
          </div>
          <div className="flex items-center gap-2">
            <ReportButton targetType="tournament" targetId={tournament.id} />
            <StatusBadge status={tournament.status} />
          </div>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold">{tournament.title}</h1>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-[#D4CCBD] text-sm">
          <div>
            <p className="text-xs text-[#77776D]">Prize Pool</p>
            <p className="font-semibold mt-0.5">{formatINR(tournament.prize_pool_inr)}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Entry Fee</p>
            <p className="font-semibold mt-0.5">{formatINR(tournament.entry_fee_inr)}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Registration Deadline</p>
            <p className="font-medium text-xs mt-1">{formatIST(tournament.registration_deadline)}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Kickoff</p>
            <p className="font-medium text-xs mt-1">{formatIST(tournament.starts_at)}</p>
          </div>
          <div>
            <p className="text-xs text-[#77776D]">Venue / Server</p>
            <p className="font-medium text-xs mt-1">{tournament.location}</p>
          </div>
        </div>
      </div>

      {/* Registration & Rules Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Competition Rules &amp; Payouts</h2>
          <p className="text-sm text-[#77776D] leading-relaxed whitespace-pre-line">
            {tournament.rules || 'Standard Nexus Arena fair play rules apply.'}
          </p>
          {tournament.prize_breakdown && (
            <div className="p-3.5 bg-[#E9E2D3] border border-[#D4CCBD] rounded-[2px] text-sm">
              <span className="font-semibold">Prize Distribution: </span>
              {tournament.prize_breakdown}
            </div>
          )}
          <p className="text-xs text-[#77776D]">
            Organised by <span className="font-semibold text-[#252923]">{tournament.organiser_name}</span>
            {tournament.college_name ? ` · Hosted with ${tournament.college_name}` : ''}
          </p>
        </div>

        {/* Registration Box */}
        <div className="lg:col-span-5 editorial-panel p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">Registration</h2>
          {!user ? (
            <div className="space-y-3 text-sm">
              <p className="text-[#77776D]">
                Sign in with your Nexus Arena account and Universal Gamer ID to register.
              </p>
              <Link to="/login" className="btn-primary px-4 py-2 text-sm inline-block">
                Sign In to Register
              </Link>
            </div>
          ) : myRegisteredEntry ? (
            <div className="p-4 bg-[#E9E2D3] border border-[#777B63] rounded-[3px] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Your Entry Status</span>
                <StatusBadge status={myRegisteredEntry.status} />
              </div>
              <p className="text-xs text-[#77776D]">
                Registered as {entryLabel(myRegisteredEntry.id)}
              </p>
            </div>
          ) : tournament.status !== 'open' ? (
            <p className="text-sm text-[#77776D]">Registration is closed for this tournament.</p>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              {tournament.format === 'squad' && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Select {tournament.game_name} Squad
                  </label>
                  {myTeams.length === 0 ? (
                    <p className="text-xs text-[#A65E3C]">
                      You need a {tournament.game_name} team where you are captain.{' '}
                      <Link to="/teams" className="underline">
                        Create a team first
                      </Link>
                      .
                    </p>
                  ) : (
                    <select
                      value={selectedTeamId}
                      onChange={(e) => setSelectedTeamId(e.target.value)}
                      className="input-editorial"
                      required
                    >
                      {myTeams.map((tm) => (
                        <option key={tm.id} value={tm.id}>
                          [{tm.tag}] {tm.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Registration Notes (Optional)</label>
                <input
                  type="text"
                  value={regNotes}
                  onChange={(e) => setRegNotes(e.target.value)}
                  placeholder="Availability or substitute note"
                  className="input-editorial"
                />
              </div>
              <button
                type="submit"
                disabled={busy || (tournament.format === 'squad' && myTeams.length === 0)}
                className="btn-primary w-full py-2.5 text-sm"
              >
                {busy ? 'Submitting...' : 'Submit Tournament Registration'}
              </button>
            </form>
          )}

          {isOrganiser && matches.length === 0 && (
            <div className="pt-4 border-t border-[#D4CCBD]">
              <button
                type="button"
                onClick={handleGenerateFixtures}
                disabled={busy}
                className="btn-secondary w-full py-2 text-sm"
              >
                Generate {tournament.bracket_type.replace('_', ' ')} Fixtures
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Fixtures, Match Results & Dispute Audit History */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-3">
          <h2 className="font-display text-2xl font-bold">Fixtures &amp; Traceable Match Results</h2>
          <span className="text-xs text-[#77776D]">
            Confirmed results are immutable; disputes create an audited referee ruling.
          </span>
        </div>

        {matches.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">
            Fixtures have not been generated yet. Once participants are approved, the organiser can
            generate the bracket.
          </div>
        ) : (
          <div className="space-y-4">
            {matches.map((m) => {
              const activeResult = (m.results || []).find((r) => r.is_active);
              const myParticipantMatch =
                user &&
                ((entryMap[m.entry_a_id]?.user_id === user.id ||
                  myTeams.some((mt) => mt.id === entryMap[m.entry_a_id]?.team_id)) ||
                  (entryMap[m.entry_b_id]?.user_id === user.id ||
                    myTeams.some((mt) => mt.id === entryMap[m.entry_b_id]?.team_id)));

              return (
                <div key={m.id} className="editorial-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[#77776D]">
                      <span className="font-semibold text-[#252923]">
                        {m.round_label} · Match #{m.match_number}
                      </span>
                      {m.scheduled_at && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> {formatIST(m.scheduled_at)}
                        </span>
                      )}
                    </div>
                    <StatusBadge status={m.status} />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center bg-[#E9E2D3]/60 border border-[#D4CCBD] p-4 rounded-[2px]">
                    <div className="md:col-span-4 font-display font-bold text-base">
                      {entryLabel(m.entry_a_id)}
                    </div>
                    <div className="md:col-span-3 text-center font-mono text-xl font-bold">
                      {activeResult ? `${activeResult.score_a} — ${activeResult.score_b}` : 'vs'}
                    </div>
                    <div className="md:col-span-4 md:text-right font-display font-bold text-base">
                      {entryLabel(m.entry_b_id)}
                    </div>
                  </div>

                  {activeResult && (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#77776D]">
                      <div className="space-x-2">
                        <StatusBadge status={activeResult.confirmation_status} />
                        <span>Submitted by {activeResult.submitted_by_name}</span>
                        {activeResult.notes && <span>· "{activeResult.notes}"</span>}
                      </div>
                      {m.evidence?.length > 0 && (
                        <div className="flex gap-2">
                          {m.evidence.map((ev) => (
                            <a
                              key={ev.id}
                              href={`/api/evidence/match/${ev.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="underline text-[#A65E3C]"
                            >
                              View Evidence ({ev.original_filename})
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Match Action Controls */}
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {(myParticipantMatch || isOrganiser) &&
                      m.status !== 'completed' &&
                      m.status !== 'bye' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMatch(m);
                            setScoreA(String(activeResult?.score_a ?? 0));
                            setScoreB(String(activeResult?.score_b ?? 0));
                          }}
                          className="btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" /> Submit Result &amp; Evidence
                        </button>
                      )}

                    {myParticipantMatch &&
                      activeResult?.confirmation_status === 'pending_opponent' &&
                      activeResult.submitted_by !== user.id && (
                        <button
                          type="button"
                          onClick={() => handleConfirmResult(m.id)}
                          className="px-3 py-1.5 text-xs bg-[#777B63] text-[#F6F2E9] rounded-[3px] font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Opponent Score
                        </button>
                      )}

                    {myParticipantMatch && m.status !== 'disputed' && (
                      <button
                        type="button"
                        onClick={() => setDisputeMatch(m)}
                        className="px-3 py-1.5 text-xs border border-[#A65E3C] text-[#A65E3C] rounded-[3px] font-medium inline-flex items-center gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" /> Raise Dispute
                      </button>
                    )}

                    {isOrganiser && m.status !== 'completed' && m.status !== 'bye' && (
                      <button
                        type="button"
                        onClick={() => handleRescheduleMatch(m)}
                        className="btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Calendar className="w-3.5 h-3.5" /> Reschedule
                      </button>
                    )}
                  </div>

                  {/* Audit Trail of Previous Results */}
                  {m.results?.length > 1 && (
                    <div className="pt-3 border-t border-[#D4CCBD] text-xs space-y-1">
                      <p className="font-semibold text-[#77776D]">Result Audit History</p>
                      {m.results.map((r) => (
                        <div key={r.id} className="flex justify-between text-[#77776D]">
                          <span>
                            {r.score_a} - {r.score_b} ({r.confirmation_status.replace('_', ' ')}) by{' '}
                            {r.submitted_by_name}
                          </span>
                          <span>{formatIST(r.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Disputes Section */}
      {disputes.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-3">
            Match Disputes &amp; Referee Rulings
          </h2>
          <div className="space-y-3">
            {disputes.map((d) => (
              <div key={d.id} className="editorial-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={d.status} />
                    <span className="text-xs text-[#77776D]">
                      Raised by {d.raised_by_name} · {formatIST(d.created_at)}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{d.reason}</p>
                  {d.resolution_notes && (
                    <p className="text-xs text-[#777B63]">
                      Resolution ({d.resolved_by_name}): {d.resolution_notes}
                    </p>
                  )}
                </div>
                {(isOrganiser || hasRole('reviewer', 'admin')) && d.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => setResolvingDispute(d)}
                    className="btn-primary px-3.5 py-2 text-xs shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5" /> Referee Resolve
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Registered Participants Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4CCBD] pb-3">
          <h2 className="font-display text-2xl font-bold">
            Registered Participants ({entries.length}/{tournament.max_participants})
          </h2>
          {isOrganiser && tournament.status !== 'completed' && entries.some((e) => e.status === 'approved') && (
            <button
              type="button"
              onClick={handlePublishStandings}
              className="btn-secondary px-3.5 py-1.5 text-xs"
            >
              Publish Final Standings &amp; Complete
            </button>
          )}
        </div>
        <div className="editorial-panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
                <th className="py-3 px-4">Participant</th>
                <th className="py-3 px-4">Affiliation</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Registered</th>
                {isOrganiser && <th className="py-3 px-4 text-right">Organiser Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4CCBD]">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-[#77776D]">
                    No entries registered yet.
                  </td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-4 font-medium">{entryLabel(e.id)}</td>
                    <td className="py-3 px-4 text-xs text-[#77776D]">
                      {e.college_name || (e.team_name ? 'Independent Squad' : 'Individual Player')}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#77776D]">
                      {formatIST(e.registered_at)}
                    </td>
                    {isOrganiser && (
                      <td className="py-3 px-4 text-right space-x-2">
                        {e.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEntryStatus(e.id, 'approved')}
                              className="text-xs px-2.5 py-1 bg-[#777B63] text-[#F6F2E9] rounded-[2px]"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEntryStatus(e.id, 'rejected')}
                              className="text-xs px-2.5 py-1 border border-[#A65E3C] text-[#A65E3C] rounded-[2px]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Submit Result */}
      {activeMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <form onSubmit={handleSubmitResult} className="editorial-panel max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">
              Submit Result — {activeMatch.round_label} #{activeMatch.match_number}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">
                  {entryLabel(activeMatch.entry_a_id)} Score
                </label>
                <input
                  type="number"
                  min="0"
                  value={scoreA}
                  onChange={(e) => setScoreA(e.target.value)}
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  {entryLabel(activeMatch.entry_b_id)} Score
                </label>
                <input
                  type="number"
                  min="0"
                  value={scoreB}
                  onChange={(e) => setScoreB(e.target.value)}
                  className="input-editorial"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Match Evidence Screenshot (JPG/PNG/WEBP)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                className="input-editorial text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Notes</label>
              <input
                type="text"
                value={resultNotes}
                onChange={(e) => setResultNotes(e.target.value)}
                placeholder="Match score summary"
                className="input-editorial"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveMatch(null)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-sm">
                {busy ? 'Uploading...' : 'Submit Result'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Raise Dispute */}
      {disputeMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <form onSubmit={handleRaiseDispute} className="editorial-panel max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Raise Match Dispute</h3>
            <textarea
              rows={4}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe the rule violation, disconnect, or score discrepancy..."
              className="input-editorial"
              required
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisputeMatch(null)} className="btn-ghost px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-sm">
                Submit Dispute
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Referee Resolve Dispute */}
      {resolvingDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <form onSubmit={handleResolveDispute} className="editorial-panel max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Referee Final Ruling</h3>
            <p className="text-xs text-[#77776D]">
              Prior submissions remain preserved in the audit log; this ruling marks the match completed.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Final Score A</label>
                <input
                  type="number"
                  min="0"
                  value={resScoreA}
                  onChange={(e) => setResScoreA(e.target.value)}
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Final Score B</label>
                <input
                  type="number"
                  min="0"
                  value={resScoreB}
                  onChange={(e) => setResScoreB(e.target.value)}
                  className="input-editorial"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mandatory Resolution Explanation</label>
              <textarea
                rows={3}
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder="Explain evidence reviewed and ruling..."
                className="input-editorial"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResolvingDispute(null)} className="btn-ghost px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-sm">
                Finalize Ruling
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
