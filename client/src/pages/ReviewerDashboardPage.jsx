import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Eye } from 'lucide-react';
import { api, formatIST, getStoredToken } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

function PrivateEvidenceImage({ evidenceId, label }) {
  const [src, setSrc] = useState('');
  const [err, setErr] = useState(false);

  useEffect(() => {
    let url = '';
    const token = getStoredToken();
    fetch(`/api/evidence/verification/${evidenceId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    })
      .then((res) => {
        if (!res.ok) throw new Error('Access denied');
        return res.blob();
      })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => setErr(true));

    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [evidenceId]);

  if (err) {
    return (
      <div className="p-4 border border-[#D4CCBD] bg-[#E9E2D3] text-xs text-[#A65E3C]">
        Unable to load private evidence ({label}).
      </div>
    );
  }
  if (!src) {
    return (
      <div className="h-44 border border-[#D4CCBD] bg-[#E9E2D3] flex items-center justify-center text-xs text-[#77776D]">
        Loading private evidence...
      </div>
    );
  }
  return (
    <div className="border border-[#D4CCBD] bg-[#252923] p-1.5 rounded-[2px]">
      <img src={src} alt={label} className="w-full max-h-60 object-contain rounded-[1px]" />
    </div>
  );
}

export function ReviewerDashboardPage() {
  const { showToast } = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('pending_review');
  const [selected, setSelected] = useState(null);
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/verification/queue${qs}`);
      setSubmissions(res.submissions || []);
      if (res.submissions?.length > 0) {
        setSelected((prev) =>
          prev && res.submissions.some((s) => s.id === prev.id)
            ? res.submissions.find((s) => s.id === prev.id)
            : res.submissions[0]
        );
      } else {
        setSelected(null);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = async (decision) => {
    if (!selected) return;
    if (decision === 'rejected' && explanation.trim().length < 5) {
      showToast('A clear rejection explanation is mandatory when rejecting.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/verification/submissions/${selected.id}/review`, {
        decision,
        explanation: explanation.trim(),
      });
      showToast(`Submission marked ${decision}. Player notified and audit logged.`);
      setExplanation('');
      await loadQueue();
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
          <p className="text-xs font-medium text-[#777B63] mb-1">Authorised Reviewer Desk</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            Manual Gamer Verification Queue
          </h1>
          <p className="text-sm text-[#77776D] mt-1">
            Review per-game screenshot evidence and player identifiers. Every decision is recorded
            in the platform audit log.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-editorial w-auto"
        >
          <option value="pending_review">Pending Review</option>
          <option value="verified">Approved History</option>
          <option value="rejected">Rejected History</option>
          <option value="">All Submissions</option>
        </select>
      </div>

      {loading ? (
        <div className="editorial-panel p-8 text-sm text-[#77776D]">Loading verification queue...</div>
      ) : submissions.length === 0 ? (
        <div className="editorial-panel p-10 text-center text-sm text-[#77776D]">
          No verification submissions in this queue.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Queue List */}
          <div className="lg:col-span-5 editorial-panel divide-y divide-[#D4CCBD] max-h-[75vh] overflow-y-auto">
            {submissions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelected(s);
                  setExplanation('');
                }}
                className={`w-full text-left p-4 transition-colors ${
                  selected?.id === s.id ? 'bg-[#E9E2D3]' : 'hover:bg-[#E9E2D3]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="font-mono font-semibold text-[#A65E3C]">{s.gamer_id}</span>
                  <StatusBadge status={s.status} />
                </div>
                <p className="font-display font-bold text-base">
                  {s.player_name} · {s.game_name}
                </p>
                <p className="text-xs text-[#77776D] mt-0.5">
                  IGN: {s.submitted_username} · ID: {s.submitted_player_id || '—'}
                </p>
                <p className="text-[11px] text-[#77776D] mt-1">
                  Submitted {formatIST(s.submitted_at)}
                </p>
              </button>
            ))}
          </div>

          {/* Inspection Pane */}
          {selected && (
            <div className="lg:col-span-7 editorial-panel p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D4CCBD] pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#A65E3C]">
                      {selected.gamer_id}
                    </span>
                    <Link to={`/passport/${selected.gamer_id}`} className="underline text-[#77776D]">
                      View Public Passport
                    </Link>
                  </div>
                  <h2 className="font-display text-2xl font-bold mt-1">
                    {selected.player_name} — {selected.game_name}
                  </h2>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-[#E9E2D3]/60 border border-[#D4CCBD] rounded-[2px] text-sm">
                <div>
                  <p className="text-xs text-[#77776D]">Submitted In-Game Username</p>
                  <p className="font-semibold mt-0.5">{selected.submitted_username}</p>
                </div>
                <div>
                  <p className="text-xs text-[#77776D]">{selected.identifier_label || 'Player ID'}</p>
                  <p className="font-mono font-semibold mt-0.5">
                    {selected.submitted_player_id || 'Not provided'}
                  </p>
                </div>
                {selected.notes && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-[#77776D]">Player Notes</p>
                    <p className="text-xs mt-0.5">{selected.notes}</p>
                  </div>
                )}
              </div>

              {/* Secure Private Evidence Screenshots */}
              <div className="space-y-4">
                <p className="text-xs font-semibold text-[#77776D] flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" /> Private Evidence Files (Access-Controlled)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(selected.evidence || []).map((ev) => (
                    <div key={ev.id} className="space-y-1.5">
                      <p className="text-xs font-medium capitalize">
                        {ev.evidence_type.replace('_', ' ')} ({ev.original_filename})
                      </p>
                      <PrivateEvidenceImage
                        evidenceId={ev.id}
                        label={ev.evidence_type.replace('_', ' ')}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Decision Controls */}
              {selected.status === 'pending_review' && (
                <div className="pt-4 border-t border-[#D4CCBD] space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Reviewer Notes / Mandatory Explanation if Rejecting
                    </label>
                    <textarea
                      rows={3}
                      value={explanation}
                      onChange={(e) => setExplanation(e.target.value)}
                      placeholder="Confirm identifiers match screenshots, or explain exactly what needs resubmission..."
                      className="input-editorial"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => handleDecision('verified')}
                      disabled={busy}
                      className="px-5 py-2.5 text-sm bg-[#777B63] text-[#F6F2E9] hover:bg-[#626651] rounded-[3px] font-semibold inline-flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approve {selected.game_name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision('rejected')}
                      disabled={busy}
                      className="px-5 py-2.5 text-sm bg-[#A65E3C] text-[#F6F2E9] hover:bg-[#8E4E30] rounded-[3px] font-semibold inline-flex items-center gap-2"
                    >
                      <XCircle className="w-4 h-4" /> Reject &amp; Request Resubmission
                    </button>
                  </div>
                </div>
              )}

              {/* Past Review Decisions */}
              {selected.reviews?.length > 0 && (
                <div className="pt-4 border-t border-[#D4CCBD] space-y-2">
                  <p className="text-xs font-semibold text-[#77776D]">Review Decision History</p>
                  {selected.reviews.map((r) => (
                    <div key={r.id} className="p-3 bg-[#E9E2D3]/60 border border-[#D4CCBD] text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold capitalize">
                          {r.decision} by {r.reviewer_name}
                        </span>
                        <span className="text-[#77776D]">{formatIST(r.reviewed_at)}</span>
                      </div>
                      {r.explanation && <p>{r.explanation}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
