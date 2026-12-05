import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { CollegesTab } from '../components/admin/CollegesTab.jsx';
import { UsersTab } from '../components/admin/UsersTab.jsx';
import { GamesTab } from '../components/admin/GamesTab.jsx';
import { ModerationTab } from '../components/admin/ModerationTab.jsx';
import { AuditLogsTab } from '../components/admin/AuditLogsTab.jsx';
import { DatabaseExplorerTab } from '../components/admin/DatabaseExplorerTab.jsx';

const ADMIN_TABS = [
  { id: 'colleges', label: 'College Verification' },
  { id: 'users', label: 'Accounts & Role Assignment' },
  { id: 'games', label: 'Game Configuration' },
  { id: 'moderation', label: 'Reports & Tournaments' },
  { id: 'audit', label: 'Audit Logs' },
  { id: 'database', label: 'Database Explorer' },
];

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

  const loadTableRows = useCallback(
    async (tableName) => {
      setSelectedTable(tableName);
      try {
        const res = await api.get(`/admin/db-tables/${tableName}`);
        setTableData(res);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [showToast]
  );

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
  }, [selectedTable, loadTableRows, showToast]);

  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested) {
      setTab(requested);
      if (requested === 'database') {
        loadDbTables();
      }
    }
  }, [searchParams, loadDbTables]);

  const handleSelectTab = (id) => {
    setTab(id);
    setSearchParams({ tab: id });
    if (id === 'database') loadDbTables();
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
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">
        Loading admin console...
      </div>
    );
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
        {ADMIN_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => handleSelectTab(t.id)}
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
        <CollegesTab colleges={data.colleges} onVerifyCollege={handleVerifyCollege} />
      )}
      {tab === 'users' && (
        <UsersTab
          users={data.users}
          onRoleToggle={handleRoleToggle}
          onSuspendClick={setSuspendTarget}
        />
      )}
      {tab === 'games' && (
        <GamesTab
          games={data.games}
          gameForm={gameForm}
          setGameForm={setGameForm}
          onAddGame={handleAddGame}
        />
      )}
      {tab === 'moderation' && (
        <ModerationTab
          reports={data.reports}
          tournaments={data.tournaments}
          onModerateReport={handleModerateReport}
          onModerateTournament={handleModerateTournament}
        />
      )}
      {tab === 'audit' && <AuditLogsTab auditLogs={data.auditLogs} />}
      {tab === 'database' && (
        <DatabaseExplorerTab
          dbMeta={dbMeta}
          selectedTable={selectedTable}
          tableData={tableData}
          onSelectTable={loadTableRows}
        />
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
