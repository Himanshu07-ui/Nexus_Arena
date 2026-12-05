import { CheckCircle2, Trash2 } from 'lucide-react';

export function SettingsTab({ userRoles, onEnableRole, onOpenDelete }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="editorial-panel p-6 space-y-4">
        <h2 className="font-display text-xl font-bold">Enable Additional Platform Roles</h2>
        <p className="text-sm text-[#77776D]">
          Players can also act as team captains, college representatives, or tournament organisers.
          Privileged reviewer/admin permissions are granted only by platform admins.
        </p>
        <div className="space-y-2">
          {['team_captain', 'college_rep', 'organiser'].map((r) => {
            const active = userRoles.includes(r);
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
                    onClick={() => onEnableRole(r)}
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
          Deleting your account revokes all active sessions, removes your personal contact details
          (email, phone, bio), and hides your Gamer Passport while preserving immutable historical
          tournament match records.
        </p>
        <button
          type="button"
          onClick={onOpenDelete}
          className="px-4 py-2 text-xs bg-[#A65E3C] text-[#F6F2E9] rounded-[3px] font-semibold inline-flex items-center gap-2"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete My Account
        </button>
      </div>
    </div>
  );
}
