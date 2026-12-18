// =============================================================================
// NYGRA ERP — Unified Enterprise Configuration Studio Transactional Store
// Merges Global System Configuration (branding, theme, navigation, terminology,
// forms, dropdowns, widgets) and Per-Role Dashboard Layouts (v2 multi-breakpoint
// canvas with Command Undo/Redo & RFC 6902 draft auto-save) into ONE transactional
// draft-vs-published state engine with atomic 1-click rollback.
// =============================================================================

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { apiFetch, subscribeErpEvents } from '../../utils/apiClient.js';
import { applyThemeAndBrandingToDom, useSystemConfig } from '../../context/SystemConfigContext.jsx';
import {
  ROLE_DASHBOARD_DEFINITIONS,
  ROLE_LAYOUT_KEYS,
  normalizeRoleLayout,
  generateJsonPatch,
  isRoleLayoutCustomized
} from '../../utils/roleDashboardLayouts.js';

const MAX_HISTORY_STEPS = 60;
const AUTOSAVE_DEBOUNCE_MS = 650;

function cloneDeepJson(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return obj;
  }
}

export function useEnterpriseStudioStore({
  enabled = true,
  initialRoleKey = 'packing_materials',
  initialLayoutsMap = {},
  onStudioPublished = null
}) {
  const { config: contextSystemConfig, refreshSystemConfig } = useSystemConfig();

  // Unified snapshot metadata
  const [loading, setLoading] = useState(Boolean(enabled));
  const [studioError, setStudioError] = useState('');
  const [legacyFallbackMode, setLegacyFallbackMode] = useState(false);
  const [activeVersion, setActiveVersion] = useState(1);
  const [studioEtag, setStudioEtag] = useState('');
  const [systemVersion, setSystemVersion] = useState(1);
  const [snapshots, setSnapshots] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [studioConflict, setStudioConflict] = useState(null);

  // Transactional Global System Config (Draft vs. Published)
  const [publishedSystemConfig, setPublishedSystemConfig] = useState(() => cloneDeepJson(contextSystemConfig));
  const [systemDraft, setSystemDraft] = useState(() => cloneDeepJson(contextSystemConfig));

  // Transactional Per-Role Dashboard Layouts (v2 Canvas + RFC 6902 Drafts + Command History)
  const [selectedRoleKey, setSelectedRoleKey] = useState(initialRoleKey);
  const [serverMap, setServerMap] = useState(() => initialLayoutsMap || {});
  const [draftsByRole, setDraftsByRole] = useState({});
  const [historyByRole, setHistoryByRole] = useState({});
  const [versionsByRole, setVersionsByRole] = useState({});
  const [selectedItem, setSelectedItem] = useState(null);
  const [syncStateByRole, setSyncStateByRole] = useState({});

  // Action pending states
  const [publishing, setPublishing] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [publishingUnified, setPublishingUnified] = useState(false);
  const [rollingBackUnified, setRollingBackUnified] = useState(false);
  const [resettingUnified, setResettingUnified] = useState(false);

  // Mutable refs for race-free async serialization & debounce cleanup
  const serverMapRef = useRef(serverMap);
  const draftsRef = useRef(draftsByRole);
  const systemDraftRef = useRef(systemDraft);
  const publishedSystemRef = useRef(publishedSystemConfig);
  const isSystemDirtyRef = useRef(false);
  const debounceTimersRef = useRef(new Map());
  const inFlightPatchRef = useRef(new Set());
  const pendingQueuedDocRef = useRef(new Map());
  // The server snapshot the current global draft was started from. Publish sends this
  // ETag, so a draft begun before another session published gets a 409 instead of
  // silently replacing that session's work.
  const draftBaseRef = useRef({ etag: '', version: 1 });
  // Read through a ref so a config refresh elsewhere in the app does not give
  // refreshUnifiedState a new identity and re-run the initial (draft-discarding) load.
  const contextSystemConfigRef = useRef(contextSystemConfig);
  contextSystemConfigRef.current = contextSystemConfig;

  serverMapRef.current = serverMap;
  draftsRef.current = draftsByRole;
  systemDraftRef.current = systemDraft;
  publishedSystemRef.current = publishedSystemConfig;

  const isSystemDirty = useMemo(
    () => JSON.stringify(systemDraft) !== JSON.stringify(publishedSystemConfig),
    [systemDraft, publishedSystemConfig]
  );
  isSystemDirtyRef.current = isSystemDirty;

  const setRoleSyncState = useCallback((roleKey, patch) => {
    setSyncStateByRole((prev) => ({
      ...prev,
      [roleKey]: { ...(prev[roleKey] || { status: 'synced' }), ...patch }
    }));
  }, []);

  const clearAllDebounceTimers = useCallback(() => {
    for (const timer of debounceTimersRef.current.values()) {
      clearTimeout(timer);
    }
    debounceTimersRef.current.clear();
  }, []);

  // Single-call unified state hydration from GET /api/enterprise-studio/state
  // Gracefully falls back to legacy /api/system-config + /api/role-dashboard-layouts if
  // the running backend server process hasn't been restarted yet after a code update.
  const refreshUnifiedState = useCallback(
    async ({ preserveDirtyDrafts = true } = {}) => {
      if (!enabled) return null;
      const hydrateFromLegacy = async () => {
        const [sysRes, roleRes] = await Promise.all([
          apiFetch('/api/system-config'),
          apiFetch('/api/role-dashboard-layouts').catch(() => ({ layouts: {} }))
        ]);
        const sysCfg = sysRes?.config || contextSystemConfigRef.current;
        const sysVer = Number(sysRes?.version || 1);
        const legacyVersions = Array.isArray(sysRes?.versions) ? sysRes.versions : [];
        const mappedSnapshots = legacyVersions.map((v) => ({
          id: v.id || `legacy-v${v.version}`,
          tenantId: 'ORG-NYGRA-MALABAR',
          version: Number(v.version),
          isActive: Number(v.version) === sysVer,
          status: 'published',
          changeSummary: v.change_summary || `Configuration v${v.version}`,
          etag: '',
          createdById: '',
          createdByName: v.created_by || 'Super Admin',
          createdByRole: v.created_by_role || 'Super Admin',
          createdAt: v.created_at || '',
          brandingSummary: {
            appName: sysCfg?.branding?.appName || 'NYGRA',
            primaryColor: sysCfg?.theme?.primaryColor || '#0F3460',
            fontFamily: sysCfg?.theme?.fontFamily || 'Inter'
          },
          customizedRolesCount: 0,
          customizedRoleKeys: []
        }));

        setLegacyFallbackMode(true);
        setStudioError('');
        setActiveVersion(sysVer);
        setStudioEtag('');
        if (!preserveDirtyDrafts || !isSystemDirtyRef.current) {
          draftBaseRef.current = { etag: '', version: sysVer };
        }
        setSystemVersion(sysVer);
        setSnapshots(mappedSnapshots);
        setAuditLogs(Array.isArray(sysRes?.auditLogs) ? sysRes.auditLogs : []);

        if (sysCfg) {
          const clonedSys = cloneDeepJson(sysCfg);
          setPublishedSystemConfig(clonedSys);
          if (!preserveDirtyDrafts || !isSystemDirtyRef.current) {
            setSystemDraft(cloneDeepJson(clonedSys));
          }
        }
        if (roleRes?.layouts) {
          setServerMap(roleRes.layouts);
        }
        return {
          success: true,
          activeVersion: sysVer,
          systemVersion: sysVer,
          systemConfig: sysCfg,
          roleLayouts: roleRes?.layouts || {},
          snapshots: mappedSnapshots,
          auditLogs: sysRes?.auditLogs || []
        };
      };

      try {
        const res = await apiFetch('/api/enterprise-studio/state');
        if (!res?.success) return null;

        setLegacyFallbackMode(false);
        setStudioError('');
        const serverVersion = Number(res.activeVersion || 1);
        const keepsDirtySystemDraft = preserveDirtyDrafts && isSystemDirtyRef.current;
        if (!keepsDirtySystemDraft) {
          draftBaseRef.current = { etag: res.etag || '', version: serverVersion };
        } else if ((res.etag || '') !== draftBaseRef.current.etag) {
          setStudioConflict(
            `Another session published Snapshot v${serverVersion} while you had unsaved edits here. ` +
              'Reload Server Snapshot to see it (your unsaved edits will be dropped), or Force Publish My Draft to replace it.'
          );
        }
        setActiveVersion(serverVersion);
        setStudioEtag(res.etag || '');
        setSystemVersion(Number(res.systemVersion || 1));
        setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
        setAuditLogs(Array.isArray(res.auditLogs) ? res.auditLogs : []);

        if (res.systemConfig) {
          const clonedSys = cloneDeepJson(res.systemConfig);
          setPublishedSystemConfig(clonedSys);
          if (!preserveDirtyDrafts || !isSystemDirtyRef.current) {
            setSystemDraft(cloneDeepJson(clonedSys));
          }
        }

        if (res.roleLayouts) {
          setServerMap(res.roleLayouts);
          setDraftsByRole((prev) => {
            if (!preserveDirtyDrafts) return {};
            const next = { ...prev };
            for (const rk of ROLE_LAYOUT_KEYS) {
              const hasPending = debounceTimersRef.current.has(rk) || inFlightPatchRef.current.has(rk);
              if (!hasPending && rk in next) {
                delete next[rk];
              }
            }
            return next;
          });
        }
        return res;
      } catch (err) {
        const isNotFound = Number(err?.status) === 404 || /route not found/i.test(String(err?.message || ''));
        if (isNotFound) {
          try {
            return await hydrateFromLegacy();
          } catch (legacyErr) {
            setStudioError(legacyErr?.message || 'Failed to load configuration state.');
            return null;
          }
        }
        setStudioError(err?.message || 'Failed to load Enterprise Configuration Studio state.');
        return null;
      } finally {
        setLoading(false);
      }
    },
    [enabled]
  );

  // Initial unified load (single request replaces duplicate /system-config + /role-dashboard-layouts startup calls)
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    refreshUnifiedState({ preserveDirtyDrafts: false });
  }, [enabled, refreshUnifiedState]);

  // Live DOM preview while tweaking branding/theme inside the Studio;
  // cleanly restores publishedSystemConfig on unmount so uncommitted preview never leaks.
  useEffect(() => {
    if (!enabled) return undefined;
    if (systemDraft?.branding || systemDraft?.theme) {
      applyThemeAndBrandingToDom(systemDraft);
    }
    return undefined;
  }, [enabled, systemDraft]);

  useEffect(() => {
    if (!enabled) return undefined;
    return () => {
      clearAllDebounceTimers();
      if (publishedSystemRef.current) {
        applyThemeAndBrandingToDom(publishedSystemRef.current);
      }
    };
  }, [enabled, clearAllDebounceTimers]);

  // Fetch per-role version history for the Role Property Inspector history tab
  const fetchVersionsForRole = useCallback(
    async (roleKey) => {
      if (!enabled || !roleKey) return [];
      try {
        const res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/versions`);
        if (Array.isArray(res?.versions)) {
          setVersionsByRole((prev) => ({ ...prev, [roleKey]: res.versions }));
          return res.versions;
        }
      } catch {
        // Ignore silent history load failures
      }
      return [];
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled || !selectedRoleKey) return;
    fetchVersionsForRole(selectedRoleKey);
  }, [enabled, selectedRoleKey, fetchVersionsForRole]);

  // Bi-directional Backend -> Studio SSE re-hydration (preserves dirty drafts & active selection)
  useEffect(() => {
    if (!enabled) return undefined;
    const unsubscribe = subscribeErpEvents((evt) => {
      if (evt?.domain === 'system-config' || evt?.domain === 'role-dashboard-layouts') {
        refreshUnifiedState({ preserveDirtyDrafts: true });
        if (selectedRoleKey) {
          fetchVersionsForRole(selectedRoleKey);
        }
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [enabled, refreshUnifiedState, fetchVersionsForRole, selectedRoleKey]);

  // Global System Draft mutation helper (transactional — persists across Context Switcher changes)
  const updateSystemDraft = useCallback((partialOrUpdater) => {
    setSystemDraft((prev) => {
      const next =
        typeof partialOrUpdater === 'function'
          ? partialOrUpdater(prev)
          : {
              ...prev,
              ...partialOrUpdater,
              ...(partialOrUpdater?.branding ? { branding: { ...(prev?.branding || {}), ...partialOrUpdater.branding } } : {}),
              ...(partialOrUpdater?.theme ? { theme: { ...(prev?.theme || {}), ...partialOrUpdater.theme } } : {})
            };
      return next;
    });
  }, []);

  // Role entry accessors
  const getServerEntry = useCallback(
    (roleKey) => {
      const entry = serverMap?.[roleKey];
      const published = normalizeRoleLayout(roleKey, entry?.published || entry?.layout || null);
      const draft = normalizeRoleLayout(roleKey, entry?.draft || entry?.published || entry?.layout || null);
      return {
        roleKey,
        published,
        draft,
        isCustomized: Boolean(entry?.isCustomized || isRoleLayoutCustomized(roleKey, published)),
        hasUnpublishedChanges:
          typeof entry?.hasUnpublishedChanges === 'boolean'
            ? entry.hasUnpublishedChanges
            : JSON.stringify(draft) !== JSON.stringify(published),
        draftVersion: Number(entry?.draftVersion || 0),
        publishedVersion: Number(entry?.publishedVersion || 0),
        versionsCount: Number(entry?.versionsCount || 0),
        etag: entry?.etag || '',
        updatedByName: entry?.updatedByName || null,
        updatedAt: entry?.updatedAt || null,
        publishedByName: entry?.publishedByName || null,
        publishedAt: entry?.publishedAt || null
      };
    },
    [serverMap]
  );

  const getActiveDraft = useCallback(
    (roleKey) => {
      if (draftsByRole[roleKey]) {
        return normalizeRoleLayout(roleKey, draftsByRole[roleKey]);
      }
      return getServerEntry(roleKey).draft;
    },
    [draftsByRole, getServerEntry]
  );

  // Flush a per-role draft patch via RFC 6902 JSON Patch + ETag OCC
  const flushDraftAutoSave = useCallback(
    async (roleKey, targetDocOverride = null, { forceOverwrite = false, changeSummary = '' } = {}) => {
      if (!enabled || !roleKey) return null;

      const existingTimer = debounceTimersRef.current.get(roleKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        debounceTimersRef.current.delete(roleKey);
      }

      const nextDoc = normalizeRoleLayout(
        roleKey,
        targetDocOverride || draftsRef.current[roleKey] || serverMapRef.current?.[roleKey]?.draft
      );

      if (inFlightPatchRef.current.has(roleKey)) {
        pendingQueuedDocRef.current.set(roleKey, { doc: nextDoc, forceOverwrite, changeSummary });
        return null;
      }

      const currentServerEntry = serverMapRef.current?.[roleKey];
      const baseServerDraft = normalizeRoleLayout(
        roleKey,
        currentServerEntry?.draft || currentServerEntry?.published || currentServerEntry?.layout || null
      );
      const patchOps = generateJsonPatch(baseServerDraft, nextDoc);

      if (patchOps.length === 0 && !forceOverwrite) {
        setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
        return currentServerEntry || null;
      }

      inFlightPatchRef.current.add(roleKey);
      setRoleSyncState(roleKey, { status: 'saving', error: '', conflict: null });

      try {
        const headers = {};
        if (!forceOverwrite && currentServerEntry?.etag) {
          headers['If-Match'] = currentServerEntry.etag;
        }
        const payload = {
          ...(patchOps.length > 0 && patchOps.length <= 150 && !forceOverwrite
            ? { patch: patchOps }
            : { draft: nextDoc }),
          ...(!forceOverwrite && currentServerEntry?.draftVersion !== undefined
            ? { expectedVersion: Number(currentServerEntry.draftVersion) }
            : {}),
          forceOverwrite,
          changeSummary
        };

        const res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/draft`, {
          method: 'PATCH',
          headers,
          body: payload
        });

        if (res?.layouts) {
          setServerMap(res.layouts);
        }
        setRoleSyncState(roleKey, {
          status: 'synced',
          error: '',
          conflict: null,
          lastPatchOps: res?.patchApplied || patchOps.length,
          lastSavedAt: new Date().toISOString()
        });
        return res?.entry || null;
      } catch (err) {
        const isNotFound = Number(err?.status) === 404 || /route not found/i.test(String(err?.message || ''));
        if (isNotFound) {
          // Stale backend without /draft endpoint: keep draft in local transactional state until Publish
          setLegacyFallbackMode(true);
          setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
          return currentServerEntry || null;
        }
        const isConflict = Number(err?.status) === 409 || err?.data?.code === 'VERSION_CONFLICT';
        if (isConflict) {
          setRoleSyncState(roleKey, {
            status: 'conflict',
            error: err?.message || 'Another session updated this draft.',
            conflict: err?.data?.current || null
          });
        } else {
          setRoleSyncState(roleKey, {
            status: 'error',
            error: err?.message || 'Draft auto-save failed.'
          });
        }
        return null;
      } finally {
        inFlightPatchRef.current.delete(roleKey);
        const queued = pendingQueuedDocRef.current.get(roleKey);
        if (queued) {
          pendingQueuedDocRef.current.delete(roleKey);
          flushDraftAutoSave(roleKey, queued.doc, {
            forceOverwrite: queued.forceOverwrite,
            changeSummary: queued.changeSummary
          });
        }
      }
    },
    [enabled, setRoleSyncState]
  );

  // Command Pattern mutation for per-role layouts
  const commitDraftChange = useCallback(
    (roleKey, label, updaterOrDoc, { recordHistory = true, autoSave = true } = {}) => {
      const prevDoc = draftsRef.current[roleKey]
        ? normalizeRoleLayout(roleKey, draftsRef.current[roleKey])
        : normalizeRoleLayout(
            roleKey,
            serverMapRef.current?.[roleKey]?.draft ||
              serverMapRef.current?.[roleKey]?.published ||
              serverMapRef.current?.[roleKey]?.layout ||
              null
          );

      const rawNext = typeof updaterOrDoc === 'function' ? updaterOrDoc(prevDoc) : updaterOrDoc;
      const nextDoc = normalizeRoleLayout(roleKey, rawNext);

      if (JSON.stringify(prevDoc) === JSON.stringify(nextDoc)) {
        return nextDoc;
      }

      setDraftsByRole((prev) => ({ ...prev, [roleKey]: nextDoc }));

      if (recordHistory) {
        setHistoryByRole((prev) => {
          const curr = prev[roleKey] || { past: [], future: [] };
          const cmd = {
            id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: label || 'Edit layout',
            timestamp: Date.now(),
            before: prevDoc,
            after: nextDoc
          };
          return { ...prev, [roleKey]: { past: [...curr.past, cmd].slice(-MAX_HISTORY_STEPS), future: [] } };
        });
      }

      if (autoSave) {
        setRoleSyncState(roleKey, { status: 'pending', error: '' });
        const prevTimer = debounceTimersRef.current.get(roleKey);
        if (prevTimer) clearTimeout(prevTimer);
        const timer = setTimeout(() => {
          debounceTimersRef.current.delete(roleKey);
          flushDraftAutoSave(roleKey, nextDoc, { changeSummary: label });
        }, AUTOSAVE_DEBOUNCE_MS);
        debounceTimersRef.current.set(roleKey, timer);
      }

      return nextDoc;
    },
    [flushDraftAutoSave, setRoleSyncState]
  );

  const undo = useCallback(
    (roleKey = selectedRoleKey) => {
      const stack = historyByRole[roleKey];
      if (!stack || stack.past.length === 0) return false;
      const lastCmd = stack.past[stack.past.length - 1];
      setHistoryByRole((prev) => {
        const curr = prev[roleKey] || { past: [], future: [] };
        if (curr.past.length === 0) return prev;
        const cmd = curr.past[curr.past.length - 1];
        return {
          ...prev,
          [roleKey]: {
            past: curr.past.slice(0, -1),
            future: [cmd, ...curr.future].slice(0, MAX_HISTORY_STEPS)
          }
        };
      });
      commitDraftChange(roleKey, `Undo: ${lastCmd.label}`, lastCmd.before, {
        recordHistory: false,
        autoSave: true
      });
      return true;
    },
    [historyByRole, selectedRoleKey, commitDraftChange]
  );

  const redo = useCallback(
    (roleKey = selectedRoleKey) => {
      const stack = historyByRole[roleKey];
      if (!stack || stack.future.length === 0) return false;
      const nextCmd = stack.future[0];
      setHistoryByRole((prev) => {
        const curr = prev[roleKey] || { past: [], future: [] };
        if (curr.future.length === 0) return prev;
        const cmd = curr.future[0];
        return {
          ...prev,
          [roleKey]: {
            past: [...curr.past, cmd].slice(-MAX_HISTORY_STEPS),
            future: curr.future.slice(1)
          }
        };
      });
      commitDraftChange(roleKey, `Redo: ${nextCmd.label}`, nextCmd.after, {
        recordHistory: false,
        autoSave: true
      });
      return true;
    },
    [historyByRole, selectedRoleKey, commitDraftChange]
  );

  const resolveConflictReload = useCallback(
    async (roleKey = selectedRoleKey) => {
      const timer = debounceTimersRef.current.get(roleKey);
      if (timer) {
        clearTimeout(timer);
        debounceTimersRef.current.delete(roleKey);
      }
      setDraftsByRole((prev) => {
        const copy = { ...prev };
        delete copy[roleKey];
        return copy;
      });
      setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
      await refreshUnifiedState({ preserveDirtyDrafts: true });
    },
    [selectedRoleKey, refreshUnifiedState, setRoleSyncState]
  );

  const resolveConflictForceOverwrite = useCallback(
    async (roleKey = selectedRoleKey) => {
      const localDoc = draftsRef.current[roleKey];
      await flushDraftAutoSave(roleKey, localDoc, {
        forceOverwrite: true,
        changeSummary: 'Resolved version conflict (Super Admin overwrite)'
      });
    },
    [selectedRoleKey, flushDraftAutoSave]
  );

  // Sync client caches immediately after any publish / rollback / reset
  const syncGlobalCachesAfterMutation = useCallback(
    async (res) => {
      if (res?.systemConfig) {
        applyThemeAndBrandingToDom(res.systemConfig);
      }
      try {
        await refreshSystemConfig();
      } catch {
        // Ignore silent refresh error
      }
      if (typeof onStudioPublished === 'function') {
        await onStudioPublished(res);
      }
    },
    [refreshSystemConfig, onStudioPublished]
  );

  // Compute dirty roles across all 7 ERP roles
  const dirtyRoleKeys = useMemo(() => {
    return ROLE_LAYOUT_KEYS.filter((rk) => {
      const entry = getServerEntry(rk);
      const activeDraft = getActiveDraft(rk);
      return JSON.stringify(activeDraft) !== JSON.stringify(entry.published);
    });
  }, [getServerEntry, getActiveDraft]);

  const hasAnyUnsavedChanges = isSystemDirty || dirtyRoleKeys.length > 0;

  const dirtySummary = useMemo(() => {
    const parts = [];
    if (isSystemDirty) parts.push('Global Branding/Settings');
    if (dirtyRoleKeys.length === 1) {
      parts.push(`${ROLE_DASHBOARD_DEFINITIONS[dirtyRoleKeys[0]]?.shortLabel || dirtyRoleKeys[0]} Layout`);
    } else if (dirtyRoleKeys.length > 1) {
      parts.push(`${dirtyRoleKeys.length} Role Layouts`);
    }
    return parts.join(' + ');
  }, [isSystemDirty, dirtyRoleKeys]);

  // =========================================================================
  // UNIFIED ATOMIC PUBLISH (Global Config + Modified Role Layouts -> 1 Snapshot)
  // =========================================================================
  const publishUnified = useCallback(
    async (changeSummary = '', { forceOverwrite = false } = {}) => {
      setPublishingUnified(true);
      setStudioConflict(null);
      try {
        clearAllDebounceTimers();

        const roleLayoutsPayload = {};
        for (const rk of ROLE_LAYOUT_KEYS) {
          const entry = getServerEntry(rk);
          const activeDraft = getActiveDraft(rk);
          if (JSON.stringify(activeDraft) !== JSON.stringify(entry.published) || entry.hasUnpublishedChanges) {
            roleLayoutsPayload[rk] = activeDraft;
          }
        }

        const headers = {};
        const base = draftBaseRef.current;
        if (!forceOverwrite && base.etag) {
          headers['If-Match'] = base.etag;
        }

        let res = null;
        try {
          res = await apiFetch('/api/enterprise-studio/publish', {
            method: 'POST',
            headers,
            body: {
              systemConfig: systemDraftRef.current,
              roleLayouts: roleLayoutsPayload,
              changeSummary: String(changeSummary || '').trim(),
              expectedVersion: base.version || activeVersion,
              forceOverwrite
            }
          });
        } catch (pubErr) {
          const isNotFound = Number(pubErr?.status) === 404 || /route not found/i.test(String(pubErr?.message || ''));
          if (!isNotFound) throw pubErr;

          // Graceful legacy fallback when backend server hasn't been restarted yet
          setLegacyFallbackMode(true);
          const sysRes = await apiFetch('/api/system-config', {
            method: 'PATCH',
            body: {
              config: systemDraftRef.current,
              section: 'ENTERPRISE_STUDIO',
              change_summary: String(changeSummary || '').trim() || 'Updated configuration via Enterprise Studio'
            }
          });
          let latestRoleLayouts = serverMapRef.current;
          for (const [rk, doc] of Object.entries(roleLayoutsPayload)) {
            const roleRes = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(rk)}`, {
              method: 'PUT',
              body: doc
            });
            if (roleRes?.layouts) latestRoleLayouts = roleRes.layouts;
          }
          const refreshed = await refreshUnifiedState({ preserveDirtyDrafts: false });
          res = refreshed || {
            success: true,
            activeVersion: Number(sysRes?.version || activeVersion + 1),
            systemVersion: Number(sysRes?.version || systemVersion + 1),
            systemConfig: sysRes?.config || systemDraftRef.current,
            roleLayouts: latestRoleLayouts
          };
          await syncGlobalCachesAfterMutation(res);
          return res;
        }

        setActiveVersion(Number(res.activeVersion || activeVersion + 1));
        setStudioEtag(res.etag || '');
        draftBaseRef.current = { etag: res.etag || '', version: Number(res.activeVersion || activeVersion + 1) };
        setSystemVersion(Number(res.systemVersion || systemVersion));
        setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
        setAuditLogs(Array.isArray(res.auditLogs) ? res.auditLogs : []);

        if (res.systemConfig) {
          const clonedSys = cloneDeepJson(res.systemConfig);
          setPublishedSystemConfig(clonedSys);
          setSystemDraft(cloneDeepJson(clonedSys));
        }
        if (res.roleLayouts) {
          setServerMap(res.roleLayouts);
        }
        setDraftsByRole({});
        setSyncStateByRole({});
        await fetchVersionsForRole(selectedRoleKey);
        await syncGlobalCachesAfterMutation(res);
        return res;
      } catch (err) {
        if (Number(err?.status) === 409 || err?.data?.code === 'VERSION_CONFLICT') {
          setStudioConflict(err?.message || 'Another Super Admin published a newer studio snapshot.');
        }
        throw err;
      } finally {
        setPublishingUnified(false);
      }
    },
    [
      clearAllDebounceTimers,
      getServerEntry,
      getActiveDraft,
      activeVersion,
      systemVersion,
      selectedRoleKey,
      fetchVersionsForRole,
      refreshUnifiedState,
      syncGlobalCachesAfterMutation
    ]
  );

  // =========================================================================
  // UNIFIED 1-CLICK ATOMIC ROLLBACK (Restores Branding + ALL Role Layouts)
  // =========================================================================
  const rollbackUnified = useCallback(
    async (targetVersion) => {
      setRollingBackUnified(true);
      setStudioConflict(null);
      try {
        clearAllDebounceTimers();
        let res = null;
        try {
          res = await apiFetch('/api/enterprise-studio/rollback', {
            method: 'POST',
            body: { targetVersion: Number(targetVersion) }
          });
        } catch (rbErr) {
          const isNotFound = Number(rbErr?.status) === 404 || /route not found/i.test(String(rbErr?.message || ''));
          if (!isNotFound) throw rbErr;
          setLegacyFallbackMode(true);
          await apiFetch('/api/system-config/rollback', {
            method: 'POST',
            body: { target_version: Number(targetVersion) }
          });
          res = await refreshUnifiedState({ preserveDirtyDrafts: false });
          await syncGlobalCachesAfterMutation(res || {});
          return res;
        }

        setActiveVersion(Number(res.activeVersion || activeVersion + 1));
        setStudioEtag(res.etag || '');
        draftBaseRef.current = { etag: res.etag || '', version: Number(res.activeVersion || activeVersion + 1) };
        setSystemVersion(Number(res.systemVersion || systemVersion));
        setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
        setAuditLogs(Array.isArray(res.auditLogs) ? res.auditLogs : []);

        if (res.systemConfig) {
          const clonedSys = cloneDeepJson(res.systemConfig);
          setPublishedSystemConfig(clonedSys);
          setSystemDraft(cloneDeepJson(clonedSys));
        }
        if (res.roleLayouts) {
          setServerMap(res.roleLayouts);
        }
        setDraftsByRole({});
        setHistoryByRole({});
        setSyncStateByRole({});
        await fetchVersionsForRole(selectedRoleKey);
        await syncGlobalCachesAfterMutation(res);
        return res;
      } finally {
        setRollingBackUnified(false);
      }
    },
    [
      clearAllDebounceTimers,
      activeVersion,
      systemVersion,
      selectedRoleKey,
      fetchVersionsForRole,
      refreshUnifiedState,
      syncGlobalCachesAfterMutation
    ]
  );

  // =========================================================================
  // UNIFIED FACTORY RESET (Preserves Snapshot History for Rollback)
  // =========================================================================
  const resetUnified = useCallback(async () => {
    setResettingUnified(true);
    setStudioConflict(null);
    try {
      clearAllDebounceTimers();
      let res = null;
      try {
        res = await apiFetch('/api/enterprise-studio/reset', {
          method: 'POST',
          body: {}
        });
      } catch (rstErr) {
        const isNotFound = Number(rstErr?.status) === 404 || /route not found/i.test(String(rstErr?.message || ''));
        if (!isNotFound) throw rstErr;
        setLegacyFallbackMode(true);
        await apiFetch('/api/system-config/reset', { method: 'POST', body: {} });
        res = await refreshUnifiedState({ preserveDirtyDrafts: false });
        await syncGlobalCachesAfterMutation(res || {});
        return res;
      }

      setActiveVersion(Number(res.activeVersion || activeVersion + 1));
      setStudioEtag(res.etag || '');
      draftBaseRef.current = { etag: res.etag || '', version: Number(res.activeVersion || activeVersion + 1) };
      setSystemVersion(Number(res.systemVersion || systemVersion));
      setSnapshots(Array.isArray(res.snapshots) ? res.snapshots : []);
      setAuditLogs(Array.isArray(res.auditLogs) ? res.auditLogs : []);

      if (res.systemConfig) {
        const clonedSys = cloneDeepJson(res.systemConfig);
        setPublishedSystemConfig(clonedSys);
        setSystemDraft(cloneDeepJson(clonedSys));
      }
      if (res.roleLayouts) {
        setServerMap(res.roleLayouts);
      }
      setDraftsByRole({});
      setHistoryByRole({});
      setSyncStateByRole({});
      setSelectedItem(null);
      await fetchVersionsForRole(selectedRoleKey);
      await syncGlobalCachesAfterMutation(res);
      return res;
    } finally {
      setResettingUnified(false);
    }
  }, [clearAllDebounceTimers, activeVersion, systemVersion, selectedRoleKey, fetchVersionsForRole, refreshUnifiedState, syncGlobalCachesAfterMutation]);

  // Discard ALL unsaved drafts (global + per-role) back to currently published state
  const discardAllDrafts = useCallback(async () => {
    clearAllDebounceTimers();
    const publishedSys = cloneDeepJson(publishedSystemRef.current);
    setSystemDraft(publishedSys);
    applyThemeAndBrandingToDom(publishedSys);

    for (const rk of ROLE_LAYOUT_KEYS) {
      const entry = getServerEntry(rk);
      const activeDraft = getActiveDraft(rk);
      if (JSON.stringify(activeDraft) !== JSON.stringify(entry.published) || entry.hasUnpublishedChanges) {
        await flushDraftAutoSave(rk, entry.published, {
          forceOverwrite: true,
          changeSummary: 'Discarded unsaved draft back to published state'
        });
      }
    }
    setDraftsByRole({});
    setHistoryByRole({});
    setStudioConflict(null);
    await refreshUnifiedState({ preserveDirtyDrafts: false });
  }, [clearAllDebounceTimers, getServerEntry, getActiveDraft, flushDraftAutoSave, refreshUnifiedState]);

  // Single-role publish/discard/rollback/reset (used inside Role Canvas Property Inspector)
  const publishRole = useCallback(
    async (roleKey = selectedRoleKey, changeSummary = '', hiddenRequiredIds = []) => {
      setPublishing(true);
      try {
        const timer = debounceTimersRef.current.get(roleKey);
        if (timer) {
          clearTimeout(timer);
          debounceTimersRef.current.delete(roleKey);
        }
        const docToPublish = getActiveDraft(roleKey);
        let res = null;
        try {
          res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/publish`, {
            method: 'POST',
            body: {
              draft: docToPublish,
              changeSummary,
              acknowledged_required_warnings: hiddenRequiredIds,
              forceOverwrite: true
            }
          });
        } catch (pubErr) {
          const isNotFound = Number(pubErr?.status) === 404 || /route not found/i.test(String(pubErr?.message || ''));
          if (!isNotFound) throw pubErr;
          setLegacyFallbackMode(true);
          res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}`, {
            method: 'PUT',
            body: { ...docToPublish, acknowledged_required_warnings: hiddenRequiredIds }
          });
        }
        if (res?.layouts) {
          setServerMap(res.layouts);
        }
        setDraftsByRole((prev) => {
          const copy = { ...prev };
          delete copy[roleKey];
          return copy;
        });
        setRoleSyncState(roleKey, {
          status: 'synced',
          error: '',
          conflict: null,
          lastSavedAt: new Date().toISOString()
        });
        await fetchVersionsForRole(roleKey);
        await syncGlobalCachesAfterMutation({ roleLayouts: res?.layouts || null });
        return res;
      } finally {
        setPublishing(false);
      }
    },
    [selectedRoleKey, getActiveDraft, setRoleSyncState, fetchVersionsForRole, syncGlobalCachesAfterMutation]
  );

  const discardDraftToPublished = useCallback(
    async (roleKey = selectedRoleKey) => {
      const entry = getServerEntry(roleKey);
      commitDraftChange(roleKey, 'Discard draft to published', entry.published, {
        recordHistory: true,
        autoSave: false
      });
      await flushDraftAutoSave(roleKey, entry.published, {
        forceOverwrite: true,
        changeSummary: 'Discarded draft to published snapshot'
      });
    },
    [selectedRoleKey, getServerEntry, commitDraftChange, flushDraftAutoSave]
  );

  const rollbackRole = useCallback(
    async (roleKey = selectedRoleKey, targetVersion, publishImmediately = true) => {
      setRollingBack(true);
      try {
        const res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/rollback`, {
          method: 'POST',
          body: { targetVersion, publishImmediately }
        });
        if (res?.layouts) {
          setServerMap(res.layouts);
        }
        setDraftsByRole((prev) => {
          const copy = { ...prev };
          delete copy[roleKey];
          return copy;
        });
        setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
        await fetchVersionsForRole(roleKey);
        if (publishImmediately) {
          await syncGlobalCachesAfterMutation({ roleLayouts: res?.layouts || null });
        }
        return res;
      } finally {
        setRollingBack(false);
      }
    },
    [selectedRoleKey, setRoleSyncState, fetchVersionsForRole, syncGlobalCachesAfterMutation]
  );

  const resetRoleToDefault = useCallback(
    async (roleKey = selectedRoleKey) => {
      setResetting(true);
      try {
        const timer = debounceTimersRef.current.get(roleKey);
        if (timer) {
          clearTimeout(timer);
          debounceTimersRef.current.delete(roleKey);
        }
        let res = null;
        try {
          res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/reset`, {
            method: 'POST',
            body: {}
          });
        } catch (rstErr) {
          const isNotFound = Number(rstErr?.status) === 404 || /route not found/i.test(String(rstErr?.message || ''));
          if (!isNotFound) throw rstErr;
          setLegacyFallbackMode(true);
          res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}`, {
            method: 'DELETE'
          });
        }
        if (res?.layouts) {
          setServerMap(res.layouts);
        }
        setDraftsByRole((prev) => {
          const copy = { ...prev };
          delete copy[roleKey];
          return copy;
        });
        setHistoryByRole((prev) => ({ ...prev, [roleKey]: { past: [], future: [] } }));
        setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
        await fetchVersionsForRole(roleKey);
        await syncGlobalCachesAfterMutation({ roleLayouts: res?.layouts || null });
        return res;
      } finally {
        setResetting(false);
      }
    },
    [selectedRoleKey, setRoleSyncState, fetchVersionsForRole, syncGlobalCachesAfterMutation]
  );

  const currentServerEntry = useMemo(
    () => getServerEntry(selectedRoleKey),
    [getServerEntry, selectedRoleKey]
  );
  const currentDraft = useMemo(
    () => getActiveDraft(selectedRoleKey),
    [getActiveDraft, selectedRoleKey]
  );
  const currentHistory = historyByRole[selectedRoleKey] || { past: [], future: [] };
  const currentSyncState = syncStateByRole[selectedRoleKey] || { status: 'synced', error: '', conflict: null };
  const currentVersions = versionsByRole[selectedRoleKey] || [];
  const hasUnpublishedChanges = useMemo(
    () => JSON.stringify(currentDraft) !== JSON.stringify(currentServerEntry.published),
    [currentDraft, currentServerEntry.published]
  );

  return {
    // Unified Enterprise Studio State
    loading,
    studioError,
    legacyFallbackMode,
    activeVersion,
    studioEtag,
    systemVersion,
    snapshots,
    auditLogs,
    studioConflict,
    setStudioConflict,
    publishedSystemConfig,
    systemDraft,
    updateSystemDraft,
    isSystemDirty,
    dirtyRoleKeys,
    hasAnyUnsavedChanges,
    dirtySummary,
    publishingUnified,
    rollingBackUnified,
    resettingUnified,
    publishUnified,
    rollbackUnified,
    resetUnified,
    discardAllDrafts,
    refreshUnifiedState,

    // Per-Role Visual Layout Studio Interface (compatible with RoleDashboardLayoutEditorView)
    selectedRoleKey,
    setSelectedRoleKey,
    serverMap,
    selectedItem,
    setSelectedItem,
    currentServerEntry,
    currentDraft,
    currentSyncState,
    currentVersions,
    hasUnpublishedChanges,
    canUndo: currentHistory.past.length > 0,
    canRedo: currentHistory.future.length > 0,
    undoLabel: currentHistory.past[currentHistory.past.length - 1]?.label || '',
    redoLabel: currentHistory.future[0]?.label || '',
    publishing,
    rollingBack,
    resetting,
    getServerEntry,
    getActiveDraft,
    commitDraftChange,
    flushDraftAutoSave,
    undo,
    redo,
    publishRole,
    discardDraftToPublished,
    rollbackRole,
    resetRoleToDefault,
    resolveConflictReload,
    resolveConflictForceOverwrite,
    refreshFromServer: refreshUnifiedState,
    fetchVersionsForRole
  };
}
