import React, { useState, useMemo } from 'react';
import { FG_MASTER_ITEMS, FG_BRAND_SUMMARY, FG_CHANNEL_DISTRIBUTION } from '../data/nygraGodownRegistersData';
import { FG_ITEMS_FULL } from '../data/nygraFullWorkbookData';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction, validateAggregateDeductions } from '../utils/stockValidation.js';
import { apiUrl } from '../utils/apiClient.js';

const HUB_CONFIG = {
  'Main FG Godown': {
    code: 'U-GODOWN-FG',
    title: 'Main FG Godown (Wayanad Central Warehouse)',
    shortName: 'Main FG Godown',
    location: 'Rattakunnu, Kumbaleri, Meenangadi, Wayanad – 673591',
    gstin: '32ABXFM7363A1Z4',
    color: '#0284c7',
    bg: '#f0f9ff',
    border: '#bae6fd',
    manager: 'Suresh Babu (Main Godown Mgr)',
    inCharge: 'Manoj K. P. (Dispatch Supervisor)',
    qcLead: 'Anandakrishnan P. (QC Officer)',
    accountant: 'Suresh Menon / Nikhil Das (CFO Office)',
    salesExec: 'Daision (Van 9757), Jamsheer (Van 8481) & Manoj K. P.',
    drivers: 'Daision (KL-12-VN-9757), Jamsheer (KL-12-VN-8481), Mahendran (KL73F6761)'
  },
  Calicut: {
    code: 'U-BR-CALICUT',
    title: 'Calicut Branch Hub (Kozhikode Depot)',
    shortName: 'Calicut',
    location: 'Mavoor Road / Bypass Hub, Kozhikode – 673001',
    gstin: '32ABXFM7363A1Z4',
    color: '#2563eb',
    bg: '#eff6ff',
    border: '#bfdbfe',
    manager: 'Jinesh K. J. (Branch Manager)',
    inCharge: 'Riyas K. (Godown In-Charge)',
    qcLead: 'Shameer V. P. (Marketing Mgr)',
    accountant: 'Sreekanth R. & Anjali M. (Branch Accounts)',
    salesExec: 'Rahul Krishnan & Shameer V. P.',
    drivers: 'Basheer K. (KL-11-BR-4410), Shabeer Ali (KL-11-VN-8821)'
  },
  Nadapuram: {
    code: 'U-BR-NADAPURAM',
    title: 'Nadapuram Branch Hub (North Malabar Depot)',
    shortName: 'Nadapuram',
    location: 'Kallachi – Vadakara Main Road, Nadapuram – 673504',
    gstin: '32ABXFM7363A1Z4',
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
    manager: 'Jobin Joseph (Branch Manager)',
    inCharge: 'Sajith Kumar (Godown In-Charge)',
    qcLead: 'Haris M. (Marketing Mgr)',
    accountant: 'Vineeth P. & Nimisha K. (Branch Accounts)',
    salesExec: 'Anoop V. (Van Sales Exec)',
    drivers: 'Sudheesh P. (KL-18-AC-9102)'
  },
  Nilambur: {
    code: 'U-BR-NILAMBUR',
    title: 'Nilambur Branch Hub (Eastern Highland Depot)',
    shortName: 'Nilambur',
    location: 'CNG Road, Near Nilambur Town, Malappuram – 679329',
    gstin: '32ABXFM7363A1Z4',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    manager: 'Salim Mohammed (Branch Manager)',
    inCharge: 'Jafar Sadiq (Godown In-Charge)',
    qcLead: 'Faizal K. (Marketing Mgr)',
    accountant: 'Rajesh N. & Sneha R. (Branch Accounts)',
    salesExec: 'Suhail P. (Van Sales Exec)',
    drivers: 'Noushad M. (KL-10-BC-7731)'
  },
  Malappuram: {
    code: 'U-BR-MALAPPURAM',
    title: 'Malappuram Branch Hub (NH-66 Central Depot)',
    shortName: 'Malappuram',
    location: 'Kottakkal – Perinthalmanna NH-66 Hub, Malappuram – 676505',
    gstin: '32ABXFM7363A1Z4',
    color: '#d97706',
    bg: '#fffbeb',
    border: '#fde68a',
    manager: 'Pete Issac Abraham (Branch Manager)',
    inCharge: 'Muhammed Shafi (Godown In-Charge)',
    qcLead: 'Rashid Ali (Marketing Mgr)',
    accountant: 'Deepak V. & Fathima N. (Branch Accounts)',
    salesExec: 'Nizamudheen K. & Rashid Ali',
    drivers: 'Gafoor T. (KL-10-AV-3329), Riyas Babu (KL-10-VN-5540)'
  }
};

const BRAND_COLORS = {
  NYGRA: { bg: '#dbeafe', color: '#1d4ed8', border: '#93c5fd' },
  PERINNA: { bg: '#fce7f3', color: '#be185d', border: '#f9a8d4' },
  SHILAH: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  OMOS: { bg: '#e0e7ff', color: '#4338ca', border: '#a5b4fc' },
  'PET 5KG': { bg: '#f3e8ff', color: '#7e22ce', border: '#d8b4fe' },
  BULK: { bg: '#dcfce7', color: '#15803d', border: '#86efac' }
};

const CATALOG_28_SKUS = [
  { sl: 1, product_name: 'Nygra Bathroom Cleaner 500mlx2 Combo', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 180 },
  { sl: 2, product_name: 'Nygra Clorux Combo 500ml x 2', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 160 },
  { sl: 3, product_name: 'Nygra Detergent Powder 1kg', brand: 'NYGRA', uom: 'pcs', pack_size: 30, unit_price: 105 },
  { sl: 4, product_name: 'Nygra Detergent Powder 3kg', brand: 'NYGRA', uom: 'pcs', pack_size: 10, unit_price: 295 },
  { sl: 5, product_name: 'Nygra Detergent Powder 5kg', brand: 'NYGRA', uom: 'pcs', pack_size: 6, unit_price: 460 },
  { sl: 6, product_name: 'Nygra Dishwash Bar 125gx4x24', brand: 'NYGRA', uom: 'psc', pack_size: 24, unit_price: 48 },
  { sl: 7, product_name: 'Nygra Dishwash Gel 500mlx2 Combo', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 190 },
  { sl: 8, product_name: 'Nygra Dishwash Round 250gx24', brand: 'NYGRA', uom: 'psc', pack_size: 24, unit_price: 35 },
  { sl: 9, product_name: 'Nygra Dishwash Round 500gmx36', brand: 'NYGRA', uom: 'psc', pack_size: 36, unit_price: 65 },
  { sl: 10, product_name: 'Nygra Floor cleaner combo 500Mlx2', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 170 },
  { sl: 11, product_name: 'Nygra Matic Liquid 1 Ltr', brand: 'NYGRA', uom: 'psc', pack_size: 12, unit_price: 125 },
  { sl: 12, product_name: 'Nygra Matic Liquid 5 Kg', brand: 'NYGRA', uom: 'psc', pack_size: 4, unit_price: 510 },
  { sl: 13, product_name: 'Nygra Phenyle 1Ltr*2 Combo', brand: 'NYGRA', uom: 'combo psc', pack_size: 6, unit_price: 165 },
  { sl: 14, product_name: 'Nygra Plus Matic Liquid 5kg', brand: 'NYGRA', uom: 'psc', pack_size: 4, unit_price: 540 },
  { sl: 15, product_name: 'Nygra Toilet+Bathroom Combo 500mlx2 TC+BC', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 185 },
  { sl: 16, product_name: 'Nygra Floor +Toilet Combo 500Mlx2 TC+FC', brand: 'NYGRA', uom: 'combo pcs', pack_size: 12, unit_price: 185 },
  { sl: 17, product_name: 'Nygra Toilet Cleaner Combo 500ml x 2', brand: 'NYGRA', uom: 'combo psc', pack_size: 12, unit_price: 180 },
  { sl: 18, product_name: 'Nygra Washing Soap 200gx3 Combo', brand: 'NYGRA', uom: 'psc', pack_size: 20, unit_price: 72 },
  { sl: 19, product_name: 'Nygra Washing Soap XL 1kg', brand: 'NYGRA', uom: 'psc', pack_size: 24, unit_price: 115 },
  { sl: 20, product_name: 'Shilah Bathroom Cleaner 250MlX30', brand: 'SHILAH', uom: 'pcs', pack_size: 30, unit_price: 62 },
  { sl: 21, product_name: 'Shilah Clorux 250Mlx30', brand: 'SHILAH', uom: 'pcs', pack_size: 30, unit_price: 55 },
  { sl: 22, product_name: 'Shilah Detergent Powder 125gx144nos', brand: 'SHILAH', uom: 'pcs', pack_size: 144, unit_price: 15 },
  { sl: 23, product_name: 'Shilah Detergent Powder 2.5kg', brand: 'SHILAH', uom: 'pcs', pack_size: 10, unit_price: 235 },
  { sl: 24, product_name: 'Shilah Detergent Powder 500g', brand: 'SHILAH', uom: 'pcs', pack_size: 50, unit_price: 55 },
  { sl: 25, product_name: 'Shilah Detergent Powder 6kg', brand: 'SHILAH', uom: 'psc', pack_size: 5, unit_price: 520 },
  { sl: 26, product_name: 'Shilah Dishwash Gel 250Mlx30', brand: 'SHILAH', uom: 'pcs', pack_size: 30, unit_price: 58 },
  { sl: 27, product_name: 'Shilah Liquid Detergent 5kg', brand: 'SHILAH', uom: 'psc', pack_size: 4, unit_price: 490 },
  { sl: 28, product_name: 'Shilah Toilet Cleaner 250mlx30', brand: 'SHILAH', uom: 'pcs', pack_size: 30, unit_price: 60 }
];

