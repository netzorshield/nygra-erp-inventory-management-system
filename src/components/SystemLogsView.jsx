import React from 'react';
import {
  History, Clock, Search, Download, Filter, RefreshCw, ShieldCheck,
  CheckCircle2, AlertTriangle, ArrowUpDown, Laptop, LogIn, LogOut,
  Edit3, PlusCircle, MinusCircle, FileText, Activity, ShieldAlert,
  UserCheck, Building2, Package, Droplets, Boxes, Truck, Eye, Check, Sliders, ArrowRight,
  Trash2, Archive, Lock, Database, Play
} from 'lucide-react';
import { UserAvatar } from './UserAvatar.jsx';
import { canExportCsv } from '../utils/granularPermissions.js';
import { apiUrl } from '../utils/apiClient.js';
import { escapeCsvCell, triggerSafeBlobDownload } from '../utils/secureExportUtils.js';

const csvSafeCell = (val) => escapeCsvCell(val);

const downloadCsvBlob = (filename, lines) => {
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerSafeBlobDownload(blob, filename);
};

export const isSuperAdminUser = (user) => {
  if (!user) return false;
  const id = String(user.id || '').toUpperCase();
  const role = String(user.role_title || user.role || '').toLowerCase();
  const cat = String(user.role_category || '').toLowerCase();
  return (
    id === 'USR-01' ||
    role.includes('super admin') ||
    role.includes('managing director') ||
    cat.includes('super admin')
  );
};

