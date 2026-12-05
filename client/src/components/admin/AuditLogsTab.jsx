import { formatIST } from '../../lib/api.js';

export function AuditLogsTab({ auditLogs }) {
  return (
    <div className="editorial-panel overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[#D4CCBD] text-left text-[#77776D]">
            <th className="py-3 px-4">Timestamp (IST)</th>
            <th className="py-3 px-4">Actor</th>
            <th className="py-3 px-4">Action</th>
            <th className="py-3 px-4">Entity</th>
            <th className="py-3 px-4">Metadata</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#D4CCBD]">
          {auditLogs.map((al) => (
            <tr key={al.id}>
              <td className="py-2.5 px-4 text-[#77776D] whitespace-nowrap">
                {formatIST(al.created_at)}
              </td>
              <td className="py-2.5 px-4 font-medium">{al.actor_name || 'System'}</td>
              <td className="py-2.5 px-4 font-mono text-[#A65E3C]">{al.action}</td>
              <td className="py-2.5 px-4">
                {al.entity_type} {al.entity_id?.slice(0, 8)}
              </td>
              <td className="py-2.5 px-4 font-mono text-[11px] text-[#77776D] max-w-md truncate">
                {JSON.stringify(al.metadata)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
