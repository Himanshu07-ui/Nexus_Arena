import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatINR, formatISTDate } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function RecruitmentManagePage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPostForm, setShowPostForm] = useState(false);

  const [postForm, setPostForm] = useState({
    teamId: '',
    title: '',
    requiredRole: '',
    vacancies: 1,
    minExperience: '',
    eligibilityRequirements: '',
    trialRequirements: '',
    applicationDeadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    participationMode: 'online',
    isPaid: false,
    compensationAmount: 10000,
    paymentFrequency: 'Monthly Stipend',
    prizeSharingTerms: '',
    duration: '3 Months',
    additionalConditions: '',
  });

  // Offer Modal state
  const [offerTarget, setOfferTarget] = useState(null);
  const [offerForm, setOfferForm] = useState({
    roleOffered: 'player',
    isPaid: false,
    compensationAmount: 10000,
    paymentFrequency: 'Monthly Stipend',
    duration: '6 Months',
    responsibilities: '',
    prizeDistribution: '',
    additionalTerms: '',
  });

  const loadData = useCallback(async () => {
    try {
      const res = await api.get('/recruitment/manage');
      setData(res);
      if (res.teams?.length > 0) {
        setPostForm((prev) => ({ ...prev, teamId: prev.teamId || res.teams[0].id }));
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/recruitment/posts', postForm);
      showToast('Recruitment opening published.');
      setShowPostForm(false);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePostStatus = async (postId, status) => {
    try {
      await api.patch(`/recruitment/posts/${postId}`, { status });
      showToast(`Opening marked ${status}.`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAppAction = async (appId, status, promptLabel = '') => {
    let trialDetails = '';
    let reviewerNote = '';
    if (status === 'trial_scheduled') {
      trialDetails = window.prompt('Enter trial schedule / lobby details (in IST):', 'Friday 9:00 PM IST Custom Room') || '';
      if (!trialDetails) return;
    } else if (status === 'rejected' && promptLabel) {
      reviewerNote = window.prompt('Optional explanation for applicant:', '') || '';
    }
    try {
      await api.patch(`/recruitment/applications/${appId}/status`, {
        status,
        trialDetails,
        reviewerNote,
      });
      showToast(`Application updated to ${status.replace('_', ' ')}.`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendOffer = async (e) => {
    e.preventDefault();
    if (!offerTarget) return;
    setBusy(true);
    try {
      await api.post('/recruitment/offers', {
        applicationId: offerTarget.id,
        postId: offerTarget.post_id,
        teamId: offerTarget.team_id,
        gamerId: offerTarget.gamer_id,
        ...offerForm,
      });
      showToast('Formal recruitment offer sent. Player must accept to join the roster.');
      setOfferTarget(null);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading recruitment hub...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4CCBD] pb-6">
        <div>
          <p className="text-xs font-medium text-[#A65E3C] mb-1">Organisation Desk</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            Team &amp; Recruitment Management
          </h1>
          <p className="text-sm text-[#77776D] mt-1">
            Publish openings, shortlist Gamer Passports, schedule trials, and send explicit offers.
          </p>
        </div>
        {data.teams.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPostForm((s) => !s)}
            className="btn-primary px-4 py-2 text-sm shrink-0"
          >
            {showPostForm ? 'Close Form' : 'Publish Recruitment Opening'}
          </button>
        )}
      </div>

      {data.teams.length === 0 ? (
        <div className="editorial-panel p-8 text-center space-y-3">
          <p className="font-display text-xl font-bold">No managed teams yet</p>
          <p className="text-sm text-[#77776D]">
            Create an independent team or a college squad first to publish recruitment openings.
          </p>
          <Link to="/teams" className="btn-primary inline-block px-5 py-2 text-sm">
            Go to Teams Directory
          </Link>
        </div>
      ) : (
        <>
          {showPostForm && (
            <form onSubmit={handleCreatePost} className="editorial-panel p-6 space-y-4">
              <h2 className="font-display text-xl font-bold">New Recruitment Opening</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Team</label>
                  <select
                    value={postForm.teamId}
                    onChange={(e) => setPostForm({ ...postForm, teamId: e.target.value })}
                    className="input-editorial"
                    required
                  >
                    {data.teams.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name} ({tm.game_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Opening Title</label>
                  <input
                    type="text"
                    value={postForm.title}
                    onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
                    placeholder="e.g. Primary IGL — Paid Split"
                    className="input-editorial"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Required Role</label>
                  <input
                    type="text"
                    value={postForm.requiredRole}
                    onChange={(e) => setPostForm({ ...postForm, requiredRole: e.target.value })}
                    placeholder="e.g. Support / Assaulter"
                    className="input-editorial"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Vacancies</label>
                  <input
                    type="number"
                    min="1"
                    max="15"
                    value={postForm.vacancies}
                    onChange={(e) => setPostForm({ ...postForm, vacancies: e.target.value })}
                    className="input-editorial"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Participation</label>
                  <select
                    value={postForm.participationMode}
                    onChange={(e) =>
                      setPostForm({ ...postForm, participationMode: e.target.value })
                    }
                    className="input-editorial"
                  >
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Deadline</label>
                  <input
                    type="date"
                    value={postForm.applicationDeadline}
                    onChange={(e) =>
                      setPostForm({ ...postForm, applicationDeadline: e.target.value })
                    }
                    className="input-editorial"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Duration</label>
                  <input
                    type="text"
                    value={postForm.duration}
                    onChange={(e) => setPostForm({ ...postForm, duration: e.target.value })}
                    className="input-editorial"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Minimum Experience</label>
                  <input
                    type="text"
                    value={postForm.minExperience}
                    onChange={(e) => setPostForm({ ...postForm, minExperience: e.target.value })}
                    className="input-editorial"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Eligibility Requirements</label>
                  <input
                    type="text"
                    value={postForm.eligibilityRequirements}
                    onChange={(e) =>
                      setPostForm({ ...postForm, eligibilityRequirements: e.target.value })
                    }
                    className="input-editorial"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Trial Requirements</label>
                  <input
                    type="text"
                    value={postForm.trialRequirements}
                    onChange={(e) =>
                      setPostForm({ ...postForm, trialRequirements: e.target.value })
                    }
                    className="input-editorial"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Prize-Sharing Terms</label>
                  <input
                    type="text"
                    value={postForm.prizeSharingTerms}
                    onChange={(e) =>
                      setPostForm({ ...postForm, prizeSharingTerms: e.target.value })
                    }
                    className="input-editorial"
                  />
                </div>
              </div>

              <div className="p-4 bg-[#E9E2D3] border border-[#D4CCBD] space-y-3 rounded-[2px]">
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postForm.isPaid}
                    onChange={(e) => setPostForm({ ...postForm, isPaid: e.target.checked })}
                  />
                  <span>This is a paid opportunity (stipend / salary / match payout)</span>
                </label>
                {postForm.isPaid && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Amount (INR)</label>
                      <input
                        type="number"
                        min="0"
                        value={postForm.compensationAmount}
                        onChange={(e) =>
                          setPostForm({ ...postForm, compensationAmount: e.target.value })
                        }
                        className="input-editorial"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Payment Frequency</label>
                      <input
                        type="text"
                        value={postForm.paymentFrequency}
                        onChange={(e) =>
                          setPostForm({ ...postForm, paymentFrequency: e.target.value })
                        }
                        className="input-editorial"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Additional Conditions</label>
                <textarea
                  rows={2}
                  value={postForm.additionalConditions}
                  onChange={(e) =>
                    setPostForm({ ...postForm, additionalConditions: e.target.value })
                  }
                  className="input-editorial"
                />
              </div>

              <button type="submit" disabled={busy} className="btn-primary px-6 py-2.5 text-sm">
                {busy ? 'Publishing...' : 'Publish Recruitment Post'}
              </button>
            </form>
          )}

          {/* Published Posts */}
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-2">
              Your Recruitment Posts ({data.posts.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.posts.map((p) => (
                <div key={p.id} className="editorial-panel p-4 flex justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs mb-1">
                      <span className="font-semibold text-[#A65E3C]">{p.game_name}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <Link to={`/recruitment/${p.id}`} className="font-display font-bold hover:underline">
                      {p.title}
                    </Link>
                    <p className="text-xs text-[#77776D] mt-1">
                      {p.team_name} · Deadline {formatISTDate(p.application_deadline)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    {p.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => handleTogglePostStatus(p.id, 'closed')}
                        className="btn-ghost px-2.5 py-1 text-xs"
                      >
                        Close
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleTogglePostStatus(p.id, 'open')}
                        className="btn-ghost px-2.5 py-1 text-xs"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Applications Queue */}
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-2">
              Incoming Applications ({data.applications.length})
            </h2>
            {data.applications.length === 0 ? (
              <div className="editorial-panel p-6 text-sm text-[#77776D]">
                No applications received yet.
              </div>
            ) : (
              <div className="editorial-panel divide-y divide-[#D4CCBD]">
                {data.applications.map((a) => (
                  <div
                    key={a.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Link
                          to={`/passport/${a.gamer_id}`}
                          className="font-mono font-semibold text-[#A65E3C] underline"
                        >
                          {a.gamer_id}
                        </Link>
                        <span className="font-semibold text-[#252923]">{a.player_name}</span>
                        <span>·</span>
                        <span>{a.game_name}</span>
                        {a.game_verification_status && (
                          <StatusBadge status={a.game_verification_status} />
                        )}
                        <StatusBadge status={a.status} />
                      </div>
                      <p className="text-sm font-medium">{a.post_title}</p>
                      {a.message && <p className="text-xs text-[#77776D]">"{a.message}"</p>}
                      {a.trial_details && (
                        <p className="text-xs text-[#777B63]">Trial: {a.trial_details}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Link
                        to={`/passport/${a.gamer_id}`}
                        className="btn-ghost px-3 py-1.5 text-xs"
                      >
                        View Passport
                      </Link>
                      {!['accepted', 'rejected', 'withdrawn'].includes(a.status) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAppAction(a.id, 'shortlisted')}
                            className="btn-ghost px-3 py-1.5 text-xs"
                          >
                            Shortlist
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAppAction(a.id, 'trial_scheduled')}
                            className="btn-ghost px-3 py-1.5 text-xs"
                          >
                            Schedule Trial
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfferTarget(a)}
                            className="btn-primary px-3 py-1.5 text-xs"
                          >
                            Send Offer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAppAction(a.id, 'rejected', 'reason')}
                            className="px-3 py-1.5 text-xs border border-[#A65E3C] text-[#A65E3C] rounded-[3px]"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Sent Offers */}
          {data.offers.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-bold border-b border-[#D4CCBD] pb-2">
                Sent Roster Offers ({data.offers.length})
              </h2>
              <div className="editorial-panel divide-y divide-[#D4CCBD]">
                {data.offers.map((o) => (
                  <div key={o.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm">
                        {o.player_name} ({o.gamer_id}) → {o.team_name}
                      </p>
                      <p className="text-xs text-[#77776D] capitalize">
                        Role: {o.role_offered} · {o.affiliation_type.replace(/_/g, ' ')} ·{' '}
                        {o.is_paid ? formatINR(o.compensation_amount) : 'Unpaid'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={o.status} />
                      {o.status === 'sent' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.post(`/recruitment/offers/${o.id}/respond`, { action: 'withdrawn' });
                              showToast('Offer withdrawn.');
                              await loadData();
                            } catch (err) {
                              showToast(err.message, 'error');
                            }
                          }}
                          className="btn-ghost px-2.5 py-1 text-xs"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Modal: Send Formal Offer */}
      {offerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <form onSubmit={handleSendOffer} className="editorial-panel max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-xl font-bold">
              Send Formal Offer to {offerTarget.player_name}
            </h3>
            <p className="text-xs text-[#77776D]">
              Players must explicitly review and accept these terms before joining your roster.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Role Offered</label>
                <select
                  value={offerForm.roleOffered}
                  onChange={(e) => setOfferForm({ ...offerForm, roleOffered: e.target.value })}
                  className="input-editorial"
                >
                  <option value="player">Player</option>
                  <option value="substitute">Substitute</option>
                  <option value="captain">Captain</option>
                  <option value="coach">Coach</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Duration</label>
                <input
                  type="text"
                  value={offerForm.duration}
                  onChange={(e) => setOfferForm({ ...offerForm, duration: e.target.value })}
                  className="input-editorial"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={offerForm.isPaid}
                onChange={(e) => setOfferForm({ ...offerForm, isPaid: e.target.checked })}
              />
              <span>Paid compensation offer (no automatic off-platform payment processing)</span>
            </label>

            {offerForm.isPaid && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    min="0"
                    value={offerForm.compensationAmount}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, compensationAmount: e.target.value })
                    }
                    className="input-editorial"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Payment Frequency</label>
                  <input
                    type="text"
                    value={offerForm.paymentFrequency}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, paymentFrequency: e.target.value })
                    }
                    className="input-editorial"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Responsibilities</label>
              <textarea
                rows={2}
                value={offerForm.responsibilities}
                onChange={(e) => setOfferForm({ ...offerForm, responsibilities: e.target.value })}
                className="input-editorial"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Prize Distribution</label>
              <input
                type="text"
                value={offerForm.prizeDistribution}
                onChange={(e) => setOfferForm({ ...offerForm, prizeDistribution: e.target.value })}
                className="input-editorial"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Additional Terms</label>
              <input
                type="text"
                value={offerForm.additionalTerms}
                onChange={(e) => setOfferForm({ ...offerForm, additionalTerms: e.target.value })}
                className="input-editorial"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOfferTarget(null)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary px-5 py-2 text-sm">
                {busy ? 'Sending...' : 'Send Official Offer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
