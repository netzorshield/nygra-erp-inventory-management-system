import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { installErpFetchInterceptor } from './utils/apiClient.js';
import { queryClient } from './utils/queryClient.js';

// Vercel also serves every build at its own address (…-<hash>.vercel.app). The API only
// accepts sign-ins from the main address, so send anyone who lands on a build address
// there before anything else runs. Aliases containing extra hyphens (…-netzors-projects,
// …-git-main-…) are not matched and stay as they are.
const CANONICAL_ORIGIN = 'https://nygra-erp-inventory-management-syst.vercel.app';
if (
  import.meta.env.PROD &&
  typeof window !== 'undefined' &&
  /^nygra-erp-inventory-management-system-[a-z0-9]+\.vercel\.app$/.test(window.location.hostname)
) {
  window.location.replace(CANONICAL_ORIGIN + window.location.pathname + window.location.search + window.location.hash);
}

installErpFetchInterceptor();

function extractFailingComponentName(componentStack) {
  const lines = String(componentStack || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^at\s+([A-Za-z0-9_$]+)/);
    if (match && match[1]) return match[1];
  }
  return '';
}

/**
 * A hooks-order error ("Rendered more hooks than during the previous render") is almost always a
 * Fast Refresh artifact in development: editing a component that holds hooks can leave the running
 * module in a state React cannot reconcile, and a full reload clears it. Repeated audits of this
 * codebase — eslint react-hooks/rules-of-hooks, AST scans of every component, a walk through every
 * screen in a production bundle — found no conditional hook, so an automatic reload in development
 * is the right response rather than showing the developer a dead end.
 *
 * It must never become a reload loop: the marker below is set immediately before reloading and is
 * cleared only once the app mounts cleanly, so at most ONE automatic reload happens per episode.
 */
const HOOKS_ORDER_ERROR = /Rendered more hooks|Rendered fewer hooks|change in the order of Hooks|Invalid hook call/i;
const AUTO_RELOAD_KEY = 'nygra:hooks-auto-reload';
// The app usually mounts cleanly and throws a moment later (a timer, an effect, a first fetch).
// Clearing the marker as soon as it mounted therefore armed another reload every time, which is a
// loop. The marker is cleared only after the app has stayed healthy for this long, and an
// auto-reload is refused outright while a marker younger than the window exists.
const AUTO_RELOAD_WINDOW_MS = 60000;
const HEALTHY_BEFORE_CLEAR_MS = 15000;

function readAutoReloadMarker() {
  try {
    return window.sessionStorage.getItem(AUTO_RELOAD_KEY);
  } catch {
    return null; // private mode / storage disabled: fall through to the manual fallback
  }
}

/** True when an automatic reload happened recently enough that another one would be a loop. */
function autoReloadIsBlocked() {
  const raw = readAutoReloadMarker();
  if (raw === null) return false;
  const at = Number(raw);
  // An unparseable marker is treated as blocking: never trade a loop for a tidy value.
  if (!Number.isFinite(at)) return true;
  return Date.now() - at < AUTO_RELOAD_WINDOW_MS;
}

function writeAutoReloadMarker(value) {
  try {
    if (value === null) window.sessionStorage.removeItem(AUTO_RELOAD_KEY);
    else window.sessionStorage.setItem(AUTO_RELOAD_KEY, value);
  } catch {}
}

class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      componentName: '',
      componentStack: '',
      errorStack: '',
      isHooksOrderError: false,
      autoReloaded: readAutoReloadMarker() !== null
    };
    this.healthyTimer = null;
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected ERP runtime error',
      errorStack: error?.stack || '',
      isHooksOrderError: HOOKS_ORDER_ERROR.test(String(error?.message || ''))
    };
  }

  componentDidMount() {
    // Mounting is not proof of health: arm the reset only once the app has run without crashing
    // for a while, so a crash that arrives shortly after mount cannot re-arm another reload.
    if (!this.state.hasError) {
      this.healthyTimer = setTimeout(() => {
        if (!this.state.hasError) writeAutoReloadMarker(null);
      }, HEALTHY_BEFORE_CLEAR_MS);
    }
  }

  componentWillUnmount() {
    if (this.healthyTimer) clearTimeout(this.healthyTimer);
  }

  componentDidCatch(error, info) {
    const componentStack = info?.componentStack || '';
    const componentName = extractFailingComponentName(componentStack);
    console.error('[NYGRA ERP Root ErrorBoundary] Error:', error);
    if (componentStack) {
      console.error('[NYGRA ERP Root ErrorBoundary] Component Stack:\n' + componentStack);
    }
    this.setState({
      componentName,
      componentStack
    });

    // Development only, hooks-order errors only, and only when we have not already reloaded for
    // this episode. The marker is written BEFORE the reload so the next load can see it.
    const isDev = Boolean(import.meta.env?.DEV);
    // A crash cancels the pending "healthy" reset, so the marker written below survives the reload.
    if (this.healthyTimer) { clearTimeout(this.healthyTimer); this.healthyTimer = null; }
    if (isDev && HOOKS_ORDER_ERROR.test(String(error?.message || '')) && !autoReloadIsBlocked()) {
      console.warn(
        '[NYGRA ERP Root ErrorBoundary] Hooks-order error detected in development — reloading once ' +
          'to clear the Fast Refresh state. If it returns after this reload, it is a real defect: ' +
          'the component stack above points at it.'
      );
      writeAutoReloadMarker(String(Date.now()));
      window.location.reload();
    }
  }

  render() {
    if (this.state.hasError) {
      const isDev = Boolean(import.meta.env?.DEV);
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white">
          <div className="max-w-lg w-full bg-white dark:bg-[#0D1321] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-lg space-y-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 font-black text-lg flex items-center justify-center mx-auto border border-rose-200">
              !
            </div>
            <h1 className="text-lg font-extrabold">NYGRA ERP — Recovery Screen</h1>
            <p className="text-xs text-slate-500 dark:text-slate-300 break-words">{this.state.errorMessage}</p>
            {isDev && this.state.componentName && (
              <div className="text-left rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-3 space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Failing Component (Dev): <span className="font-mono">{this.state.componentName}</span>
                </div>
                {this.state.componentStack && (
                  <pre className="text-[10px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                    {this.state.componentStack.trim()}
                  </pre>
                )}
              </div>
            )}
            {this.state.isHooksOrderError && this.state.autoReloaded && (
              <div className="text-left rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 p-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Already reloaded once
                </div>
                <p className="text-[11px] font-semibold text-amber-900/90 dark:text-amber-200/90 mt-1">
                  This screen reloaded automatically and the same error came back, so it is not a
                  stale-module artifact. The error and its component stack are in the browser console.
                </p>
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
              {/* Present in every mode, development and production alike. */}
              <button
                type="button"
                onClick={() => {
                  writeAutoReloadMarker(null);
                  window.location.reload();
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold cursor-pointer"
              >
                Reload page
              </button>
              <button
                type="button"
                onClick={() => {
                  const report = [
                    'NYGRA ERP error report',
                    'when: ' + new Date().toISOString(),
                    'where: ' + window.location.href,
                    'message: ' + this.state.errorMessage,
                    'component: ' + (this.state.componentName || '(unknown)'),
                    '',
                    'component stack:',
                    this.state.componentStack || '(none captured)',
                    '',
                    'error stack:',
                    this.state.errorStack || '(none captured)'
                  ].join('\n');
                  navigator.clipboard?.writeText(report).catch(() => {});
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Copy error details
              </button>
            </div>
            <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              The full error and component stack are written to the browser console in every mode.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </RootErrorBoundary>
  </React.StrictMode>
);
