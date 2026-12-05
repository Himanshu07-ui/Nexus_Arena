import { Link } from 'react-router-dom';
import { StatusBadge } from '../StatusBadge.jsx';

export function ApplicationsTab({ applications, onWithdrawClick }) {
  return (
    <div className="space-y-4">
      {applications.length === 0 ? (
        <div className="editorial-panel p-8 text-center space-y-3">
          <p className="font-display font-bold text-lg">No recruitment applications yet</p>
          <p className="text-sm text-[#77776D]">
            Explore open paid and college roster trials to apply with your Universal Gamer
            Passport.
          </p>
          <Link to="/recruitment" className="btn-primary inline-block px-4 py-2 text-sm">
            Browse Openings
          </Link>
        </div>
      ) : (
        <div className="editorial-panel divide-y divide-[#D4CCBD]">
          {applications.map((a) => (
            <div
              key={a.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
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
                  onClick={() => onWithdrawClick(a.id)}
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
  );
}
