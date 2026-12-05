import { StatusBadge } from '../StatusBadge.jsx';

export function ModerationTab({
  reports,
  tournaments,
  onModerateReport,
  onModerateTournament,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="space-y-3">
        <h2 className="font-display text-xl font-bold">Abuse &amp; Conduct Reports</h2>
        {reports.length === 0 ? (
          <div className="editorial-panel p-6 text-sm text-[#77776D]">No reports filed.</div>
        ) : (
          <div className="editorial-panel divide-y divide-[#D4CCBD]">
            {reports.map((r) => (
              <div key={r.id} className="p-4 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="capitalize font-semibold">{r.target_type}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm font-medium">{r.reason}</p>
                <p className="text-xs text-[#77776D]">By {r.reporter_name}</p>
                {r.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onModerateReport(r.id, 'resolved')}
                      className="btn-primary px-3 py-1 text-xs"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => onModerateReport(r.id, 'dismissed')}
                      className="btn-ghost px-3 py-1 text-xs"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-xl font-bold">Tournament Moderation</h2>
        <div className="editorial-panel divide-y divide-[#D4CCBD]">
          {tournaments.map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">{t.title}</p>
                <p className="text-xs text-[#77776D]">
                  {t.game_name} · Host: {t.organiser_name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={t.status} />
                {t.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => onModerateTournament(t.id, 'cancelled')}
                    className="btn-ghost px-2.5 py-1 text-xs text-[#A65E3C]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
