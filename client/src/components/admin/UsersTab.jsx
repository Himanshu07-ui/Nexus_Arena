import { StatusBadge } from '../StatusBadge.jsx';

export function UsersTab({ users, onRoleToggle, onSuspendClick }) {
  return (
    <div className="editorial-panel overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#D4CCBD] text-left text-xs text-[#77776D]">
            <th className="py-3 px-4">User / Gamer ID</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-4">Privileged &amp; Ecosystem Roles</th>
            <th className="py-3 px-4 text-right">Moderation</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#D4CCBD]">
          {users.map((u) => (
            <tr key={u.id}>
              <td className="py-3 px-4">
                <p className="font-semibold">{u.display_name}</p>
                <p className="text-xs text-[#77776D]">
                  {u.email} · <span className="font-mono text-[#A65E3C]">{u.gamer_id}</span>
                </p>
              </td>
              <td className="py-3 px-4">
                <StatusBadge
                  status={u.status === 'active' ? 'open' : 'rejected'}
                  customLabel={u.status}
                />
              </td>
              <td className="py-3 px-4">
                <div className="flex flex-wrap gap-1.5">
                  {['reviewer', 'organiser', 'college_rep', 'admin'].map((r) => {
                    const active = (u.roles || []).includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => onRoleToggle(u.id, r, active)}
                        className={`px-2 py-0.5 text-[11px] border rounded-[2px] ${
                          active
                            ? 'bg-[#252923] text-[#F6F2E9] border-[#252923]'
                            : 'bg-[#E9E2D3] text-[#77776D] border-[#D4CCBD]'
                        }`}
                      >
                        {active ? `✓ ${r}` : `+ ${r}`}
                      </button>
                    );
                  })}
                </div>
              </td>
              <td className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => onSuspendClick(u)}
                  className="btn-ghost px-3 py-1 text-xs"
                >
                  {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
