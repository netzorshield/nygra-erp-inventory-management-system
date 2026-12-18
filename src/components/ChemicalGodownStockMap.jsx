import React, { useMemo, useId } from 'react';
import { MapPin, Layers } from 'lucide-react';

export function normalizeStatusKey(status) {
  const s = String(status || '').trim().toLowerCase();
  if (s.includes('crit') || s.includes('out')) return 'Critical';
  if (s.includes('low')) return 'Low Stock';
  return 'Healthy';
}

/**
 * Interactive Chemical Warehouse Floor Map Summary
 * Styled with translucent glowing Map Circles (cluster bubble map) and clean Horizontal Status Bars.
 * - Tapping the warehouse map canvas displays the complete inventory catalog.
 * - Tapping any status circle or status bar filters the Live Inventory Matrix to matching SKUs.
 */
export function ChemicalGodownStockMap({
  items = [],
  selectedStatus = 'All',
  onSelectStatus,
  onShowCompleteCatalog
}) {
  const floorGridId = useId();
  const stats = useMemo(() => {
    let healthy = 0;
    let low = 0;
    let critical = 0;
    let healthyKg = 0;
    let lowKg = 0;
    let criticalKg = 0;

    items.forEach((it) => {
      const st = normalizeStatusKey(it.status);
      const qty = Math.max(0, Number(it.stock || 0));
      if (st === 'Critical') {
        critical += 1;
        criticalKg += qty;
      } else if (st === 'Low Stock') {
        low += 1;
        lowKg += qty;
      } else {
        healthy += 1;
        healthyKg += qty;
      }
    });

    const total = items.length;
    return {
      total,
      healthy,
      low,
      critical,
      healthyKg,
      lowKg,
      criticalKg,
      healthyPct: total ? Math.round((healthy / total) * 100) : 0,
      lowPct: total ? Math.round((low / total) * 100) : 0,
      criticalPct: total ? Math.round((critical / total) * 100) : 0
    };
  }, [items]);

  const handleMapCanvasTap = () => {
    if (onShowCompleteCatalog) {
      onShowCompleteCatalog();
    } else if (onSelectStatus) {
      onSelectStatus('All');
    }
  };

  const handleStatusTap = (e, statusKey) => {
    if (e) e.stopPropagation();
    if (!onSelectStatus) return;
    onSelectStatus(selectedStatus === statusKey ? 'All' : statusKey);
  };

  // Proportional circle radii for the interactive warehouse floor bubble map
  const mapCircles = useMemo(() => {
    const scaleRadius = (count, minR, maxR) => {
      if (!stats.total) return minR;
      const ratio = count / stats.total;
      return Math.round(minR + Math.sqrt(ratio) * (maxR - minR));
    };

    return [
      {
        key: 'Healthy',
        label: 'Healthy',
        count: stats.healthy,
        pct: stats.healthyPct,
        cx: 126,
        cy: 112,
        r: scaleRadius(stats.healthy, 34, 54),
        fill: '#10B981',
        halo: '#34D399',
        stroke: '#059669',
        textFill: '#FFFFFF',
        satellites: [
          { cx: 56, cy: 62, r: 10 },
          { cx: 68, cy: 162, r: 7 },
          { cx: 184, cy: 56, r: 9 },
          { cx: 174, cy: 170, r: 6 }
        ]
      },
      {
        key: 'Low Stock',
        label: 'Low Stock',
        count: stats.low,
        pct: stats.lowPct,
        cx: 266,
        cy: 78,
        r: scaleRadius(stats.low, 27, 42),
        fill: '#F59E0B',
        halo: '#FBBF24',
        stroke: '#D97706',
        textFill: '#FFFFFF',
        satellites: [
          { cx: 224, cy: 40, r: 6 },
          { cx: 318, cy: 44, r: 8 }
        ]
      },
      {
        key: 'Critical',
        label: 'Critical',
        count: stats.critical,
        pct: stats.criticalPct,
        cx: 374,
        cy: 126,
        r: scaleRadius(stats.critical, 34, 52),
        fill: '#F43F5E',
        halo: '#FB7185',
        stroke: '#E11D48',
        textFill: '#FFFFFF',
        satellites: [
          { cx: 304, cy: 166, r: 8 },
          { cx: 442, cy: 70, r: 10 },
          { cx: 452, cy: 158, r: 7 }
        ]
      }
    ];
  }, [stats]);

  const statusBars = [
    {
      key: 'Healthy',
      label: 'Healthy',
      count: stats.healthy,
      pct: stats.healthyPct,
      badgeBg: 'bg-emerald-500 text-white',
      barBg: 'bg-emerald-500',
      trackBg: 'bg-emerald-50',
      activeRow: 'bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-emerald-50/50 hover:border-emerald-200',
      textColor: 'text-emerald-800'
    },
    {
      key: 'Low Stock',
      label: 'Low Stock',
      count: stats.low,
      pct: stats.lowPct,
      badgeBg: 'bg-amber-400 text-slate-950',
      barBg: 'bg-amber-400',
      trackBg: 'bg-amber-50',
      activeRow: 'bg-amber-50/90 border-amber-400 ring-1 ring-amber-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-amber-50/50 hover:border-amber-200',
      textColor: 'text-amber-900'
    },
    {
      key: 'Critical',
      label: 'Critical',
      count: stats.critical,
      pct: stats.criticalPct,
      badgeBg: 'bg-rose-500 text-white',
      barBg: 'bg-rose-500',
      trackBg: 'bg-rose-50',
      activeRow: 'bg-rose-50/90 border-rose-400 ring-1 ring-rose-300',
      idleRow: 'bg-slate-50/70 border-slate-200/80 hover:bg-rose-50/50 hover:border-rose-200',
      textColor: 'text-rose-800'
    }
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col h-full">
      {/* Structured Analytics Card Header */}
      <div className="px-4 py-3.5 sm:px-5 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-800 truncate">
              Interactive Chemical Warehouse Floor Map
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              Tap map for complete catalog · Tap a circle or status bar to filter
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMapCanvasTap}
          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 transition cursor-pointer ${selectedStatus === 'All'
            ? 'bg-[#0F3460] text-white border-[#0F3460]'
            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-[#0F3460] hover:text-white'
            }`}
        >
          {selectedStatus === 'All' ? `Catalog (${stats.total})` : 'Show All SKUs'}
        </button>
      </div>

      {/* Body: Interactive Floor Map Circles + Horizontal Status Bars */}
      <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
        {/* Tappable Warehouse Floor Map Canvas with Translucent Glowing Circles */}
        <div
          onClick={handleMapCanvasTap}
          className={`relative rounded-2xl border-2 overflow-hidden transition-all cursor-pointer select-none ${selectedStatus === 'All'
            ? 'border-[#0F3460]/80 ring-2 ring-[#0F3460]/10 bg-gradient-to-br from-slate-50 via-white to-blue-50/40'
            : 'border-slate-200 hover:border-[#0F3460]/60 bg-gradient-to-br from-slate-50/80 via-white to-slate-50'
            }`}
        >
          {/* Top-left & Top-right Floating Map Badges */}
          <div className="px-3.5 pt-3 flex items-center justify-between gap-2 relative z-10">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-200 bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 px-2.5 py-0.5 rounded-full">
              <Layers className="w-3 h-3 text-[#0F3460] dark:text-blue-300" />
              <span>U-GODOWN-CHEM Floor</span>
            </span>
            <span className="text-[10px] font-bold text-[#0F3460] dark:text-blue-200 bg-blue-50/90 dark:bg-blue-500/20 border border-blue-200/70 dark:border-blue-400/40 px-2.5 py-0.5 rounded-full">
              Tap Floor → All {stats.total} SKUs
            </span>
          </div>

          {/* Responsive SVG Warehouse Bubble Map Circles */}
          <div className="w-full px-2 pb-2">
            <svg
              viewBox="0 0 500 210"
              className="w-full h-[185px] sm:h-[210px] block"
              role="img"
              aria-label="Color-coded chemical warehouse status circles"
            >
              <defs>
                <pattern id={floorGridId} width="25" height="25" patternUnits="userSpaceOnUse">
                  <path
                    d="M 25 0 L 0 0 0 25"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="0.75"
                    strokeDasharray="2 2"
                  />
                </pattern>
              </defs>

              {/* Subtle Architectural Floor Grid */}
              <rect x="8" y="6" width="484" height="196" rx="14" fill={`url(#${floorGridId})`} stroke="#E2E8F0" strokeWidth="1" />

              {/* Subtle Connecting Radar Lines between Status Nodes */}
              <line x1="126" y1="112" x2="266" y2="78" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
              <line x1="266" y1="78" x2="374" y2="126" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
              <line x1="126" y1="112" x2="374" y2="126" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 5" />

              {/* Interactive Cluster Circles & Satellite Bubbles */}
              {mapCircles.map((node) => {
                const isSelected = selectedStatus === node.key;
                const isDimmed = selectedStatus !== 'All' && !isSelected;

                return (
                  <g
                    key={node.key}
                    role="button"
                    tabIndex={0}
                    aria-label={`Filter by ${node.label} (${node.count} SKUs)`}
                    onClick={(e) => handleStatusTap(e, node.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleStatusTap(e, node.key);
                      }
                    }}
                    style={{
                      cursor: 'pointer',
                      opacity: isDimmed ? 0.28 : 1,
                      transition: 'opacity 200ms ease, transform 200ms ease'
                    }}
                  >
                    {/* Satellite Ambient Bubbles */}
                    {node.satellites.map((sat, idx) => (
                      <g key={idx}>
                        <circle cx={sat.cx} cy={sat.cy} r={sat.r + 3} fill={node.halo} fillOpacity="0.16" />
                        <circle cx={sat.cx} cy={sat.cy} r={sat.r} fill={node.fill} fillOpacity="0.75" />
                      </g>
                    ))}

                    {/* Concentric Outer Halo Ring */}
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.r + (isSelected ? 13 : 9)}
                      fill={node.halo}
                      fillOpacity={isSelected ? '0.28' : '0.16'}
                    />
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.r + (isSelected ? 6 : 4)}
                      fill="none"
                      stroke={node.fill}
                      strokeWidth={isSelected ? '2.5' : '1.25'}
                      strokeOpacity={isSelected ? '0.9' : '0.45'}
                      strokeDasharray={isSelected ? 'none' : '4 3'}
                    />

                    {/* Primary Interactive Map Circle */}
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.r}
                      fill={node.fill}
                      fillOpacity="0.93"
                      stroke={isSelected ? '#0F172A' : node.stroke}
                      strokeWidth={isSelected ? '3' : '1.5'}
                    />

                    {/* Centered Count & Status Label */}
                    <text
                      x={node.cx}
                      y={node.cy - 2}
                      textAnchor="middle"
                      fill={node.textFill}
                      fontSize="20"
                      fontWeight="900"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {node.count}
                    </text>
                    <text
                      x={node.cx}
                      y={node.cy + 14}
                      textAnchor="middle"
                      fill={node.textFill}
                      fontSize="9.5"
                      fontWeight="800"
                      letterSpacing="0.04em"
                    >
                      {node.label.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Structured Horizontal Status Bars (Interactive Filter Controls) */}
        <div className="space-y-2">
          {statusBars.map((bar) => {
            const isSelected = selectedStatus === bar.key;
            const visualWidth = bar.count > 0 ? Math.max(bar.pct, 6) : 0;
            return (
              <button
                key={bar.key}
                type="button"
                onClick={(e) => handleStatusTap(e, bar.key)}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer flex items-center gap-3 ${isSelected ? bar.activeRow : bar.idleRow
                  }`}
              >
                {/* Reference-Style Circular Count Badge */}
                <span
                  className={`w-8 h-8 rounded-full font-mono text-xs font-black flex items-center justify-center shrink-0 shadow-2xs ${bar.badgeBg}`}
                >
                  {bar.count}
                </span>

                {/* Label + Horizontal Rounded Status Bar */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-extrabold ${bar.textColor}`}>{bar.label}</span>
                    <span className="font-mono font-bold text-[11px] text-slate-600">
                      {bar.count} SKUs · {bar.pct}%
                    </span>
                  </div>
                  <div className={`h-2.5 w-full rounded-full overflow-hidden ${bar.trackBg} border border-black/5`}>
                    <div
                      style={{ width: `${visualWidth}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${bar.barBg}`}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
