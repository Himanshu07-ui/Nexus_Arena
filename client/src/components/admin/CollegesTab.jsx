import { StatusBadge } from '../StatusBadge.jsx';

export function CollegesTab({ colleges, onVerifyCollege }) {
  return (
    <div className="editorial-panel divide-y divide-[#D4CCBD]">
      {colleges.map((c) => (
        <div
          key={c.id}
          className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg">{c.name}</span>
              <StatusBadge status={c.verification_status} />
            </div>
            <p className="text-xs text-[#77776D] mt-0.5">
              {c.club_name} · {c.city}, {c.state} · Submitted by {c.submitted_by_name || 'System'}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            {c.verification_status !== 'verified' && (
              <button
                type="button"
                onClick={() => onVerifyCollege(c.id, 'verified')}
                className="px-3.5 py-1.5 text-xs bg-[#777B63] text-[#F6F2E9] rounded-[3px] font-semibold"
              >
                Approve College
              </button>
            )}
            {c.verification_status !== 'rejected' && (
              <button
                type="button"
                onClick={() => onVerifyCollege(c.id, 'rejected')}
                className="px-3.5 py-1.5 text-xs border border-[#A65E3C] text-[#A65E3C] rounded-[3px]"
              >
                Reject
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
