import React from 'react';
import { NEGATIVE_STOCK_ERROR, isNegativeStockDeduction } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import {
  MapPin,
  ShoppingBag,
  Truck,
  IndianRupee,
  Search,
  Plus,
  Edit3,
  Trash2,
  Download,
  CheckCircle2,
  Navigation,
  Building2,
  Users,
  Package,
  Filter,
  X,
  ArrowUpRight
} from 'lucide-react';
import { FG_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { FG_CHANNEL_DISTRIBUTION } from '../data/nygraGodownRegistersData.js';

const MALABAR_PRESET_LOCATIONS = [
  // Calicut Godown Territory
  {
    town: 'Mavoor Road, Calicut',
    district: 'Kozhikode District',
    pin: '673004',
    route: 'Calicut City Wholesale Route',
    godown: 'Calicut',
    exec: 'Rahul Krishnan',
    driver: 'Basheer K.',
    vehicle: 'KL-11-BR-4410'
  },
  {
    town: 'Palayam Market, Calicut',
    district: 'Kozhikode District',
    pin: '673001',
    route: 'Palayam - SM Street Route',
    godown: 'Calicut',
    exec: 'Rahul Krishnan',
    driver: 'Basheer K.',
    vehicle: 'KL-11-BR-4410'
  },
  {
    town: 'Feroke Chungam, Calicut',
    district: 'Kozhikode District',
    pin: '673631',
    route: 'Feroke - Ramanattukara Route',
    godown: 'Calicut',
    exec: 'Shameer V. P.',
    driver: 'Basheer K.',
    vehicle: 'KL-11-BR-4410'
  },
  {
    town: 'Thondayad Bypass, Calicut',
    district: 'Kozhikode District',
    pin: '673016',
    route: 'Calicut Bypass Hyper Route',
    godown: 'Calicut',
    exec: 'Rahul Krishnan',
    driver: 'Basheer K.',
    vehicle: 'KL-11-BR-4410'
  },
  // Nadapuram Godown Territory
  {
    town: 'Kallachi Town, Nadapuram',
    district: 'Kozhikode North',
    pin: '673506',
    route: 'Nadapuram - Kallachi Route',
    godown: 'Nadapuram',
    exec: 'Anoop V.',
    driver: 'Sudheesh P.',
    vehicle: 'KL-18-AC-9102'
  },
  {
    town: 'Vadakara Old Bus Stand, Kozhikode',
    district: 'Kozhikode North',
    pin: '673101',
    route: 'Nadapuram - Vadakara Coastal Route',
    godown: 'Nadapuram',
    exec: 'Anoop V.',
    driver: 'Sudheesh P.',
    vehicle: 'KL-18-AC-9102'
  },
  {
    town: 'Kuttiady Junction, Kozhikode',
    district: 'Kozhikode Highland',
    pin: '673508',
    route: 'Nadapuram - Kuttiady Route',
    godown: 'Nadapuram',
    exec: 'Anoop V.',
    driver: 'Sudheesh P.',
    vehicle: 'KL-18-AC-9102'
  },
  // Nilambur Godown Territory
  {
    town: 'Chandakunnu, Nilambur',
    district: 'Malappuram East / Highland',
    pin: '679329',
    route: 'Nilambur Town Route',
    godown: 'Nilambur',
    exec: 'Suhail P.',
    driver: 'Noushad M.',
    vehicle: 'KL-10-BC-7731'
  },
  {
    town: 'Edakkara Town, Malappuram',
    district: 'Malappuram East / Highland',
    pin: '679331',
    route: 'Nilambur - Edakkara Border Route',
    godown: 'Nilambur',
    exec: 'Suhail P.',
    driver: 'Noushad M.',
    vehicle: 'KL-10-BC-7731'
  },
  {
    town: 'Wandoor Junction, Malappuram',
    district: 'Malappuram East / Highland',
    pin: '679328',
    route: 'Nilambur - Wandoor Route',
    godown: 'Nilambur',
    exec: 'Suhail P.',
    driver: 'Noushad M.',
    vehicle: 'KL-10-BC-7731'
  },
  // Malappuram Godown Territory
  {
    town: 'Kottakkal Changuvetty, Malappuram',
    district: 'Malappuram Central',
    pin: '676503',
    route: 'Malappuram - Kottakkal NH66 Route',
    godown: 'Malappuram',
    exec: 'Nizamudheen K.',
    driver: 'Gafoor T.',
    vehicle: 'KL-10-AV-3329'
  },
  {
    town: 'Manjeri Bypass, Malappuram',
    district: 'Malappuram Central',
    pin: '676121',
    route: 'Malappuram - Manjeri Route',
    godown: 'Malappuram',
    exec: 'Nizamudheen K.',
    driver: 'Gafoor T.',
    vehicle: 'KL-10-AV-3329'
  },
  {
    town: 'Perinthalmanna Town, Malappuram',
    district: 'Malappuram South',
    pin: '679322',
    route: 'Malappuram - Perinthalmanna Route',
    godown: 'Malappuram',
    exec: 'Rashid Ali',
    driver: 'Gafoor T.',
    vehicle: 'KL-10-AV-3329'
  },
  {
    town: 'Up Hill, Malappuram Town',
    district: 'Malappuram Central',
    pin: '676505',
    route: 'Malappuram Town Direct Route',
    godown: 'Malappuram',
    exec: 'Nizamudheen K.',
    driver: 'Gafoor T.',
    vehicle: 'KL-10-AV-3329'
  }
];

const fmtNum = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
};

