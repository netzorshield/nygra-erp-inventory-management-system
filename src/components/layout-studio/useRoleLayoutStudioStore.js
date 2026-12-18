import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { apiFetch, subscribeErpEvents } from '../../utils/apiClient.js';
import {
  ROLE_LAYOUT_KEYS,
  normalizeRoleLayout,
  generateJsonPatch,
  isRoleLayoutCustomized
} from '../../utils/roleDashboardLayouts.js';

const MAX_HISTORY_STEPS = 60;
const AUTOSAVE_DEBOUNCE_MS = 650;

/**
 * Bi-Directional State & Command-Pattern History Store for the Wix Studio Layout Editor.
 * - Canvas -> Backend: optimistic updates + debounced RFC 6902 JSON Patch auto-save to Draft
 *   with If-Match ETag & expectedVersion Optimistic Concurrency Control (409 conflict handling).
 * - Backend/JSON -> Canvas: live SSE re-hydration & external JSON editing without dropping active selection.
 * - Lifecycle: Draft -> Publish -> Version History & 1-Click Rollback -> Reset to Default.
 */
export function useRoleLayoutStudioStore({
  enabled = true,
  initialRoleKey = 'packing_materials',
  initialLayoutsMap = {},
  onPublishedOrReset = null
}) {
  const [selectedRoleKey, setSelectedRoleKey] = useState(initialRoleKey);
  const [serverMap, setServerMap] = useState(() => initialLayoutsMap || {});
  const [draftsByRole, setDraftsByRole] = useState({});
  const [historyByRole, setHistoryByRole] = useState({});
  const [versionsByRole, setVersionsByRole] = useState({});
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'card' | 'module', id: string } | null
  const [syncStateByRole, setSyncStateByRole] = useState({}); // { [roleKey]: { status, error, conflict, lastPatchOps, lastSavedAt } }
  const [publishing, setPublishing] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [resetting, setResetting] = useState(false);

  const serverMapRef = useRef(serverMap);
  const draftsRef = useRef(draftsByRole);
  const debounceTimersRef = useRef(new Map());
  const inFlightPatchRef = useRef(new Set());
  const pendingQueuedDocRef = useRef(new Map());

  serverMapRef.current = serverMap;
  draftsRef.current = draftsByRole;

  const setRoleSyncState = useCallback((roleKey, patch) => {
    setSyncStateByRole((prev) => ({
      ...prev,
      [roleKey]: { ...(prev[roleKey] || { status: 'synced' }), ...patch }
    }));
  }, []);

  // Hydrate from parent bootstrap prop when available
  useEffect(() => {
    if (initialLayoutsMap && Object.keys(initialLayoutsMap).length > 0) {
      setServerMap((prev) => ({ ...prev, ...initialLayoutsMap }));
    }
  }, [initialLayoutsMap]);

  // Fetch all roles (including drafts & ETags) on mount and on external SSE mutations
  const refreshFromServer = useCallback(
    async ({ preserveDirtyDrafts = true } = {}) => {
      if (!enabled) return null;
      try {
        const res = await apiFetch('/api/role-dashboard-layouts');
        if (res?.layouts) {
          setServerMap(res.layouts);
          // Re-hydrate local drafts cleanly for any role NOT currently holding unsaved local debounce changes,
          // preserving active selection state (`selectedItem`) untouched!
          setDraftsByRole((prev) => {
            if (!preserveDirtyDrafts) return {};
            const next = { ...prev };
            for (const rk of ROLE_LAYOUT_KEYS) {
              const hasTimer = debounceTimersRef.current.has(rk) || inFlightPatchRef.current.has(rk);
              if (!hasTimer && rk in next) {
                delete next[rk];
              }
            }
            return next;
          });
          return res.layouts;
        }
      } catch {
        // Ignore silent background sync errors
      }
      return null;
    },
    [enabled]
  );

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
        // Ignore
      }
      return [];
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled) return;
    refreshFromServer({ preserveDirtyDrafts: true });
  }, [enabled, refreshFromServer]);

  useEffect(() => {
    if (!enabled || !selectedRoleKey) return;
    fetchVersionsForRole(selectedRoleKey);
  }, [enabled, selectedRoleKey, fetchVersionsForRole]);

  // Bi-directional Backend -> Canvas live SSE re-hydration (preserves active selection!)
  useEffect(() => {
    if (!enabled) return undefined;
    const unsubscribe = subscribeErpEvents((evt) => {
      if (evt?.domain === 'role-dashboard-layouts') {
        refreshFromServer({ preserveDirtyDrafts: true });
        if (selectedRoleKey) {
          fetchVersionsForRole(selectedRoleKey);
        }
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [enabled, refreshFromServer, fetchVersionsForRole, selectedRoleKey]);

  // Clear pending debounce timers on unmount
  useEffect(() => {
    const timers = debounceTimersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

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

  // Flush a draft patch immediately via RFC 6902 JSON Patch + ETag OCC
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

      // Serialize concurrent mutations for the same role so rapid drags never race out-of-order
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

  // Command Pattern mutation: optimistic local update + undo history push + debounced RFC 6902 auto-save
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
          const nextPast = [...curr.past, cmd].slice(-MAX_HISTORY_STEPS);
          return { ...prev, [roleKey]: { past: nextPast, future: [] } };
        });
      }

      if (autoSave) {
        setRoleSyncState(roleKey, { status: 'pending', error: '' });
        const prevTimer = debounceTimersRef.current.get(roleKey);
        if (prevTimer) clearTimeout(prevTimer);
        const t = setTimeout(() => {
          debounceTimersRef.current.delete(roleKey);
          flushDraftAutoSave(roleKey, nextDoc, { changeSummary: label });
        }, AUTOSAVE_DEBOUNCE_MS);
        debounceTimersRef.current.set(roleKey, t);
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
      const t = debounceTimersRef.current.get(roleKey);
      if (t) {
        clearTimeout(t);
        debounceTimersRef.current.delete(roleKey);
      }
      setDraftsByRole((prev) => {
        const copy = { ...prev };
        delete copy[roleKey];
        return copy;
      });
      setRoleSyncState(roleKey, { status: 'synced', error: '', conflict: null });
      await refreshFromServer({ preserveDirtyDrafts: false });
    },
    [selectedRoleKey, refreshFromServer, setRoleSyncState]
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

  // Publish Draft -> Live Published (atomic snapshot + live SSE sync to role users)
  const publishRole = useCallback(
    async (roleKey = selectedRoleKey, changeSummary = '', hiddenRequiredIds = []) => {
      setPublishing(true);
      try {
        const t = debounceTimersRef.current.get(roleKey);
        if (t) {
          clearTimeout(t);
          debounceTimersRef.current.delete(roleKey);
        }
        const docToPublish = getActiveDraft(roleKey);
        const res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/publish`, {
          method: 'POST',
          body: {
            draft: docToPublish,
            changeSummary,
            acknowledged_required_warnings: hiddenRequiredIds,
            forceOverwrite: true
          }
        });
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
        if (typeof onPublishedOrReset === 'function') {
          await onPublishedOrReset(res?.layouts || null);
        }
        return res;
      } finally {
        setPublishing(false);
      }
    },
    [selectedRoleKey, getActiveDraft, setRoleSyncState, fetchVersionsForRole, onPublishedOrReset]
  );

  // Discard Draft back to currently Published layout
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

  // Rollback to any historical snapshot (into draft OR immediately published)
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
        if (publishImmediately && typeof onPublishedOrReset === 'function') {
          await onPublishedOrReset(res?.layouts || null);
        }
        return res;
      } finally {
        setRollingBack(false);
      }
    },
    [selectedRoleKey, setRoleSyncState, fetchVersionsForRole, onPublishedOrReset]
  );

  // Reset role completely to built-in defaults
  const resetRoleToDefault = useCallback(
    async (roleKey = selectedRoleKey) => {
      setResetting(true);
      try {
        const t = debounceTimersRef.current.get(roleKey);
        if (t) {
          clearTimeout(t);
          debounceTimersRef.current.delete(roleKey);
        }
        const res = await apiFetch(`/api/role-dashboard-layouts/${encodeURIComponent(roleKey)}/reset`, {
          method: 'POST',
          body: {}
        });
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
        if (typeof onPublishedOrReset === 'function') {
          await onPublishedOrReset(res?.layouts || null);
        }
        return res;
      } finally {
        setResetting(false);
      }
    },
    [selectedRoleKey, setRoleSyncState, fetchVersionsForRole, onPublishedOrReset]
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
    refreshFromServer,
    fetchVersionsForRole
  };
}
