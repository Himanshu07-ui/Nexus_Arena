import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, formatIST } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';

export function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(searchParams.get('tab') || 'colleges');
  const [loading, setLoading] = useState(true);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [dbMeta, setDbMeta] = useState(null);
  const [selectedTable, setSelectedTable] = useState(null);
  const [tableData, setTableData] = useState(null);

  const [gameForm, setGameForm] = useState({
    name: '',
    shortName: '',
    publisher: '',
    platform: 'Mobile',
    description: '',
    supportedFormats: '1v1 Knockout, Squad',
    defaultSquadSize: 4,
    minSquadSize: 4,
    maxSquadSize: 5,
    identifierLabel: 'Player UID',
    rulesSummary: '',
  });

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.get('/admin/overview');
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadDbTables = useCallback(async () => {
    try {
      const res = await api.get('/admin/db-tables');
      setDbMeta(res);
      if (res.tables?.length > 0 && !selectedTable) {
        loadTableRows(res.tables[0].table);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [selectedTable, showToast]);

  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested) {
      setTab(requested);
      if (requested === 'database') {
        loadDbTables();
      }
    }
  }, [searchParams, loadDbTables]);

  const loadTableRows = async (tableName) => {
    setSelectedTable(tableName);
    try {
      const res = await api.get(`/admin/db-tables/${tableName}`);
      setTableData(res);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleVerifyCollege = async (collegeId, decision) => {
    try {
      await api.patch(`/admin/colleges/${collegeId}/verify`, { decision });
      showToast(`College marked ${decision}.`);
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleUserStatus = async () => {
    if (!suspendTarget) return;
    const nextStatus = suspendTarget.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${suspendTarget.id}/status`, { status: nextStatus });
      showToast(`Account ${nextStatus}.`);
      setSuspendTarget(null);
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRoleToggle = async (userId, role, hasIt) => {
    try {
      await api.post(`/admin/users/${userId}/roles`, {
        role,
        action: hasIt ? 'revoke' : 'grant',
      });
      showToast(`Role ${role} ${hasIt ? 'revoked' : 'granted'}.`);
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddGame = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/games', {
        ...gameForm,
        supportedFormats: gameForm.supportedFormats
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      showToast('New game added to platform configuration.');
      setGameForm({
        name: '',
        shortName: '',
        publisher: '',
        platform: 'Mobile',
        description: '',
        supportedFormats: '1v1 Knockout, Squad',
        defaultSquadSize: 4,
        minSquadSize: 4,
        maxSquadSize: 5,
        identifierLabel: 'Player UID',
        rulesSummary: '',
      });
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleModerateReport = async (id, status) => {
    const resolutionNote = window.prompt('Resolution note:', 'Reviewed by platform admin.') || '';
    try {
      await api.patch(`/admin/reports/${id}`, { status, resolutionNote });
      showToast(`Report ${status}.`);
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleModerateTournament = async (id, status) => {
    try {
      await api.patch(`/admin/tournaments/${id}/moderate`, { status });
      showToast(`Tournament status set to ${status}.`);
      await loadOverview();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading || !data) {
    return <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">Loading admin console...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[#D4CCBD] pb-6">
        <p className="text-xs font-medium text-[#A65E3C] mb-1">Server-Side Role Protected</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">
          Platform Administration &amp; Moderation
        </h1>
      </div>

      {/* Real Database Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Active Accounts', value: data.counts.users },
          { label: 'Registered Colleges', value: data.counts.colleges },
          { label: 'Pending College Verifications', value: data.counts.pendingColleges },
          { label: 'Pending Player Reviews', value: data.counts.pendingVerifications },
          { label: 'Open Reports', value: data.counts.openReports },
        ].map((c) => (
          <div key={c.label} className="editorial-panel p-4">
            <p className="text-xs text-[#77776D]">{c.label}</p>
            <p className="font-display text-2xl font-bold mt-1">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#D4CCBD] pb-3">
        {[
          { id: 'colleges', label: 'College Verification' },
          { id: 'users', label: 'Accounts & Role Assignment' },
          { id: 'games', label: 'Game Configuration' },
          { id: 'moderation', label: 'Reports & Tournaments' },
          { id: 'audit', label: 'Audit Logs' },
          { id: 'database', label: 'Database Explorer' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              if (t.id === 'database') loadDbTables();
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-[3px] border ${
              tab === t.id
                ? 'bg-[#252923] text-[#F6F2E9] border-[#252923]'
                : 'bg-[#F6F2E9] text-[#252923] border-[#D4CCBD]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'colleges' && (
        <div className="editorial-panel divide-y divide-[#D4CCBD]">
          {data.colleges.map((c) => (
            <div key={c.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                    onClick={() => handleVerifyCollege(c.id, 'verified')}
                    className="px-3.5 py-1.5 text-xs bg-[#777B63] text-[#F6F2E9] rounded-[3px] font-semibold"
                  >
                    Approve College
                  </button>
                )}
                {c.verification_status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => handleVerifyCollege(c.id, 'rejected')}
                    className="px-3.5 py-1.5 text-xs border border-[#A65E3C] text-[#A65E3C] rounded-[3px]"
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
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
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold">{u.display_name}</p>
                    <p className="text-xs text-[#77776D]">
                      {u.email} · <span className="font-mono text-[#A65E3C]">{u.gamer_id}</span>
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={u.status === 'active' ? 'open' : 'rejected'} customLabel={u.status} />
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1.5">
                      {['reviewer', 'organiser', 'college_rep', 'admin'].map((r) => {
                        const active = (u.roles || []).includes(r);
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => handleRoleToggle(u.id, r, active)}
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
                      onClick={() => setSuspendTarget(u)}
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
      )}

      {tab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-3">
            <h2 className="font-display text-xl font-bold">Configured Games</h2>
            <div className="editorial-panel divide-y divide-[#D4CCBD]">
              {data.games.map((g) => (
                <div key={g.id} className="p-4 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-display font-bold">{g.name}</span>
                    <span className="font-mono text-xs text-[#A65E3C]">{g.slug}</span>
                  </div>
                  <p className="text-xs text-[#77776D]">
                    {g.publisher} · Squad: {g.min_squad_size}–{g.max_squad_size} · ID:{' '}
                    {g.identifier_label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddGame} className="lg:col-span-6 editorial-panel p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Add Supported Game (Database-Driven)</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Full Title</label>
                <input
                  type="text"
                  value={gameForm.name}
                  onChange={(e) => setGameForm({ ...gameForm, name: e.target.value })}
                  placeholder="e.g. Valorant Mobile"
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Short Name</label>
                <input
                  type="text"
                  value={gameForm.shortName}
                  onChange={(e) => setGameForm({ ...gameForm, shortName: e.target.value })}
                  placeholder="Valorant"
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Publisher</label>
                <input
                  type="text"
                  value={gameForm.publisher}
                  onChange={(e) => setGameForm({ ...gameForm, publisher: e.target.value })}
                  className="input-editorial"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Identifier Label</label>
                <input
                  type="text"
                  value={gameForm.identifierLabel}
                  onChange={(e) => setGameForm({ ...gameForm, identifierLabel: e.target.value })}
                  className="input-editorial"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                rows={2}
                value={gameForm.description}
                onChange={(e) => setGameForm({ ...gameForm, description: e.target.value })}
                className="input-editorial"
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full py-2 text-sm">
              Register New Game
            </button>
          </form>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold">Abuse &amp; Conduct Reports</h2>
            {data.reports.length === 0 ? (
              <div className="editorial-panel p-6 text-sm text-[#77776D]">No reports filed.</div>
            ) : (
              <div className="editorial-panel divide-y divide-[#D4CCBD]">
                {data.reports.map((r) => (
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
                          onClick={() => handleModerateReport(r.id, 'resolved')}
                          className="btn-primary px-3 py-1 text-xs"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerateReport(r.id, 'dismissed')}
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
              {data.tournaments.map((t) => (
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
                        onClick={() => handleModerateTournament(t.id, 'cancelled')}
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
      )}

      {tab === 'audit' && (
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
              {data.auditLogs.map((al) => (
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
      )}

      {tab === 'database' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 editorial-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#D4CCBD] pb-2">
              <h2 className="font-display text-lg font-bold">PostgreSQL Tables</h2>
              <span className="font-mono text-xs px-2 py-0.5 bg-[#E9E2D3] border border-[#D4CCBD] rounded-[2px]">
                {dbMeta?.engine || 'pglite'}
              </span>
            </div>
            <div className="divide-y divide-[#D4CCBD] max-h-[65vh] overflow-y-auto">
              {(dbMeta?.tables || []).map((tb) => (
                <button
                  key={tb.table}
                  type="button"
                  onClick={() => loadTableRows(tb.table)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                    selectedTable === tb.table ? 'bg-[#252923] text-[#F6F2E9]' : 'hover:bg-[#E9E2D3]'
                  }`}
                >
                  <span className="font-mono">{tb.table}</span>
                  <span className="font-mono opacity-80">{tb.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 editorial-panel p-5 space-y-4 overflow-hidden">
            {!tableData ? (
              <p className="text-sm text-[#77776D]">Select a table to inspect schema and live rows.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4CCBD] pb-3">
                  <h3 className="font-display text-xl font-bold font-mono">{tableData.table}</h3>
                  <span className="text-xs text-[#77776D]">
                    {tableData.columns.length} columns · Showing up to 25 rows (hashes redacted)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tableData.columns.map((c) => (
                    <span
                      key={c.column_name}
                      className="px-2 py-0.5 text-[11px] font-mono bg-[#E9E2D3] border border-[#D4CCBD] rounded-[2px]"
                    >
                      {c.column_name}: <span className="text-[#A65E3C]">{c.data_type}</span>
                    </span>
                  ))}
                </div>

                <div className="overflow-x-auto border border-[#D4CCBD] rounded-[2px]">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#D4CCBD] bg-[#E9E2D3] text-left">
                        {tableData.columns.map((c) => (
                          <th key={c.column_name} className="py-2 px-3 font-mono whitespace-nowrap">
                            {c.column_name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D4CCBD]">
                      {tableData.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={tableData.columns.length || 1}
                            className="py-6 px-3 text-center text-[#77776D]"
                          >
                            0 rows in this table.
                          </td>
                        </tr>
                      ) : (
                        tableData.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#E9E2D3]/45">
                            {tableData.columns.map((c) => {
                              const val = row[c.column_name];
                              const text =
                                val === null || val === undefined
                                  ? 'NULL'
                                  : typeof val === 'object'
                                    ? JSON.stringify(val)
                                    : String(val);
                              return (
                                <td
                                  key={c.column_name}
                                  className="py-2 px-3 font-mono text-[11px] max-w-[220px] truncate"
                                  title={text}
                                >
                                  {text}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.status === 'active'
            ? `Suspend ${suspendTarget?.display_name}?`
            : `Reactivate ${suspendTarget?.display_name}?`
        }
        message={
          suspendTarget?.status === 'active'
            ? 'Suspending this account revokes all active sessions immediately and prevents sign-in.'
            : 'Reactivating allows this user to sign in again.'
        }
        confirmLabel={suspendTarget?.status === 'active' ? 'Suspend Account' : 'Reactivate'}
        destructive={suspendTarget?.status === 'active'}
        onConfirm={handleToggleUserStatus}
        onCancel={() => setSuspendTarget(null)}
      />
    </div>
  );
}
