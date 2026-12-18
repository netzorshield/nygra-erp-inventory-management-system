import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Sliders,
  AlertTriangle,
  Zap
} from 'lucide-react';

/**
 * MainGodownQuickActionMenu
 * Dedicated Quick Action Menu for the Main Godown FG dashboard featuring strictly five actions:
 * 1. Production Inward (+In)
 * 2. Quick Dispatch Finished Goods (−Out)
 * 3. Inbound Return (+In)
 * 4. Channel & Van Options
 * 5. Log FG Damage
 */
export function MainGodownQuickActionMenu({
  onProductionInward,
  onQuickDispatchOut,
  onInboundReturnIn,
  onChannelVanOptions,
  onLogFgDamage
}) {
  const actions = [
    {
      id: 'production-inward',
      label: 'Production Inward (+In)',
      sublabel: 'Factory floor receipt',
      icon: ArrowDownLeft,
      onClick: onProductionInward,
      title: 'Post finished goods received from Factory production floor / batch (+In)',
      buttonClass:
        'bg-[#0F3460] hover:bg-[#0B2545] text-white border-[#0F3460] shadow-2xs',
      iconWrapClass: 'bg-white/15 text-white',
      sublabelClass: 'text-blue-100/90'
    },
    {
      id: 'quick-dispatch-out',
      label: 'Quick Dispatch Finished Goods (−Out)',
      sublabel: 'Branches, vans & retail',
      icon: ArrowUpRight,
      onClick: onQuickDispatchOut,
      title: 'Quickly dispatch finished goods outward to Branches, Sales Vans & Hypermarkets (−Out)',
      buttonClass:
        'bg-slate-800 hover:bg-slate-900 text-white border-slate-800 shadow-2xs',
      iconWrapClass: 'bg-white/15 text-white',
      sublabelClass: 'text-slate-300'
    },
    {
      id: 'inbound-return-in',
      label: 'Inbound Return (+In)',
      sublabel: 'Branch & van returns',
      icon: RotateCcw,
      onClick: onInboundReturnIn,
      title: 'Post returned finished goods from Branch Godowns, Sales Vans or Stores (+In)',
      buttonClass:
        'bg-white hover:bg-sky-50/70 text-slate-800 hover:text-sky-900 border-slate-200/90 hover:border-sky-300 shadow-2xs',
      iconWrapClass: 'bg-sky-50 text-sky-700 border border-sky-200/80',
      sublabelClass: 'text-slate-500'
    },
    {
      id: 'channel-van-options',
      label: 'Channel & Van Options',
      sublabel: 'Depots & fleet setup',
      icon: Sliders,
      onClick: onChannelVanOptions,
      title: 'Manage destination channels, branch depots, and sales van fleet options',
      buttonClass:
        'bg-white hover:bg-slate-50 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-2xs',
      iconWrapClass: 'bg-slate-100 text-slate-700 border border-slate-200/80',
      sublabelClass: 'text-slate-500'
    },
    {
      id: 'log-fg-damage',
      label: 'Log FG Damage',
      sublabel: 'Breakage & write-off',
      icon: AlertTriangle,
      onClick: onLogFgDamage,
      title: 'Record finished goods breakage, leakage, or transit damage deduction',
      buttonClass:
        'bg-white hover:bg-rose-50/80 text-slate-800 hover:text-rose-800 border-slate-200/90 hover:border-rose-300 shadow-2xs',
      iconWrapClass: 'bg-rose-50 text-rose-600 border border-rose-200/80',
      sublabelClass: 'text-slate-500'
    }
  ];

  return (
    <div className="pt-4 border-t border-slate-100 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          <Zap className="w-3.5 h-3.5 text-[#0F3460]" />
          <span>Quick Action Menu</span>
        </div>
        <span className="text-[10px] font-semibold text-slate-400">
          5 Direct Warehouse Actions
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              onClick={action.onClick}
              title={action.title}
              className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${action.buttonClass}`}
            >
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${action.iconWrapClass}`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold leading-tight truncate">
                  {action.label}
                </span>
                <span className={`block text-[10px] font-medium leading-tight mt-0.5 truncate ${action.sublabelClass}`}>
                  {action.sublabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default MainGodownQuickActionMenu;