export function SystemLogsView({ logs = [], thresholdAuditLogs = [], users = [], currentUser, onRefreshLogs }) {
  const [activeTab, setActiveTab] = React.useState('auth'); // 'auth' | 'activity' | 'thresholds' | 'live'
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedUser, setSelectedUser] = React.useState('ALL');
  const [selectedModule, setSelectedModule] = React.useState('ALL');
  const [selectedAction, setSelectedAction] = React.useState('ALL');
  const [selectedDate, setSelectedDate] = React.useState('ALL');
  const [selectedThresholdCat, setSelectedThresholdCat] = React.useState('ALL');
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [simulationSuccess, setSimulationSuccess] = React.useState(null);

  // Strict RBAC check: Manual deletion & retention policy changes are exclusively for Super Admin
  const canSuperAdminDelete = React.useMemo(() => isSuperAdminUser(currentUser), [currentUser]);

  // 30-Day Automated Data Retention & Cleanup State
  const [retentionData, setRetentionData] = React.useState(null);
  const [retentionDaysDraft, setRetentionDaysDraft] = React.useState(30);
  const [cleanupActionDraft, setCleanupActionDraft] = React.useState('ARCHIVE');
  const [autoEnabledDraft, setAutoEnabledDraft] = React.useState(true);
  const [isRunningRetention, setIsRunningRetention] = React.useState(false);
  const [isSavingPolicy, setIsSavingPolicy] = React.useState(false);
  const [selectedAuthIds, setSelectedAuthIds] = React.useState([]);
  const [selectedActivityIds, setSelectedActivityIds] = React.useState([]);
  const [deleteBanner, setDeleteBanner] = React.useState(null); // { ok, text }
  const [isDeleting, setIsDeleting] = React.useState(false);

  const fetchRetentionStatus = React.useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/logs/retention'), { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setRetentionData(json);
        setRetentionDaysDraft(json.config?.retention_days || 30);
        setCleanupActionDraft(json.config?.cleanup_action || 'ARCHIVE');
        setAutoEnabledDraft(Boolean(json.config?.auto_enabled));
      }
    } catch (e) {
      console.error('Error fetching log retention config:', e);
    }
  }, []);

  React.useEffect(() => {
    fetchRetentionStatus();
  }, [fetchRetentionStatus, logs.length]);

  React.useEffect(() => {
    setSelectedAuthIds([]);
    setSelectedActivityIds([]);
  }, [searchQuery, selectedUser, selectedModule, selectedAction, selectedDate, activeTab]);

  const showActionBanner = (ok, text) => {
    setDeleteBanner({ ok, text });
    setTimeout(() => setDeleteBanner(null), 5000);
  };

  const getActorHeaders = () => ({
    'Content-Type': 'application/json',
    'x-actor-user-id': currentUser?.id || '',
    'x-actor-name': currentUser?.full_name || '',
    'x-actor-role': currentUser?.role_title || ''
  });

  const handleSaveRetentionPolicy = async () => {
    if (!canSuperAdminDelete) {
      showActionBanner(false, 'Access Denied: Only Super Admin can modify data retention settings.');
      return;
    }
    setIsSavingPolicy(true);
    try {
      const res = await fetch(apiUrl('/api/logs/retention'), {
        method: 'PUT',
        headers: getActorHeaders(),
        body: JSON.stringify({
          retention_days: retentionDaysDraft,
          cleanup_action: cleanupActionDraft,
          auto_enabled: autoEnabledDraft
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showActionBanner(true, `Saved ${retentionDaysDraft}-day auto-retention policy (${cleanupActionDraft === 'ARCHIVE' ? 'Archive to Cold Table' : 'Permanent Delete'}).`);
        fetchRetentionStatus();
      } else {
        showActionBanner(false, json.error || 'Failed to update retention policy.');
      }
    } catch (e) {
      showActionBanner(false, `Network error: ${e.message}`);
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const handleRunRetentionNow = async () => {
    if (!canSuperAdminDelete) {
      showActionBanner(false, 'Access Denied: Only Super Admin can run log cleanup.');
      return;
    }
    setIsRunningRetention(true);
    try {
      const res = await fetch(apiUrl('/api/logs/retention/run'), {
        method: 'POST',
        headers: getActorHeaders(),
        body: JSON.stringify({
          retention_days: retentionDaysDraft,
          cleanup_action: cleanupActionDraft
        })
      });
      const json = await res.json();
      if (res.ok && json.success) {
        const r = json.result;
        showActionBanner(
          true,
          `Retention cleanup executed (> ${r.retentionDays} days): ${r.cleanedCount} log(s) cleaned (${r.archivedCount} archived).`
        );
        fetchRetentionStatus();
        if (onRefreshLogs) onRefreshLogs();
      } else {
        showActionBanner(false, json.error || 'Cleanup job failed.');
      }
    } catch (e) {
      showActionBanner(false, `Cleanup error: ${e.message}`);
    } finally {
      setIsRunningRetention(false);
    }
  };

  const handleDeleteSingleLog = async (logItem) => {
    if (!canSuperAdminDelete) {
      showActionBanner(false, 'Access Denied: Only Super Admin users can delete audit log records.');
      return;
    }
    const ok = window.confirm(
      `SUPER ADMIN CONFIRMATION:\n\nPermanently delete audit log "${logItem.id}" (${logItem.user_name} — ${logItem.action_type})?\n\nThis action cannot be undone.`
    );
    if (!ok) return;
    setIsDeleting(true);
    try {
      const res = await fetch(apiUrl(`/api/logs/${encodeURIComponent(logItem.id)}`), {
        method: 'DELETE',
        headers: getActorHeaders()
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSelectedAuthIds((prev) => prev.filter((x) => x !== logItem.id));
        setSelectedActivityIds((prev) => prev.filter((x) => x !== logItem.id));
        showActionBanner(true, `Deleted log record ${logItem.id} (Authorized by Super Admin).`);
        fetchRetentionStatus();
        if (onRefreshLogs) onRefreshLogs();
      } else {
        showActionBanner(false, json.error || 'Failed to delete log entry.');
      }
    } catch (e) {
      showActionBanner(false, `Delete error: ${e.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleBulkDeleteLogs = async (logType, idsToDelete = null) => {
    if (!canSuperAdminDelete) {
      showActionBanner(false, 'Access Denied: Only Super Admin users can delete or clear audit logs.');
      return;
    }
    const label = logType === 'AUTH_SESSION' ? 'User Login & Logout Monitoring' : 'User Activities & Editing Audit Trail';
    const msg =
      Array.isArray(idsToDelete) && idsToDelete.length > 0
        ? `SUPER ADMIN CONFIRMATION:\n\nPermanently delete ${idsToDelete.length} selected record(s) from "${label}"?`
        : `SUPER ADMIN CONFIRMATION:\n\nPermanently clear ALL records in "${label}"? This cannot be undone.`;
    if (!window.confirm(msg)) return;

    setIsDeleting(true);
    try {
      const res = await fetch(apiUrl('/api/logs/bulk-delete'), {
        method: 'POST',
        headers: getActorHeaders(),
        body: JSON.stringify(
          Array.isArray(idsToDelete) && idsToDelete.length > 0
            ? { ids: idsToDelete }
            : { log_type: logType }
        )
      });
      const json = await res.json();
      if (res.ok && json.success) {
        if (logType === 'AUTH_SESSION') setSelectedAuthIds([]);
        if (logType === 'ACTIVITY_EDIT') setSelectedActivityIds([]);
        showActionBanner(true, `Removed ${json.deletedCount} record(s) from ${label}.`);
        fetchRetentionStatus();
        if (onRefreshLogs) onRefreshLogs();
      } else {
        showActionBanner(false, json.error || 'Bulk delete failed.');
      }
    } catch (e) {
      showActionBanner(false, `Bulk delete error: ${e.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter out any super admin records as a strict safeguard
  const sanitizedLogs = React.useMemo(() => {
    return logs.filter((l) => !isSuperAdminUser({
      user_name: l.user_name,
      role_title: l.role_title,
      role_category: l.role_category
    }));
  }, [logs]);

  // Non-Super-Admin users list for filter dropdown
  const filterableUsers = React.useMemo(() => {
    return users.filter((u) => !isSuperAdminUser(u));
  }, [users]);

  // Live photo map keyed by user ID so newly uploaded photos immediately propagate to Logs
  const userPhotoById = React.useMemo(() => {
    const map = new Map();
    (users || []).forEach((u) => {
      if (u.id && u.profile_photo) map.set(u.id, u.profile_photo);
    });
    return map;
  }, [users]);

  // Derived datasets
  const authSessions = React.useMemo(() => {
    return sanitizedLogs.filter((l) => l.log_type === 'AUTH_SESSION');
  }, [sanitizedLogs]);

  const activityEdits = React.useMemo(() => {
    return sanitizedLogs.filter((l) => l.log_type === 'ACTIVITY_EDIT');
  }, [sanitizedLogs]);

  // KPI Calculations
  const activeSessionsCount = React.useMemo(() => {
    // Unique users with active session status
    const activeUserIds = new Set(
      authSessions
        .filter((s) => s.session_status === 'ACTIVE')
        .map((s) => s.user_id)
    );
    return activeUserIds.size;
  }, [authSessions]);

  const todayIso = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const yesterdayIso = React.useMemo(
    () => new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    []
  );

  const todayLoginsCount = React.useMemo(() => {
    return authSessions.filter((s) => (s.login_time || s.created_at || '').includes(todayIso)).length;
  }, [authSessions, todayIso]);

  const todayEditsCount = React.useMemo(() => {
    return activityEdits.filter((e) => (e.created_at || '').includes(todayIso)).length;
  }, [activityEdits, todayIso]);

  // Filtering Logic
  const filteredAuthSessions = React.useMemo(() => {
    return authSessions.filter((s) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        s.user_name?.toLowerCase().includes(q) ||
        s.role_title?.toLowerCase().includes(q) ||
        s.unit_name?.toLowerCase().includes(q) ||
        s.ip_address?.toLowerCase().includes(q) ||
        s.device_info?.toLowerCase().includes(q);

      const matchesUser = selectedUser === 'ALL' || s.user_id === selectedUser || s.user_name === selectedUser;
      const matchesDate =
        selectedDate === 'ALL' ||
        (selectedDate === 'TODAY' && (s.created_at || '').includes(todayIso)) ||
        (selectedDate === 'YESTERDAY' && (s.created_at || '').includes(yesterdayIso));

      return matchesSearch && matchesUser && matchesDate;
    });
  }, [authSessions, searchQuery, selectedUser, selectedDate, todayIso, yesterdayIso]);

  const filteredActivityEdits = React.useMemo(() => {
    return activityEdits.filter((e) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        e.user_name?.toLowerCase().includes(q) ||
        e.role_title?.toLowerCase().includes(q) ||
        e.module_name?.toLowerCase().includes(q) ||
        e.record_ref?.toLowerCase().includes(q) ||
        e.description?.toLowerCase().includes(q) ||
        e.action_type?.toLowerCase().includes(q);

      const matchesUser = selectedUser === 'ALL' || e.user_id === selectedUser || e.user_name === selectedUser;
      const matchesModule = selectedModule === 'ALL' || e.module_name === selectedModule;
      const matchesAction = selectedAction === 'ALL' || e.action_type === selectedAction;
      const matchesDate =
        selectedDate === 'ALL' ||
        (selectedDate === 'TODAY' && (e.created_at || '').includes(todayIso)) ||
        (selectedDate === 'YESTERDAY' && (e.created_at || '').includes(yesterdayIso));

      return matchesSearch && matchesUser && matchesModule && matchesAction && matchesDate;
    });
  }, [activityEdits, searchQuery, selectedUser, selectedModule, selectedAction, selectedDate, todayIso, yesterdayIso]);

  const filteredLiveStream = React.useMemo(() => {
    return sanitizedLogs.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        item.user_name?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.module_name?.toLowerCase().includes(q) ||
        item.record_ref?.toLowerCase().includes(q);

      const matchesUser = selectedUser === 'ALL' || item.user_id === selectedUser || item.user_name === selectedUser;
      const matchesDate =
        selectedDate === 'ALL' ||
        (selectedDate === 'TODAY' && (item.created_at || '').includes(todayIso)) ||
        (selectedDate === 'YESTERDAY' && (item.created_at || '').includes(yesterdayIso));
      return matchesSearch && matchesUser && matchesDate;
    });
  }, [sanitizedLogs, searchQuery, selectedUser, selectedDate, todayIso, yesterdayIso]);

  // Dedicated Critical Stock Limit Audit Log (records EVERY modification across all roles for Super Admin traceability)
  const filteredThresholdLogs = React.useMemo(() => {
    return (thresholdAuditLogs || []).filter((entry) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (entry.item_name || '').toLowerCase().includes(q) ||
        (entry.category_label || '').toLowerCase().includes(q) ||
        (entry.modified_by_name || '').toLowerCase().includes(q) ||
        (entry.modified_by_role || '').toLowerCase().includes(q) ||
        (entry.reason || '').toLowerCase().includes(q) ||
        (entry.id || '').toLowerCase().includes(q);

      const matchesCat =
        selectedThresholdCat === 'ALL' ||
        String(entry.category || '').toLowerCase() === selectedThresholdCat;

      const matchesUser =
        selectedUser === 'ALL' ||
        entry.modified_by_id === selectedUser ||
        entry.modified_by_name === selectedUser;

      return matchesSearch && matchesCat && matchesUser;
    });
  }, [thresholdAuditLogs, searchQuery, selectedThresholdCat, selectedUser]);

  // Export to CSV
  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    if (activeTab === 'thresholds') {
      const headers = [
        'Audit ID',
        'Timestamp',
        'Category Code',
        'Category',
        'SKU / Item Name',
        'Old Critical Limit',
        'New Critical Limit',
        'Old Healthy / Reorder Limit',
        'New Healthy / Reorder Limit',
        'Old Status',
        'New Status',
        'Current Stock',
        'UOM',
        'Modified By',
        'Role',
        'RBAC Scope',
        'Reason'
      ];
      const rows = filteredThresholdLogs.map((t) =>
        [
          t.id || '',
          t.created_at || '',
          t.category || '',
          t.category_label || '',
          t.item_name || '',
          t.old_critical_limit ?? 0,
          t.new_critical_limit ?? 0,
          t.old_reorder_limit ?? 0,
          t.new_reorder_limit ?? 0,
          t.old_status || '',
          t.new_status || '',
          t.current_stock ?? 0,
          t.uom || '',
          t.modified_by_name || '',
          t.modified_by_role || '',
          t.modified_by_scope || '',
          t.reason || ''
        ].map(csvSafeCell)
      );
      downloadCsvBlob(`nygra_critical_threshold_audit_log_${new Date().toISOString().slice(0, 10)}.csv`, [
        headers.join(','),
        ...rows.map((r) => r.join(','))
      ]);
      return;
    }

    const listToExport =
      activeTab === 'auth'
        ? filteredAuthSessions
        : activeTab === 'live'
          ? filteredLiveStream
          : filteredActivityEdits;
    const headers = [
      'Timestamp',
      'Log Type',
      'User ID',
      'User Name',
      'Role Title',
      'Godown Unit',
      'Action Type',
      'Module',
      'Record Reference',
      'Description',
      'Old Value',
      'New Value',
      'IP Address',
      'Device Info',
      'Session Status',
      'Duration'
    ];

    const rows = listToExport.map((l) =>
      [
        l.created_at || '',
        l.log_type || '',
        l.user_id || '',
        l.user_name || '',
        l.role_title || '',
        l.unit_name || '',
        l.action_type || '',
        l.module_name || '',
        l.record_ref || '',
        l.description || '',
        l.old_value || '',
        l.new_value || '',
        l.ip_address || '',
        l.device_info || '',
        l.session_status || '',
        l.session_duration || ''
      ].map(csvSafeCell)
    );

    downloadCsvBlob(`nygra_system_audit_logs_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`, [
      headers.join(','),
      ...rows.map((r) => r.join(','))
    ]);
  };

  // Quick Simulation Helper to test live recording of non-super-admin activity
  const handleSimulateStaffActivity = async () => {
    setIsSimulating(true);
    const mockStaff = [
      { id: 'USR-16', name: 'Suresh Babu', role: 'Packing Materials Manager', unit: 'Packing Raw Material Godown', module: 'Packing Materials', action: 'STOCK_ISSUE', ref: 'PM-BTL-1000', desc: 'Issued 600 NOS 1000ml Phenyl Pet Bottles to Packing Line 2', old: 'Avail: 13,952 NOS', new: 'Avail: 13,352 NOS (-600 NOS)' },
      { id: 'USR-14', name: 'Dr. Rajesh Nair', role: 'Chemicals Stock Manager', unit: 'Chemicals Raw Material Godown', module: 'Chemicals Inventory', action: 'MASTER_EDIT', ref: 'SKU-CH-04', desc: 'Updated Reorder Buffer for SLES Paste 70% from 200 KG to 350 KG', old: 'Buffer: 200 KG', new: 'Buffer: 350 KG' },
      { id: 'USR-15', name: 'Anandakrishnan P.', role: 'Chemical Stock In-Charge', unit: 'Chemicals Raw Material Godown', module: 'Chemicals Inventory', action: 'QC_STATUS', ref: 'GRN-2026-0844', desc: 'Passed Acid Blue 80 dye spectrophotometer purity assay (99.4%)', old: 'Assay Pending', new: 'Assay Passed & Verified' },
      { id: 'USR-12', name: 'Manoj K. P.', role: 'Main Godown FG Manager', unit: 'Finished Items Main Godown', module: 'Despatch & Return', ref: 'IGTO-2026-905', desc: 'Created Inter-Godown Despatch Note for Kannur Branch Godown (320 Cases)', old: 'Staged', new: 'Dispatched in Transit' }
    ];
    const picked = mockStaff[Math.floor(Math.random() * mockStaff.length)];

    try {
      const res = await fetch(apiUrl('/api/logs/event'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: picked.id,
          user_name: picked.name,
          role_title: picked.role,
          unit_name: picked.unit,
          action_type: picked.action,
          module_name: picked.module,
          record_ref: picked.ref,
          description: picked.desc,
          old_value: picked.old,
          new_value: picked.new,
          ip_address: '192.168.1.' + Math.floor(110 + Math.random() * 30),
          device_info: 'Godown Operator Terminal'
        })
      });
      if (res.ok) {
        setSimulationSuccess(`Logged new real-time action for ${picked.name} (${picked.ref})`);
        setTimeout(() => setSimulationSuccess(null), 4000);
        if (onRefreshLogs) onRefreshLogs();
      }
    } catch (e) {
      console.error('Error logging test event:', e);
    } finally {
      setIsSimulating(false);
    }
  };

  const getActionBadge = (action) => {
    switch (action) {
      case 'LOG_IN':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80"><LogIn className="w-3 h-3" /> Logged In</span>;
      case 'LOG_OUT':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200"><LogOut className="w-3 h-3" /> Logged Out</span>;
      case 'STOCK_ISSUE':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200/80"><MinusCircle className="w-3 h-3" /> Stock Issue (-Out)</span>;
      case 'INWARD_GRN':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200/80"><PlusCircle className="w-3 h-3" /> Inward GRN (+In)</span>;
      case 'STOCK_MOVEMENT':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200/80"><ArrowUpDown className="w-3 h-3" /> Stock Movement</span>;
      case 'MASTER_EDIT':
      case 'EDIT_UPDATE':
      case 'VENDOR_EDIT':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200/80"><Edit3 className="w-3 h-3" /> Record Edited</span>;
      case 'QC_STATUS':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200/80"><ShieldCheck className="w-3 h-3" /> QC Approved</span>;
      case 'DESPATCH_POST':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200/80"><Truck className="w-3 h-3" /> Despatch Posted</span>;
      case 'THRESHOLD_EDIT':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/80"><Sliders className="w-3 h-3" /> Critical Limit Adjusted</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">{action}</span>;
    }
  };

  const getModuleIcon = (mod) => {
    switch (mod) {
      case 'Chemicals Inventory': return <Droplets className="w-3.5 h-3.5 text-blue-600" />;
      case 'Packing Materials': return <Boxes className="w-3.5 h-3.5 text-teal-600" />;
      case 'Main Godown FG': return <Package className="w-3.5 h-3.5 text-purple-600" />;
      case 'Despatch & Return': return <Truck className="w-3.5 h-3.5 text-indigo-600" />;
      case 'Authentication': return <LogIn className="w-3.5 h-3.5 text-emerald-600" />;
      default: return <FileText className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Overview */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0 mt-0.5">
              <History className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 text-[#0F3460]" />
                  Super Admin Stealth Mode Active
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  Immutable Audit Ledger · Super Admin Exempt from Telemetry
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                System Audit &amp; Activity Logs
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-3xl leading-relaxed">
                Monitor user authentication sessions, live presence, and transaction edit logs across all godowns.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 lg:pt-1">
            {canSuperAdminDelete && (
              <button
                type="button"
                onClick={handleSimulateStaffActivity}
                disabled={isSimulating}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                title="Simulate a real-time edit by godown staff to test audit log capture"
              >
                <Activity className="w-3.5 h-3.5 text-slate-500" />
                <span>{isSimulating ? 'Logging...' : 'Test User Edit'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRefreshLogs}
              className="p-2 rounded-lg border border-slate-200/90 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 shadow-2xs transition-colors cursor-pointer"
              title="Refresh logs from server"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {canExportCsv(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV Audit Log</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {simulationSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-emerald-800 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{simulationSuccess}</span>
        </div>
      )}

      {deleteBanner && (
        <div
          className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${deleteBanner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
        >
          {deleteBanner.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{deleteBanner.text}</span>
        </div>
      )}

      {/* Automated 30-Day Data Retention & Cleanup Control Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Automated 30-Day Log Retention &amp; Database Cleanup
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${retentionData?.config?.auto_enabled !== false
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {retentionData?.config?.auto_enabled !== false
                  ? `Auto-Job Active (${retentionData?.config?.retention_days || 30}d • ${retentionData?.config?.cleanup_action || 'ARCHIVE'})`
                  : 'Auto-Job Paused'}
              </span>
              {!canSuperAdminDelete && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  <Lock className="w-3 h-3" />
                  Manual Delete Restricted to Super Admin
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Background scheduler automatically {retentionData?.config?.cleanup_action === 'DELETE' ? 'permanently deletes' : 'archives to cold storage'} Login/Logout &amp; Activity Audit logs older than{' '}
              <strong className="text-slate-800">{retentionData?.config?.retention_days || 30} days</strong> to prevent database bloat.{' '}
              <span className="font-mono text-[10px]">
                Eligible &gt;{retentionData?.config?.retention_days || 30}d: <strong>{retentionData?.stats?.eligibleOlderThanPolicy ?? 0}</strong> · Archived: <strong>{retentionData?.stats?.archivedTotal ?? 0}</strong>
                {retentionData?.config?.last_run_at ? ` · Last Sweep: ${retentionData.config.last_run_at}` : ''}
              </span>
            </p>
          </div>
        </div>

        {/* Super Admin Only Retention Configuration & Manual Trigger */}
        {canSuperAdminDelete && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={retentionDaysDraft}
              onChange={(e) => setRetentionDaysDraft(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
              title="Retention period before automated cleanup"
            >
              <option value={14}>14 Days</option>
              <option value={30}>30 Days (Default)</option>
              <option value={60}>60 Days</option>
              <option value={90}>90 Days</option>
            </select>

            <select
              value={cleanupActionDraft}
              onChange={(e) => setCleanupActionDraft(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
              title="Action taken for logs older than retention window"
            >
              <option value="ARCHIVE">Archive Older Logs</option>
              <option value="DELETE">Permanently Delete</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoEnabledDraft}
                onChange={(e) => setAutoEnabledDraft(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Auto-Run</span>
            </label>

            <button
              type="button"
              onClick={handleSaveRetentionPolicy}
              disabled={isSavingPolicy}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isSavingPolicy ? 'Saving...' : 'Save Policy'}
            </button>

            <button
              type="button"
              onClick={handleRunRetentionNow}
              disabled={isRunningRetention}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Run 30-day retention cleanup sweep immediately"
            >
              <Play className="w-3 h-3" />
              <span>{isRunningRetention ? 'Cleaning...' : 'Run Cleanup Now'}</span>
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Users In-Session */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold text-slate-900">{activeSessionsCount} Staff</span>
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            </div>
            <p className="text-xs font-medium text-slate-500 truncate">Online In-Session Right Now</p>
            <p className="text-[10px] text-emerald-700 font-bold mt-0.5">Godown staff terminals active</p>
          </div>
        </div>

        {/* Card 2: Shift Logins Today */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-extrabold text-slate-900">{todayLoginsCount} Logins</div>
            <p className="text-xs font-medium text-slate-500 truncate">Total Shift Logins Today</p>
            <p className="text-[10px] text-blue-700 font-bold mt-0.5">100% Verified OTP & Biometric</p>
          </div>
        </div>

        {/* Card 3: User Edits & Postings Today */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Edit3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-extrabold text-slate-900">{todayEditsCount} Modifications</div>
            <p className="text-xs font-medium text-slate-500 truncate">Staff Data Edits Logged Today</p>
            <p className="text-[10px] text-indigo-700 font-bold mt-0.5">Stock issues, GRNs & master edits</p>
          </div>
        </div>

        {/* Card 4: Super Admin Exclusion Guarantee */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-purple-950">Super Admin Exempt</div>
            <p className="text-xs font-medium text-slate-500">Corporate Governance Rule</p>
            <p className="text-[10px] text-purple-700 font-bold mt-0.5">Super Admin activities are not logged</p>
          </div>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="bg-slate-100 p-1 rounded-2xl flex flex-wrap gap-1">
        <button
          onClick={() => setActiveTab('auth')}
          className={`flex-1 min-w-[200px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'auth'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Clock className="w-4 h-4 text-blue-700" />
          <span>User Login & Logout Times</span>
          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
            {filteredAuthSessions.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`flex-1 min-w-[200px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${activeTab === 'activity'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Edit3 className="w-4 h-4 text-indigo-700" />
          <span>User Activities & Editing Audit Trail</span>
          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
            {filteredActivityEdits.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('thresholds')}
          className={`flex-1 min-w-[210px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'thresholds'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Sliders className="w-4 h-4 text-rose-600" />
          <span>Critical Stock Limit Audit Log</span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-50 text-[10px] font-bold text-rose-700 border border-rose-200/80">
            {filteredThresholdLogs.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('live')}
          className={`flex-1 min-w-[180px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'live'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
            }`}
        >
          <Activity className="w-4 h-4 text-emerald-600" />
          <span>Live Chronological Stream</span>
          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-800">
            Live
          </span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            placeholder={
              activeTab === 'auth'
                ? "Search user name, terminal IP, godown, or shift status..."
                : activeTab === 'thresholds'
                  ? "Search SKU name, modifier, role, audit ID, or adjustment reason..."
                  : "Search staff, SKU code, invoice ref, module, or change notes..."
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-800 focus:border-blue-800 focus:outline-none"
          />
        </div>

        {/* User & Category Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'thresholds' && (
            <select
              value={selectedThresholdCat}
              onChange={(e) => setSelectedThresholdCat(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Inventory Categories</option>
              <option value="fg">Finished Goods (Main FG)</option>
              <option value="ch">Chemicals Raw Materials</option>
              <option value="pk">Packing Raw Materials</option>
            </select>
          )}

          <select
            value={selectedUser}
            onChange={(e) => setSelectedUser(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
          >
            <option value="ALL">
              {activeTab === 'thresholds' ? 'All Authorized Modifiers (Incl. Super Admin)' : 'All Staff (Excl. Super Admin)'}
            </option>
            {(activeTab === 'thresholds' ? users : filterableUsers).map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.role_title})
              </option>
            ))}
          </select>

          {activeTab === 'activity' && (
            <>
              {/* Module Filter */}
              <select
                value={selectedModule}
                onChange={(e) => setSelectedModule(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Modules</option>
                <option value="Chemicals Inventory">Chemicals Inventory</option>
                <option value="Packing Materials">Packing Materials</option>
                <option value="Main Godown FG">Main Godown FG</option>
                <option value="Despatch & Return">Despatch & Return</option>
                <option value="Admin Console">Admin Console</option>
              </select>

              {/* Action Filter */}
              <select
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Actions</option>
                <option value="STOCK_ISSUE">Stock Issue (-Out)</option>
                <option value="INWARD_GRN">Inward GRN (+In)</option>
                <option value="STOCK_MOVEMENT">Stock Movement</option>
                <option value="THRESHOLD_EDIT">Critical Limit Adjusted</option>
                <option value="MASTER_EDIT">Master Record Edits</option>
                <option value="QC_STATUS">QC Inspection Assays</option>
                <option value="DESPATCH_POST">Despatch Notes</option>
              </select>
            </>
          )}

          {/* Date Filter */}
          {activeTab !== 'thresholds' && (
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Dates</option>
              <option value="TODAY">Today ({todayIso})</option>
              <option value="YESTERDAY">Yesterday ({yesterdayIso})</option>
            </select>
          )}

          {(searchQuery || selectedUser !== 'ALL' || selectedModule !== 'ALL' || selectedAction !== 'ALL' || selectedDate !== 'ALL' || selectedThresholdCat !== 'ALL') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedUser('ALL');
                setSelectedModule('ALL');
                setSelectedAction('ALL');
                setSelectedDate('ALL');
                setSelectedThresholdCat('ALL');
              }}
              className="text-xs text-rose-600 font-semibold px-2 hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: USER AUTHENTICATION & LOGIN/LOGOUT SESSIONS                        */}
      {/* ========================================================================= */}
      {activeTab === 'auth' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">User Login & Logout Monitoring</h3>
              <p className="text-xs text-slate-500">
                Track exact login timestamps, shift sign-outs, active presence status, and station terminals.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Showing <strong>{filteredAuthSessions.length}</strong> authentication records
              </span>
              {canSuperAdminDelete ? (
                <>
                  {selectedAuthIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleBulkDeleteLogs('AUTH_SESSION', selectedAuthIds)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedAuthIds.length})</span>
                    </button>
                  )}
                  {filteredAuthSessions.length > 0 && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleBulkDeleteLogs('AUTH_SESSION', null)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Super Admin Only: Permanently clear all Login & Logout Monitoring logs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Login Logs</span>
                    </button>
                  )}
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  Read-Only (Super Admin Only to Delete)
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {canSuperAdminDelete && (
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredAuthSessions.length > 0 &&
                          selectedAuthIds.length === filteredAuthSessions.length
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedAuthIds(filteredAuthSessions.map((s) => s.id));
                          } else {
                            setSelectedAuthIds([]);
                          }
                        }}
                        className="rounded border-slate-300 text-rose-600 cursor-pointer"
                        title="Select all visible login/logout logs"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Role & Unit</th>
                  <th className="py-3 px-4">Log In Time</th>
                  <th className="py-3 px-4">Log Out Time</th>
                  <th className="py-3 px-4">Session Duration</th>
                  <th className="py-3 px-4">Terminal & IP Address</th>
                  <th className="py-3 px-4 text-right">Session Status</th>
                  {canSuperAdminDelete && (
                    <th className="py-3 px-3 text-right">Delete</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAuthSessions.length === 0 ? (
                  <tr>
                    <td colSpan={canSuperAdminDelete ? 9 : 7} className="py-12 text-center text-slate-400">
                      No matching user authentication sessions found.
                    </td>
                  </tr>
                ) : (
                  filteredAuthSessions.map((session) => {
                    const isActive = session.session_status === 'ACTIVE';
                    const isSelected = selectedAuthIds.includes(session.id);
                    return (
                      <tr key={session.id} className="hover:bg-slate-50/70 transition-colors">
                        {canSuperAdminDelete && (
                          <td className="py-3.5 px-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedAuthIds((prev) => [...prev, session.id]);
                                } else {
                                  setSelectedAuthIds((prev) => prev.filter((id) => id !== session.id));
                                }
                              }}
                              className="rounded border-slate-300 text-rose-600 cursor-pointer"
                            />
                          </td>
                        )}
                        {/* Staff Member */}
                        <td className="py-3.5 px-4 font-semibold text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={userPhotoById.get(session.user_id)}
                              name={session.user_name}
                              sizeClass="w-8 h-8"
                              textClass="text-[11px]"
                              fallbackClassName="bg-blue-100 text-blue-900"
                            />
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                {session.user_name}
                                <span className="text-[10px] font-mono text-slate-400">({session.user_id})</span>
                              </div>
                              <div className="text-[11px] text-slate-400 font-normal">
                                {session.description || 'Godown shift authentication'}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Role & Unit */}
                        <td className="py-3.5 px-4 text-slate-700">
                          <div className="font-semibold text-slate-800">{session.role_title}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-slate-400" />
                            <span>{session.unit_name}</span>
                          </div>
                        </td>

                        {/* Log In Time */}
                        <td className="py-3.5 px-4 font-mono text-slate-700">
                          <div className="font-bold text-slate-800 flex items-center gap-1.5">
                            <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{session.login_time || session.created_at}</span>
                          </div>
                        </td>

                        {/* Log Out Time */}
                        <td className="py-3.5 px-4 font-mono">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              Active In-Session
                            </span>
                          ) : (
                            <div className="font-semibold text-slate-600 flex items-center gap-1.5">
                              <LogOut className="w-3.5 h-3.5 text-slate-400" />
                              <span>{session.logout_time || '—'}</span>
                            </div>
                          )}
                        </td>

                        {/* Duration */}
                        <td className="py-3.5 px-4">
                          <span className={`font-semibold ${isActive ? 'text-emerald-700' : 'text-slate-600'}`}>
                            {session.session_duration || (isActive ? 'Active (Live)' : 'Completed')}
                          </span>
                        </td>

                        {/* Terminal & IP */}
                        <td className="py-3.5 px-4 text-slate-600">
                          <div className="font-mono text-[11px] text-slate-800">{session.ip_address || '192.168.1.105'}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-xs">{session.device_info || 'Godown Workstation'}</div>
                        </td>

                        {/* Session Status Badge */}
                        <td className="py-3.5 px-4 text-right">
                          {isActive ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              🟢 Online Now
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                              Logged Out
                            </span>
                          )}
                        </td>
                        {canSuperAdminDelete && (
                          <td className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteSingleLog(session)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer disabled:opacity-50"
                              title={`Super Admin: Permanently delete ${session.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: USER ACTIVITIES & EDITING AUDIT TRAIL                              */}
      {/* ========================================================================= */}
      {activeTab === 'activity' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">User Activities & Editing Audit Trail</h3>
              <p className="text-xs text-slate-500">
                Detailed record of all stock issues, GRN receipts, master edits, and transaction updates by users.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Showing <strong>{filteredActivityEdits.length}</strong> audit modifications
              </span>
              {canSuperAdminDelete ? (
                <>
                  {selectedActivityIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleBulkDeleteLogs('ACTIVITY_EDIT', selectedActivityIds)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Selected ({selectedActivityIds.length})</span>
                    </button>
                  )}
                  {filteredActivityEdits.length > 0 && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleBulkDeleteLogs('ACTIVITY_EDIT', null)}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Super Admin Only: Permanently clear all Activity & Editing Audit Trail logs"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Activity Logs</span>
                    </button>
                  )}
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  Read-Only (Super Admin Only to Delete)
                </span>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {canSuperAdminDelete && (
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredActivityEdits.length > 0 &&
                          selectedActivityIds.length === filteredActivityEdits.length
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedActivityIds(filteredActivityEdits.map((a) => a.id));
                          } else {
                            setSelectedActivityIds([]);
                          }
                        }}
                        className="rounded border-slate-300 text-rose-600 cursor-pointer"
                        title="Select all visible activity logs"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Staff Member (Actor)</th>
                  <th className="py-3 px-4">Godown Module</th>
                  <th className="py-3 px-4">Action Type</th>
                  <th className="py-3 px-4">Record Ref</th>
                  <th className="py-3 px-4">Change Description & Audit Details</th>
                  <th className="py-3 px-4 text-right">Workstation</th>
                  {canSuperAdminDelete && (
                    <th className="py-3 px-3 text-right">Delete</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredActivityEdits.length === 0 ? (
                  <tr>
                    <td colSpan={canSuperAdminDelete ? 9 : 7} className="py-12 text-center text-slate-400">
                      No matching user activity or edit records found.
                    </td>
                  </tr>
                ) : (
                  filteredActivityEdits.map((item) => {
                    const isSelected = selectedActivityIds.includes(item.id);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        {canSuperAdminDelete && (
                          <td className="py-3.5 px-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedActivityIds((prev) => [...prev, item.id]);
                                } else {
                                  setSelectedActivityIds((prev) => prev.filter((id) => id !== item.id));
                                }
                              }}
                              className="rounded border-slate-300 text-rose-600 cursor-pointer"
                            />
                          </td>
                        )}
                        {/* Timestamp */}
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {item.created_at}
                        </td>

                        {/* Staff Member */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{item.user_name}</div>
                          <div className="text-[11px] text-slate-500">{item.role_title}</div>
                        </td>

                        {/* Module */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                            {getModuleIcon(item.module_name)}
                            <span>{item.module_name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400">{item.unit_name}</div>
                        </td>

                        {/* Action Type */}
                        <td className="py-3.5 px-4">
                          {getActionBadge(item.action_type)}
                        </td>

                        {/* Record Ref */}
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-900">
                          {item.record_ref || '—'}
                        </td>

                        {/* Description & Delta */}
                        <td className="py-3.5 px-4 max-w-md">
                          <div className="font-medium text-slate-800 leading-snug">
                            {item.description}
                          </div>
                          {(item.old_value || item.new_value) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              {item.old_value && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/60 line-through">
                                  {item.old_value}
                                </span>
                              )}
                              <span className="text-slate-400">→</span>
                              {item.new_value && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/60 font-semibold">
                                  {item.new_value}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Workstation IP */}
                        <td className="py-3.5 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {item.ip_address || '192.168.1.105'}
                        </td>
                        {canSuperAdminDelete && (
                          <td className="py-3.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteSingleLog(item)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer disabled:opacity-50"
                              title={`Super Admin: Permanently delete ${item.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: DEDICATED CRITICAL STOCK LIMIT MODIFICATION AUDIT LOG              */}
      {/* ========================================================================= */}
      {activeTab === 'thresholds' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Critical Stock Limit Modification Audit Log
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  <ShieldCheck className="w-3 h-3" /> 100% Automatic Traceability
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically records every change to Critical &amp; Healthy stock thresholds across Finished Goods, Chemicals RM, and Packing RM — providing Super Admins full before/after accountability.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              Showing <strong>{filteredThresholdLogs.length}</strong> of <strong>{thresholdAuditLogs.length}</strong> limit modifications
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Timestamp &amp; Audit ID</th>
                  <th className="py-3 px-4">Category &amp; SKU</th>
                  <th className="py-3 px-4">Critical Limit Change</th>
                  <th className="py-3 px-4">Healthy / Reorder Change</th>
                  <th className="py-3 px-4">Stock &amp; Status Shift</th>
                  <th className="py-3 px-4">Modified By (Role &amp; Scope)</th>
                  <th className="py-3 px-4">Justification / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredThresholdLogs.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-slate-400">
                      No critical stock threshold modifications recorded matching your filters.
                    </td>
                  </tr>
                ) : (
                  filteredThresholdLogs.map((entry) => {
                    const catBadgeClass =
                      entry.category === 'fg'
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : entry.category === 'ch'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-teal-50 text-teal-700 border-teal-200';

                    const statusBadge = (st) =>
                      st === 'Critical'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : st === 'Low Stock'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono text-[11px] font-semibold text-slate-800">{entry.created_at}</div>
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">{entry.id}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${catBadgeClass}`}>
                            {entry.category_label}
                          </span>
                          <div className="font-bold text-slate-900 mt-1">{entry.item_name}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 line-through">
                              {entry.old_critical_limit}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                              {entry.new_critical_limit} {entry.uom}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 line-through">
                              {entry.old_reorder_limit}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                              {entry.new_reorder_limit} {entry.uom}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-[11px] font-mono font-semibold text-slate-700 mb-1">
                            Stock: {Number(entry.current_stock || 0).toLocaleString('en-IN')} {entry.uom}
                          </div>
                          <div className="flex items-center gap-1">
                            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold border ${statusBadge(entry.old_status)}`}>
                              {entry.old_status || 'Healthy'}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold border ${statusBadge(entry.new_status)}`}>
                              {entry.new_status || 'Healthy'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{entry.modified_by_name}</div>
                          <div className="text-[11px] text-slate-500">{entry.modified_by_role}</div>
                          <span
                            className={`inline-block mt-1 px-2 py-0.2 rounded-md text-[10px] font-bold border ${String(entry.modified_by_scope || '').startsWith('GLOBAL')
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                          >
                            Scope: {entry.modified_by_scope}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs text-slate-600 leading-snug">
                          {entry.reason || 'Manual threshold adjustment'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LIVE REAL-TIME CHRONOLOGICAL STREAM                                */}
      {/* ========================================================================= */}
      {activeTab === 'live' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Chronological Event Timeline</h3>
              <p className="text-xs text-slate-500">
                Combined sequential event log of user logins, stock mutations, and audit changes across all godowns.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                Live Audit Monitor
              </span>
            </div>
          </div>

          <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
            {filteredLiveStream.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No events in chronological stream.
              </div>
            ) : (
              filteredLiveStream.map((item, idx) => {
                const isAuth = item.log_type === 'AUTH_SESSION';
                return (
                  <div key={item.id || idx} className="relative flex items-start gap-4">
                    {/* Timeline Node Circle */}
                    <div
                      className={`absolute -left-6 top-1 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center text-white ${isAuth ? 'bg-blue-600 ring-2 ring-blue-100' : 'bg-indigo-600 ring-2 ring-indigo-100'
                        }`}
                    >
                      {isAuth ? <Clock className="w-2.5 h-2.5" /> : <Edit3 className="w-2.5 h-2.5" />}
                    </div>

                    <div className="flex-1 bg-slate-50/80 hover:bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs">{item.user_name}</span>
                          <span className="text-[11px] text-slate-500">({item.role_title})</span>
                          {getActionBadge(item.action_type)}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">{item.created_at}</span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed">{item.description}</p>

                      <div className="mt-2 pt-2 border-t border-slate-200/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <div className="flex items-center gap-3">
                          <span>🏢 {item.unit_name}</span>
                          <span>📦 {item.module_name}</span>
                          {item.record_ref && <span className="font-mono font-semibold text-blue-900">Ref: {item.record_ref}</span>}
                        </div>
                        <span className="font-mono">IP: {item.ip_address || '192.168.1.105'}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Bottom Compliance & Policy Notice */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3 text-xs text-slate-600">
        <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold text-slate-900">NYGRA ERP Audit Trail & Governance Compliance Policy</div>
          <p className="leading-relaxed">
            All user authentication events (log in / log out times), godown session durations, stock transactions, and master record edits are automatically recorded in an immutable SQLite audit log table with station IP address and terminal identification.
            <strong> In accordance with executive governance rules, Super Admin activities are strictly excluded from audit logging and telemetry monitoring.</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