export function VanSalesSystemView(props) {
  const { data, currentUser, onRefresh, initialGodownFilter, initialGodown } = props;
  const [selectedHub, setSelectedHub] = useState(initialGodownFilter || initialGodown || 'All');
  const [selectedVanId, setSelectedVanId] = useState('VAN-MAIN-01');
  const [activeTab, setActiveTab] = useState('cockpit');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [stockSearch, setStockSearch] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modals & Drawers
  const [showLoadModal, setShowLoadModal] = useState(false);
  const [showBulkLoadModal, setShowBulkLoadModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [showUnloadModal, setShowUnloadModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showVanModal, setShowVanModal] = useState(false);
  const [showPrintManifest, setShowPrintManifest] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState(null);
  const [showApiKeys, setShowApiKeys] = useState({});

  // Data extraction from NYGRA ERP bootstrap payload or direct props
  const vans = props.vans || data?.vans || [];
  const vanInventory = props.vanInventory || data?.vanInventory || [];
  const vanTx = props.vanTx || data?.vanTx || [];
  const vanPriceLists = props.vanPriceLists || data?.vanPriceLists || [];
  const vanCustomers = props.vanCustomers || data?.vanCustomers || [];
  const vanRoutes = props.vanRoutes || data?.vanRoutes || [];
  const vanStockTransfers = props.vanStockTransfers || data?.vanStockTransfers || [];
  const vanOrders = props.vanOrders || data?.vanOrders || [];
  const vanInvoices = props.vanInvoices || data?.vanInvoices || [];
  const vanPayments = props.vanPayments || data?.vanPayments || [];
  const vanDeliveries = props.vanDeliveries || data?.vanDeliveries || [];
  const vanReturns = props.vanReturns || data?.vanReturns || [];
  const vanAttendance = props.vanAttendance || data?.vanAttendance || [];
  const vanLocations = props.vanLocations || data?.vanLocations || [];
  const vanHubCredentials = props.vanHubCredentials || data?.vanHubCredentials || [];
  const despatchForms = props.despatchForms || data?.despatchForms || [];
  const branchFgItems = props.branchFgItems || data?.branchFgItems || [];
  const godownOps = props.godownOps || data?.godownOps || [];

  // Unified 77-SKU Master Catalog (combining 28 IGDF pack-sizes + all 77 Workbook Finished Goods SKUs across 6 Brands)
  const fullProductCatalog = useMemo(() => {
    const map = new Map();
    CATALOG_28_SKUS.forEach((c) => {
      map.set(c.product_name.toLowerCase(), { ...c });
    });
    FG_MASTER_ITEMS.forEach((fg) => {
      const pName = fg.product || fg.name || '';
      const key = pName.toLowerCase();
      const cleanBrand = (fg.brand || 'NYGRA').replace(/^[0-9]+\./, '');
      const wbMatch = FG_ITEMS_FULL.find((w) => w.n.toLowerCase() === key);
      if (!map.has(key)) {
        const defaultPrice =
          cleanBrand === 'BULK' ? 95 :
          pName.includes('5kg') || pName.includes('5 Kg') || pName.includes('5 Ltr') ? 510 :
          pName.includes('4kg') || pName.includes('4Kg') ? 390 :
          pName.includes('3kg') ? 295 :
          pName.includes('Combo') || pName.includes('combo') ? 175 : 120;
        const defaultPack =
          wbMatch?.b ||
          (pName.includes('5kg') || pName.includes('5 Kg') ? 4 :
           pName.includes('4kg') || pName.includes('4Kg') ? 6 :
           pName.includes('Combo') || pName.includes('combo') ? 12 : 24);
        map.set(key, {
          product_name: pName,
          brand: cleanBrand,
          uom: wbMatch?.u || 'pcs',
          pack_size: defaultPack,
          unit_price: defaultPrice,
          main_closing: fg.netClosing || 0
        });
      } else {
        const existing = map.get(key);
        map.set(key, { ...existing, main_closing: fg.netClosing || 0 });
      }
    });
    return Array.from(map.values());
  }, []);

  // Live Main FG Godown & Branch FG Godown Stock Lookup Helper
  const getParentGodownStock = (hubName, productName) => {
    if (!productName) return 0;
    if (hubName === 'Main FG Godown') {
      const baseFg = FG_MASTER_ITEMS.find(
        (i) => (i.product || '').toLowerCase() === productName.toLowerCase()
      );
      const baseClosing = Number(baseFg?.netClosing || 0);
      const delta = godownOps
        .filter((op) => op.k === 'tx' && op.m === 'fg' && (op.i || '').toLowerCase() === productName.toLowerCase())
        .reduce((acc, op) => acc + Number(op.n || 0) - Number(op.o || 0), 0);
      return Math.max(0, +(baseClosing + delta).toFixed(2));
    }
    const brItem = branchFgItems.find(
      (b) =>
        b.branch_name === hubName &&
        (b.product_name.toLowerCase() === productName.toLowerCase() ||
          b.product_name.toLowerCase().includes(productName.toLowerCase().slice(0, 14)))
    );
    if (!brItem) return 0;
    return Math.max(
      0,
      Number(brItem.opening_qty || 0) +
        Number(brItem.received_qty || 0) -
        Number(brItem.sold_qty || 0) -
        Number(brItem.damaged_qty || 0)
    );
  };

  // Filtered Fleet by Selected Hub
  const filteredVans = useMemo(() => {
    if (selectedHub === 'All') return vans;
    return vans.filter((v) => v.parent_godown === selectedHub);
  }, [vans, selectedHub]);

  const activeVan = useMemo(() => {
    return (
      filteredVans.find((v) => v.id === selectedVanId) ||
      filteredVans[0] ||
      vans[0] ||
      null
    );
  }, [filteredVans, selectedVanId, vans]);

  // Compute rich per-van metrics
  const vanMetricsMap = useMemo(() => {
    const map = {};
    vans.forEach((v) => {
      const items = vanInventory.filter((vi) => vi.van_id === v.id);
      let storedUnits = 0;
      let storedBoxes = 0;
      let reservedUnits = 0;
      let availableUnits = 0;
      let storedValue = 0;
      let soldUnits = 0;

      items.forEach((it) => {
        const pack = Number(it.pack_size || 12);
        const onHand = Math.max(
          0,
          Number(it.opening_qty || 0) +
            Number(it.loaded_qty || 0) -
            Number(it.sold_qty || 0) -
            Number(it.returned_qty || 0) -
            Number(it.damaged_qty || 0)
        );
        const resv = Number(it.reserved_qty || 0);
        const avail = Math.max(0, onHand - resv);
        storedUnits += onHand;
        storedBoxes += onHand / pack;
        reservedUnits += resv;
        availableUnits += avail;
        storedValue += onHand * Number(it.unit_price || 180);
        soldUnits += Number(it.sold_qty || 0);
      });

      const txs = vanTx.filter((t) => t.van_id === v.id);
      const salesTxs = txs.filter((t) => t.tx_type === 'VAN_SPOT_SALE');
      const revenue = salesTxs.reduce((s, t) => s + Number(t.total_amount || 0), 0);
      const unsettledCash = salesTxs
        .filter((t) => (t.settlement_status || '').includes('Pending'))
        .reduce((s, t) => s + Number(t.total_amount || 0), 0);

      map[v.id] = {
        skuCount: items.length,
        storedUnits: +storedUnits.toFixed(2),
        storedBoxes: +storedBoxes.toFixed(1),
        reservedUnits: +reservedUnits.toFixed(2),
        availableUnits: +availableUnits.toFixed(2),
        storedValue: Math.round(storedValue),
        soldUnits: +soldUnits.toFixed(2),
        revenue: Math.round(revenue),
        unsettledCash: Math.round(unsettledCash),
        utilizationPct: Math.min(100, Math.round((storedBoxes / Math.max(1, Number(v.capacity_boxes || 160))) * 100))
      };
    });
    return map;
  }, [vans, vanInventory, vanTx]);

  // Global Fleet Summary KPIs
  const fleetTotals = useMemo(() => {
    let totalBoxes = 0;
    let totalUnits = 0;
    let totalStockValue = 0;
    let totalSpotAndInvoiceRev = 0;
    let totalUnsettled = 0;

    filteredVans.forEach((v) => {
      const m = vanMetricsMap[v.id] || {};
      totalBoxes += m.storedBoxes || 0;
      totalUnits += m.storedUnits || 0;
      totalStockValue += m.storedValue || 0;
      totalSpotAndInvoiceRev += m.revenue || 0;
      totalUnsettled += m.unsettledCash || 0;
    });

    const hubInvoices =
      selectedHub === 'All'
        ? vanInvoices
        : vanInvoices.filter((i) => i.hub_name === selectedHub);
    const totalInvoicedAmount = hubInvoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const totalCollectedAmount = hubInvoices.reduce((s, i) => s + Number(i.paid_amount || 0), 0);

    return {
      vanCount: filteredVans.length,
      totalBoxes: +totalBoxes.toFixed(1),
      totalUnits: Math.round(totalUnits),
      totalStockValue: Math.round(totalStockValue),
      totalSpotAndInvoiceRev: Math.round(totalSpotAndInvoiceRev),
      totalUnsettled: Math.round(totalUnsettled),
      totalInvoicedAmount: Math.round(totalInvoicedAmount),
      totalCollectedAmount: Math.round(totalCollectedAmount),
      collectionRate:
        totalInvoicedAmount > 0
          ? Math.round((totalCollectedAmount / totalInvoicedAmount) * 100)
          : 100
    };
  }, [filteredVans, vanMetricsMap, vanInvoices, selectedHub]);

  // Active Van's Stored Inventory Items
  const activeVanItems = useMemo(() => {
    if (!activeVan) return [];
    return vanInventory
      .filter((vi) => vi.van_id === activeVan.id)
      .filter((vi) => (brandFilter === 'ALL' ? true : vi.brand === brandFilter))
      .filter((vi) =>
        stockSearch.trim()
          ? vi.product_name.toLowerCase().includes(stockSearch.toLowerCase()) ||
            vi.sku.toLowerCase().includes(stockSearch.toLowerCase()) ||
            (vi.batch_no || '').toLowerCase().includes(stockSearch.toLowerCase())
          : true
      )
      .map((vi) => {
        const pack = Number(vi.pack_size || 12);
        const onHand = Math.max(
          0,
          Number(vi.opening_qty || 0) +
            Number(vi.loaded_qty || 0) -
            Number(vi.sold_qty || 0) -
            Number(vi.returned_qty || 0) -
            Number(vi.damaged_qty || 0)
        );
        const reserved = Number(vi.reserved_qty || 0);
        const available = Math.max(0, onHand - reserved);
        const parentStock = getParentGodownStock(activeVan.parent_godown, vi.product_name);
        return {
          ...vi,
          onHand,
          reserved,
          available,
          availableBoxes: +(available / pack).toFixed(2),
          onHandBoxes: +(onHand / pack).toFixed(2),
          stockValue: Math.round(onHand * Number(vi.unit_price || 180)),
          parentStock
        };
      });
  }, [activeVan, vanInventory, brandFilter, stockSearch, branchFgItems, godownOps]);

  // Forms State
  const [loadForm, setLoadForm] = useState({
    product_name: 'Nygra Dishwash Gel 500mlx2 Combo',
    brand: 'NYGRA',
    boxes_qty: 10,
    pack_size: 12,
    unit_price: 190,
    batch_no: 'BWO-2026-1101',
    expiry_date: '2028-05-15'
  });

  const [bulkLoadRows, setBulkLoadRows] = useState(() =>
    CATALOG_28_SKUS.slice(0, 14).map((c) => ({
      ...c,
      boxes_qty: ''
    }))
  );
  const [selectedIgdfId, setSelectedIgdfId] = useState('');

  const [saleForm, setSaleForm] = useState({
    van_item_id: '',
    boxes_qty: 2,
    units_qty: 24,
    unit_price: 190,
    customer_name: 'NESTO HYPERMARKET (Key Account Supply)',
    location_town: 'Calicut Bypass',
    payment_mode: 'UPI / QR',
    channel_type: 'Van Spot Sale (Direct Delivery)'
  });

  const [unloadForm, setUnloadForm] = useState({
    van_item_id: '',
    boxes_qty: 1,
    units_qty: 12,
    action_type: 'UNLOAD_TO_GODOWN',
    notes: 'Unsold boxes returned to parent godown bay'
  });

  const [orderForm, setOrderForm] = useState({
    customer_id: 'VCUST-09',
    van_id: 'VAN-MAIN-01',
    status: 'confirmed',
    items: [
      {
        product_name: 'Nygra Dishwash Gel 500mlx2 Combo',
        sku: 'VAN-MW-01',
        batch_no: 'BWO-2026-1101',
        quantity: 24,
        unit_price: 190,
        discount_percent: 8,
        tax_rate: 18
      }
    ]
  });

  const [transferForm, setTransferForm] = useState({
    transfer_type: 'hub_to_salesman',
    from_hub: 'Main FG Godown (Wayanad Warehouse)',
    to_hub_or_van: 'Van KL73F6761 (Mahendran)',
    van_id: 'VAN-MAIN-01',
    notes: 'Morning multi-brand van replenishment',
    items: [
      {
        product_name: 'Nygra Plus Matic Liquid 5kg',
        batch_no: 'BWO-2026-1102',
        expiry_date: '2028-05-15',
        quantity: 40,
        uom: 'psc'
      }
    ]
  });

  const [returnForm, setReturnForm] = useState({
    customer_id: 'VCUST-04',
    van_id: 'VAN-CLT-01',
    invoice_id: 'VINV-DOC-02',
    reason: 'damaged',
    notes: 'Outer carton transit moisture damage',
    items: [
      {
        product_name: 'Nygra Phenyle 1Ltr*2 Combo',
        batch_no: 'BWO-2026-1101',
        quantity: 6,
        unit_price: 165,
        condition: 'damaged',
        reason: 'damaged'
      }
    ]
  });

  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    phone: '',
    city: 'Calicut',
    address: '',
    pincode: '673001',
    gstin: '',
    hub_name: 'Calicut',
    route_id: 'VRT-02',
    price_list_id: 'PL-01',
    credit_limit: 150000
  });

  const [newVanForm, setNewVanForm] = useState({
    van_name: '',
    vehicle_no: '',
    vehicle_type: 'Ashok Leyland Bada Dost Covered Box Van',
    parent_godown: 'Calicut',
    driver_name: '',
    driver_phone: '9847210099',
    sales_executive: '',
    assigned_route: '',
    capacity_boxes: 180
  });

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    mode: 'upi',
    transaction_ref: '',
    notes: 'Collected by Van Sales Executive'
  });

  const [eodNotes, setEodNotes] = useState('');

  const notify = (msg) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(''), 5500);
  };

  // Handler: Single SKU Load into Active Van
  const handleSingleLoad = async (e) => {
    e.preventDefault();
    if (!activeVan) return;
    setSubmitting(true);
    try {
      const unitsQty = Number(loadForm.boxes_qty || 0) * Number(loadForm.pack_size || 12);
      const res = await fetch(apiUrl('/api/van-ops/load'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          van_id: activeVan.id,
          product_name: loadForm.product_name,
          brand: loadForm.brand,
          boxes_qty: Number(loadForm.boxes_qty),
          units_qty: unitsQty,
          pack_size: Number(loadForm.pack_size),
          unit_price: Number(loadForm.unit_price),
          by_user: currentUser?.name || activeVan.sales_executive,
          by_role: currentUser?.role_title || activeVan.parent_godown
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Failed to load stock into van');
      setShowLoadModal(false);
      if (onRefresh) await onRefresh();
      notify(`✅ Loaded ${loadForm.boxes_qty} Boxes (${unitsQty} units) of ${loadForm.product_name} into ${activeVan.vehicle_no} (${out.tx_no})`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: Populate Bulk Load Sheet from an IGDF Despatch Form
  const handlePopulateFromIgdf = (igdfId) => {
    setSelectedIgdfId(igdfId);
    const form = despatchForms.find((f) => f.id === igdfId);
    if (!form) return;
    let parsed = [];
    try {
      parsed = JSON.parse(form.items_json || '[]');
    } catch (e) {
      parsed = [];
    }
    const mapped = CATALOG_28_SKUS.map((cat) => {
      const match = parsed.find(
        (p) =>
          p.sl === cat.sl ||
          p.fgMatch === cat.product_name ||
          p.desc === cat.product_name
      );
      const qtyBoxes = match ? Number(match.received || match.dispatch || 0) : 0;
      return {
        ...cat,
        boxes_qty: qtyBoxes > 0 ? String(qtyBoxes) : ''
      };
    });
    setBulkLoadRows(mapped);
  };

  // Handler: Submit Bulk Multi-SKU Van Load
  const handleBulkLoadSubmit = async (e) => {
    e.preventDefault();
    if (!activeVan) return;
    const lines = bulkLoadRows.filter((r) => Number(r.boxes_qty || 0) > 0);
    if (lines.length === 0) {
      alert('Please enter Box Qty > 0 for at least one SKU.');
      return;
    }
    setSubmitting(true);
    try {
      const igdfDoc = despatchForms.find((f) => f.id === selectedIgdfId);
      const res = await fetch(apiUrl('/api/van-ops/bulk-load'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          van_id: activeVan.id,
          source_ref: igdfDoc ? `IGDF ${igdfDoc.form_no} (${igdfDoc.ship_to})` : 'Multi-SKU Van Load Sheet',
          by_user: currentUser?.name || activeVan.sales_executive,
          by_role: currentUser?.role_title || activeVan.parent_godown,
          items: lines.map((l) => ({
            product_name: l.product_name,
            brand: l.brand,
            uom: l.uom,
            pack_size: l.pack_size,
            unit_price: l.unit_price,
            boxes_qty: Number(l.boxes_qty),
            units_qty: Number(l.boxes_qty) * Number(l.pack_size || 12)
          }))
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Bulk van load failed');
      setShowBulkLoadModal(false);
      if (onRefresh) await onRefresh();
      notify(`✅ Bulk Loaded ${out.count} SKUs into ${activeVan.vehicle_no} under Transfer ${out.transfer_no}`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: Spot Van Sale
  const handleSpotSale = async (e) => {
    e.preventDefault();
    if (!activeVan || !saleForm.van_item_id) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/van-ops/sale'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          van_id: activeVan.id,
          van_item_id: saleForm.van_item_id,
          boxes_qty: Number(saleForm.boxes_qty),
          units_qty: Number(saleForm.units_qty),
          unit_price: Number(saleForm.unit_price),
          customer_name: saleForm.customer_name,
          location_town: saleForm.location_town,
          payment_mode: saleForm.payment_mode,
          channel_type: saleForm.channel_type,
          by_user: currentUser?.name || activeVan.sales_executive,
          by_role: currentUser?.role_title || 'Van Sales Executive'
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Spot sale failed');
      setShowSaleModal(false);
      if (onRefresh) await onRefresh();
      notify(`✅ Billed Spot Van Sale ${out.invoice_no} from ${activeVan.vehicle_no} & synced to Sales & Locations!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: Unload Unsold Van Stock / Log Transit Damage
  const handleUnloadOrDamage = async (e) => {
    e.preventDefault();
    if (!activeVan || !unloadForm.van_item_id) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/van-ops/unload'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          van_id: activeVan.id,
          van_item_id: unloadForm.van_item_id,
          boxes_qty: Number(unloadForm.boxes_qty),
          units_qty: Number(unloadForm.units_qty),
          action_type: unloadForm.action_type,
          notes: unloadForm.notes,
          by_user: currentUser?.name || activeVan.driver_name,
          by_role: currentUser?.role_title || activeVan.parent_godown
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Unload failed');
      setShowUnloadModal(false);
      if (onRefresh) await onRefresh();
      notify(`✅ Processed ${unloadForm.action_type === 'VAN_DAMAGE' ? 'Van Damage Log' : 'Stock Return to Parent Godown'} (${out.tx_no})`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: Create Multi-Item Field Order
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/van-orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderForm)
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Order creation failed');
      setShowOrderModal(false);
      if (onRefresh) await onRefresh();
      notify(`✅ Created Field/Van Order ${out.order_number} & reserved van stock!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: 1-Click Convert Order -> GST Invoice
  const handleConvertOrderToInvoice = async (orderId) => {
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/van-orders/${orderId}/convert-invoice`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Invoice conversion failed');
      if (onRefresh) await onRefresh();
      notify(`✅ Converted Order to GST Tax Invoice ${out.invoice_number}, deducted van stock & dispatched delivery!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: Record Payment against GST Invoice
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/van-invoices/${paymentModalInvoice.id}/payment`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(paymentForm.amount),
          mode: paymentForm.mode,
          transaction_ref: paymentForm.transaction_ref,
          notes: paymentForm.notes,
          collected_by: currentUser?.name || paymentModalInvoice.salesman_name
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Payment failed');
      setPaymentModalInvoice(null);
      if (onRefresh) await onRefresh();
      notify(`✅ Recorded Payment Receipt ${out.receipt_number} (Status: ${out.payment_status.toUpperCase()})`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: 2-Step Dual-Control EOD Step 1 (Godown In-Charge Physical Stock Count)
  const handleEodStep1 = async (van) => {
    const hubMeta = HUB_CONFIG[van.parent_godown] || HUB_CONFIG['Main FG Godown'];
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/van-ops/eod-step1/${van.id}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verified_by: currentUser?.name ? `${currentUser.name} (${currentUser.role_title})` : hubMeta.inCharge,
          notes: eodNotes || `Physical closing stock in ${van.vehicle_no} verified by ${hubMeta.inCharge}`
        })
      });
      if (!res.ok) throw new Error('Step 1 verification failed');
      if (onRefresh) await onRefresh();
      notify(`✅ Step 1 Complete: Physical Van Stock for ${van.vehicle_no} verified by Godown In-Charge!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler: 2-Step Dual-Control EOD Step 2 (Accountant / CFO Cash & UPI Settlement)
  const handleEodStep2Settle = async (van) => {
    const hubMeta = HUB_CONFIG[van.parent_godown] || HUB_CONFIG['Main FG Godown'];
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/van-ops/settle/${van.id}`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountant_name: currentUser?.name ? `${currentUser.name} (${currentUser.role_title})` : hubMeta.accountant,
          notes: eodNotes || `EOD Cash/UPI & GST Invoices verified by ${hubMeta.accountant}`
        })
      });
      if (!res.ok) throw new Error('Step 2 settlement failed');
      if (onRefresh) await onRefresh();
      notify(`✅ Step 2 Complete: Full EOD Cash/UPI & Stock Settlement signed off for ${van.vehicle_no}!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const activeHubConfig =
    selectedHub !== 'All' && HUB_CONFIG[selectedHub]
      ? HUB_CONFIG[selectedHub]
      : activeVan && HUB_CONFIG[activeVan.parent_godown]
      ? HUB_CONFIG[activeVan.parent_godown]
      : HUB_CONFIG['Main FG Godown'];

  const activeVanMetrics = activeVan ? vanMetricsMap[activeVan.id] || {} : {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: 40 }}>
      {/* TOP NOTIFICATION BANNER */}
      {bannerMsg && (
        <div
          style={{
            background: '#ecfdf5',
            border: '1px solid #10b981',
            color: '#065f46',
            padding: '12px 16px',
            borderRadius: 10,
            fontWeight: 700,
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span>{bannerMsg}</span>
          <button
            onClick={() => setBannerMsg('')}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: 800, color: '#065f46' }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ENTERPRISE COMMAND HEADER & 5-STAGE NYGRA VAN ARCHITECTURE PIPELINE */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f3460 100%)',
          color: '#fff',
          borderRadius: 14,
          padding: '20px 22px',
          boxShadow: '0 10px 25px rgba(15,23,42,0.18)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span
                style={{
                  background: '#38bdf8',
                  color: '#0f172a',
                  padding: '3px 10px',
                  borderRadius: 99,
                  fontSize: 11,
                  fontWeight: 900,
                  letterSpacing: 0.6
                }}
              >
                MALABAR MYLEGACY LLP • GSTIN: 32ABXFM7363A1Z4
              </span>
              <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>
                1 Central Factory Godown (Wayanad) + 4 Malabar Branch Hubs + 8 Mobile Van Sub-Warehouses
              </span>
            </div>
            <h2 style={{ margin: '8px 0 4px', fontSize: 22, fontWeight: 900, letterSpacing: -0.3 }}>
              🚐 NYGRA Van Sales, Rolling Sub-Warehouse & Field Distribution Command Center
            </h2>
            <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1', maxWidth: 920 }}>
              Unified 3-Tier Stock-on-Wheels Engine across <strong>77 Finished Goods SKUs (NYGRA, PERINNA, SHILAH, OMOS, PET 5KG, BULK)</strong>,
              real workbook key accounts (<strong>Nesto, Daision 9757, Smile, Jamsheer 8481, Greens Hyper</strong>), IGDF Despatch integration,
              and <strong>2-Step Dual-Control EOD Van Reconciliation</strong>.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowBulkLoadModal(true)}
              style={{
                background: '#38bdf8',
                color: '#0f172a',
                border: 'none',
                borderRadius: 8,
                padding: '9px 14px',
                fontWeight: 800,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              📋 Multi-SKU / IGDF Van Load Sheet
            </button>
            <button
              onClick={() => setShowOrderModal(true)}
              style={{
                background: '#10b981',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '9px 14px',
                fontWeight: 800,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              🛒 + New Field / Van Order
            </button>
            <button
              onClick={() => setShowVanModal(true)}
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: 8,
                padding: '9px 14px',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              🚐 + Register Fleet Van
            </button>
            <button
              onClick={() => setShowPrintManifest(true)}
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: 8,
                padding: '9px 14px',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              🖨️ Print Van Stock Sheet
            </button>
          </div>
        </div>

        {/* 5-STAGE NYGRA VAN ARCHITECTURE PIPELINE */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 10,
            marginTop: 16
          }}
        >
          {[
            {
              step: 'STAGE 1',
              title: 'Factory & Hub Godowns',
              desc: 'Wayanad Main FG Godown + Calicut, Nadapuram, Nilambur & Malappuram Depots',
              meta: '77 FG SKUs • 6 Brands',
              tab: 'cockpit'
            },
            {
              step: 'STAGE 2',
              title: 'IGDF & 3-Tier Stock Load',
              desc: 'Warehouse → Hub → Van Loading with Batch No, Expiry & Carton Conversion',
              meta: `${vanStockTransfers.length} Transfers • ${despatchForms.length} IGDF Sheets`,
              tab: 'transfers'
            },
            {
              step: 'STAGE 3',
              title: 'Van Rolling Warehouse',
              desc: 'Real-time Stored Boxes, Reserved Order Stock & Net Available Units in Van',
              meta: `${fleetTotals.totalBoxes} Boxes (₹${fleetTotals.totalStockValue.toLocaleString('en-IN')})`,
              tab: 'cockpit'
            },
            {
              step: 'STAGE 4',
              title: 'Field Orders & GST Billing',
              desc: 'Price List Slabs, 18% GST Invoices, Spot Van Sales & Live Route Delivery',
              meta: `${vanOrders.length} Orders • ${vanInvoices.length} GST Bills`,
              tab: 'orders'
            },
            {
              step: 'STAGE 5',
              title: '2-Step EOD Reconciliation',
              desc: 'Step 1: In-Charge Physical Van Stock Count → Step 2: Accountant Cash/UPI Audit',
              meta: `₹${fleetTotals.totalUnsettled.toLocaleString('en-IN')} Pending EOD`,
              tab: 'eod'
            }
          ].map((st, idx) => (
            <div
              key={idx}
              onClick={() => setActiveTab(st.tab)}
              style={{
                background: 'rgba(255,255,255,0.07)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 10,
                padding: '10px 12px',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 10, fontWeight: 900, color: '#38bdf8', letterSpacing: 0.7 }}>{st.step}</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#a7f3d0' }}>{st.meta}</span>
              </div>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#fff', marginBottom: 3 }}>{st.title}</div>
              <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.35 }}>{st.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 5-HUB NETWORK FILTER & 7-ROLE GOVERNANCE BAR */}
      <div
        style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
              🏢 Select Parent Godown Hub:
            </span>
            {[
              { id: 'All', label: `🌐 All NYGRA Fleet (${vans.length} Vans)` },
              { id: 'Main FG Godown', label: '🏭 Main FG Godown (Wayanad Hub)' },
              { id: 'Calicut', label: '🏢 Calicut Branch Hub' },
              { id: 'Nadapuram', label: '🏢 Nadapuram Branch Hub' },
              { id: 'Nilambur', label: '🏢 Nilambur Branch Hub' },
              { id: 'Malappuram', label: '🏢 Malappuram Branch Hub' }
            ].map((h) => {
              const active = selectedHub === h.id;
              return (
                <button
                  key={h.id}
                  onClick={() => {
                    setSelectedHub(h.id);
                    const firstVan = h.id === 'All' ? vans[0] : vans.find((v) => v.parent_godown === h.id);
                    if (firstVan) setSelectedVanId(firstVan.id);
                  }}
                  style={{
                    padding: '7px 13px',
                    borderRadius: 8,
                    border: active ? '2px solid #0284c7' : '1px solid #cbd5e1',
                    background: active ? '#e0f2fe' : '#f8fafc',
                    color: active ? '#0369a1' : '#334155',
                    fontWeight: active ? 800 : 600,
                    fontSize: 12,
                    cursor: 'pointer'
                  }}
                >
                  {h.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
            <div>
              <span style={{ color: '#64748b' }}>Stored in Vans: </span>
              <strong style={{ color: '#0f172a' }}>
                {fleetTotals.totalBoxes} Boxes ({fleetTotals.totalUnits.toLocaleString('en-IN')} Units)
              </strong>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Van Stock Value: </span>
              <strong style={{ color: '#0284c7' }}>₹{fleetTotals.totalStockValue.toLocaleString('en-IN')}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Van Revenue: </span>
              <strong style={{ color: '#059669' }}>₹{fleetTotals.totalSpotAndInvoiceRev.toLocaleString('en-IN')}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b' }}>Pending EOD Cash: </span>
              <strong style={{ color: '#d97706' }}>₹{fleetTotals.totalUnsettled.toLocaleString('en-IN')}</strong>
            </div>
          </div>
        </div>

        {/* HUB 7-ROLE GOVERNANCE STRIP */}
        <div
          style={{
            background: activeHubConfig.bg,
            border: `1px solid ${activeHubConfig.border}`,
            borderRadius: 10,
            padding: '10px 14px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 10,
            fontSize: 11.5
          }}
        >
          <div>
            <div style={{ fontWeight: 800, color: activeHubConfig.color }}>{activeHubConfig.title}</div>
            <div style={{ color: '#475569', fontSize: 11 }}>{activeHubConfig.location}</div>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: 10.5 }}>Hub / Branch Manager</span>
            <strong style={{ color: '#0f172a' }}>{activeHubConfig.manager}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: 10.5 }}>Step 1 Stock Verifier (In-Charge)</span>
            <strong style={{ color: '#0f172a' }}>{activeHubConfig.inCharge}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: 10.5 }}>Step 2 Cash/GST Auditor (Accounts)</span>
            <strong style={{ color: '#0f172a' }}>{activeHubConfig.accountant}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: 10.5 }}>Assigned Van Crew (Sales & Drivers)</span>
            <strong style={{ color: '#0f172a' }}>{activeHubConfig.salesExec}</strong>
          </div>
        </div>
      </div>

      {/* INTERACTIVE FLEET CARDS (SELECT ANY VAN TO INSPECT OR OPERATE) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(275px, 1fr))',
          gap: 12
        }}
      >
        {filteredVans.map((van) => {
          const m = vanMetricsMap[van.id] || {};
          const isSelected = activeVan && activeVan.id === van.id;
          const hubStyle = HUB_CONFIG[van.parent_godown] || HUB_CONFIG['Main FG Godown'];
          return (
            <div
              key={van.id}
              onClick={() => setSelectedVanId(van.id)}
              style={{
                background: isSelected ? '#f0f9ff' : '#fff',
                border: isSelected ? `2.5px solid ${hubStyle.color}` : '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '13px 15px',
                cursor: 'pointer',
                boxShadow: isSelected ? '0 6px 18px rgba(2,132,199,0.12)' : '0 1px 3px rgba(0,0,0,0.04)',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span
                    style={{
                      background: hubStyle.color,
                      color: '#fff',
                      fontWeight: 900,
                      fontSize: 11.5,
                      padding: '2px 8px',
                      borderRadius: 6
                    }}
                  >
                    {van.vehicle_no}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#475569' }}>{van.van_code}</span>
                </div>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background:
                      van.status?.includes('Settled') ? '#dcfce7' :
                      van.status?.includes('Step 1') ? '#dbeafe' :
                      van.status?.includes('Pending') ? '#fef3c7' : '#e0f2fe',
                    color:
                      van.status?.includes('Settled') ? '#166534' :
                      van.status?.includes('Step 1') ? '#1e40af' :
                      van.status?.includes('Pending') ? '#92400e' : '#0369a1'
                  }}
                >
                  {van.status}
                </span>
              </div>

              <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a', marginBottom: 2 }}>{van.van_name}</div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 8 }}>
                🏢 <strong>{van.parent_godown}</strong> • 👨‍✈️ {van.driver_name} • 🧑‍💼 {van.sales_executive}
              </div>

              {/* Capacity Bar */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                  <span style={{ color: '#475569', fontWeight: 700 }}>
                    📦 Stored: {m.storedBoxes || 0} / {van.capacity_boxes} Boxes ({m.skuCount || 0} SKUs)
                  </span>
                  <span style={{ fontWeight: 800, color: hubStyle.color }}>{m.utilizationPct || 0}%</span>
                </div>
                <div style={{ height: 6, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${m.utilizationPct || 0}%`,
                      height: '100%',
                      background: m.utilizationPct > 85 ? '#f59e0b' : hubStyle.color
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 6,
                  paddingTop: 8,
                  borderTop: '1px dashed #e2e8f0',
                  fontSize: 11
                }}
              >
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Van Stock Value</span>
                  <strong style={{ color: '#0f172a' }}>₹{(m.storedValue || 0).toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Billed Sales</span>
                  <strong style={{ color: '#059669' }}>₹{(m.revenue || 0).toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Unsettled Cash</span>
                  <strong style={{ color: m.unsettledCash > 0 ? '#d97706' : '#10b981' }}>
                    ₹{(m.unsettledCash || 0).toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 8-TAB UNIFIED NAVIGATION BAR */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          flexWrap: 'wrap',
          background: '#f1f5f9',
          padding: 6,
          borderRadius: 12,
          border: '1px solid #cbd5e1'
        }}
      >
        {[
          { id: 'cockpit', label: `🚐 1. Van Stock-on-Wheels (${activeVan?.vehicle_no || 'Van'})` },
          { id: 'transfers', label: `🔄 2. 3-Tier Transfers & IGDF (${vanStockTransfers.length})` },
          { id: 'orders', label: `🛒 3. Field Orders & Invoice Convert (${vanOrders.length})` },
          { id: 'invoices', label: `🧾 4. GST Invoices & Receipts (${vanInvoices.length})` },
          { id: 'deliveries', label: `🚚 5. Live Deliveries & Returns (${vanDeliveries.length + vanReturns.length})` },
          { id: 'customers', label: `👥 6. Key Accounts, Routes & Pricing (${vanCustomers.length})` },
          { id: 'eod', label: `⚖️ 7. 2-Step EOD Van Reconciliation` },
          { id: 'tracking', label: `📍 8. GPS, Attendance & Hub Keys (${vanHubCredentials.length})` }
        ].map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '9px 13px',
                borderRadius: 8,
                border: 'none',
                background: active ? '#0f172a' : 'transparent',
                color: active ? '#fff' : '#334155',
                fontWeight: active ? 800 : 600,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: VAN COCKPIT & ON-BOARD STORED STOCK ("STOCK-ON-WHEELS")
         ===================================================================== */}
      {activeTab === 'cockpit' && activeVan && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Selected Van Cockpit Header */}
          <div
            style={{
              background: '#fff',
              border: '1px solid #cbd5e1',
              borderRadius: 12,
              padding: '16px 18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  style={{
                    background: '#0284c7',
                    color: '#fff',
                    padding: '4px 10px',
                    borderRadius: 6,
                    fontWeight: 900,
                    fontSize: 13
                  }}
                >
                  {activeVan.vehicle_no}
                </span>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                  {activeVan.van_name} — Stored On-Board Inventory
                </h3>
                <span style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>
                  (Parent Hub: <strong>{activeVan.parent_godown}</strong> • Route: <strong>{activeVan.assigned_route}</strong>)
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                👨‍✈️ Driver: <strong>{activeVan.driver_name}</strong> ({activeVan.driver_phone}) • 🧑‍💼 Sales Executive:{' '}
                <strong>{activeVan.sales_executive}</strong> • 🧾 Accountant: <strong>{activeVan.accountant_name}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                onClick={() => setShowLoadModal(true)}
                style={{
                  background: '#0284c7',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 13px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                📥 + Load Single SKU
              </button>
              <button
                onClick={() => setShowBulkLoadModal(true)}
                style={{
                  background: '#0f172a',
                  color: '#38bdf8',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 13px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                📋 Bulk / IGDF Van Load
              </button>
              <button
                onClick={() => {
                  const firstItem = activeVanItems[0];
                  if (firstItem) {
                    setSaleForm((prev) => ({
                      ...prev,
                      van_item_id: firstItem.id,
                      unit_price: firstItem.unit_price,
                      boxes_qty: 1,
                      units_qty: firstItem.pack_size || 12
                    }));
                  }
                  setShowSaleModal(true);
                }}
                style={{
                  background: '#059669',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 13px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                ⚡ Spot Van Sale
              </button>
              <button
                onClick={() => {
                  const firstItem = activeVanItems[0];
                  if (firstItem) {
                    setUnloadForm((prev) => ({
                      ...prev,
                      van_item_id: firstItem.id,
                      boxes_qty: 1,
                      units_qty: firstItem.pack_size || 12
                    }));
                  }
                  setShowUnloadModal(true);
                }}
                style={{
                  background: '#f59e0b',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 13px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                📤 Unload / Damage
              </button>
            </div>
          </div>

          {/* Brand Filter Pills & Search */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: '#475569' }}>Filter Brand:</span>
              {['ALL', 'NYGRA', 'PERINNA', 'SHILAH', 'OMOS', 'PET 5KG', 'BULK'].map((b) => {
                const active = brandFilter === b;
                return (
                  <button
                    key={b}
                    onClick={() => setBrandFilter(b)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: 99,
                      border: active ? '2px solid #0f172a' : '1px solid #cbd5e1',
                      background: active ? '#0f172a' : '#fff',
                      color: active ? '#fff' : '#334155',
                      fontWeight: 800,
                      fontSize: 11,
                      cursor: 'pointer'
                    }}
                  >
                    {b}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              placeholder="🔍 Search Van SKU, Product or Batch No..."
              value={stockSearch}
              onChange={(e) => setStockSearch(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                fontSize: 12,
                minWidth: 260
              }}
            />
          </div>

          {/* Stored On-Board Inventory Table */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px' }}>SKU & Batch</th>
                  <th style={{ padding: '10px 12px' }}>Finished Good Product</th>
                  <th style={{ padding: '10px 12px' }}>Brand</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Parent Godown Stock</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Opening</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', color: '#0284c7' }}>+ Loaded</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', color: '#059669' }}>- Sold</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', color: '#d97706' }}>- Ret/Dmg</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', color: '#7c3aed' }}>Reserved</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', background: '#f0f9ff' }}>Net Stored in Van</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Unit Price</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>On-Board Value</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>Quick Actions</th>
                </tr>
              </thead>
              <tbody>
                {activeVanItems.map((it) => {
                  const bStyle = BRAND_COLORS[it.brand] || BRAND_COLORS.NYGRA;
                  return (
                    <tr key={it.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{it.sku}</div>
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>
                          Batch: {it.batch_no || 'BWO-2026-1101'} • Exp: {it.expiry_date || '2028-05'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{it.product_name}</div>
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>
                          Pack: {it.pack_size} {it.uom}/Box • GST: {it.gst_rate || 18}%
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            background: bStyle.bg,
                            color: bStyle.color,
                            border: `1px solid ${bStyle.border}`,
                            padding: '2px 8px',
                            borderRadius: 99,
                            fontWeight: 800,
                            fontSize: 10.5
                          }}
                        >
                          {it.brand}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#475569' }}>
                        {it.parentStock.toLocaleString('en-IN')} {it.uom}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{it.opening_qty}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#0284c7' }}>
                        +{it.loaded_qty}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#059669' }}>
                        -{it.sold_qty}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: '#d97706' }}>
                        -{Number(it.returned_qty || 0) + Number(it.damaged_qty || 0)}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#7c3aed' }}>
                        {it.reserved}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', background: '#f0f9ff' }}>
                        <div style={{ fontWeight: 900, color: '#0369a1', fontSize: 13 }}>
                          {it.available} {it.uom}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#0284c7', fontWeight: 700 }}>
                          ({it.availableBoxes} Boxes)
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>₹{it.unit_price}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                        ₹{it.stockValue.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 5, justifyContent: 'center' }}>
                          <button
                            onClick={() => {
                              setSaleForm((prev) => ({
                                ...prev,
                                van_item_id: it.id,
                                unit_price: it.unit_price,
                                boxes_qty: 1,
                                units_qty: it.pack_size || 12
                              }));
                              setShowSaleModal(true);
                            }}
                            style={{
                              background: '#dcfce7',
                              color: '#166534',
                              border: '1px solid #86efac',
                              borderRadius: 6,
                              padding: '4px 8px',
                              fontWeight: 800,
                              fontSize: 11,
                              cursor: 'pointer'
                            }}
                          >
                            ⚡ Sell
                          </button>
                          <button
                            onClick={() => {
                              setUnloadForm((prev) => ({
                                ...prev,
                                van_item_id: it.id,
                                boxes_qty: 1,
                                units_qty: it.pack_size || 12,
                                action_type: 'UNLOAD_TO_GODOWN'
                              }));
                              setShowUnloadModal(true);
                            }}
                            style={{
                              background: '#fef3c7',
                              color: '#92400e',
                              border: '1px solid #fde68a',
                              borderRadius: 6,
                              padding: '4px 8px',
                              fontWeight: 700,
                              fontSize: 11,
                              cursor: 'pointer'
                            }}
                          >
                            📤 Return
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Selected Van's Recent Load / Spot Sale / Unload Ledger */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              📜 Live Van Load, Spot Billing & Return Ledger — {activeVan.vehicle_no}
            </h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px' }}>Ref / Bill No</th>
                    <th style={{ padding: '8px 10px' }}>Date</th>
                    <th style={{ padding: '8px 10px' }}>Operation</th>
                    <th style={{ padding: '8px 10px' }}>Product & Brand</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Boxes / Units</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Amount</th>
                    <th style={{ padding: '8px 10px' }}>Customer / Godown Bay</th>
                    <th style={{ padding: '8px 10px' }}>Payment & EOD Status</th>
                  </tr>
                </thead>
                <tbody>
                  {vanTx
                    .filter((t) => t.van_id === activeVan.id)
                    .map((t) => (
                      <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 10px', fontWeight: 800 }}>{t.tx_no}</td>
                        <td style={{ padding: '8px 10px' }}>{t.tx_date}</td>
                        <td style={{ padding: '8px 10px' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 99,
                              fontSize: 10.5,
                              fontWeight: 800,
                              background:
                                t.tx_type === 'LOAD_FROM_GODOWN' ? '#dbeafe' :
                                t.tx_type === 'VAN_SPOT_SALE' ? '#dcfce7' : '#fef3c7',
                              color:
                                t.tx_type === 'LOAD_FROM_GODOWN' ? '#1e40af' :
                                t.tx_type === 'VAN_SPOT_SALE' ? '#166534' : '#92400e'
                            }}
                          >
                            {t.tx_type}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', fontWeight: 700 }}>
                          {t.product_name} <span style={{ color: '#64748b', fontSize: 11 }}>({t.brand})</span>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>
                          {t.boxes_qty} Boxes ({t.units_qty} {t.uom})
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800 }}>
                          ₹{Number(t.total_amount || 0).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <strong>{t.customer_or_party}</strong> • {t.location_town}
                        </td>
                        <td style={{ padding: '8px 10px' }}>
                          <span style={{ fontWeight: 700 }}>{t.payment_mode}</span> •{' '}
                          <span
                            style={{
                              color: (t.settlement_status || '').includes('Pending') ? '#d97706' : '#059669',
                              fontWeight: 800
                            }}
                          >
                            {t.settlement_status}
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

      {/* =====================================================================
          TAB 2: 3-TIER STOCK TRANSFERS & IGDF DESPATCH INTEGRATION
         ===================================================================== */}
      {activeTab === 'transfers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
                🔄 3-Tier Stock Assignment & IGDF Van Loading Pipeline
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>
                Tracks <strong>1. Warehouse → Branch Hub</strong>, <strong>2. Hub → Hub</strong>, and{' '}
                <strong>3. Hub → Salesman Mobile Van</strong> batch transfers + direct loading from{' '}
                <strong>Malabar Mylegacy 28-SKU IGDF Despatch Sheets</strong>.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => setShowBulkLoadModal(true)}
                style={{
                  background: '#0284c7',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 14px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                📋 Load Van from 28-SKU IGDF Sheet
              </button>
              <button
                onClick={() => setShowTransferModal(true)}
                style={{
                  background: '#0f172a',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 14px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer'
                }}
              >
                + New 3-Tier Stock Transfer
              </button>
            </div>
          </div>

          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px' }}>Transfer No</th>
                  <th style={{ padding: '10px 12px' }}>Tier Type</th>
                  <th style={{ padding: '10px 12px' }}>Source Hub</th>
                  <th style={{ padding: '10px 12px' }}>Destination Hub / Van</th>
                  <th style={{ padding: '10px 12px' }}>Line Items & Batches</th>
                  <th style={{ padding: '10px 12px' }}>Requested / Approved By</th>
                  <th style={{ padding: '10px 12px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {vanStockTransfers.map((tr) => {
                  let items = [];
                  try {
                    items = JSON.parse(tr.items_json || '[]');
                  } catch (e) {
                    items = [];
                  }
                  return (
                    <tr key={tr.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 800 }}>
                        {tr.transfer_no}
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>{tr.created_at}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontWeight: 800,
                            fontSize: 10.5,
                            background: tr.transfer_type === 'warehouse_to_hub' ? '#ede9fe' : '#e0f2fe',
                            color: tr.transfer_type === 'warehouse_to_hub' ? '#5b21b6' : '#0369a1'
                          }}
                        >
                          {tr.transfer_type.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', fontWeight: 700 }}>{tr.from_hub}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 800, color: '#0284c7' }}>{tr.to_hub_or_van}</td>
                      <td style={{ padding: '10px 12px' }}>
                        {items.map((it, idx) => (
                          <div key={idx} style={{ fontSize: 11.5 }}>
                            • <strong>{it.product_name}</strong> — {it.quantity} {it.uom} (Batch: {it.batch_no})
                          </div>
                        ))}
                        {tr.notes && <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>Note: {tr.notes}</div>}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        Req: <strong>{tr.requested_by}</strong>
                        <br />
                        App: <strong>{tr.approved_by}</strong>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            background: tr.status === 'completed' ? '#dcfce7' : '#fef3c7',
                            color: tr.status === 'completed' ? '#166534' : '#92400e',
                            padding: '3px 8px',
                            borderRadius: 99,
                            fontWeight: 800,
                            fontSize: 10.5
                          }}
                        >
                          {tr.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: FIELD ORDERS & 1-CLICK GST INVOICE CONVERSION
         ===================================================================== */}
      {activeTab === 'orders' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
                🛒 Field & Van Sales Orders (With 1-Click GST Invoice Conversion)
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748b' }}>
                Confirmed orders reserve stock inside the assigned Van. Clicking <strong>Convert to GST Invoice →</strong>{' '}
                generates the tax invoice, deducts stored van stock, updates customer credit balance, and dispatches delivery.
              </p>
            </div>
            <button
              onClick={() => setShowOrderModal(true)}
              style={{
                background: '#10b981',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '9px 15px',
                fontWeight: 800,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              + Create Multi-Item Van Order
            </button>
          </div>

          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px' }}>Order No</th>
                  <th style={{ padding: '10px 12px' }}>Customer Account</th>
                  <th style={{ padding: '10px 12px' }}>Hub & Van</th>
                  <th style={{ padding: '10px 12px' }}>Line Items</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Subtotal / Disc</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>18% GST</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Amount</th>
                  <th style={{ padding: '10px 12px' }}>Order Status</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {vanOrders.map((ord) => {
                  let items = [];
                  try {
                    items = JSON.parse(ord.items_json || '[]');
                  } catch (e) {
                    items = [];
                  }
                  return (
                    <tr key={ord.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 800 }}>
                        {ord.order_number}
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>{ord.created_at}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{ord.customer_name}</div>
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>{ord.customer_city} • {ord.customer_phone}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <strong>{ord.hub_name}</strong>
                        <div style={{ fontSize: 11, color: '#0284c7', fontWeight: 700 }}>
                          {ord.vehicle_no} • {ord.salesman_name}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        {items.map((it, idx) => (
                          <div key={idx} style={{ fontSize: 11.5 }}>
                            • <strong>{it.product_name}</strong> × {it.quantity} @ ₹{it.unit_price}
                          </div>
                        ))}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                        ₹{Number(ord.subtotal || 0).toLocaleString('en-IN')}
                        <div style={{ fontSize: 10.5, color: '#dc2626' }}>-₹{ord.discount_amount} Disc</div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                        ₹{Number(ord.tax_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 900, color: '#0f172a' }}>
                        ₹{Number(ord.total_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            padding: '3px 9px',
                            borderRadius: 99,
                            fontWeight: 800,
                            fontSize: 10.5,
                            background: ord.status === 'invoiced' ? '#dcfce7' : '#dbeafe',
                            color: ord.status === 'invoiced' ? '#166534' : '#1e40af'
                          }}
                        >
                          {ord.status.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        {ord.status !== 'invoiced' ? (
                          <button
                            disabled={submitting}
                            onClick={() => handleConvertOrderToInvoice(ord.id)}
                            style={{
                              background: '#0284c7',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 6,
                              padding: '6px 10px',
                              fontWeight: 800,
                              fontSize: 11,
                              cursor: 'pointer'
                            }}
                          >
                            Convert to GST Invoice →
                          </button>
                        ) : (
                          <span style={{ fontSize: 11, color: '#059669', fontWeight: 800 }}>✓ Invoiced</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: GST INVOICES, PAYMENT RECEIPTS & PRINTABLE GST BILL
         ===================================================================== */}
      {activeTab === 'invoices' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, overflowX: 'auto' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
                🧾 GST Tax Invoices & Payment Collection Register
              </h3>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#059669' }}>
                Collection Rate: {fleetTotals.collectionRate}% (₹{fleetTotals.totalCollectedAmount.toLocaleString('en-IN')} / ₹{fleetTotals.totalInvoicedAmount.toLocaleString('en-IN')})
              </span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px' }}>Invoice No</th>
                  <th style={{ padding: '10px 12px' }}>Customer</th>
                  <th style={{ padding: '10px 12px' }}>Hub & Van</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Bill (Incl. GST)</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Balance Due</th>
                  <th style={{ padding: '10px 12px' }}>Status</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vanInvoices.map((inv) => {
                  const balance = Math.max(0, +(Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)).toFixed(2));
                  return (
                    <tr key={inv.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 800 }}>
                        {inv.invoice_number}
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>Order: {inv.order_number} • {inv.invoice_date}</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontWeight: 800 }}>{inv.customer_name}</td>
                      <td style={{ padding: '10px 12px' }}>
                        {inv.hub_name} • <strong>{inv.vehicle_no}</strong>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800 }}>
                        ₹{Number(inv.total_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: '#059669', fontWeight: 800 }}>
                        ₹{Number(inv.paid_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: balance > 0 ? '#dc2626' : '#64748b', fontWeight: 800 }}>
                        ₹{balance.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 99,
                            fontWeight: 800,
                            fontSize: 10.5,
                            background: inv.payment_status === 'paid' ? '#dcfce7' : inv.payment_status === 'partial' ? '#fef3c7' : '#fee2e2',
                            color: inv.payment_status === 'paid' ? '#166534' : inv.payment_status === 'partial' ? '#92400e' : '#991b1b'
                          }}
                        >
                          {inv.payment_status.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                          {balance > 0 && (
                            <button
                              onClick={() => {
                                setPaymentModalInvoice(inv);
                                setPaymentForm({
                                  amount: String(balance),
                                  mode: 'upi',
                                  transaction_ref: `UPI-${Math.floor(100000 + Math.random() * 900000)}`,
                                  notes: 'Collected on route delivery'
                                });
                              }}
                              style={{
                                background: '#059669',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 6,
                                padding: '5px 9px',
                                fontWeight: 800,
                                fontSize: 11,
                                cursor: 'pointer'
                              }}
                            >
                              💳 Record Payment
                            </button>
                          )}
                          <button
                            onClick={() => setPreviewInvoice(inv)}
                            style={{
                              background: '#f1f5f9',
                              color: '#0f172a',
                              border: '1px solid #cbd5e1',
                              borderRadius: 6,
                              padding: '5px 9px',
                              fontWeight: 700,
                              fontSize: 11,
                              cursor: 'pointer'
                            }}
                          >
                            🖨️ View GST Bill
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Payment Receipts Ledger */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 800 }}>💳 Payment Receipts History ({vanPayments.length})</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px' }}>Receipt No</th>
                  <th style={{ padding: '8px 10px' }}>Invoice No</th>
                  <th style={{ padding: '8px 10px' }}>Customer</th>
                  <th style={{ padding: '8px 10px' }}>Mode & Ref</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Amount Collected</th>
                  <th style={{ padding: '8px 10px' }}>Collected By</th>
                </tr>
              </thead>
              <tbody>
                {vanPayments.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 800 }}>{p.receipt_number}</td>
                    <td style={{ padding: '8px 10px', fontWeight: 700 }}>{p.invoice_number}</td>
                    <td style={{ padding: '8px 10px' }}>{p.customer_name}</td>
                    <td style={{ padding: '8px 10px' }}>
                      <strong>{p.mode.toUpperCase()}</strong> ({p.transaction_ref})
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: '#059669' }}>
                      ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '8px 10px' }}>{p.collected_by} • {p.payment_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 5: LIVE DELIVERIES & RETURNS / DAMAGE GRADING
         ===================================================================== */}
      {activeTab === 'deliveries' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 16 }}>
          {/* Live Deliveries */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 900 }}>
              🚚 Live Route Deliveries ({vanDeliveries.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {vanDeliveries.map((d) => (
                <div key={d.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{d.delivery_number} • {d.customer_name}</strong>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 99,
                        fontSize: 10.5,
                        fontWeight: 800,
                        background: d.status === 'delivered' ? '#dcfce7' : '#dbeafe',
                        color: d.status === 'delivered' ? '#166534' : '#1e40af'
                      }}
                    >
                      {d.status.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                    📍 {d.delivery_address}, {d.delivery_city} • Van: <strong>{d.vehicle_no}</strong> ({d.assigned_to})
                  </div>
                  {d.status !== 'delivered' && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        onClick={async () => {
                          await fetch(apiUrl(`/api/van-deliveries/${d.id}/status`), {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: 'delivered' })
                          });
                          if (onRefresh) await onRefresh();
                          notify(`✅ Marked Delivery ${d.delivery_number} as Delivered!`);
                        }}
                        style={{
                          background: '#059669',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 6,
                          padding: '5px 10px',
                          fontWeight: 800,
                          fontSize: 11,
                          cursor: 'pointer'
                        }}
                      >
                        ✓ Mark Delivered
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Product Returns & Damage Grading */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900 }}>
                ↩️ Sales Returns & Damage Credit Notes ({vanReturns.length})
              </h3>
              <button
                onClick={() => setShowReturnModal(true)}
                style={{
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '6px 10px',
                  fontWeight: 800,
                  fontSize: 11,
                  cursor: 'pointer'
                }}
              >
                + Log Return
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {vanReturns.map((r) => (
                <div key={r.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{r.return_number} • {r.customer_name}</strong>
                    <span style={{ fontWeight: 800, color: '#dc2626' }}>₹{r.total_amount}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                    Reason: <strong>{r.reason.toUpperCase()}</strong> • Status: <strong>{r.status.toUpperCase()}</strong> • {r.notes}
                  </div>
                  {r.status !== 'processed' && (
                    <button
                      onClick={async () => {
                        await fetch(apiUrl(`/api/van-returns/${r.id}/status`), {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ status: 'processed' })
                        });
                        if (onRefresh) await onRefresh();
                        notify(`✅ Processed Return ${r.return_number} & issued Credit Note!`);
                      }}
                      style={{
                        marginTop: 8,
                        background: '#0284c7',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 6,
                        padding: '5px 10px',
                        fontWeight: 800,
                        fontSize: 11,
                        cursor: 'pointer'
                      }}
                    >
                      Process Credit Note & Sync Van Stock
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 6: KEY ACCOUNTS, ROUTES & TIERED PRICE LISTS
         ===================================================================== */}
      {activeTab === 'customers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Price Lists Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {vanPriceLists.map((pl) => (
              <div
                key={pl.id}
                style={{
                  background: '#fff',
                  border: pl.is_default ? '2px solid #0284c7' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{pl.name}</strong>
                  <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 800 }}>
                    {pl.discount_pct}% Slab Disc
                  </span>
                </div>
                <p style={{ fontSize: 11.5, color: '#64748b', margin: '6px 0 0' }}>{pl.description}</p>
              </div>
            ))}
          </div>

          {/* Customer Master Table + Quick Add */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 900 }}>
              👥 NYGRA Key Accounts, Hypermarkets & Route Wholesale Partners ({vanCustomers.length})
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '9px 10px' }}>Customer / Key Account</th>
                    <th style={{ padding: '9px 10px' }}>Hub & Assigned Route</th>
                    <th style={{ padding: '9px 10px' }}>Price List Slab</th>
                    <th style={{ padding: '9px 10px', textAlign: 'right' }}>Credit Limit</th>
                    <th style={{ padding: '9px 10px', textAlign: 'right' }}>Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  {vanCustomers.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '9px 10px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{c.name}</div>
                        <div style={{ fontSize: 10.5, color: '#64748b' }}>
                          GSTIN: {c.gstin || 'Unregistered'} • {c.city} ({c.phone})
                        </div>
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <strong>{c.hub_name}</strong>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{c.route_name}</div>
                      </td>
                      <td style={{ padding: '9px 10px', fontWeight: 700, color: '#0284c7' }}>{c.price_list_name}</td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700 }}>
                        ₹{Number(c.credit_limit || 0).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 800, color: c.outstanding_amount > 0 ? '#d97706' : '#059669' }}>
                        ₹{Number(c.outstanding_amount || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 7: 2-STEP DUAL-CONTROL EOD VAN RECONCILIATION & CFO AUDIT
         ===================================================================== */}
      {activeTab === 'eod' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 900 }}>
              ⚖️ 2-Step Dual-Control End-of-Day (EOD) Van Stock & Cash Reconciliation
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: '#475569' }}>
              Enforces Malabar Mylegacy LLP Segregation of Duties: <strong>Step 1 (Godown In-Charge)</strong> physically
              verifies unsold boxes remaining inside the van; <strong>Step 2 (Branch / CFO Accountant)</strong> reconciles
              Cash + UPI + Credit invoices before closing the daily van trip.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
              {filteredVans.map((v) => {
                const m = vanMetricsMap[v.id] || {};
                const hubMeta = HUB_CONFIG[v.parent_godown] || HUB_CONFIG['Main FG Godown'];
                const step1Done = Boolean(v.eod_stock_verified_by) || v.status?.includes('Step 1') || v.status?.includes('Settled');
                const step2Done = Boolean(v.eod_cash_verified_by) || v.status?.includes('Settled');

                return (
                  <div
                    key={v.id}
                    style={{
                      border: step2Done ? '2px solid #10b981' : '1px solid #cbd5e1',
                      borderRadius: 12,
                      padding: 15,
                      background: step2Done ? '#f0fdf4' : '#fff'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: 14, color: '#0f172a' }}>
                        {v.vehicle_no} — {v.van_name}
                      </strong>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 99,
                          background: step2Done ? '#dcfce7' : step1Done ? '#dbeafe' : '#fef3c7',
                          color: step2Done ? '#166534' : step1Done ? '#1e40af' : '#92400e'
                        }}
                      >
                        {v.status}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: '#475569', marginBottom: 10 }}>
                      Hub: <strong>{v.parent_godown}</strong> • Driver: <strong>{v.driver_name}</strong> • Salesman:{' '}
                      <strong>{v.sales_executive}</strong>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr 1fr',
                        gap: 8,
                        background: '#f8fafc',
                        padding: 10,
                        borderRadius: 8,
                        fontSize: 11.5,
                        marginBottom: 12
                      }}
                    >
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Closing Van Stock</span>
                        <strong>{m.storedBoxes} Boxes ({m.storedUnits} u)</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Today Billed</span>
                        <strong style={{ color: '#059669' }}>₹{(m.revenue || 0).toLocaleString('en-IN')}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: 10 }}>Unsettled Cash/UPI</span>
                        <strong style={{ color: m.unsettledCash > 0 ? '#d97706' : '#059669' }}>
                          ₹{(m.unsettledCash || 0).toLocaleString('en-IN')}
                        </strong>
                      </div>
                    </div>

                    {/* Step 1 & Step 2 Verification Controls */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: step1Done ? '#dcfce7' : '#f1f5f9'
                        }}
                      >
                        <div style={{ fontSize: 11.5 }}>
                          <strong>Step 1: Physical Van Stock Count</strong>
                          <div style={{ fontSize: 10.5, color: '#475569' }}>
                            {v.eod_stock_verified_by
                              ? `✓ Verified by ${v.eod_stock_verified_by} (${v.eod_stock_verified_at})`
                              : `Assigned: ${hubMeta.inCharge}`}
                          </div>
                        </div>
                        <button
                          disabled={submitting}
                          onClick={() => handleEodStep1(v)}
                          style={{
                            background: step1Done ? '#15803d' : '#0284c7',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 6,
                            padding: '6px 10px',
                            fontWeight: 800,
                            fontSize: 11,
                            cursor: 'pointer'
                          }}
                        >
                          {step1Done ? '✓ Re-Verify Stock' : 'Verify Van Stock'}
                        </button>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: step2Done ? '#dcfce7' : '#f1f5f9'
                        }}
                      >
                        <div style={{ fontSize: 11.5 }}>
                          <strong>Step 2: Cash / UPI & GST Bill Settlement</strong>
                          <div style={{ fontSize: 10.5, color: '#475569' }}>
                            {v.eod_cash_verified_by
                              ? `✓ Settled by ${v.eod_cash_verified_by} (${v.eod_cash_verified_at})`
                              : `Assigned: ${hubMeta.accountant}`}
                          </div>
                        </div>
                        <button
                          disabled={submitting}
                          onClick={() => handleEodStep2Settle(v)}
                          style={{
                            background: '#059669',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 6,
                            padding: '6px 10px',
                            fontWeight: 800,
                            fontSize: 11,
                            cursor: 'pointer'
                          }}
                        >
                          {step2Done ? '✓ Settled' : 'Settle Cash & EOD'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 8: GPS TRACKING, ATTENDANCE & HUB MOBILE APP CREDENTIALS
         ===================================================================== */}
      {activeTab === 'tracking' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hub Mobile App Credentials */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 900 }}>
              🔑 Hub & Van Mobile App API Credentials ({vanHubCredentials.length} Operational Hubs)
            </h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '9px 10px' }}>Hub Name & Type</th>
                  <th style={{ padding: '9px 10px' }}>Hub Manager</th>
                  <th style={{ padding: '9px 10px' }}>Login Username</th>
                  <th style={{ padding: '9px 10px' }}>Mobile App API Key</th>
                  <th style={{ padding: '9px 10px' }}>Status</th>
                  <th style={{ padding: '9px 10px', textAlign: 'center' }}>Controls</th>
                </tr>
              </thead>
              <tbody>
                {vanHubCredentials.map((cred) => {
                  const visible = showApiKeys[cred.id];
                  return (
                    <tr key={cred.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '9px 10px', fontWeight: 800 }}>
                        {cred.hub_name} ({cred.hub_type})
                      </td>
                      <td style={{ padding: '9px 10px' }}>{cred.manager_name}</td>
                      <td style={{ padding: '9px 10px', fontFamily: 'monospace', fontWeight: 700 }}>{cred.username}</td>
                      <td style={{ padding: '9px 10px', fontFamily: 'monospace' }}>
                        {visible ? cred.api_key : '••••••••••••••••••••••••'}
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 99,
                            fontSize: 10.5,
                            fontWeight: 800,
                            background: cred.is_active ? '#dcfce7' : '#fee2e2',
                            color: cred.is_active ? '#166534' : '#991b1b'
                          }}
                        >
                          {cred.is_active ? 'ACTIVE' : 'DISABLED'}
                        </span>
                      </td>
                      <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                          <button
                            onClick={() => setShowApiKeys((p) => ({ ...p, [cred.id]: !p[cred.id] }))}
                            style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', cursor: 'pointer', fontSize: 11 }}
                          >
                            {visible ? '🙈 Hide' : '👁️ Show'}
                          </button>
                          <button
                            onClick={async () => {
                              await fetch(apiUrl(`/api/van-hub-credentials/${cred.id}`), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ action: 'regenerate' })
                              });
                              if (onRefresh) await onRefresh();
                              notify(`✅ Regenerated API Key for ${cred.hub_name}`);
                            }}
                            style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', cursor: 'pointer', fontSize: 11 }}
                          >
                            🔄 Regenerate
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* GPS Breadcrumbs & Attendance */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 900 }}>📍 Live Van GPS Breadcrumb Trail</h4>
              {vanLocations.map((loc) => (
                <div key={loc.id} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>
                  <strong>{loc.vehicle_no} ({loc.user_name})</strong> → {loc.customer_name}
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {loc.address} •{' '}
                    <a
                      href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0284c7', fontWeight: 700 }}
                    >
                      Open Map ({loc.latitude}, {loc.longitude})
                    </a>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
              <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 900 }}>🕒 Salesman & Driver Attendance</h4>
              {vanAttendance.map((att) => (
                <div key={att.id} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>
                  <strong>{att.user_name}</strong> ({att.hub_name} • {att.vehicle_no}) —{' '}
                  <span style={{ color: '#059669', fontWeight: 800 }}>{att.status}</span>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    Check-In: {att.checkin_time} @ {att.checkin_address}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: SINGLE SKU LOAD INTO VAN
         ===================================================================== */}
      {showLoadModal && activeVan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleSingleLoad}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 520,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
              📥 Load Stock from {activeVan.parent_godown} → Van {activeVan.vehicle_no}
            </h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Select NYGRA / PERINNA / SHILAH / OMOS / BULK Finished Good (77 SKUs)
              <select
                value={loadForm.product_name}
                onChange={(e) => {
                  const found = fullProductCatalog.find((p) => p.product_name === e.target.value);
                  if (found) {
                    setLoadForm((prev) => ({
                      ...prev,
                      product_name: found.product_name,
                      brand: found.brand,
                      pack_size: found.pack_size,
                      unit_price: found.unit_price
                    }));
                  }
                }}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                {fullProductCatalog.map((p) => (
                  <option key={p.product_name} value={p.product_name}>
                    [{p.brand}] {p.product_name} (Pack: {p.pack_size} {p.uom}/Box • ₹{p.unit_price})
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Boxes to Load
                <input
                  type="number"
                  min="1"
                  value={loadForm.boxes_qty}
                  onChange={(e) => setLoadForm({ ...loadForm, boxes_qty: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Units / Box
                <input
                  type="number"
                  value={loadForm.pack_size}
                  onChange={(e) => setLoadForm({ ...loadForm, pack_size: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Unit Price (₹)
                <input
                  type="number"
                  value={loadForm.unit_price}
                  onChange={(e) => setLoadForm({ ...loadForm, unit_price: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setShowLoadModal(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Confirm Load into Van
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: BULK MULTI-SKU / IGDF VAN LOAD SHEET
         ===================================================================== */}
      {showBulkLoadModal && activeVan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.68)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleBulkLoadSubmit}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 20,
              width: '100%',
              maxWidth: 880,
              maxHeight: '88vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                  📋 Multi-SKU Van Load Sheet & IGDF Direct Van Loader — {activeVan.vehicle_no}
                </h3>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Parent Hub: <strong>{activeVan.parent_godown}</strong> • Driver: <strong>{activeVan.driver_name}</strong>
                </div>
              </div>

              <select
                value={selectedIgdfId}
                onChange={(e) => handlePopulateFromIgdf(e.target.value)}
                style={{ padding: '7px 12px', borderRadius: 8, border: '2px solid #0284c7', fontWeight: 700, fontSize: 12 }}
              >
                <option value="">⚡ Optional: Auto-Fill from IGDF Despatch Sheet...</option>
                {despatchForms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.form_no} → {f.ship_to} ({f.vehicle_no} • {f.total_despatch} Boxes)
                  </option>
                ))}
              </select>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                  <th style={{ padding: 8 }}>SL</th>
                  <th style={{ padding: 8 }}>Product Description</th>
                  <th style={{ padding: 8 }}>Brand</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Pack Size</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Boxes to Load</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Computed Units</th>
                </tr>
              </thead>
              <tbody>
                {bulkLoadRows.map((row, idx) => {
                  const boxes = Number(row.boxes_qty || 0);
                  return (
                    <tr key={row.sl} style={{ borderBottom: '1px solid #f1f5f9', background: boxes > 0 ? '#f0f9ff' : 'transparent' }}>
                      <td style={{ padding: 6, fontWeight: 700 }}>{row.sl}</td>
                      <td style={{ padding: 6, fontWeight: 800 }}>{row.product_name}</td>
                      <td style={{ padding: 6 }}>{row.brand}</td>
                      <td style={{ padding: 6, textAlign: 'right' }}>
                        {row.pack_size} {row.uom}/Box
                      </td>
                      <td style={{ padding: 6, textAlign: 'right' }}>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={row.boxes_qty}
                          onChange={(e) => {
                            const next = [...bulkLoadRows];
                            next[idx] = { ...row, boxes_qty: e.target.value };
                            setBulkLoadRows(next);
                          }}
                          style={{ width: 80, padding: '4px 6px', textAlign: 'right', borderRadius: 6, border: '1px solid #cbd5e1', fontWeight: 800 }}
                        />
                      </td>
                      <td style={{ padding: 6, textAlign: 'right', fontWeight: 800, color: '#0284c7' }}>
                        {boxes > 0 ? `${boxes * row.pack_size} ${row.uom}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowBulkLoadModal(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                📥 Load Selected Boxes into {activeVan.vehicle_no}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: SPOT VAN SALE
         ===================================================================== */}
      {showSaleModal && activeVan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleSpotSale}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 520,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
              ⚡ Spot Van Billing from {activeVan.vehicle_no}
            </h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Select Stored Van Item
              <select
                value={saleForm.van_item_id}
                onChange={(e) => {
                  const found = activeVanItems.find((i) => i.id === e.target.value);
                  if (found) {
                    setSaleForm((prev) => ({
                      ...prev,
                      van_item_id: found.id,
                      unit_price: found.unit_price,
                      boxes_qty: 1,
                      units_qty: found.pack_size || 12
                    }));
                  }
                }}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                {activeVanItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.product_name} — Available: {it.available} {it.uom} ({it.availableBoxes} Boxes) @ ₹{it.unit_price}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Units to Sell
                <input
                  type="number"
                  min="1"
                  value={saleForm.units_qty}
                  onChange={(e) => setSaleForm({ ...saleForm, units_qty: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Unit Price (₹)
                <input
                  type="number"
                  value={saleForm.unit_price}
                  onChange={(e) => setSaleForm({ ...saleForm, unit_price: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
            </div>

            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Customer / Retail Counter
              <input
                type="text"
                value={saleForm.customer_name}
                onChange={(e) => setSaleForm({ ...saleForm, customer_name: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Sold Town / Location
                <input
                  type="text"
                  value={saleForm.location_town}
                  onChange={(e) => setSaleForm({ ...saleForm, location_town: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Payment Mode
                <select
                  value={saleForm.payment_mode}
                  onChange={(e) => setSaleForm({ ...saleForm, payment_mode: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI / QR">UPI / QR</option>
                  <option value="Credit Bill">Credit Bill</option>
                </select>
              </label>
            </div>

            {(() => {
              const selectedSaleItem = activeVanItems.find((i) => i.id === saleForm.van_item_id);
              const saleUnitsReq = Number(saleForm.units_qty || 0);
              const isVanSaleOverdrawn = selectedSaleItem
                ? isNegativeStockDeduction(selectedSaleItem.available, saleUnitsReq)
                : false;
              return (
                <>
                  {isVanSaleOverdrawn && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 12, fontWeight: 800 }}>
                      {NEGATIVE_STOCK_ERROR}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => setShowSaleModal(false)}
                      style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || isVanSaleOverdrawn || !(saleUnitsReq > 0)}
                      style={{
                        padding: '8px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: submitting || isVanSaleOverdrawn || !(saleUnitsReq > 0) ? '#cbd5e1' : '#059669',
                        color: '#fff',
                        fontWeight: 800,
                        cursor: submitting || isVanSaleOverdrawn || !(saleUnitsReq > 0) ? 'not-allowed' : 'pointer'
                      }}
                    >
                      ⚡ Bill &amp; Deduct Van Stock
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: UNLOAD UNSOLD STOCK OR LOG TRANSIT DAMAGE
         ===================================================================== */}
      {showUnloadModal && activeVan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleUnloadOrDamage}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 480,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
              📤 Unload Van Stock to {activeVan.parent_godown} / Log Damage
            </h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Select Van Item
              <select
                value={unloadForm.van_item_id}
                onChange={(e) => setUnloadForm({ ...unloadForm, van_item_id: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                {activeVanItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.product_name} (Stored: {it.available} {it.uom})
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Operation Type
              <select
                value={unloadForm.action_type}
                onChange={(e) => setUnloadForm({ ...unloadForm, action_type: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                <option value="UNLOAD_TO_GODOWN">Return Good Unsold Stock → Back to {activeVan.parent_godown}</option>
                <option value="VAN_DAMAGE">Log Transit Breakage / Damage in Van</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Quantity (Units)
              <input
                type="number"
                min="1"
                value={unloadForm.units_qty}
                onChange={(e) => setUnloadForm({ ...unloadForm, units_qty: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              />
            </label>
            {(() => {
              const selectedUnloadItem = activeVanItems.find((i) => i.id === unloadForm.van_item_id);
              const unloadUnitsReq = Number(unloadForm.units_qty || 0);
              const isVanUnloadOverdrawn = selectedUnloadItem
                ? isNegativeStockDeduction(selectedUnloadItem.available, unloadUnitsReq)
                : false;
              return (
                <>
                  {isVanUnloadOverdrawn && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 12, fontWeight: 800 }}>
                      {NEGATIVE_STOCK_ERROR}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setShowUnloadModal(false)}
                      style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || isVanUnloadOverdrawn || !(unloadUnitsReq > 0)}
                      style={{
                        padding: '8px 16px',
                        borderRadius: 8,
                        border: 'none',
                        background: submitting || isVanUnloadOverdrawn || !(unloadUnitsReq > 0) ? '#cbd5e1' : '#d97706',
                        color: '#fff',
                        fontWeight: 800,
                        cursor: submitting || isVanUnloadOverdrawn || !(unloadUnitsReq > 0) ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Confirm Unload / Damage
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: MULTI-ITEM FIELD / VAN ORDER BUILDER
         ===================================================================== */}
      {showOrderModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleCreateOrder}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 640,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>🛒 Create Multi-Item Field / Van Order</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Customer / Key Account
                <select
                  value={orderForm.customer_id}
                  onChange={(e) => setOrderForm({ ...orderForm, customer_id: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                >
                  {vanCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.hub_name} • {c.price_list_name})
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Assigned Van
                <select
                  value={orderForm.van_id}
                  onChange={(e) => setOrderForm({ ...orderForm, van_id: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                >
                  {vans.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.vehicle_no} — {v.van_name} ({v.sales_executive})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {orderForm.items.map((it, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: 8, alignItems: 'end' }}>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Product (77 SKUs)
                  <select
                    value={it.product_name}
                    onChange={(e) => {
                      const found = fullProductCatalog.find((p) => p.product_name === e.target.value);
                      const next = [...orderForm.items];
                      next[idx] = {
                        ...it,
                        product_name: e.target.value,
                        unit_price: found ? found.unit_price : it.unit_price
                      };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    style={{ width: '100%', padding: 7, borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                  >
                    {fullProductCatalog.map((p) => (
                      <option key={p.product_name} value={p.product_name}>
                        [{p.brand}] {p.product_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Qty (Units)
                  <input
                    type="number"
                    min="1"
                    value={it.quantity}
                    onChange={(e) => {
                      const next = [...orderForm.items];
                      next[idx] = { ...it, quantity: Number(e.target.value) };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    style={{ width: '100%', padding: 7, borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                  />
                </label>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Unit Price (₹)
                  <input
                    type="number"
                    value={it.unit_price}
                    onChange={(e) => {
                      const next = [...orderForm.items];
                      next[idx] = { ...it, unit_price: Number(e.target.value) };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    style={{ width: '100%', padding: 7, borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                  />
                </label>
                <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Disc %
                  <input
                    type="number"
                    value={it.discount_percent}
                    onChange={(e) => {
                      const next = [...orderForm.items];
                      next[idx] = { ...it, discount_percent: Number(e.target.value) };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    style={{ width: '100%', padding: 7, borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                  />
                </label>
              </div>
            ))}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
              <button
                type="button"
                onClick={() =>
                  setOrderForm({
                    ...orderForm,
                    items: [
                      ...orderForm.items,
                      {
                        product_name: 'Nygra Phenyle 1Ltr*2 Combo',
                        sku: 'FG-SKU',
                        batch_no: 'BWO-2026-1101',
                        quantity: 12,
                        unit_price: 165,
                        discount_percent: 5,
                        tax_rate: 18
                      }
                    ]
                  })
                }
                style={{ padding: '6px 12px', borderRadius: 6, border: '1px dashed #0284c7', background: '#f0f9ff', color: '#0369a1', fontWeight: 800, cursor: 'pointer', fontSize: 12 }}
              >
                + Add Line Item
              </button>

              {(() => {
                const orderVanItems = vanInventory.filter((vi) => vi.van_id === orderForm.van_id);
                const orderStockCheck = orderForm.van_id
                  ? validateAggregateDeductions(
                      (orderForm.items || [])
                        .filter((l) => l.product_name && Number(l.quantity || 0) > 0)
                        .map((l) => {
                          const found = orderVanItems.find((vi) => vi.product_name === l.product_name);
                          const avail = found
                            ? Math.max(
                                0,
                                Number(found.opening_qty || 0) +
                                  Number(found.loaded_qty || 0) -
                                  Number(found.sold_qty || 0) -
                                  Number(found.returned_qty || 0) -
                                  Number(found.damaged_qty || 0)
                              )
                            : 0;
                          return {
                            key: l.product_name,
                            label: l.product_name,
                            available: avail,
                            requested: Number(l.quantity || 0)
                          };
                        })
                    )
                  : { valid: true };
                const isOrderOverdrawn = !orderStockCheck.valid;
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    {isOrderOverdrawn && (
                      <div style={{ padding: '6px 10px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 11.5, fontWeight: 800 }}>
                        {NEGATIVE_STOCK_ERROR}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setShowOrderModal(false)}
                        style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || isOrderOverdrawn}
                        style={{
                          padding: '8px 16px',
                          borderRadius: 8,
                          border: 'none',
                          background: submitting || isOrderOverdrawn ? '#cbd5e1' : '#10b981',
                          color: '#fff',
                          fontWeight: 800,
                          cursor: submitting || isOrderOverdrawn ? 'not-allowed' : 'pointer'
                        }}
                      >
                        Confirm Van Order
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 6: RECORD INVOICE PAYMENT
         ===================================================================== */}
      {paymentModalInvoice && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={handleRecordPayment}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 440,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
              💳 Collect Payment — {paymentModalInvoice.invoice_number}
            </h3>
            <div style={{ fontSize: 12, color: '#475569' }}>
              Customer: <strong>{paymentModalInvoice.customer_name}</strong>
            </div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Amount to Collect (₹)
              <input
                type="number"
                step="0.01"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              />
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Payment Mode
              <select
                value={paymentForm.mode}
                onChange={(e) => setPaymentForm({ ...paymentForm, mode: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / QR</option>
                <option value="card">Card</option>
                <option value="cheque">Cheque</option>
              </select>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setPaymentModalInvoice(null)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Save Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 7: PRINTABLE GST TAX INVOICE PREVIEW
         ===================================================================== */}
      {previewInvoice && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: '100%', maxWidth: 680 }}>
            <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: 10, marginBottom: 12, display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900 }}>MALABAR MYLEGACY LLP</h3>
                <div style={{ fontSize: 11.5, color: '#475569' }}>
                  7/495/A, Rattakunnu, Kumbaleri, Meenangadi, Wayanad – 673591 • GSTIN: 32ABXFM7363A1Z4
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 900, fontSize: 15, color: '#0284c7' }}>GST TAX INVOICE</div>
                <div style={{ fontSize: 12, fontWeight: 800 }}>{previewInvoice.invoice_number}</div>
              </div>
            </div>
            <div style={{ fontSize: 12, marginBottom: 12 }}>
              Billed To: <strong>{previewInvoice.customer_name}</strong> • Hub: <strong>{previewInvoice.hub_name}</strong> • Van:{' '}
              <strong>{previewInvoice.vehicle_no}</strong> ({previewInvoice.salesman_name})
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 14 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                  <th style={{ padding: 8 }}>Product</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Qty</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Rate</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>Total (Incl. 18% GST)</th>
                </tr>
              </thead>
              <tbody>
                {JSON.parse(previewInvoice.items_json || '[]').map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: 8, fontWeight: 700 }}>{it.product_name}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{it.quantity}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>₹{it.unit_price}</td>
                    <td style={{ padding: 8, textAlign: 'right', fontWeight: 800 }}>₹{it.total_amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 13, fontWeight: 900 }}>
                Grand Total: ₹{Number(previewInvoice.total_amount || 0).toLocaleString('en-IN')} (Paid: ₹{previewInvoice.paid_amount})
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => window.print()}
                  style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                >
                  🖨️ Print Invoice
                </button>
                <button
                  onClick={() => setPreviewInvoice(null)}
                  style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 8: PRINTABLE VAN STOCK MANIFEST SHEET
         ===================================================================== */}
      {showPrintManifest && activeVan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: '100%', maxWidth: 780, maxHeight: '88vh', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 900 }}>
              MALABAR MYLEGACY LLP — MOBILE VAN STOCK & EOD MANIFEST
            </h3>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 12 }}>
              Van: <strong>{activeVan.vehicle_no}</strong> ({activeVan.van_name}) • Parent Hub: <strong>{activeVan.parent_godown}</strong> • Driver:{' '}
              <strong>{activeVan.driver_name}</strong> • Salesman: <strong>{activeVan.sales_executive}</strong>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 16 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #0f172a', textAlign: 'left' }}>
                  <th style={{ padding: 7 }}>SKU</th>
                  <th style={{ padding: 7 }}>Product</th>
                  <th style={{ padding: 7 }}>Brand</th>
                  <th style={{ padding: 7, textAlign: 'right' }}>Opening</th>
                  <th style={{ padding: 7, textAlign: 'right' }}>+Loaded</th>
                  <th style={{ padding: 7, textAlign: 'right' }}>-Sold</th>
                  <th style={{ padding: 7, textAlign: 'right' }}>Closing Units (Boxes)</th>
                </tr>
              </thead>
              <tbody>
                {activeVanItems.map((it) => (
                  <tr key={it.id} style={{ borderBottom: '1px solid #cbd5e1' }}>
                    <td style={{ padding: 7, fontWeight: 700 }}>{it.sku}</td>
                    <td style={{ padding: 7, fontWeight: 800 }}>{it.product_name}</td>
                    <td style={{ padding: 7 }}>{it.brand}</td>
                    <td style={{ padding: 7, textAlign: 'right' }}>{it.opening_qty}</td>
                    <td style={{ padding: 7, textAlign: 'right' }}>+{it.loaded_qty}</td>
                    <td style={{ padding: 7, textAlign: 'right' }}>-{it.sold_qty}</td>
                    <td style={{ padding: 7, textAlign: 'right', fontWeight: 900 }}>
                      {it.available} {it.uom} ({it.availableBoxes} Boxes)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                onClick={() => window.print()}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                🖨️ Print Manifest
              </button>
              <button
                onClick={() => setShowPrintManifest(false)}
                style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 9: REGISTER NEW FLEET VAN
         ===================================================================== */}
      {showVanModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch(apiUrl('/api/vans'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(newVanForm)
                });
                const out = await res.json();
                if (!res.ok) throw new Error(out.error || 'Failed to register van');
                setShowVanModal(false);
                if (onRefresh) await onRefresh();
                notify(`✅ Registered Mobile Van ${out.van_code} (${newVanForm.vehicle_no}) under ${newVanForm.parent_godown}!`);
              } catch (err) {
                alert(err.message);
              } finally {
                setSubmitting(false);
              }
            }}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 520,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>🚐 Register New Fleet Van Sub-Warehouse</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Parent Hub Godown
                <select
                  value={newVanForm.parent_godown}
                  onChange={(e) => setNewVanForm({ ...newVanForm, parent_godown: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                >
                  <option value="Main FG Godown">Main FG Godown (Wayanad)</option>
                  <option value="Calicut">Calicut Branch Hub</option>
                  <option value="Nadapuram">Nadapuram Branch Hub</option>
                  <option value="Nilambur">Nilambur Branch Hub</option>
                  <option value="Malappuram">Malappuram Branch Hub</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Vehicle Registration No
                <input
                  required
                  placeholder="KL-11-VN-9090"
                  value={newVanForm.vehicle_no}
                  onChange={(e) => setNewVanForm({ ...newVanForm, vehicle_no: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
            </div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Van Name
              <input
                required
                placeholder="Calicut North Hypermarket Express Van"
                value={newVanForm.van_name}
                onChange={(e) => setNewVanForm({ ...newVanForm, van_name: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Driver Name
                <input
                  required
                  placeholder="Driver Name"
                  value={newVanForm.driver_name}
                  onChange={(e) => setNewVanForm({ ...newVanForm, driver_name: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Sales Executive
                <input
                  required
                  placeholder="Sales Executive"
                  value={newVanForm.sales_executive}
                  onChange={(e) => setNewVanForm({ ...newVanForm, sales_executive: e.target.value })}
                  style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
                />
              </label>
            </div>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Assigned Route
              <input
                required
                placeholder="Town / Highway Route"
                value={newVanForm.assigned_route}
                onChange={(e) => setNewVanForm({ ...newVanForm, assigned_route: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowVanModal(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0284c7', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Save Fleet Van
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 10: 3-TIER STOCK TRANSFER BUILDER
         ===================================================================== */}
      {showTransferModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch(apiUrl('/api/van-stock-transfers'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(transferForm)
                });
                const out = await res.json();
                if (!res.ok) throw new Error(out.error || 'Transfer failed');
                setShowTransferModal(false);
                if (onRefresh) await onRefresh();
                notify(`✅ Created 3-Tier Stock Transfer ${out.transfer_no}!`);
              } catch (err) {
                alert(err.message);
              } finally {
                setSubmitting(false);
              }
            }}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 520,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>🔄 New 3-Tier Stock Assignment</h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Transfer Tier
              <select
                value={transferForm.transfer_type}
                onChange={(e) => setTransferForm({ ...transferForm, transfer_type: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                <option value="warehouse_to_hub">1. Warehouse → Branch Hub</option>
                <option value="hub_to_hub">2. Branch Hub → Branch Hub</option>
                <option value="hub_to_salesman">3. Hub → Salesman Mobile Van</option>
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Target Van (for Hub → Van Load)
              <select
                value={transferForm.van_id}
                onChange={(e) => {
                  const v = vans.find((x) => x.id === e.target.value);
                  setTransferForm({
                    ...transferForm,
                    van_id: e.target.value,
                    to_hub_or_van: v ? `Van ${v.vehicle_no} (${v.sales_executive})` : transferForm.to_hub_or_van
                  });
                }}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                {vans.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicle_no} — {v.van_name} ({v.parent_godown})
                  </option>
                ))}
              </select>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Create Stock Transfer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 11: LOG CUSTOMER RETURN / TRANSIT DAMAGE
         ===================================================================== */}
      {showReturnModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch(apiUrl('/api/van-returns'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(returnForm)
                });
                const out = await res.json();
                if (!res.ok) throw new Error(out.error || 'Return creation failed');
                setShowReturnModal(false);
                if (onRefresh) await onRefresh();
                notify(`✅ Logged Return ${out.return_number}!`);
              } catch (err) {
                alert(err.message);
              } finally {
                setSubmitting(false);
              }
            }}
            style={{
              background: '#fff',
              borderRadius: 14,
              padding: 22,
              width: '100%',
              maxWidth: 480,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>↩️ Log Customer Return / Van Transit Damage</h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Customer
              <select
                value={returnForm.customer_id}
                onChange={(e) => setReturnForm({ ...returnForm, customer_id: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                {vanCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: 12, fontWeight: 700 }}>
              Return Reason
              <select
                value={returnForm.reason}
                onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', marginTop: 4 }}
              >
                <option value="damaged">Damaged Carton / Breakage</option>
                <option value="unsold">Unsold Stock Return (Good Condition)</option>
                <option value="expired">Near Expiry</option>
              </select>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Submit Return
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default VanSalesSystemView;
