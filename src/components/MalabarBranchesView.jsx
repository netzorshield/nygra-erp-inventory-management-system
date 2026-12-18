import React from 'react';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import {
  MapPin,
  Truck,
  ShieldCheck,
  CheckCircle2,
  Plus,
  Edit3,
  Trash2,
  Download,
  Search,
  Lock,
  UserCheck,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  X,
  Layers
} from 'lucide-react';
import { FG_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { InterGodownDespatchFormView } from './InterGodownDespatchFormView.jsx';
import { VanSalesSystemView } from './VanSalesSystemView.jsx';

const BRANCH_CONFIG = {
  Calicut: {
    name: 'Calicut',
    unitId: 'U-BR-CALICUT',
    code: 'CLT',
    town: 'Calicut (Kozhikode)',
    title: 'Calicut Branch Godown — Finished Goods Inventory ERP',
    subtitle: 'Kozhikode City, Mavoor Road, Palayam & Feroke Wholesale Routes',
    manager: 'Jinesh K. J.',
    inCharge: 'Riyas K.',
    marketingMgr: 'Shameer V. P.',
    accountant: 'Sreekanth R.',
    jrAccountant: 'Anjali M.',
    salesExec: 'Rahul Krishnan',
    driver: 'Basheer K.',
    defaultRack: 'CLT-Rack-A1',
    defaultRoute: 'Calicut City Wholesale Route'
  },
  Nadapuram: {
    name: 'Nadapuram',
    unitId: 'U-BR-NADAPURAM',
    code: 'NDP',
    town: 'Nadapuram',
    title: 'Nadapuram Branch Godown — Finished Goods Inventory ERP',
    subtitle: 'Nadapuram, Kallachi, Vadakara & Kuttiady Distribution Routes',
    manager: 'Jobin Joseph',
    inCharge: 'Sajith Kumar',
    marketingMgr: 'Haris M.',
    accountant: 'Vineeth P.',
    jrAccountant: 'Nimisha K.',
    salesExec: 'Anoop V.',
    driver: 'Sudheesh P.',
    defaultRack: 'NDP-Bay-A1',
    defaultRoute: 'Nadapuram - Vadakara Route'
  },
  Nilambur: {
    name: 'Nilambur',
    unitId: 'U-BR-NILAMBUR',
    code: 'NLB',
    town: 'Nilambur',
    title: 'Nilambur Branch Godown — Finished Goods Inventory ERP',
    subtitle: 'Nilambur, Edakkara, Wandoor & Eastern Highland Routes',
    manager: 'Salim Mohammed',
    inCharge: 'Jafar Sadiq',
    marketingMgr: 'Faizal K.',
    accountant: 'Rajesh N.',
    jrAccountant: 'Sneha R.',
    salesExec: 'Suhail P.',
    driver: 'Noushad M.',
    defaultRack: 'NLB-Zone-1A',
    defaultRoute: 'Nilambur - Edakkara Route'
  },
  Malappuram: {
    name: 'Malappuram',
    unitId: 'U-BR-MALAPPURAM',
    code: 'MLP',
    town: 'Malappuram',
    title: 'Malappuram Branch Godown — Finished Goods Inventory ERP',
    subtitle: 'Malappuram, Manjeri, Kottakkal & Perinthalmanna High-Volume Routes',
    manager: 'Pete Issac Abraham',
    inCharge: 'Muhammed Shafi',
    marketingMgr: 'Rashid Ali',
    accountant: 'Deepak V.',
    jrAccountant: 'Fathima N.',
    salesExec: 'Nizamudheen K.',
    driver: 'Gafoor T.',
    defaultRack: 'MLP-Sec-A1',
    defaultRoute: 'Malappuram - Kottakkal Route'
  }
};

const CROSS_BRANCH_EXEC_ROLES = [
  'Managing Director (MD)',
  'Super Admin (MD)',
  'Super Admin',
  'Chief Executive Officer (CEO)',
  'Admin (CEO)',
  'Admin',
  'Main Godown Manager',
  'Main Godown In-Charge',
  'Godown In-Charge',
  'In-Charge',
  'Head of Supply Chain & Logistics',
  'Head of Sales & Marketing',
  'Chief Financial Officer (CFO)'
];

const fmtNum = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
};

const exportCsv = (filename, rows) => {
  downloadCsvChunked(filename, rows);
};

