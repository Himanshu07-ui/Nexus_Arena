import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { api, formatINR, formatIST } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ReportButton } from '../components/ReportModal.jsx';

export function RecruitmentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [post, setPost] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/recruitment/posts/${id}`)
      .then((r) => setPost(r.post))
      .finally(() => setLoading(false));
  }, [id]);

  const handleApply = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/recruitment/posts/${post.id}/apply`, { message });
      showToast('Application submitted using your Gamer Passport.');
      setApplied(true);
      setMessage('');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading opportunity...</div>;
  }
  if (!post) {
    return <div className="max-w-5xl mx-auto px-4 py-12 text-sm text-[#A65E3C]">Recruitment opening not found.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-7 space-y-6">
        <div className="editorial-panel p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#A65E3C]">{post.game_full_name}</span>
            <div className="flex items-center gap-2">
              <span className="capitalize px-2 py-0.5 border border-[#D4CCBD] rounded-[2px]">
                {post.participation_mode}
              </span>
              <ReportButton targetType="recruitment_post" targetId={post.id} />
            </div>
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight">{post.title}</h1>
          <div className="text-sm text-[#77776D] flex flex-wrap items-center gap-2">
            <Link to={`/teams/${post.team_slug}`} className="font-semibold text-[#252923] underline">
              {post.team_name}
            </Link>
            {post.college_name && (
              <Link
                to={`/colleges/${post.college_slug}`}
                className="inline-flex items-center gap-1 hover:underline"
              >
                · {post.college_name}
                {post.college_verified === 'verified' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#777B63]" />
                )}
              </Link>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#D4CCBD] text-sm">
            <div>
              <p className="text-xs text-[#77776D]">Required Role</p>
              <p className="font-semibold">{post.required_role}</p>
            </div>
            <div>
              <p className="text-xs text-[#77776D]">Vacancies</p>
              <p className="font-semibold">{post.vacancies}</p>
            </div>
            <div>
              <p className="text-xs text-[#77776D]">Duration</p>
              <p className="font-semibold">{post.duration || 'Per competition split'}</p>
            </div>
            <div>
              <p className="text-xs text-[#77776D]">Application Deadline</p>
              <p className="font-medium text-xs mt-1">{formatIST(post.application_deadline)}</p>
            </div>
          </div>
        </div>

        <div className="editorial-panel p-6 space-y-4 text-sm">
          <h2 className="font-display text-xl font-bold">Terms &amp; Requirements</h2>
          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#77776D]">Compensation &amp; Prize Terms</p>
              <p className="mt-0.5">
                {post.is_paid
                  ? `Paid Opportunity: ${formatINR(post.compensation_amount)} (${post.payment_frequency || 'Agreed schedule'}).`
                  : 'Unpaid roster opportunity.'}{' '}
                {post.prize_sharing_terms}
              </p>
              {post.is_paid && (
                <p className="text-xs text-[#77776D] mt-1">
                  Note: Nexus Arena records agreed terms clearly; payouts are settled directly
                  between the organisation and player.
                </p>
              )}
            </div>
            {post.min_experience && (
              <div>
                <p className="text-xs font-semibold text-[#77776D]">Minimum Experience</p>
                <p className="mt-0.5">{post.min_experience}</p>
              </div>
            )}
            {post.eligibility_requirements && (
              <div>
                <p className="text-xs font-semibold text-[#77776D]">Eligibility</p>
                <p className="mt-0.5">{post.eligibility_requirements}</p>
              </div>
            )}
            {post.trial_requirements && (
              <div>
                <p className="text-xs font-semibold text-[#77776D]">Trial Process</p>
                <p className="mt-0.5">{post.trial_requirements}</p>
              </div>
            )}
            {post.additional_conditions && (
              <div>
                <p className="text-xs font-semibold text-[#77776D]">Additional Conditions</p>
                <p className="mt-0.5">{post.additional_conditions}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Application Form */}
      <div className="lg:col-span-5">
        <div className="editorial-panel p-6 space-y-4 sticky top-24">
          <h2 className="font-display text-xl font-bold">Apply with Gamer Passport</h2>
          {!user ? (
            <div className="space-y-3 text-sm">
              <p className="text-[#77776D]">
                Sign in with your Nexus Arena account to submit your Universal Gamer Passport to{' '}
                {post.team_name}.
              </p>
              <Link to="/login" className="btn-primary inline-block px-4 py-2 text-sm">
                Sign In to Apply
              </Link>
            </div>
          ) : applied ? (
            <div className="p-4 bg-[#E9E2D3] border border-[#777B63] text-sm space-y-2">
              <p className="font-semibold">Application Submitted</p>
              <p className="text-xs text-[#77776D]">
                Track shortlisting, trial schedules, or offers directly from your Player Dashboard.
              </p>
              <Link to="/dashboard" className="text-xs font-semibold text-[#A65E3C] underline">
                Open Player Dashboard →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleApply} className="space-y-4">
              <div className="p-3 bg-[#E9E2D3] border border-[#D4CCBD] text-xs space-y-1">
                <p className="text-[#77776D]">Applying as</p>
                <p className="font-semibold">{user.displayName}</p>
                <p className="font-mono text-[#A65E3C]">{user.playerProfile?.gamerId}</p>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Application Note / Availability
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your main roles, scrim timings in IST, or recent tournament experience..."
                  className="input-editorial"
                  required
                />
              </div>
              <button type="submit" disabled={busy || post.status !== 'open'} className="btn-primary w-full py-2.5 text-sm">
                {busy ? 'Submitting...' : post.status === 'open' ? 'Submit Application' : 'Opening Closed'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