const downloadCsv = (filename, rows) => {
  downloadCsvChunked(filename, rows);
};

export function SalesInventoryView({
  salesLocationOrders = [],
  branchFgItems = [],
  currentUser,
  onCreateSaleLocation,
  onUpdateSaleLocation,
  onDeleteSaleLocation
}) {
  const [subTab, setSubTab] = React.useState('Ledger'); // 'Ledger' | 'ItemLocationMatrix' | 'LocationHeatmap' | 'ChannelsAndExecs'
  const [godownFilter, setGodownFilter] = React.useState('All');
  const [locationFilter, setLocationFilter] = React.useState('All');
  const [channelFilter, setChannelFilter] = React.useState('All');
  const [brandFilter, setBrandFilter] = React.useState('All');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedProductForMatrix, setSelectedProductForMatrix] = React.useState('ALL');

  // Sale + Sold Location Modal (Add / Edit)
  const [saleModal, setSaleModal] = React.useState({
    open: false,
    mode: 'add',
    id: null,
    invoice_no: '',
    sale_date: '2026-11-15',
    source_godown: 'Calicut',
    sold_town_location: 'Mavoor Road, Calicut',
    district_zone: 'Kozhikode District',
    pin_code: '673004',
    route_name: 'Calicut City Wholesale Route',
    customer_name: 'Nesto Hypermarket (Focus Mall, Mavoor Rd)',
    channel_type: 'Hypermarket / Modern Retail',
    branch_item_id: '',
    sku: 'FG-CLT-NYG-01',
    product_name: 'Nygra Phenyle 1Ltr*2 Combo',
    brand: 'NYGRA',
    qty: 50,
    uom: 'combo psc',
    unit_price: 165,
    sales_executive: 'Rahul Krishnan',
    driver_name: 'Basheer K.',
    vehicle_no: 'KL-11-BR-4410',
    payment_status: 'Paid (UPI)',
    delivery_status: 'Delivered at Location',
    accountant_verified_by: 'Sreekanth R. (Calicut Accountant)',
    error: ''
  });

  // Compute live available stock for each branch item
  const branchItemsWithClosing = React.useMemo(() => {
    return branchFgItems.map((it) => ({
      ...it,
      closing: +(
        Number(it.opening_qty || 0) +
        Number(it.received_qty || 0) -
        Number(it.sold_qty || 0) -
        Number(it.damaged_qty || 0)
      ).toFixed(2)
    }));
  }, [branchFgItems]);

  // Distinct sold locations, brands, channels
  const distinctLocations = React.useMemo(() => {
    return [...new Set(salesLocationOrders.map((s) => s.sold_town_location))].sort();
  }, [salesLocationOrders]);

  const distinctBrands = React.useMemo(() => {
    return [...new Set(salesLocationOrders.map((s) => s.brand))].sort();
  }, [salesLocationOrders]);

  // Filtered sales orders
  const filteredOrders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return salesLocationOrders.filter((s) => {
      if (godownFilter !== 'All' && s.source_godown !== godownFilter) return false;
      if (locationFilter !== 'All' && s.sold_town_location !== locationFilter) return false;
      if (channelFilter !== 'All' && s.channel_type !== channelFilter) return false;
      if (brandFilter !== 'All' && s.brand !== brandFilter) return false;
      if (
        q &&
        !`${s.invoice_no} ${s.product_name} ${s.sku} ${s.sold_town_location} ${s.pin_code} ${s.customer_name} ${s.route_name} ${s.sales_executive}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [salesLocationOrders, godownFilter, locationFilter, channelFilter, brandFilter, searchQuery]);

  // KPI Metrics
  const kpiStats = React.useMemo(() => {
    const totalUnits = filteredOrders.reduce((acc, s) => acc + Number(s.qty || 0), 0);
    const totalRev = filteredOrders.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
    const paidRev = filteredOrders
      .filter((s) => s.payment_status.toLowerCase().includes('paid'))
      .reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
    const creditRev = totalRev - paidRev;
    const uniqueTowns = new Set(filteredOrders.map((s) => s.sold_town_location)).size;
    const uniqueCustomers = new Set(filteredOrders.map((s) => s.customer_name)).size;
    return {
      totalUnits,
      totalRev,
      paidRev,
      creditRev,
      uniqueTowns,
      uniqueCustomers,
      invoiceCount: filteredOrders.length
    };
  }, [filteredOrders]);

  // Item-Wise Sold Location Matrix ("Where was each product sold?")
  const itemLocationMatrix = React.useMemo(() => {
    const map = new Map();
    salesLocationOrders.forEach((s) => {
      if (godownFilter !== 'All' && s.source_godown !== godownFilter) return;
      if (selectedProductForMatrix !== 'ALL' && s.product_name !== selectedProductForMatrix)
        return;

      if (!map.has(s.product_name)) {
        map.set(s.product_name, {
          product_name: s.product_name,
          brand: s.brand,
          uom: s.uom,
          totalQty: 0,
          totalRevenue: 0,
          locations: []
        });
      }
      const entry = map.get(s.product_name);
      entry.totalQty += Number(s.qty || 0);
      entry.totalRevenue += Number(s.total_amount || 0);
      entry.locations.push({
        id: s.id,
        invoice_no: s.invoice_no,
        sale_date: s.sale_date,
        source_godown: s.source_godown,
        sold_town_location: s.sold_town_location,
        district_zone: s.district_zone,
        pin_code: s.pin_code,
        route_name: s.route_name,
        customer_name: s.customer_name,
        channel_type: s.channel_type,
        qty: Number(s.qty || 0),
        total_amount: Number(s.total_amount || 0),
        sales_executive: s.sales_executive,
        driver_name: s.driver_name,
        vehicle_no: s.vehicle_no
      });
    });
    return [...map.values()].sort((a, b) => b.totalQty - a.totalQty);
  }, [salesLocationOrders, godownFilter, selectedProductForMatrix]);

  // Town / Location Territory Heatmap Aggregation
  const locationTerritoryStats = React.useMemo(() => {
    const map = new Map();
    salesLocationOrders.forEach((s) => {
      if (godownFilter !== 'All' && s.source_godown !== godownFilter) return;
      const key = s.sold_town_location;
      if (!map.has(key)) {
        map.set(key, {
          town: s.sold_town_location,
          district: s.district_zone,
          pin: s.pin_code,
          route: s.route_name,
          godown: s.source_godown,
          invoices: 0,
          totalUnits: 0,
          totalRevenue: 0,
          paidRevenue: 0,
          customers: new Set(),
          itemsSold: new Map()
        });
      }
      const loc = map.get(key);
      loc.invoices += 1;
      loc.totalUnits += Number(s.qty || 0);
      loc.totalRevenue += Number(s.total_amount || 0);
      if (s.payment_status.toLowerCase().includes('paid')) {
        loc.paidRevenue += Number(s.total_amount || 0);
      }
      loc.customers.add(s.customer_name);
      loc.itemsSold.set(
        s.product_name,
        (loc.itemsSold.get(s.product_name) || 0) + Number(s.qty || 0)
      );
    });

    return [...map.values()]
      .map((l) => {
        const topProducts = [...l.itemsSold.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([name, q]) => `${name} (${fmtNum(q)})`);
        return {
          ...l,
          customerCount: l.customers.size,
          customerList: [...l.customers],
          topProducts
        };
      })
      .sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [salesLocationOrders, godownFilter]);

  // Sales Executive & Fleet Performance
  const salesExecStats = React.useMemo(() => {
    const map = new Map();
    salesLocationOrders.forEach((s) => {
      const k = s.sales_executive;
      if (!map.has(k)) {
        map.set(k, {
          exec: s.sales_executive,
          godown: s.source_godown,
          driver: s.driver_name,
          vehicle: s.vehicle_no,
          orders: 0,
          units: 0,
          revenue: 0,
          locationsCovered: new Set()
        });
      }
      const rec = map.get(k);
      rec.orders += 1;
      rec.units += Number(s.qty || 0);
      rec.revenue += Number(s.total_amount || 0);
      rec.locationsCovered.add(s.sold_town_location);
    });
    return [...map.values()]
      .map((r) => ({ ...r, townCount: r.locationsCovered.size, towns: [...r.locationsCovered] }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [salesLocationOrders]);

  // Open Add Sale Modal
  const openAddSaleModal = (defaultGodown = 'Calicut') => {
    const g = defaultGodown === 'All' ? 'Calicut' : defaultGodown;
    const presetLoc =
      MALABAR_PRESET_LOCATIONS.find((l) => l.godown === g) || MALABAR_PRESET_LOCATIONS[0];
    const matchingBranchItems = branchItemsWithClosing.filter((i) => i.branch_name === g);
    const firstItem = matchingBranchItems[0];
    const code = { Calicut: 'CLT', Nadapuram: 'NDP', Nilambur: 'NLB', Malappuram: 'MLP' }[g] || 'MAIN';

    setSaleModal({
      open: true,
      mode: 'add',
      id: null,
      invoice_no: `INV-${code}-${Math.floor(261110 + Math.random() * 800)}`,
      sale_date: new Date().toISOString().slice(0, 10),
      source_godown: g,
      sold_town_location: presetLoc.town,
      district_zone: presetLoc.district,
      pin_code: presetLoc.pin,
      route_name: presetLoc.route,
      customer_name: '',
      channel_type: 'Wholesale Distributor',
      branch_item_id: firstItem?.id || '',
      sku: firstItem?.sku || `FG-${code}-01`,
      product_name: firstItem?.product_name || FG_ITEMS_FULL[0]?.n,
      brand: firstItem?.brand || 'NYGRA',
      qty: 25,
      uom: firstItem?.uom || 'combo psc',
      unit_price: firstItem?.unit_price || 165,
      sales_executive: presetLoc.exec,
      driver_name: presetLoc.driver,
      vehicle_no: presetLoc.vehicle,
      payment_status: 'Paid (UPI)',
      delivery_status: 'Delivered at Location',
      accountant_verified_by: `${g} Branch Accountant`,
      error: ''
    });
  };

  // Open Edit Sale Modal
  const openEditSaleModal = (order) => {
    setSaleModal({
      open: true,
      mode: 'edit',
      id: order.id,
      invoice_no: order.invoice_no,
      sale_date: order.sale_date,
      source_godown: order.source_godown,
      sold_town_location: order.sold_town_location,
      district_zone: order.district_zone,
      pin_code: order.pin_code,
      route_name: order.route_name,
      customer_name: order.customer_name,
      channel_type: order.channel_type,
      branch_item_id: order.branch_item_id || '',
      sku: order.sku,
      product_name: order.product_name,
      brand: order.brand,
      qty: order.qty,
      uom: order.uom,
      unit_price: order.unit_price,
      sales_executive: order.sales_executive,
      driver_name: order.driver_name,
      vehicle_no: order.vehicle_no,
      payment_status: order.payment_status,
      delivery_status: order.delivery_status,
      accountant_verified_by: order.accountant_verified_by || '',
      error: ''
    });
  };

  const handleSaveSaleModal = async (e) => {
    e.preventDefault();
    const qty = Number(saleModal.qty || 0);
    if (!(qty > 0)) {
      setSaleModal((prev) => ({ ...prev, error: 'Quantity sold must be greater than 0.' }));
      return;
    }

    // Check available stock in the selected Branch Godown when adding a new sale
    if (saleModal.mode === 'add' && saleModal.branch_item_id) {
      const brItem = branchItemsWithClosing.find((x) => x.id === saleModal.branch_item_id);
      if (brItem && isNegativeStockDeduction(brItem.closing, qty)) {
        setSaleModal((prev) => ({
          ...prev,
          error: NEGATIVE_STOCK_ERROR
        }));
        return;
      }
    }

    const payload = {
      ...saleModal,
      created_by_user: currentUser?.full_name,
      created_by_role: currentUser?.role_title
    };

    try {
      if (saleModal.mode === 'add') {
        await onCreateSaleLocation(payload);
      } else {
        await onUpdateSaleLocation(saleModal.id, payload);
      }
      setSaleModal((prev) => ({ ...prev, open: false, error: '' }));
    } catch (err) {
      setSaleModal((prev) => ({ ...prev, error: err?.message || NEGATIVE_STOCK_ERROR }));
    }
  };

  const handleExportSalesCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      [
        'Invoice No',
        'Sale Date',
        'Source Godown',
        'Sold Town / Location',
        'District Zone',
        'PIN Code',
        'Delivery Route',
        'Customer / Store Name',
        'Channel Type',
        'SKU',
        'Product Name',
        'Brand',
        'Qty Sold',
        'UOM',
        'Unit Price (INR)',
        'Total Amount (INR)',
        'Sales Executive',
        'Delivery Driver',
        'Vehicle No',
        'Payment Status',
        'Delivery Status',
        'Accountant Verified'
      ]
    ];
    filteredOrders.forEach((s) => {
      rows.push([
        s.invoice_no,
        s.sale_date,
        s.source_godown,
        s.sold_town_location,
        s.district_zone,
        s.pin_code,
        s.route_name,
        s.customer_name,
        s.channel_type,
        s.sku,
        s.product_name,
        s.brand,
        s.qty,
        s.uom,
        s.unit_price,
        s.total_amount,
        s.sales_executive,
        s.driver_name,
        s.vehicle_no,
        s.payment_status,
        s.delivery_status,
        s.accountant_verified_by || ''
      ]);
    });
    downloadCsv('NYGRA_Sales_And_Sold_Locations_Report.csv', rows);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#0F3460] text-white text-[10px] font-bold uppercase tracking-wider">
              Sales & Geo-Location Inventory Tracker
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              Auto-Syncs with Calicut, Nadapuram, Nilambur & Malappuram FG Stock
            </span>
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            NYGRA Sales Inventory & Item Sold-Location Management System
          </h2>
          <p className="text-xs text-slate-500">
            Track every invoice, exact town/locality where each item was sold, PIN code, delivery
            route, customer/hypermarket channel, sales executive, fleet vehicle, and live branch
            stock deduction.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExportCsv(currentUser) && (
            <button
              type="button"
              onClick={handleExportSalesCsv}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Sales & Locations CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openAddSaleModal(godownFilter)}
            className="px-4 py-2 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Record Sale & Sold Location</span>
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Total Units Sold
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {fmtNum(kpiStats.totalUnits)}{' '}
            <span className="text-xs font-bold text-slate-400">Units</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Across <strong>{kpiStats.invoiceCount}</strong> verified invoices
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Total Sales Revenue
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">
            ₹{Math.round(kpiStats.totalRev).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Paid: ₹{Math.round(kpiStats.paidRev).toLocaleString('en-IN')} • Credit: ₹
            {Math.round(kpiStats.creditRev).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Sold Locations & Towns
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {kpiStats.uniqueTowns}{' '}
            <span className="text-xs font-bold text-slate-400">Malabar Towns</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            PIN-code & route-level geo-traceability
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Active Retail & Hyper Stores
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {kpiStats.uniqueCustomers}{' '}
            <span className="text-xs font-bold text-slate-400">Outlets</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Hypermarkets, Distributors & Supermarts
          </div>
        </div>
      </div>

      {/* Sub-Navigation & Source Godown Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap bg-slate-200/70 p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubTab('Ledger')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              subTab === 'Ledger'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-blue-800" />
            <span>1. Live Sales & Sold-Location Ledger ({filteredOrders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ItemLocationMatrix')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              subTab === 'ItemLocationMatrix'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-emerald-700" />
            <span>2. Item-Wise Sold Location Matrix ("Where Was It Sold?")</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('LocationHeatmap')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              subTab === 'LocationHeatmap'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Navigation className="w-3.5 h-3.5 text-amber-700" />
            <span>3. Town & Location Territory Breakdown ({locationTerritoryStats.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ChannelsAndExecs')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              subTab === 'ChannelsAndExecs'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-purple-700" />
            <span>4. Sales Executives & Retail Channels</span>
          </button>
        </div>

        {/* Godown Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Calicut', 'Nadapuram', 'Nilambur', 'Malappuram', 'Main FG Godown'].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGodownFilter(g);
                setLocationFilter('All');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                godownFilter === g
                  ? 'bg-[#0F3460] text-white shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {g === 'All' ? 'All Godowns' : `${g} Sales`}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: LIVE SALES & SOLD-LOCATION LEDGER */}
      {subTab === 'Ledger' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, town location, PIN, customer, invoice..."
                  className="w-72 rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-blue-800 focus:outline-none"
                />
              </div>

              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="All">All Sold Locations ({distinctLocations.length})</option>
                {distinctLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    📍 {loc}
                  </option>
                ))}
              </select>

              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="All">All Channel Types</option>
                <option value="Hypermarket / Modern Retail">Hypermarket / Modern Retail</option>
                <option value="Wholesale Distributor">Wholesale Distributor</option>
                <option value="Supermarket / Mini Mart">Supermarket / Mini Mart</option>
                <option value="Direct Counter">Direct Counter</option>
              </select>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="All">All Brands</option>
                {distinctBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {locationFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setLocationFilter('All')}
                className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-900 text-xs font-bold cursor-pointer"
              >
                Clear Location Filter ({locationFilter}) ×
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Invoice & Date</th>
                  <th className="py-3 px-4">Source Godown</th>
                  <th className="py-3 px-4">Exact Sold Location (Town, PIN & Route)</th>
                  <th className="py-3 px-4">Customer / Store & Channel</th>
                  <th className="py-3 px-4">Product Sold & SKU</th>
                  <th className="py-3 px-4 text-right">Qty Sold</th>
                  <th className="py-3 px-4 text-right">Total (₹)</th>
                  <th className="py-3 px-4">Sales Exec & Fleet</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/90">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-blue-900">{s.invoice_no}</div>
                      <div className="text-[10px] font-mono text-slate-400">{s.sale_date}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-900 font-bold text-[11px]">
                        {s.source_godown}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>{s.sold_town_location}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        PIN: <span className="font-mono font-semibold">{s.pin_code}</span> •{' '}
                        {s.district_zone} • <em>{s.route_name}</em>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{s.customer_name}</div>
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        {s.channel_type}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{s.product_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {s.sku} • {s.brand}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                      {fmtNum(s.qty)} <span className="text-[10px] font-normal">{s.uom}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="font-mono font-extrabold text-emerald-700">
                        ₹{Number(s.total_amount).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        @ ₹{s.unit_price}/{s.uom}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-semibold text-slate-800">{s.sales_executive}</div>
                      <div className="text-[10px] text-slate-400">
                        {s.driver_name} ({s.vehicle_no})
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold block w-fit ${
                          s.payment_status.toLowerCase().includes('paid')
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {s.payment_status}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {s.delivery_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditSaleModal(s)}
                          title="Edit Sale & Sold Location"
                          className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSaleLocation(s.id)}
                          title="Reverse Sale & Restore Stock"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ITEM-WISE SOLD LOCATION MATRIX ("WHERE WAS EACH ITEM SOLD?") */}
      {subTab === 'ItemLocationMatrix' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Item-Wise Sold Location Traceability Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Select any NYGRA Finished Product to inspect every town, PIN code, customer outlet,
                and branch godown where that item was sold.
              </p>
            </div>
            <select
              value={selectedProductForMatrix}
              onChange={(e) => setSelectedProductForMatrix(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800"
            >
              <option value="ALL">All Sold Products ({itemLocationMatrix.length})</option>
              {[...new Set(salesLocationOrders.map((s) => s.product_name))].sort().map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {itemLocationMatrix.map((item) => (
              <div
                key={item.product_name}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#0F3460] text-white text-[10px] font-bold">
                      {item.brand}
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900">{item.product_name}</h4>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span>
                      Total Sold:{' '}
                      <strong className="text-blue-900 font-mono">
                        {fmtNum(item.totalQty)} {item.uom}
                      </strong>
                    </span>
                    <span>
                      Total Revenue:{' '}
                      <strong className="text-emerald-700 font-mono">
                        ₹{item.totalRevenue.toLocaleString('en-IN')}
                      </strong>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">
                      Sold in {item.locations.length} Location(s)
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="border-b border-slate-100 text-[10px] font-bold uppercase text-slate-400">
                      <tr>
                        <th className="py-2.5 px-5">Sold Town / Location</th>
                        <th className="py-2.5 px-4">PIN & District</th>
                        <th className="py-2.5 px-4">Supplied By Godown</th>
                        <th className="py-2.5 px-4">Customer / Outlet</th>
                        <th className="py-2.5 px-4">Delivery Route & Exec</th>
                        <th className="py-2.5 px-4 text-right">Qty Sold</th>
                        <th className="py-2.5 px-4 text-right">Amount (₹)</th>
                        <th className="py-2.5 px-5">Share of Item Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {item.locations.map((loc) => {
                        const pct = Math.round((loc.qty / (item.totalQty || 1)) * 100);
                        return (
                          <tr key={loc.id} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-5 font-bold text-slate-900 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>{loc.sold_town_location}</span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-500">
                              <span className="font-mono font-semibold text-slate-700">
                                {loc.pin_code}
                              </span>{' '}
                              • {loc.district_zone}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 font-bold text-[10px]">
                                {loc.source_godown} Godown
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-slate-800">
                              {loc.customer_name}
                            </td>
                            <td className="py-2.5 px-4 text-slate-500">
                              {loc.route_name} ({loc.sales_executive})
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                              {fmtNum(loc.qty)} {item.uom}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                              ₹{loc.total_amount.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-5 w-40">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full bg-[#0F3460] rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[10px] font-bold text-slate-600 w-8 text-right">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MALABAR TOWN & LOCATION TERRITORY BREAKDOWN */}
      {subTab === 'LocationHeatmap' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {locationTerritoryStats.map((loc) => (
            <div
              key={loc.town}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">{loc.town}</h4>
                      <p className="text-[11px] text-slate-400">
                        PIN {loc.pin} • {loc.district}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-900 text-[10px] font-bold shrink-0">
                    {loc.godown} Depot
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Units Sold Here
                    </div>
                    <div className="text-base font-black text-slate-900 mt-0.5">
                      {fmtNum(loc.totalUnits)} Units
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                      Location Revenue
                    </div>
                    <div className="text-base font-black text-emerald-800 mt-0.5">
                      ₹{loc.totalRevenue.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="text-xs space-y-1.5 pt-1">
                  <div>
                    <span className="text-slate-400 font-semibold">Route: </span>
                    <span className="font-semibold text-slate-700">{loc.route}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Active Stores: </span>
                    <span className="font-bold text-slate-800">
                      {loc.customerList.join(', ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Items Sold at Location: </span>
                    <span className="font-semibold text-blue-900">
                      {loc.topProducts.join(' • ')}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLocationFilter(loc.town);
                  setSubTab('Ledger');
                }}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-[#0F3460] hover:text-white text-slate-800 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Filter Ledger to {loc.town}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: SALES EXECUTIVES, FLEET & RETAIL CHANNELS */}
      {subTab === 'ChannelsAndExecs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Branch Sales Executives & Delivery Fleet */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900">
                Branch Sales Executives & Delivery Fleet Route Performance
              </h3>
              <p className="text-xs text-slate-500">
                Tracks sales volume, revenue, and towns covered per Sales Executive & Driver.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Sales Executive</th>
                    <th className="py-3 px-4">Branch Depot</th>
                    <th className="py-3 px-4">Driver & Fleet</th>
                    <th className="py-3 px-4 text-right">Units Sold</th>
                    <th className="py-3 px-4 text-right">Revenue (₹)</th>
                    <th className="py-3 px-4">Towns Covered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesExecStats.map((ex) => (
                    <tr key={ex.exec} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">{ex.exec}</td>
                      <td className="py-3 px-4 font-semibold text-blue-900">{ex.godown}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{ex.driver}</div>
                        <div className="text-[10px] font-mono text-slate-400">{ex.vehicle}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {fmtNum(ex.units)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-700">
                        ₹{ex.revenue.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600">
                        {ex.towns.join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Workbook Master Channel Distribution */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900">
                Cumulative NYGRA Finished Goods Outbound Channel Distribution
              </h3>
              <p className="text-xs text-slate-500">
                Modern Retail Hypermarkets, Branch Depots & Key Malabar Distributors (`51,459.16`
                total units).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Channel / Partner</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Outbound Volume</th>
                    <th className="py-3 px-4 text-right">Share %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FG_CHANNEL_DISTRIBUTION.map((ch) => (
                    <tr key={ch.channel} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">{ch.channel}</td>
                      <td className="py-3 px-4 text-slate-600">{ch.type}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-blue-900">
                        {fmtNum(ch.outbound)} Units
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-700">
                        {ch.share}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD / EDIT SALE & SOLD LOCATION */}
      {saleModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSaleModal}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                  NYGRA Sales & Sold-Location Inventory Management
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {saleModal.mode === 'add'
                    ? 'Record New Sale & Item Sold Location (Auto-Deducts Godown Stock)'
                    : `Edit Sale & Sold Location — ${saleModal.invoice_no}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSaleModal((prev) => ({ ...prev, open: false }))}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {saleModal.error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                {saleModal.error}
              </div>
            )}

            {/* Row 1: Source Godown, Invoice No, Sale Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Supplying Godown</label>
                <select
                  value={saleModal.source_godown}
                  disabled={saleModal.mode === 'edit'}
                  onChange={(e) => {
                    const g = e.target.value;
                    const presetLoc =
                      MALABAR_PRESET_LOCATIONS.find((l) => l.godown === g) ||
                      MALABAR_PRESET_LOCATIONS[0];
                    const matchingItems = branchItemsWithClosing.filter(
                      (i) => i.branch_name === g
                    );
                    const first = matchingItems[0];
                    const code =
                      { Calicut: 'CLT', Nadapuram: 'NDP', Nilambur: 'NLB', Malappuram: 'MLP' }[
                        g
                      ] || 'MAIN';
                    setSaleModal((prev) => ({
                      ...prev,
                      source_godown: g,
                      invoice_no: `INV-${code}-${Math.floor(261110 + Math.random() * 800)}`,
                      sold_town_location: presetLoc.town,
                      district_zone: presetLoc.district,
                      pin_code: presetLoc.pin,
                      route_name: presetLoc.route,
                      sales_executive: presetLoc.exec,
                      driver_name: presetLoc.driver,
                      vehicle_no: presetLoc.vehicle,
                      branch_item_id: first?.id || '',
                      sku: first?.sku || `FG-${code}-01`,
                      product_name: first?.product_name || prev.product_name,
                      brand: first?.brand || 'NYGRA',
                      uom: first?.uom || 'combo psc',
                      unit_price: first?.unit_price || 165,
                      accountant_verified_by: `${g} Accountant`,
                      error: ''
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold bg-slate-50"
                >
                  <option value="Calicut">Calicut Branch Godown</option>
                  <option value="Nadapuram">Nadapuram Branch Godown</option>
                  <option value="Nilambur">Nilambur Branch Godown</option>
                  <option value="Malappuram">Malappuram Branch Godown</option>
                  <option value="Main FG Godown">Main FG Godown (Factory Hub)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Invoice Number</label>
                <input
                  type="text"
                  required
                  value={saleModal.invoice_no}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, invoice_no: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Sale Date</label>
                <input
                  type="date"
                  required
                  value={saleModal.sale_date}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, sale_date: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            {/* Row 2: Product Selection from Selected Godown's Live Inventory */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-3">
              <div>
                <label className="font-bold text-slate-800 block mb-1">
                  Select Finished Product from {saleModal.source_godown} Inventory
                </label>
                {saleModal.source_godown !== 'Main FG Godown' ? (
                  <select
                    value={saleModal.branch_item_id}
                    disabled={saleModal.mode === 'edit'}
                    onChange={(e) => {
                      const found = branchItemsWithClosing.find((x) => x.id === e.target.value);
                      if (found) {
                        setSaleModal((prev) => ({
                          ...prev,
                          branch_item_id: found.id,
                          sku: found.sku,
                          product_name: found.product_name,
                          brand: found.brand,
                          uom: found.uom,
                          unit_price: found.unit_price,
                          error: ''
                        }));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold"
                  >
                    {branchItemsWithClosing
                      .filter((i) => i.branch_name === saleModal.source_godown)
                      .map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.product_name} ({it.sku}) — Available: {fmtNum(it.closing)} {it.uom}{' '}
                          @ ₹{it.unit_price}
                        </option>
                      ))}
                  </select>
                ) : (
                  <select
                    value={saleModal.product_name}
                    onChange={(e) => {
                      const found = FG_ITEMS_FULL.find((x) => x.n === e.target.value);
                      if (found) {
                        setSaleModal((prev) => ({
                          ...prev,
                          product_name: found.n,
                          brand: found.c || 'NYGRA',
                          uom: found.u || 'combo psc'
                        }));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold"
                  >
                    {FG_ITEMS_FULL.map((it) => (
                      <option key={it.n} value={it.n}>
                        {it.n} ({it.c})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Qty Sold ({saleModal.uom})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={saleModal.qty}
                    onChange={(e) =>
                      setSaleModal((prev) => ({ ...prev, qty: e.target.value, error: '' }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Unit Price (₹)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={saleModal.unit_price}
                    onChange={(e) =>
                      setSaleModal((prev) => ({ ...prev, unit_price: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2 text-right">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">
                    Invoice Total
                  </div>
                  <div className="text-base font-black text-emerald-900 font-mono">
                    ₹
                    {Math.round(
                      Number(saleModal.qty || 0) * Number(saleModal.unit_price || 0)
                    ).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: Exact Sold Location (Preset Town Picker + Custom Input + PIN + District + Route) */}
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Quick Select Malabar Town / Location
                  </label>
                  <select
                    value={
                      MALABAR_PRESET_LOCATIONS.some(
                        (l) => l.town === saleModal.sold_town_location
                      )
                        ? saleModal.sold_town_location
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value === '__custom__') return;
                      const loc = MALABAR_PRESET_LOCATIONS.find(
                        (l) => l.town === e.target.value
                      );
                      if (loc) {
                        setSaleModal((prev) => ({
                          ...prev,
                          sold_town_location: loc.town,
                          district_zone: loc.district,
                          pin_code: loc.pin,
                          route_name: loc.route,
                          sales_executive: loc.exec,
                          driver_name: loc.driver,
                          vehicle_no: loc.vehicle
                        }));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold"
                  >
                    {MALABAR_PRESET_LOCATIONS.map((l) => (
                      <option key={l.town} value={l.town}>
                        📍 {l.town} ({l.pin} • {l.godown})
                      </option>
                    ))}
                    <option value="__custom__">-- Custom Town / Sold Location --</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Exact Sold Town / Locality Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={saleModal.sold_town_location}
                    onChange={(e) =>
                      setSaleModal((prev) => ({
                        ...prev,
                        sold_town_location: e.target.value
                      }))
                    }
                    placeholder="e.g. Mavoor Road, Calicut"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">PIN Code</label>
                  <input
                    type="text"
                    required
                    value={saleModal.pin_code}
                    onChange={(e) =>
                      setSaleModal((prev) => ({ ...prev, pin_code: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">District / Zone</label>
                  <input
                    type="text"
                    required
                    value={saleModal.district_zone}
                    onChange={(e) =>
                      setSaleModal((prev) => ({ ...prev, district_zone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivery Route</label>
                  <input
                    type="text"
                    required
                    value={saleModal.route_name}
                    onChange={(e) =>
                      setSaleModal((prev) => ({ ...prev, route_name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* Row 4: Customer, Channel, Sales Exec, Fleet & Payment */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Customer / Store / Hypermarket Name *
                </label>
                <input
                  type="text"
                  required
                  value={saleModal.customer_name}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, customer_name: e.target.value }))
                  }
                  placeholder="e.g. Nesto Hypermarket, Mavoor Rd"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Sales Channel Type</label>
                <select
                  value={saleModal.channel_type}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, channel_type: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                >
                  <option value="Hypermarket / Modern Retail">
                    Hypermarket / Modern Retail
                  </option>
                  <option value="Wholesale Distributor">Wholesale Distributor</option>
                  <option value="Supermarket / Mini Mart">Supermarket / Mini Mart</option>
                  <option value="Direct Counter">Direct Counter</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Sales Executive</label>
                <input
                  type="text"
                  required
                  value={saleModal.sales_executive}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, sales_executive: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Delivery Driver</label>
                <input
                  type="text"
                  required
                  value={saleModal.driver_name}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, driver_name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Vehicle No</label>
                <input
                  type="text"
                  required
                  value={saleModal.vehicle_no}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, vehicle_no: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Status</label>
                <select
                  value={saleModal.payment_status}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, payment_status: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                >
                  <option value="Paid (NEFT)">Paid (NEFT)</option>
                  <option value="Paid (UPI)">Paid (UPI)</option>
                  <option value="Paid (Cash)">Paid (Cash)</option>
                  <option value="Credit (15 Days)">Credit (15 Days)</option>
                  <option value="Credit (30 Days)">Credit (30 Days)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Delivery Status</label>
                <select
                  value={saleModal.delivery_status}
                  onChange={(e) =>
                    setSaleModal((prev) => ({ ...prev, delivery_status: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold"
                >
                  <option value="Delivered at Location">Delivered at Location</option>
                  <option value="Out for Delivery">Out for Delivery</option>
                  <option value="Dispatched from Godown">Dispatched from Godown</option>
                </select>
              </div>
            </div>

            {(() => {
              const saleQtyVal = Number(saleModal.qty || 0);
              const selectedBrItem =
                saleModal.mode === 'add' && saleModal.branch_item_id
                  ? branchItemsWithClosing.find((x) => x.id === saleModal.branch_item_id)
                  : null;
              const isSaleOverdrawn = selectedBrItem
                ? isNegativeStockDeduction(selectedBrItem.closing, saleQtyVal)
                : false;
              return (
                <>
                  {isSaleOverdrawn && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-black flex items-center gap-2">
                      <span>{NEGATIVE_STOCK_ERROR}</span>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSaleModal((prev) => ({ ...prev, open: false }))}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaleOverdrawn || !(saleQtyVal > 0)}
                      className={`px-4 py-2 rounded-xl text-white font-bold ${
                        isSaleOverdrawn || !(saleQtyVal > 0)
                          ? 'bg-slate-300 cursor-not-allowed'
                          : 'bg-[#0F3460] hover:bg-blue-950 cursor-pointer'
                      }`}
                    >
                      {saleModal.mode === 'add'
                        ? `Confirm Sale & Deduct ${saleModal.source_godown} Stock`
                        : 'Save Sale & Location Changes'}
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