export function MalabarBranchesView({
  transfers = [],
  sales = [],
  branchFgItems = [],
  branchFgTx = [],
  godownOps = [],
  despatchForms = [],
  vans = [],
  vanInventory = [],
  vanTx = [],
  vanPriceLists = [],
  vanCustomers = [],
  vanRoutes = [],
  vanStockTransfers = [],
  vanOrders = [],
  vanInvoices = [],
  vanPayments = [],
  vanDeliveries = [],
  vanReturns = [],
  vanAttendance = [],
  vanLocations = [],
  vanHubCredentials = [],
  users = [],
  currentUser,
  onSwitchRoleUser,
  onCreateTransfer,
  onVerifyTransfer,
  onAddBranchFgItem,
  onUpdateBranchFgItem,
  onDeleteBranchFgItem,
  onPostBranchFgTx,
  onRefresh
}) {
  // Active tab: 'Calicut' | 'Nadapuram' | 'Nilambur' | 'Malappuram' | 'VAN_SALES' | 'DESPATCH_FORM' | 'ALL_OVERVIEW'
  const [activeBranchTab, setActiveBranchTab] = React.useState('Calicut');
  const [lastSelectedBranch, setLastSelectedBranch] = React.useState('Calicut');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [brandFilter, setBrandFilter] = React.useState('All');
  const [statusFilter, setStatusFilter] = React.useState('All');

  // Add / Edit Finished Goods Item Modal
  const [itemModal, setItemModal] = React.useState({
    open: false,
    mode: 'add', // 'add' | 'edit'
    id: null,
    branch_name: 'Calicut',
    sku: '',
    product_name: FG_ITEMS_FULL[0]?.n || 'Nygra Phenyle 1Ltr*2 Combo',
    brand: 'NYGRA',
    uom: 'combo psc',
    pack_size: 12,
    opening_qty: 50,
    received_qty: 200,
    sold_qty: 120,
    damaged_qty: 0,
    reorder_level: 30,
    unit_price: 180,
    rack_location: 'CLT-Rack-A1'
  });

  // Quick Stock Movement Modal (+In Receipt / -Out Sale / Damage)
  const [txModal, setTxModal] = React.useState({
    open: false,
    item: null,
    tx_type: 'IN',
    qty: '',
    tx_date: '2026-11-15',
    party_or_route: '',
    reference_no: '',
    error: ''
  });

  // Inter-Godown Transfer Form
  const [showTransferForm, setShowTransferForm] = React.useState(false);
  const [trfForm, setTrfForm] = React.useState({
    batch_no: 'BWO-2026-1101',
    product_name: 'Nygra Phenyle 1Ltr*2 Combo',
    to_branch: 'Calicut',
    dispatched_qty: 200,
    driver_name: 'Basheer K.',
    vehicle_no: 'KL-11-BR-4410'
  });

  // Check if currentUser is authorized to Add/Edit for a given branch
  const canManageBranch = React.useCallback(
    (branchName) => {
      if (!currentUser) return false;
      if (CROSS_BRANCH_EXEC_ROLES.includes(currentUser.role_title)) return true;
      const cfg = BRANCH_CONFIG[branchName];
      if (!cfg) return false;
      return (
        currentUser.unit_id === cfg.unitId ||
        (currentUser.role_title && currentUser.role_title.toLowerCase().includes(branchName.toLowerCase())) ||
        (currentUser.unit_name && currentUser.unit_name.toLowerCase().includes(branchName.toLowerCase()))
      );
    },
    [currentUser]
  );

  // Get dedicated ERP accounts for each branch from SQLite users
  const branchErpAccounts = React.useMemo(() => {
    const map = { Calicut: [], Nadapuram: [], Nilambur: [], Malappuram: [] };
    users.forEach((u) => {
      Object.keys(BRANCH_CONFIG).forEach((br) => {
        const cfg = BRANCH_CONFIG[br];
        if (
          u.unit_id === cfg.unitId ||
          (u.role_title && u.role_title.toLowerCase().includes(br.toLowerCase()))
        ) {
          map[br].push(u);
        }
      });
    });
    return map;
  }, [users]);

  // Compute enriched items per branch
  const enrichedBranchItems = React.useMemo(() => {
    return branchFgItems.map((it) => {
      const closing = +(
        Number(it.opening_qty || 0) +
        Number(it.received_qty || 0) -
        Number(it.sold_qty || 0) -
        Number(it.damaged_qty || 0)
      ).toFixed(2);
      const reorder = Number(it.reorder_level || 25);
      const status =
        closing <= 0 ? 'Out of Stock' : closing <= reorder ? 'Low Stock' : 'Healthy';
      const suggested = Math.max(0, Math.ceil(2 * reorder - closing));
      const boxEquiv = it.pack_size > 0 ? +(closing / it.pack_size).toFixed(1) : null;
      const stockValue = Math.max(0, closing) * Number(it.unit_price || 0);
      return {
        ...it,
        closing,
        status,
        suggested,
        boxEquiv,
        stockValue
      };
    });
  }, [branchFgItems]);

  // Summary per branch
  const branchSummaries = React.useMemo(() => {
    const res = {};
    Object.keys(BRANCH_CONFIG).forEach((br) => {
      const items = enrichedBranchItems.filter((i) => i.branch_name === br);
      res[br] = {
        skuCount: items.length,
        totalOpening: items.reduce((s, i) => s + Number(i.opening_qty || 0), 0),
        totalIn: items.reduce((s, i) => s + Number(i.received_qty || 0), 0),
        totalSold: items.reduce((s, i) => s + Number(i.sold_qty || 0), 0),
        totalDmg: items.reduce((s, i) => s + Number(i.damaged_qty || 0), 0),
        totalClosing: items.reduce((s, i) => s + i.closing, 0),
        totalValue: items.reduce((s, i) => s + i.stockValue, 0),
        lowCount: items.filter((i) => i.status !== 'Healthy').length
      };
    });
    return res;
  }, [enrichedBranchItems]);

  const activeBranchCfg = BRANCH_CONFIG[activeBranchTab] || BRANCH_CONFIG.Calicut;
  const isAuthorizedForActiveBranch = canManageBranch(activeBranchTab);

  const filteredItemsForActiveBranch = React.useMemo(() => {
    const list = enrichedBranchItems.filter((i) => i.branch_name === activeBranchTab);
    return list.filter((it) => {
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !`${it.product_name} ${it.sku} ${it.brand} ${it.rack_location || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (brandFilter !== 'All' && it.brand !== brandFilter) return false;
      if (statusFilter !== 'All' && it.status !== statusFilter) return false;
      return true;
    });
  }, [enrichedBranchItems, activeBranchTab, searchQuery, brandFilter, statusFilter]);

  const activeBranchBrands = React.useMemo(() => {
    const list = enrichedBranchItems.filter((i) => i.branch_name === activeBranchTab);
    return [...new Set(list.map((i) => i.brand))].sort();
  }, [enrichedBranchItems, activeBranchTab]);

  const activeBranchTx = React.useMemo(() => {
    return branchFgTx.filter((t) => t.branch_name === activeBranchTab);
  }, [branchFgTx, activeBranchTab]);

  // Open Add SKU Modal for a specific branch
  const openAddItemModal = (branchName) => {
    const cfg = BRANCH_CONFIG[branchName] || BRANCH_CONFIG.Calicut;
    setItemModal({
      open: true,
      mode: 'add',
      id: null,
      branch_name: branchName,
      sku: `FG-${cfg.code}-${Math.floor(100 + Math.random() * 900)}`,
      product_name: FG_ITEMS_FULL[0]?.n || 'Nygra Phenyle 1Ltr*2 Combo',
      brand: 'NYGRA',
      uom: 'combo psc',
      pack_size: 12,
      opening_qty: 50,
      received_qty: 150,
      sold_qty: 40,
      damaged_qty: 0,
      reorder_level: 30,
      unit_price: 180,
      rack_location: cfg.defaultRack
    });
  };

  // Open Edit SKU Modal for an existing branch item
  const openEditItemModal = (item) => {
    setItemModal({
      open: true,
      mode: 'edit',
      id: item.id,
      // Compare-and-set: the server rejects the save if stock moved on another device meanwhile
      expected: {
        opening_qty: item.opening_qty,
        received_qty: item.received_qty,
        sold_qty: item.sold_qty,
        damaged_qty: item.damaged_qty
      },
      branch_name: item.branch_name,
      sku: item.sku,
      product_name: item.product_name,
      brand: item.brand,
      uom: item.uom,
      pack_size: item.pack_size || 12,
      opening_qty: item.opening_qty,
      received_qty: item.received_qty,
      sold_qty: item.sold_qty,
      damaged_qty: item.damaged_qty,
      reorder_level: item.reorder_level,
      unit_price: item.unit_price || 180,
      rack_location: item.rack_location || 'Rack-A1'
    });
  };

  const handleSaveItemModal = async (e) => {
    e.preventDefault();
    const openQ = Number(itemModal.opening_qty || 0);
    const recQ = Number(itemModal.received_qty || 0);
    const soldQ = Number(itemModal.sold_qty || 0);
    const dmgQ = Number(itemModal.damaged_qty || 0);
    if (openQ < 0 || recQ < 0 || soldQ < 0 || dmgQ < 0 || openQ + recQ - soldQ - dmgQ < -1e-6) {
      alert(NEGATIVE_STOCK_ERROR);
      return;
    }
    const payload = {
      ...itemModal,
      by_user: currentUser?.full_name,
      by_role: currentUser?.role_title
    };
    try {
      if (itemModal.mode === 'add') {
        await onAddBranchFgItem(payload);
      } else {
        await onUpdateBranchFgItem(itemModal.id, payload);
      }
      setItemModal((prev) => ({ ...prev, open: false }));
    } catch (err) {
      alert(err?.message || NEGATIVE_STOCK_ERROR);
    }
  };

  const openTxModal = (item, txType) => {
    const cfg = BRANCH_CONFIG[item.branch_name] || BRANCH_CONFIG.Calicut;
    setTxModal({
      open: true,
      item,
      tx_type: txType,
      qty: '',
      tx_date: new Date().toISOString().slice(0, 10),
      party_or_route:
        txType === 'IN' ? 'Main FG Godown (IGTO Receipt)' : cfg.defaultRoute,
      reference_no:
        txType === 'IN'
          ? `IGTO-${cfg.code}-${Math.floor(100 + Math.random() * 900)}`
          : `INV-${cfg.code}-${Math.floor(1000 + Math.random() * 9000)}`,
      error: ''
    });
  };

  const handleSaveTxModal = async (e) => {
    e.preventDefault();
    const q = parseFloat(txModal.qty);
    if (!(q > 0)) {
      setTxModal((prev) => ({ ...prev, error: 'Please enter a valid quantity > 0.' }));
      return;
    }
    if (
      (txModal.tx_type === 'OUT' || txModal.tx_type === 'DAMAGE') &&
      txModal.item &&
      isNegativeStockDeduction(txModal.item.closing, q)
    ) {
      setTxModal((prev) => ({
        ...prev,
        error: NEGATIVE_STOCK_ERROR
      }));
      return;
    }

    try {
      await onPostBranchFgTx({
        item_id: txModal.item.id,
        tx_type: txModal.tx_type,
        qty: q,
        tx_date: txModal.tx_date,
        party_or_route: txModal.party_or_route,
        reference_no: txModal.reference_no,
        by_user: currentUser?.full_name,
        by_role: currentUser?.role_title
      });
      setTxModal((prev) => ({ ...prev, open: false, error: '' }));
    } catch (err) {
      setTxModal((prev) => ({ ...prev, error: err?.message || NEGATIVE_STOCK_ERROR }));
    }
  };

  const handleExportBranchCsv = (branchName) => {
    if (!canExportCsv(currentUser)) return;
    const list = enrichedBranchItems.filter((i) => i.branch_name === branchName);
    const rows = [
      [
        'Branch Godown',
        'SKU',
        'Product Name',
        'Brand',
        'UOM',
        'Rack Location',
        'Opening Stock',
        'Received (+In)',
        'Route Sold (-Out)',
        'Damaged',
        'Net Closing Stock',
        'Carton/Box Equiv',
        'Reorder Level',
        'Unit Price (INR)',
        'Stock Value (INR)',
        'Status',
        'Last Updated By'
      ]
    ];
    list.forEach((it) => {
      rows.push([
        it.branch_name,
        it.sku,
        it.product_name,
        it.brand,
        it.uom,
        it.rack_location,
        it.opening_qty,
        it.received_qty,
        it.sold_qty,
        it.damaged_qty,
        it.closing,
        it.boxEquiv ?? '',
        it.reorder_level,
        it.unit_price,
        it.stockValue,
        it.status,
        it.last_updated_by || ''
      ]);
    });
    exportCsv(`NYGRA_${branchName.toUpperCase()}_Godown_FG_Inventory.csv`, rows);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#0F3460] text-white text-[10px] font-bold uppercase tracking-wider">
              4 Separate Malabar Branch FG ERP Registers
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              Dedicated Branch ERP Accounts & Isolated Stock Editing
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Calicut, Nadapuram, Nilambur & Malappuram — Separate Finished Goods Inventory & ERP Accounts
          </h2>
          <p className="text-xs text-slate-500">
            Each regional godown maintains its own independent Finished Goods inventory register,
            rack locations, route sales ledger, and dedicated Branch ERP accounts (
            <strong>Branch Godown Manager</strong>, <strong>Godown In-Charge</strong>, and{' '}
            <strong>Branch Accountant</strong>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveBranchTab('VAN_SALES')}
            className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-emerald-800" />
            <span>🚐 Branch Vans &amp; Van Sales</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveBranchTab('DESPATCH_FORM')}
            className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-indigo-800" />
            <span>📋 Despatch &amp; Receiving Verification Form</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTransferForm(!showTransferForm)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-blue-800" />
            <span>Dispatch Main FG → Branch</span>
          </button>
          {activeBranchTab !== 'ALL_OVERVIEW' && activeBranchTab !== 'DESPATCH_FORM' && isAuthorizedForActiveBranch && (
            <button
              type="button"
              onClick={() => openAddItemModal(activeBranchTab)}
              className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Add FG Inventory ({activeBranchTab})</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Branch Overview Cards (Click any card to switch to that Branch's Dedicated FG Inventory) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        {Object.keys(BRANCH_CONFIG).map((br) => {
          const cfg = BRANCH_CONFIG[br];
          const sum = branchSummaries[br] || {};
          const isSelected = activeBranchTab === br;
          const hasAccess = canManageBranch(br);
          return (
            <div
              key={br}
              onClick={() => {
                setActiveBranchTab(br);
                setBrandFilter('All');
                setStatusFilter('All');
              }}
              className={`rounded-2xl border p-4 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-md'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-blue-500 shadow-2xs'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin
                    className={`w-4 h-4 ${isSelected ? 'text-blue-200' : 'text-blue-800'}`}
                  />
                  <span className="text-sm font-extrabold">{br} Godown</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isSelected
                      ? 'bg-white/15 text-white'
                      : hasAccess
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {sum.skuCount} SKUs
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between">
                <div>
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      isSelected ? 'text-blue-200' : 'text-slate-400'
                    }`}
                  >
                    Closing FG Stock
                  </div>
                  <div className="text-xl font-black mt-0.5">
                    {fmtNum(sum.totalClosing)}{' '}
                    <span
                      className={`text-[11px] font-semibold ${
                        isSelected ? 'text-blue-200' : 'text-slate-400'
                      }`}
                    >
                      Units
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      isSelected ? 'text-blue-200' : 'text-slate-400'
                    }`}
                  >
                    Stock Value
                  </div>
                  <div className="text-xs font-extrabold mt-0.5">
                    ₹{Math.round(sum.totalValue || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div
                className={`mt-2.5 pt-2.5 border-t text-[11px] flex items-center justify-between ${
                  isSelected ? 'border-white/15 text-blue-100' : 'border-slate-100 text-slate-500'
                }`}
              >
                <span>Mgr: {cfg.manager}</span>
                <span className="font-bold">
                  {hasAccess ? '✓ Edit Enabled' : '🔒 Branch Account'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Navigation Switcher: 4 Separate Branch Inventory Tabs + Transfers/Route Sales Tab */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap bg-slate-200/70 p-1 rounded-xl gap-1">
          {Object.keys(BRANCH_CONFIG).map((br) => (
            <button
              key={br}
              type="button"
              onClick={() => {
                setActiveBranchTab(br);
                setLastSelectedBranch(br);
                setBrandFilter('All');
                setStatusFilter('All');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeBranchTab === br
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-blue-800" />
              <span>
                {br} FG Inventory ({branchSummaries[br]?.skuCount || 0})
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setActiveBranchTab('VAN_SALES')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeBranchTab === 'VAN_SALES'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>🚐 Branch Vans &amp; Stored Van Stock ({vans.filter((v) => v.parent_godown !== 'Main FG Godown').length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveBranchTab('DESPATCH_FORM')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeBranchTab === 'DESPATCH_FORM'
                ? 'bg-[#17365d] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>📋 Despatch & Return Verification Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveBranchTab('ALL_OVERVIEW')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeBranchTab === 'ALL_OVERVIEW'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-700" />
            <span>IGTO Transfers & 7-Role Staffing</span>
          </button>
        </div>
      </div>

      {/* Inter-Godown Transfer Form */}
      {showTransferForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCreateTransfer(trfForm);
            setShowTransferForm(false);
          }}
          className="bg-white rounded-2xl border border-blue-200 p-5 shadow-xs space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">
            Issue Inter-Godown Transfer Order (Finished Items Main Godown → Branch Depot)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Destination Branch</label>
              <select
                value={trfForm.to_branch}
                onChange={(e) => setTrfForm({ ...trfForm, to_branch: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="Calicut">Calicut Branch Godown</option>
                <option value="Nadapuram">Nadapuram Branch Godown</option>
                <option value="Nilambur">Nilambur Branch Godown</option>
                <option value="Malappuram">Malappuram Branch Godown</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Finished Product</label>
              <select
                value={trfForm.product_name}
                onChange={(e) => setTrfForm({ ...trfForm, product_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {FG_ITEMS_FULL.map((it) => (
                  <option key={it.n} value={it.n}>
                    {it.n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Batch Number</label>
              <input
                type="text"
                required
                value={trfForm.batch_no}
                onChange={(e) => setTrfForm({ ...trfForm, batch_no: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Dispatched Qty</label>
              <input
                type="number"
                required
                value={trfForm.dispatched_qty}
                onChange={(e) => setTrfForm({ ...trfForm, dispatched_qty: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Assigned Driver</label>
              <input
                type="text"
                required
                value={trfForm.driver_name}
                onChange={(e) => setTrfForm({ ...trfForm, driver_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vehicle Reg No</label>
              <input
                type="text"
                required
                value={trfForm.vehicle_no}
                onChange={(e) => setTrfForm({ ...trfForm, vehicle_no: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTransferForm(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-[#0F3460] text-white text-xs font-semibold cursor-pointer"
            >
              Dispatch IGTO Convoy
            </button>
          </div>
        </form>
      )}

      {/* MALABAR MYLEGACY LLP INTER-GODOWN DESPATCH & RETURN VERIFICATION FORM */}
      {activeBranchTab === 'DESPATCH_FORM' && (
        <InterGodownDespatchFormView
          despatchForms={despatchForms}
          branchFgItems={branchFgItems}
          godownOps={godownOps}
          currentUser={currentUser}
          onRefresh={onRefresh}
        />
      )}

      {/* BRANCH GODOWN MOBILE VANS, ON-BOARD STORED INVENTORY & VAN SALES */}
      {activeBranchTab === 'VAN_SALES' && (
        <VanSalesSystemView
          vans={vans}
          vanInventory={vanInventory}
          vanTx={vanTx}
          vanPriceLists={vanPriceLists}
          vanCustomers={vanCustomers}
          vanRoutes={vanRoutes}
          vanStockTransfers={vanStockTransfers}
          vanOrders={vanOrders}
          vanInvoices={vanInvoices}
          vanPayments={vanPayments}
          vanDeliveries={vanDeliveries}
          vanReturns={vanReturns}
          vanAttendance={vanAttendance}
          vanLocations={vanLocations}
          vanHubCredentials={vanHubCredentials}
          branchFgItems={branchFgItems}
          godownOps={godownOps}
          currentUser={currentUser}
          onRefresh={onRefresh}
          initialGodownFilter={lastSelectedBranch || 'Calicut'}
          embeddedTitle={`${lastSelectedBranch || 'Malabar'} Branch Godown — Mobile Vans, Stored Van Inventory & Spot Van Sales`}
        />
      )}

      {/* DEDICATED BRANCH GODOWN FINISHED GOODS INVENTORY VIEW (CALICUT / NADAPURAM / NILAMBUR / MALAPPURAM) */}
      {activeBranchTab !== 'ALL_OVERVIEW' &&
        activeBranchTab !== 'DESPATCH_FORM' &&
        activeBranchTab !== 'VAN_SALES' && (
        <div className="space-y-5">
          {/* Dedicated Branch ERP Accounts & Role Access Control Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-900 font-mono text-[11px] font-extrabold">
                    {activeBranchCfg.unitId}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {activeBranchCfg.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{activeBranchCfg.subtitle}</p>
              </div>

              {/* Active Account Permission Indicator */}
              {isAuthorizedForActiveBranch ? (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-emerald-600 font-extrabold">
                      {activeBranchTab} Inventory Add & Edit Unlocked
                    </div>
                    <div>
                      Active ERP Account: {currentUser?.full_name} ({currentUser?.role_title})
                    </div>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-bold text-amber-900">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-amber-700 font-extrabold">
                      Read-Only for {currentUser?.role_title}
                    </div>
                    <div>
                      Switch to a {activeBranchTab} ERP Account below to Add or Edit {activeBranchTab}{' '}
                      Finished Goods
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 1-Click Dedicated Branch ERP Account Switcher (Strictly Super Admin only) */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {typeof onSwitchRoleUser === 'function' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                    Dedicated {activeBranchTab} Godown ERP Accounts:
                  </span>
                  {(branchErpAccounts[activeBranchTab] || []).map((acc) => {
                    const isCurrent = currentUser?.id === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => onSwitchRoleUser(acc.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isCurrent
                            ? 'bg-[#0F3460] text-white border-[#0F3460] shadow-2xs'
                            : 'bg-slate-50 hover:bg-blue-50 text-slate-800 border-slate-200 hover:border-blue-400'
                        }`}
                      >
                        <span>{acc.full_name}</span>
                        <span
                          className={`text-[10px] ${
                            isCurrent ? 'text-blue-200' : 'text-slate-500'
                          }`}
                        >
                          • {acc.role_title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLastSelectedBranch(activeBranchTab);
                    setActiveBranchTab('VAN_SALES');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    🚐 {activeBranchTab} Vans &amp; Stored Stock (
                    {vans.filter((v) => v.parent_godown === activeBranchTab).length} Vans)
                  </span>
                </button>
                {canExportCsv(currentUser) && (
                  <button
                    type="button"
                    onClick={() => handleExportBranchCsv(activeBranchTab)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export {activeBranchTab} CSV</span>
                  </button>
                )}
                {isAuthorizedForActiveBranch && (
                  <button
                    type="button"
                    onClick={() => openAddItemModal(activeBranchTab)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add SKU to {activeBranchTab}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Filter & Search Bar + Separate Finished Goods Inventory Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${activeBranchTab} SKU, product, rack...`}
                    className="w-64 rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-800 focus:outline-none"
                  />
                </div>
                <select
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="All">All Brands ({activeBranchBrands.length})</option>
                  {activeBranchBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="All">All Stock Status</option>
                  <option value="Healthy">Healthy</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                Showing {filteredItemsForActiveBranch.length} Finished Goods SKUs in{' '}
                {activeBranchTab} Godown
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">SKU & Rack</th>
                    <th className="py-3 px-4">Finished Product Name</th>
                    <th className="py-3 px-4">Brand</th>
                    <th className="py-3 px-4 text-right">Opening</th>
                    <th className="py-3 px-4 text-right">Received (+In)</th>
                    <th className="py-3 px-4 text-right">Route Sold (−Out)</th>
                    <th className="py-3 px-4 text-right">Damaged</th>
                    <th className="py-3 px-4 text-right">Closing Stock</th>
                    <th className="py-3 px-4 text-right">Reorder Lvl</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">
                      {activeBranchTab} Inventory Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItemsForActiveBranch.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50/90">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-blue-900">{it.sku}</div>
                        <div className="text-[10px] text-slate-400">{it.rack_location}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{it.product_name}</div>
                        <div className="text-[10px] text-slate-400">
                          UOM: {it.uom} • Last updated by {it.last_updated_by || activeBranchCfg.manager}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                          {it.brand}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">
                        {fmtNum(it.opening_qty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700">
                        +{fmtNum(it.received_qty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-amber-700">
                        −{fmtNum(it.sold_qty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-rose-600">
                        {it.damaged_qty > 0 ? `−${fmtNum(it.damaged_qty)}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                        {fmtNum(it.closing)} {it.uom}
                        {it.boxEquiv !== null && (
                          <div className="text-[10px] font-normal text-slate-400">
                            {it.boxEquiv} boxes ({it.pack_size}/bx)
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500">
                        {fmtNum(it.reorder_level)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                        ₹{it.unit_price}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            it.status === 'Out of Stock'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : it.status === 'Low Stock'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {it.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAuthorizedForActiveBranch ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openTxModal(it, 'IN')}
                              title="Record Stock Receipt (+In)"
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-bold cursor-pointer"
                            >
                              +In
                            </button>
                            <button
                              type="button"
                              onClick={() => openTxModal(it, 'OUT')}
                              title="Record Route Sale / Dispatch (−Out)"
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold cursor-pointer"
                            >
                              −Sale
                            </button>
                            <button
                              type="button"
                              onClick={() => openTxModal(it, 'DAMAGE')}
                              title="Log Branch Damage"
                              className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer"
                            >
                              Dmg
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditItemModal(it)}
                              title="Edit Finished Goods Inventory Record"
                              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteBranchFgItem(it.id)}
                              title="Delete SKU from Branch"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400">
                            Switch to {activeBranchTab} Account
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Branch-Specific Stock Movement & Edit Audit Ledger */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {activeBranchTab} Godown — Finished Goods Movement & Edit Ledger (
                  {activeBranchTx.length} Entries)
                </h3>
                <p className="text-xs text-slate-500">
                  Every SKU addition, direct inventory edit, IGTO receipt, route sale, and damage
                  entry posted by {activeBranchTab} ERP accounts.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Product Name</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4">Route / Source / Note</th>
                    <th className="py-2.5 px-4">Ref / Invoice</th>
                    <th className="py-2.5 px-4">Posted By ({activeBranchTab} Account)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeBranchTx.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-600">{tx.tx_date}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tx.tx_type === 'IN'
                              ? 'bg-emerald-50 text-emerald-700'
                              : tx.tx_type === 'OUT'
                              ? 'bg-amber-50 text-amber-800'
                              : tx.tx_type === 'DAMAGE'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-blue-50 text-blue-800'
                          }`}
                        >
                          {tx.tx_type}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">{tx.product_name}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">
                        {tx.tx_type === 'IN' ? '+' : tx.tx_type === 'EDIT' ? '=' : '−'}
                        {fmtNum(tx.qty)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{tx.party_or_route}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{tx.reference_no}</td>
                      <td className="py-2.5 px-4 text-slate-700 font-semibold">
                        {tx.posted_by_user}{' '}
                        <span className="text-[10px] text-slate-400">({tx.posted_by_role})</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ALL 4 BRANCHES STAFFING, IGTO DUAL-CONTROL QUEUE & ROUTE SALES OVERVIEW */}
      {activeBranchTab === 'ALL_OVERVIEW' && (
        <div className="space-y-6">
          {/* 4 Malabar Branch Staffing & Reporting Cards (Exact 7-Role Template per Branch) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.values(BRANCH_CONFIG).map((b) => (
              <div
                key={b.name}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{b.town}</h3>
                      <p className="text-[11px] text-slate-400">Depot & Sales Point (7 Staff)</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveBranchTab(b.name)}
                    className="px-2.5 py-1 rounded-lg bg-[#0F3460] text-white text-[10px] font-bold cursor-pointer"
                  >
                    Open FG ERP →
                  </button>
                </div>

                <div className="text-xs space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="flex justify-between">
                    <span className="text-slate-500">1. Godown Manager:</span>
                    <span className="font-semibold text-slate-900">{b.manager}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">2. Godown In-Charge:</span>
                    <span className="font-semibold text-blue-900">{b.inCharge} (Step 1)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">3. Marketing Manager:</span>
                    <span className="font-semibold text-slate-900">{b.marketingMgr}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">4. Accountant:</span>
                    <span className="font-semibold text-emerald-800">{b.accountant} (Step 2)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">5. Jr. Accountant:</span>
                    <span className="font-semibold text-slate-700">{b.jrAccountant}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">6. Sales Executive:</span>
                    <span className="font-semibold text-slate-900">{b.salesExec}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">7. Delivery Driver:</span>
                    <span className="font-semibold text-slate-700">{b.driver}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Inter-Godown Transfers with 2-Step Verification Workflow */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Inter-Godown Transfers & Branch Dual-Verification Queue
              </h3>
              <p className="text-xs text-slate-500">
                Godown In-Charge performs Step 1 physical count; Branch Manager & Accountant
                complete Step 2 sign-off.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {transfers.map((t) => (
                <div
                  key={t.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded-md">
                        {t.transfer_no}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        Main FG Godown → <strong>{t.to_branch} Branch</strong>
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          t.transfer_status === 'Verified & Stocked at Branch'
                            ? 'bg-emerald-50 text-emerald-700'
                            : t.transfer_status.includes('Step 1')
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-blue-50 text-blue-800'
                        }`}
                      >
                        {t.transfer_status}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {t.product_name} — Dispatched: {t.dispatched_qty} Units (Batch {t.batch_no})
                    </h4>
                    <p className="text-xs text-slate-500">
                      Fleet: {t.vehicle_no} (Driver: {t.driver_name}) • Dispatched by:{' '}
                      {t.dispatch_supervisor} on {t.dispatched_date}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {t.transfer_status === 'In-Transit to Branch' && (
                      <button
                        type="button"
                        onClick={() =>
                          onVerifyTransfer(t.id, {
                            step: 1,
                            verifier_name: `${t.to_branch} Godown In-Charge`,
                            damaged_qty: 0
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Step 1: Godown In-Charge Physical Count
                      </button>
                    )}
                    {t.transfer_status === 'Step 1: In-Charge Counted' && (
                      <button
                        type="button"
                        onClick={() =>
                          onVerifyTransfer(t.id, {
                            step: 2,
                            verifier_name: `${t.to_branch} Branch Manager & Accountant`
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Step 2: Manager & Accountant
                        Co-Verify
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Branch Route Sales Invoices */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Branch Sales Executives & Route Delivery Invoices
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                    <th className="py-3 px-6">Invoice No</th>
                    <th className="py-3 px-4">Branch Depot</th>
                    <th className="py-3 px-4">Customer & Malabar Route</th>
                    <th className="py-3 px-4">Product & Qty</th>
                    <th className="py-3 px-4">Amount (₹)</th>
                    <th className="py-3 px-4">Sales Exec & Driver</th>
                    <th className="py-3 px-6">Accountant Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6 font-mono font-bold text-slate-800">
                        {s.invoice_no}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-blue-900">{s.branch_name}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{s.customer_name}</div>
                        <div className="text-[11px] text-slate-400">{s.route_name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {s.product_name} (<strong>{s.qty}</strong>)
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        ₹{s.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <div>{s.sales_exec}</div>
                        <div className="text-[11px] text-slate-400">{s.driver_name}</div>
                      </td>
                      <td className="py-3.5 px-6">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          {s.payment_status} • {s.accountant_verified}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT FINISHED GOODS INVENTORY ITEM FOR SPECIFIC BRANCH GODOWN */}
      {itemModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveItemModal}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  {itemModal.branch_name} Branch Godown — Finished Goods ERP
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {itemModal.mode === 'add'
                    ? `Add New Finished Goods SKU to ${itemModal.branch_name} Godown`
                    : `Edit ${itemModal.branch_name} Godown Inventory — ${itemModal.product_name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setItemModal((prev) => ({ ...prev, open: false }))}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Target Branch Godown</label>
                <select
                  value={itemModal.branch_name}
                  disabled={itemModal.mode === 'edit'}
                  onChange={(e) => {
                    const br = e.target.value;
                    const cfg = BRANCH_CONFIG[br] || BRANCH_CONFIG.Calicut;
                    setItemModal((prev) => ({
                      ...prev,
                      branch_name: br,
                      sku: `FG-${cfg.code}-${Math.floor(100 + Math.random() * 900)}`,
                      rack_location: cfg.defaultRack
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold bg-slate-50"
                >
                  <option value="Calicut">Calicut Branch Godown</option>
                  <option value="Nadapuram">Nadapuram Branch Godown</option>
                  <option value="Nilambur">Nilambur Branch Godown</option>
                  <option value="Malappuram">Malappuram Branch Godown</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Branch SKU Code</label>
                <input
                  type="text"
                  required
                  value={itemModal.sku}
                  onChange={(e) => setItemModal((prev) => ({ ...prev, sku: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Finished Product Name (Choose from Master Catalog or Edit)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={
                    FG_ITEMS_FULL.some((x) => x.n === itemModal.product_name)
                      ? itemModal.product_name
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value === '__custom__') return;
                    const found = FG_ITEMS_FULL.find((x) => x.n === e.target.value);
                    if (found) {
                      setItemModal((prev) => ({
                        ...prev,
                        product_name: found.n,
                        brand: found.c || 'NYGRA',
                        uom: found.u || 'combo psc',
                        pack_size: found.b || 12
                      }));
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold bg-slate-50"
                >
                  {FG_ITEMS_FULL.map((it) => (
                    <option key={it.n} value={it.n}>
                      {it.n} ({it.c})
                    </option>
                  ))}
                  <option value="__custom__">-- Custom Product Name --</option>
                </select>
                <input
                  type="text"
                  required
                  value={itemModal.product_name}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, product_name: e.target.value }))
                  }
                  placeholder="Product name"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Brand</label>
                <select
                  value={itemModal.brand}
                  onChange={(e) => setItemModal((prev) => ({ ...prev, brand: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                >
                  <option value="NYGRA">NYGRA</option>
                  <option value="PERINNA">PERINNA</option>
                  <option value="SHILAH">SHILAH</option>
                  <option value="OMOS">OMOS</option>
                  <option value="PET 5KG">PET 5KG</option>
                  <option value="BULK">BULK</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">UOM</label>
                <input
                  type="text"
                  required
                  value={itemModal.uom}
                  onChange={(e) => setItemModal((prev) => ({ ...prev, uom: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Units / Carton</label>
                <input
                  type="number"
                  value={itemModal.pack_size}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, pack_size: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Rack / Bay</label>
                <input
                  type="text"
                  value={itemModal.rack_location}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, rack_location: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Opening Qty</label>
                <input
                  type="number"
                  step="any"
                  value={itemModal.opening_qty}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, opening_qty: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-emerald-700 block mb-1">Received (+In)</label>
                <input
                  type="number"
                  step="any"
                  value={itemModal.received_qty}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, received_qty: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold text-emerald-700"
                />
              </div>
              <div>
                <label className="font-bold text-amber-700 block mb-1">Sold (−Out)</label>
                <input
                  type="number"
                  step="any"
                  value={itemModal.sold_qty}
                  onChange={(e) => setItemModal((prev) => ({ ...prev, sold_qty: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold text-amber-700"
                />
              </div>
              <div>
                <label className="font-bold text-rose-700 block mb-1">Damaged Qty</label>
                <input
                  type="number"
                  step="any"
                  value={itemModal.damaged_qty}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, damaged_qty: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold text-rose-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 items-center">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Reorder Level</label>
                <input
                  type="number"
                  value={itemModal.reorder_level}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, reorder_level: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Unit Price (₹)</label>
                <input
                  type="number"
                  step="any"
                  value={itemModal.unit_price}
                  onChange={(e) =>
                    setItemModal((prev) => ({ ...prev, unit_price: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-2.5 text-right">
                <div className="text-[10px] font-bold uppercase text-blue-700">
                  Computed Closing Stock
                </div>
                <div className="text-base font-black text-blue-950 font-mono">
                  {fmtNum(
                    Number(itemModal.opening_qty || 0) +
                      Number(itemModal.received_qty || 0) -
                      Number(itemModal.sold_qty || 0) -
                      Number(itemModal.damaged_qty || 0)
                  )}{' '}
                  {itemModal.uom}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModal((prev) => ({ ...prev, open: false }))}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white font-bold cursor-pointer"
              >
                {itemModal.mode === 'add'
                  ? `Add to ${itemModal.branch_name} Inventory`
                  : `Save ${itemModal.branch_name} Changes`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: POST STOCK MOVEMENT (+IN / -SALE / DAMAGE) TO BRANCH ITEM */}
      {txModal.open && txModal.item && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTxModal}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  {txModal.item.branch_name} Branch Godown • {txModal.item.sku}
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {txModal.tx_type === 'IN'
                    ? 'Record Finished Goods Receipt (+In)'
                    : txModal.tx_type === 'OUT'
                    ? 'Record Branch Route Sale / Dispatch (−Out)'
                    : 'Record Branch Transit / Storage Damage'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTxModal((prev) => ({ ...prev, open: false }))}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">{txModal.item.product_name}</div>
                <div className="text-[11px] text-slate-500">
                  Available in {txModal.item.branch_name}:{' '}
                  <strong>
                    {fmtNum(txModal.item.closing)} {txModal.item.uom}
                  </strong>
                </div>
              </div>
            </div>

            {txModal.error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                {txModal.error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Movement Type</label>
                <select
                  value={txModal.tx_type}
                  onChange={(e) =>
                    setTxModal((prev) => ({ ...prev, tx_type: e.target.value, error: '' }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
                >
                  <option value="IN">+ Stock IN (Receipt)</option>
                  <option value="OUT">− Route Sale (Dispatch)</option>
                  <option value="DAMAGE">− Damaged Units</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Quantity ({txModal.item.uom})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={txModal.qty}
                  onChange={(e) =>
                    setTxModal((prev) => ({ ...prev, qty: e.target.value, error: '' }))
                  }
                  placeholder="Enter qty"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={txModal.tx_date}
                  onChange={(e) => setTxModal((prev) => ({ ...prev, tx_date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Ref / Invoice / IGTO</label>
                <input
                  type="text"
                  value={txModal.reference_no}
                  onChange={(e) =>
                    setTxModal((prev) => ({ ...prev, reference_no: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Customer / Malabar Route / Source Godown
              </label>
              <input
                type="text"
                value={txModal.party_or_route}
                onChange={(e) =>
                  setTxModal((prev) => ({ ...prev, party_or_route: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>

            {(() => {
              const enteredTxQty = parseFloat(txModal.qty || 0) || 0;
              const isTxOverdrawn =
                (txModal.tx_type === 'OUT' || txModal.tx_type === 'DAMAGE') &&
                isNegativeStockDeduction(txModal.item?.closing ?? 0, enteredTxQty);
              return (
                <>
                  {isTxOverdrawn && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-black">
                      {NEGATIVE_STOCK_ERROR}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setTxModal((prev) => ({ ...prev, open: false }))}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isTxOverdrawn || !(enteredTxQty > 0)}
                      className={`px-4 py-2 rounded-xl text-white font-bold ${
                        isTxOverdrawn || !(enteredTxQty > 0)
                          ? 'bg-slate-300 cursor-not-allowed'
                          : 'bg-[#0F3460] hover:bg-blue-950 cursor-pointer'
                      }`}
                    >
                      Post to {txModal.item.branch_name} Ledger
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        </div>
      )}
    </div>
  );
}
