import { useState } from 'react';
import { Flag } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function ReportButton({ targetType, targetId, label = 'Report' }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user || !targetId) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/reports', { targetType, targetId, reason, details });
      showToast('Report submitted for moderation review.');
      setOpen(false);
      setReason('');
      setDetails('');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-ghost px-3 py-1.5 text-xs inline-flex items-center gap-1.5 text-[#77776D] hover:text-[#A65E3C]"
      >
        <Flag className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252923]/65 p-4">
          <form onSubmit={handleSubmit} className="editorial-panel max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Report to Platform Moderation</h3>
            <div>
              <label className="block text-xs font-medium mb-1">Reason *</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Impersonation, abusive conduct, misleading terms"
                className="input-editorial"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Additional Details</label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide clear context for moderators..."
                className="input-editorial"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-ghost px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary px-4 py-2 text-sm">
                {busy ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
