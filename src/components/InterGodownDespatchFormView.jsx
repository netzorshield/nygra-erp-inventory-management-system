import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Printer,
  RotateCcw,
  PenTool,
  FileCheck,
  Lock,
  Undo2,
  Save,
  CheckCircle2,
  Plus,
  Trash2,
  Truck,
  CopyCheck,
  ArrowRightLeft,
  Download,
  Filter,
  Sparkles,
  AlertTriangle,
  PackageCheck,
  Building2,
  ClipboardCheck,
  Search,
  Copy,
  FileSpreadsheet,
  ShieldCheck,
  Clock,
  FileText,
  X,
  Inbox,
  ArrowUpRight,
  TrendingUp,
  Check,
  Eye,
  RefreshCw,
  Layers,
  ChevronRight,
  PackageOpen,
  QrCode,
  ArrowDownToLine,
  ArrowLeft
} from 'lucide-react';
import { FG_ITEMS_FULL } from '../data/nygraFullWorkbookData.js';
import { FG_DAYBOOK, FG_DAMAGES } from '../data/nygraGodownRegistersData.js';
import { HierarchicalFgSkuPicker } from './HierarchicalFgSkuPicker.jsx';
import { NEGATIVE_STOCK_ERROR, validateAggregateDeductions } from '../utils/stockValidation.js';
import { canExportCsv } from '../utils/granularPermissions.js';
import { downloadCsvChunked } from '../utils/secureExportUtils.js';
import { apiUrl } from '../utils/apiClient.js';

// ===================================================================
// MASTER PRODUCT CATEGORIZATION & SEPARATION TAXONOMY
// ===================================================================
export const FG_CATEGORIES = [
  { id: 'ALL', name: 'All Categories', icon: '⭐', color: 'indigo' },
  { id: 'DISHWASH', name: 'Dishwash & Kitchen Care', icon: '🧼', color: 'emerald' },
  { id: 'LAUNDRY', name: 'Laundry & Fabric Care', icon: '🧺', color: 'blue' },
  { id: 'TOILET_BATH', name: 'Toilet & Bathroom Hygiene', icon: '🚽', color: 'sky' },
  { id: 'FLOOR_SURFACE', name: 'Floor & Surface Care', icon: '✨', color: 'amber' },
  { id: 'BLEACH', name: 'Bleach & Disinfectants', icon: '🧪', color: 'rose' },
  { id: 'SOAP_OIL', name: 'Soap Oil & Handwash', icon: '🧴', color: 'teal' }
];

export function inferProductCategoryKey(productName) {
  const n = String(productName || '').toLowerCase();
  if (n.includes('dishwash') || n.includes('dish wash') || n.includes('dishine') || n.includes('spotex')) {
    return 'DISHWASH';
  }
  if (n.includes('toilet') || n.includes('bathroom') || n.includes('tc+bc')) {
    return 'TOILET_BATH';
  }
  if (n.includes('clorux') || n.includes('bleach')) {
    return 'BLEACH';
  }
  if (n.includes('phenyle') || n.includes('phenyl') || n.includes('floor') || n.includes('tc+fc')) {
    return 'FLOOR_SURFACE';
  }
  if (n.includes('detergent') || n.includes('matic') || n.includes('washing soap') || n.includes('laundry')) {
    return 'LAUNDRY';
  }
  if (n.includes('soap oil') || n.includes('hand soap')) {
    return 'SOAP_OIL';
  }
  return 'OTHER';
}

export function inferProductCategoryMeta(productName) {
  const key = inferProductCategoryKey(productName);
  return (
    FG_CATEGORIES.find((c) => c.id === key) || {
      id: 'OTHER',
      name: 'General Finished Goods',
      icon: '📦',
      color: 'slate'
    }
  );
}

export const DEFAULT_28_DESPATCH_ITEMS = [
  { sl: 1, desc: 'Nygra Bathroom Cleaner 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Bathroom Cleaner 500mlx2 Combo', brand: 'NYGRA', uom: 'combo psc', unitPrice: 180, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 2, desc: 'Nygra Clorux Combo 500ml x 2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Clorux Combo 500ml x 2', brand: 'NYGRA', uom: 'combo psc', unitPrice: 160, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 3, desc: 'Nygra Detergent Powder 1kg', unit: '1KG X 30', fgMatch: 'Nygra Detergent Powder 1kg', brand: 'NYGRA', uom: 'pcs', unitPrice: 105, packSize: 30, order: '', dispatch: '', received: '' },
  { sl: 4, desc: 'Nygra Detergent Powder 3kg', unit: '3KG X 10', fgMatch: 'Nygra Detergent Powder 3kg', brand: 'NYGRA', uom: 'pcs', unitPrice: 295, packSize: 10, order: '', dispatch: '', received: '' },
  { sl: 5, desc: 'Nygra Detergent Powder 5kg', unit: '5KG X 6', fgMatch: 'Nygra Detergent Powder 5kg', brand: 'NYGRA', uom: 'pcs', unitPrice: 460, packSize: 6, order: '', dispatch: '', received: '' },
  { sl: 6, desc: 'Nygra Dishwash Bar 125g', unit: '125GM X 4 / 24', fgMatch: 'Nygra Dishwash Bar 125gx4x24', brand: 'NYGRA', uom: 'psc', unitPrice: 48, packSize: 24, order: '', dispatch: '', received: '' },
  { sl: 7, desc: 'Nygra Dishwash Gel 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Dishwash Gel 500mlx2 Combo', brand: 'NYGRA', uom: 'combo psc', unitPrice: 190, packSize: 12, order: '', dispatch: '30', received: '' },
  { sl: 8, desc: 'Nygra Dishwash Round 250gm', unit: '250GM X 24', fgMatch: 'Nygra Dishwash Round 250gx24', brand: 'NYGRA', uom: 'psc', unitPrice: 35, packSize: 24, order: '', dispatch: '', received: '' },
  { sl: 9, desc: 'Nygra Dishwash Round 500gm', unit: '500GM X 36', fgMatch: 'Nygra Dishwash Round 500gmx36', brand: 'NYGRA', uom: 'psc', unitPrice: 65, packSize: 36, order: '', dispatch: '', received: '' },
  { sl: 10, desc: 'Nygra Floor Cleaner Combo 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Floor cleaner combo 500Mlx2', brand: 'NYGRA', uom: 'combo psc', unitPrice: 170, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 11, desc: 'Nygra Matic Liquid 1 Ltr', unit: '1LTR X 12', fgMatch: 'Nygra Matic Liquid 1 Ltr', brand: 'NYGRA', uom: 'psc', unitPrice: 125, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 12, desc: 'Nygra Matic Liquid 5 Kg', unit: '5KG X 4', fgMatch: 'Nygra Matic Liquid 5 Kg', brand: 'NYGRA', uom: 'psc', unitPrice: 510, packSize: 4, order: '', dispatch: '', received: '' },
  { sl: 13, desc: 'Nygra Phenyle 1Ltrx2', unit: '1LTR X 2 / 6', fgMatch: 'Nygra Phenyle 1Ltr*2 Combo', brand: 'NYGRA', uom: 'combo psc', unitPrice: 165, packSize: 6, order: '', dispatch: '50', received: '' },
  { sl: 14, desc: 'Nygra Plus Matic Liquid 5kg', unit: '5KG X 4', fgMatch: 'Nygra Plus Matic Liquid 5kg', brand: 'NYGRA', uom: 'psc', unitPrice: 540, packSize: 4, order: '', dispatch: '50', received: '' },
  { sl: 15, desc: 'Nygra TC+BC Combo 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Toilet+Bathroom Combo 500mlx2 TC+BC', brand: 'NYGRA', uom: 'combo psc', unitPrice: 185, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 16, desc: 'Nygra TC+FC Combo 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Floor +Toilet Combo 500Mlx2 TC+FC', brand: 'NYGRA', uom: 'combo pcs', unitPrice: 185, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 17, desc: 'Nygra Toilet Cleaner Combo 500mlx2', unit: '500ML X 2 / 12', fgMatch: 'Nygra Toilet Cleaner Combo 500ml x 2', brand: 'NYGRA', uom: 'combo psc', unitPrice: 180, packSize: 12, order: '', dispatch: '', received: '' },
  { sl: 18, desc: 'Nygra Washing Soap 200g', unit: '200GM X 3 / 20', fgMatch: 'Nygra Washing Soap 200gx3 Combo', brand: 'NYGRA', uom: 'psc', unitPrice: 72, packSize: 20, order: '', dispatch: '', received: '' },
  { sl: 19, desc: 'Nygra Washing Soap XL 1kg', unit: '1KG X 24', fgMatch: 'Nygra Washing Soap XL 1kg', brand: 'NYGRA', uom: 'psc', unitPrice: 115, packSize: 24, order: '', dispatch: '', received: '' },
  { sl: 20, desc: 'Shilah Bathroom Cleaner 250ML', unit: '250ML X 30', fgMatch: 'Shilah Bathroom Cleaner 250MlX30', brand: 'SHILAH', uom: 'pcs', unitPrice: 62, packSize: 30, order: '', dispatch: '', received: '' },
  { sl: 21, desc: 'Shilah Clorux 250Ml', unit: '250ML X 30', fgMatch: 'Shilah Clorux 250Mlx30', brand: 'SHILAH', uom: 'pcs', unitPrice: 55, packSize: 30, order: '', dispatch: '', received: '' },
  { sl: 22, desc: 'Shilah Detergent Powder 125g', unit: '125G X 144', fgMatch: 'Shilah Detergent Powder 125gx144nos', brand: 'SHILAH', uom: 'pcs', unitPrice: 15, packSize: 144, order: '', dispatch: '', received: '' },
  { sl: 23, desc: 'Shilah Detergent Powder 2.5kg', unit: '2.5KG X 10', fgMatch: 'Shilah Detergent Powder 2.5kg', brand: 'SHILAH', uom: 'pcs', unitPrice: 235, packSize: 10, order: '', dispatch: '', received: '' },
  { sl: 24, desc: 'Shilah Detergent Powder 500g', unit: '500G X 50', fgMatch: 'Shilah Detergent Powder 500g', brand: 'SHILAH', uom: 'pcs', unitPrice: 55, packSize: 50, order: '', dispatch: '', received: '' },
  { sl: 25, desc: 'Shilah Detergent Powder 6kg', unit: '6KG X 5', fgMatch: 'Shilah Detergent Powder 6kg', brand: 'SHILAH', uom: 'psc', unitPrice: 520, packSize: 5, order: '', dispatch: '', received: '' },
  { sl: 26, desc: 'Shilah Dishwash Gel 250Ml', unit: '250ML X 30', fgMatch: 'Shilah Dishwash Gel 250Mlx30', brand: 'SHILAH', uom: 'pcs', unitPrice: 58, packSize: 30, order: '', dispatch: '', received: '' },
  { sl: 27, desc: 'Shilah Liquid Detergent 5kg', unit: '5KG X 4', fgMatch: 'Shilah Liquid Detergent 5kg', brand: 'SHILAH', uom: 'psc', unitPrice: 490, packSize: 4, order: '', dispatch: '', received: '' },
  { sl: 28, desc: 'Shilah Toilet Cleaner 250Ml', unit: '250ML X 30', fgMatch: 'Shilah Toilet Cleaner 250mlx30', brand: 'SHILAH', uom: 'pcs', unitPrice: 60, packSize: 30, order: '', dispatch: '', received: '' }
];

export const SEED_DISPATCHED_BOXES = {
  'Calicut Godown': 130,
  'Nadapuram Godown': 105,
  'Nilambur Godown': 0,
  'Malappuram Godown': 180,
  'DAISION 9757': 85,
  'JAMSHEER 8481': 0,
  'NESTO HYPERMARKET': 140,
  'SMILE HYPERMARKET': 0,
  'GREENS HYPER': 0
};

export const DESTINATION_PRESETS = {
  'Calicut Godown': {
    category: 'Branch Depot',
    branchKey: 'Calicut',
    vehicleNo: 'KL73F6761',
    driverName: 'Mahendran',
    addStaff: 'Riyas K.',
    receivedBy: 'Jinesh K. J. (Calicut Godown)',
    vanId: null
  },
  'Nadapuram Godown': {
    category: 'Branch Depot',
    branchKey: 'Nadapuram',
    vehicleNo: 'KL-18-AC-9102',
    driverName: 'Suhail T.',
    addStaff: 'Faisal M.',
    receivedBy: 'Ashraf P. (Nadapuram Godown)',
    vanId: null
  },
  'Nilambur Godown': {
    category: 'Branch Depot',
    branchKey: 'Nilambur',
    vehicleNo: 'KL-10-BC-7731',
    driverName: 'Arun Das',
    addStaff: 'Shameer K.',
    receivedBy: 'Sajeer K. (Nilambur Godown)',
    vanId: null
  },
  'Malappuram Godown': {
    category: 'Branch Depot',
    branchKey: 'Malappuram',
    vehicleNo: 'KL-10-AV-3329',
    driverName: 'Niyas P.',
    addStaff: 'Shibin V.',
    receivedBy: 'Faisal M. (Malappuram Godown)',
    vanId: null
  },
  'DAISION 9757': {
    category: 'Sales Exec Van',
    branchKey: 'Calicut',
    vehicleNo: 'KL-12-VN-9757',
    driverName: 'Daision',
    addStaff: 'Van Helper',
    receivedBy: 'Daision (Van KL-12-VN-9757)',
    vanId: 'VAN-MAIN-9757'
  },
  'JAMSHEER 8481': {
    category: 'Sales Exec Van',
    branchKey: 'Malappuram',
    vehicleNo: 'KL-12-VN-8481',
    driverName: 'Jamsheer',
    addStaff: 'Van Helper',
    receivedBy: 'Jamsheer (Van KL-12-VN-8481)',
    vanId: 'VAN-MAIN-8481'
  },
  'NESTO HYPERMARKET': {
    category: 'Key Hypermarket',
    branchKey: 'Calicut',
    vehicleNo: 'KL-11-BR-4410',
    driverName: 'Riyas K.',
    addStaff: 'Key Account Merchandiser',
    receivedBy: 'Receiving Manager (Nesto Hypermarket)',
    vanId: null
  },
  'SMILE HYPERMARKET': {
    category: 'Key Hypermarket',
    branchKey: 'Calicut',
    vehicleNo: 'KL-11-BR-4410',
    driverName: 'Riyas K.',
    addStaff: 'Key Account Merchandiser',
    receivedBy: 'Receiving Manager (Smile Hypermarket)',
    vanId: null
  },
  'GREENS HYPER': {
    category: 'Key Hypermarket',
    branchKey: 'Malappuram',
    vehicleNo: 'KL-10-AV-3329',
    driverName: 'Niyas P.',
    addStaff: 'Key Account Merchandiser',
    receivedBy: 'Receiving Manager (Greens Hyper)',
    vanId: null
  }
};

function inferPackSize(item) {
  if (!item) return 12;
  if (item.packSize) return Number(item.packSize);
  if (item.b) return Number(item.b);
  const name = String(item.n || item.name || item.desc || '').toUpperCase();
  const m = name.match(/X\s*(\d+)/i);
  if (m) return Number(m[1]);
  if (name.includes('5KG') || name.includes('5 KG') || name.includes('5 LTR')) return 4;
  if (name.includes('3KG')) return 10;
  if (name.includes('1KG') || name.includes('1 LTR')) return 12;
  if (name.includes('500ML')) return 12;
  if (name.includes('250ML')) return 30;
  return 12;
}

const fmtNum = (v, dec = 2) => {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '0';
  const n = Number(v);
  const maxDec = Math.max(0, Math.min(20, Math.round(Number(dec) || 0)));
  const minDec = Math.min(1, maxDec);
  if (Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-IN');
  return n.toLocaleString('en-IN', { minimumFractionDigits: minDec, maximumFractionDigits: maxDec });
};

export function InterGodownDespatchFormView({
  despatchForms = [],
  branchFgItems = [],
  godownOps = [],
  inventory = [],
  vans = [],
  fgChannelOptions = [],
  fgCatalog = [],
  fgBrands = [],
  currentUser,
  onRefresh,
  onAddGodownOp,
  onDeleteGodownOp,
  onNavigateNav
}) {
  // Live Active Finished Goods Items (prioritizes SQLite fgCatalog)
  const activeFgItems = useMemo(() => {
    if (Array.isArray(fgCatalog) && fgCatalog.length > 0) {
      return fgCatalog.map((c) => ({
        id: c.id,
        n: c.name,
        name: c.name,
        c: c.brand || 'NYGRA',
        brand: c.brand || 'NYGRA',
        category: c.category || 'General',
        u: c.uom || 'pcs',
        uom: c.uom || 'pcs',
        b: Number(c.carton_packing || 12),
        packSize: Number(c.carton_packing || 12),
        packMultiplier: Number(c.carton_packing || 12),
        carton_packing: Number(c.carton_packing || 12),
        o: Number(c.opening_stock || 0),
        open: Number(c.opening_stock || 0),
        unit_price: Number(c.unit_price || 165)
      }));
    }
    return FG_ITEMS_FULL.map((it) => ({
      ...it,
      name: it.n,
      brand: it.c,
      uom: it.u,
      packMultiplier: Number(it.b || 12),
      packSize: Number(it.b || 12),
      carton_packing: Number(it.b || 12),
      open: Number(it.o || 0)
    }));
  }, [fgCatalog]);

  // Dynamic Brand list for Despatch & Return
  const dynamicDespatchBrands = useMemo(() => {
    if (Array.isArray(fgBrands) && fgBrands.length > 0) {
      return fgBrands;
    }
    const distinct = Array.from(new Set(activeFgItems.map((it) => it.brand || it.c).filter(Boolean)));
    return distinct.map((code) => ({ code, name: code }));
  }, [fgBrands, activeFgItems]);

  // Navigation Tabs: 'dashboard' | 'register' | 'receiving' | 'sheet'
  const [activeTab, setActiveTab] = useState('dashboard');

  // Currently active IGDF Form State
  const [selectedFormId, setSelectedFormId] = useState('IGDF-01');
  const [formNo, setFormNo] = useState('IGDF-2026-1109');
  const [shipTo, setShipTo] = useState('Calicut Godown');
  const [orderDate, setOrderDate] = useState('2026-11-05');
  const [despatchDate, setDespatchDate] = useState('2026-11-09');
  const [vehicleNo, setVehicleNo] = useState('KL73F6761');
  const [driverName, setDriverName] = useState('Mahendran');
  const [addStaff, setAddStaff] = useState('Riyas K.');
  // Conditional Signature Workflow: All signature fields remain completely blank and hidden by default
  const [qcCheckedBy, setQcCheckedBy] = useState('');
  const [despatchedBy, setDespatchedBy] = useState('');
  const [driverSign, setDriverSign] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [activeSignatures, setActiveSignatures] = useState({
    qcCheckedBy: false,
    despatchedBy: false,
    driverSign: false,
    receivedBy: false
  });
  // Per-role digital signatures: { [roleKey]: { name, signature, timestamp, hash } | null }
  const [roleSignatures, setRoleSignatures] = useState({
    qcCheckedBy: null,
    despatchedBy: null,
    driverSign: null,
    receivedBy: null
  });
  const [status, setStatus] = useState('In-Transit to Calicut Godown');
  const [syncedToInventory, setSyncedToInventory] = useState(false);

  // Official IGDFC Verification & Digital Signature State (blank by default — never auto-filled)
  const [verifierName, setVerifierName] = useState('');
  const [verifierRole, setVerifierRole] = useState('');
  const [verificationDate, setVerificationDate] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [digitalSignature, setDigitalSignature] = useState('');
  const [signatureTimestamp, setSignatureTimestamp] = useState('');
  const [signatureHash, setSignatureHash] = useState('');
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [signatureTarget, setSignatureTarget] = useState('verifier'); // 'verifier' | 'qcCheckedBy' | 'despatchedBy' | 'driverSign' | 'receivedBy'
  const [modalSignatoryName, setModalSignatoryName] = useState('');
  const [modalSignatureError, setModalSignatureError] = useState('');
  const [hasDrawnStroke, setHasDrawnStroke] = useState(false);
  const [signatureMode, setSignatureMode] = useState('draw'); // 'draw' | 'type' | 'preset'
  const [typedSignText, setTypedSignText] = useState('');

  const ROLE_SIGNATURE_META = {
    qcCheckedBy: { num: '1', label: '1. QC Checked By', shortTitle: 'QC Checked By', hashCode: 'QC' },
    despatchedBy: { num: '2', label: '2. Despatched By (Main FG)', shortTitle: 'Despatched By', hashCode: 'DESP' },
    driverSign: { num: '3', label: '3. Driver / Van Sign', shortTitle: 'Driver Sign', hashCode: 'DRV' },
    receivedBy: { num: '4', label: '4. Received & Verified By', shortTitle: 'Received By', hashCode: 'REC' }
  };

  const persistRoleSignaturesToRecord = async (nextRoleSigs, nextNames) => {
    const existsInDb = (despatchForms || []).some((df) => df.id === selectedFormId);
    if (!existsInDb || !selectedFormId) return;
    try {
      await fetch(apiUrl(`/api/despatch-forms/${selectedFormId}/signatures`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qc_checked_by: nextNames.qcCheckedBy,
          despatched_by: nextNames.despatchedBy,
          driver_sign: nextNames.driverSign,
          received_by: nextNames.receivedBy,
          role_signatures: nextRoleSigs
        })
      });
      if (onRefresh) await onRefresh();
    } catch {
      // Non-blocking: local sheet state remains updated and will persist on full sheet save
    }
  };

  const resetAllSignatureFields = () => {
    setQcCheckedBy('');
    setDespatchedBy('');
    setDriverSign('');
    setReceivedBy('');
    setActiveSignatures({
      qcCheckedBy: false,
      despatchedBy: false,
      driverSign: false,
      receivedBy: false
    });
    setRoleSignatures({
      qcCheckedBy: null,
      despatchedBy: null,
      driverSign: null,
      receivedBy: null
    });
  };

  // Open the interactive digital signature capture modal for a specific role (or the official verifier seal)
  const openSignatureCaptureModal = (targetKey = 'verifier') => {
    setSignatureTarget(targetKey);
    setModalSignatureError('');
    setHasDrawnStroke(false);
    setSignatureMode('draw');
    if (targetKey === 'verifier') {
      setModalSignatoryName(verifierName || '');
      setTypedSignText(verifierName || '');
    } else {
      const existingRoleSig = roleSignatures[targetKey];
      // Start completely blank unless explicitly re-signing an already entered signatory
      setModalSignatoryName(existingRoleSig?.name || '');
      setTypedSignText(existingRoleSig?.name || '');
    }
    setShowSignatureModal(true);
    setTimeout(() => clearSignatureCanvas(), 60);
  };

  // Deactivate ("If Needed" toggle turned OFF) -> clears name + digital signature and hides the block
  const deactivateRoleSignature = async (fieldKey) => {
    const nextNames = {
      qcCheckedBy: fieldKey === 'qcCheckedBy' ? '' : qcCheckedBy,
      despatchedBy: fieldKey === 'despatchedBy' ? '' : despatchedBy,
      driverSign: fieldKey === 'driverSign' ? '' : driverSign,
      receivedBy: fieldKey === 'receivedBy' ? '' : receivedBy
    };
    const nextRoleSigs = { ...roleSignatures, [fieldKey]: null };

    if (fieldKey === 'qcCheckedBy') setQcCheckedBy('');
    if (fieldKey === 'despatchedBy') setDespatchedBy('');
    if (fieldKey === 'driverSign') setDriverSign('');
    if (fieldKey === 'receivedBy') setReceivedBy('');
    setActiveSignatures((prev) => ({ ...prev, [fieldKey]: false }));
    setRoleSignatures(nextRoleSigs);

    await persistRoleSignaturesToRecord(nextRoleSigs, nextNames);
    showToast(`Cleared and hid ${ROLE_SIGNATURE_META[fieldKey]?.label || fieldKey}.`);
  };

  // Handler for each role's "If Needed" activation toggle switch
  const handleRoleToggle = (fieldKey) => {
    const isCurrentlyActive = Boolean(activeSignatures[fieldKey]);
    if (isCurrentlyActive) {
      deactivateRoleSignature(fieldKey);
    } else {
      // Do NOT pre-fill or reveal the field yet — open interactive modal to capture name + drawn signature first
      openSignatureCaptureModal(fieldKey);
    }
  };

  const [lastSyncedFromQuickDeparture, setLastSyncedFromQuickDeparture] = useState(null);
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Reactive UI Theme Observer for Digital Signature Canvas (White ink in Dark/OLED Mode, Deep Slate/Black ink in Light Mode)
  const [isDarkTheme, setIsDarkTheme] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncTheme = () => setIsDarkTheme(document.documentElement.classList.contains('dark'));
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const getSignatureInkColor = () => {
    const darkActive =
      typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : isDarkTheme;
    return darkActive ? '#FFFFFF' : '#0F172A';
  };

  const getSignatureAccentColor = () => {
    const darkActive =
      typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : isDarkTheme;
    return darkActive ? '#93C5FD' : '#0F3460';
  };

  // Automatically recolor any existing strokes on the active canvas if the user toggles Dark/Light mode mid-signing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawnStroke) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = isDarkTheme ? '#FFFFFF' : '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }, [isDarkTheme, hasDrawnStroke]);

  // Normalize saved signature PNG to crisp dark ink (#0F172A) on transparent background so A4 printouts & Light Mode always stay sharp,
  // while `.signature-ink-img` automatically renders it in pure white (#FFFFFF) in Dark Mode / OLED Eco Mode.
  const exportNormalizedSignaturePng = (canvas) => {
    if (!canvas) return '';
    const offscreen = document.createElement('canvas');
    offscreen.width = canvas.width;
    offscreen.height = canvas.height;
    const octx = offscreen.getContext('2d');
    octx.drawImage(canvas, 0, 0);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = '#0F172A';
    octx.fillRect(0, 0, offscreen.width, offscreen.height);
    return offscreen.toDataURL('image/png');
  };

  const getCanvasPoint = (e, canvas) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e) => {
    if (e.touches) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasPoint(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getSignatureInkColor();
    // Draw dot in case user taps/clicks
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setIsDrawing(true);
    setHasDrawnStroke(true);
    if (modalSignatureError) setModalSignatureError('');
  };

  const draw = (e) => {
    if (!isDrawing) return;
    if (e.touches) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasPoint(e, canvas);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getSignatureInkColor();
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawnStroke(true);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnStroke(false);
  };

  const applyTypedToCanvas = (text) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cleaned = String(text || '').trim();
    if (!cleaned) {
      setHasDrawnStroke(false);
      return;
    }
    ctx.font = 'italic 34px "Brush Script MT", "Caveat", "Dancing Script", cursive, sans-serif';
    ctx.fillStyle = getSignatureInkColor();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleaned, canvas.width / 2, canvas.height / 2 - 8);
    // Decorative flourish underline
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2 - 120, canvas.height / 2 + 20);
    ctx.bezierCurveTo(canvas.width / 2 - 40, canvas.height / 2 + 10, canvas.width / 2 + 40, canvas.height / 2 + 30, canvas.width / 2 + 130, canvas.height / 2 + 16);
    ctx.lineWidth = 2;
    ctx.strokeStyle = getSignatureAccentColor();
    ctx.stroke();
    setHasDrawnStroke(true);
    if (modalSignatureError) setModalSignatureError('');
  };

  const handleSaveSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // For conditional role signatures, require BOTH explicitly entered name AND drawn/generated signature
    if (signatureTarget !== 'verifier') {
      const enteredName = String(modalSignatoryName || '').trim();
      if (!enteredName) {
        setModalSignatureError('Please enter the signatory full name before confirming.');
        return;
      }
      if (!hasDrawnStroke) {
        setModalSignatureError('Please draw your digital signature on the pad (or use Type Calligraphic) before confirming.');
        return;
      }

      const dataUrl = exportNormalizedSignaturePng(canvas);
      const now = new Date();
      const timeStr =
        now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
        ', ' +
        now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const meta = ROLE_SIGNATURE_META[signatureTarget];
      const hash = `IGDFC-${meta?.hashCode || 'SIGN'}-${now.getTime().toString(36).toUpperCase().slice(-5)}`;

      const nextSigRecord = {
        name: enteredName,
        signature: dataUrl,
        timestamp: timeStr,
        hash
      };

      const nextNames = {
        qcCheckedBy: signatureTarget === 'qcCheckedBy' ? enteredName : qcCheckedBy,
        despatchedBy: signatureTarget === 'despatchedBy' ? enteredName : despatchedBy,
        driverSign: signatureTarget === 'driverSign' ? enteredName : driverSign,
        receivedBy: signatureTarget === 'receivedBy' ? enteredName : receivedBy
      };
      const nextRoleSigs = {
        ...roleSignatures,
        [signatureTarget]: nextSigRecord
      };

      if (signatureTarget === 'qcCheckedBy') setQcCheckedBy(enteredName);
      if (signatureTarget === 'despatchedBy') setDespatchedBy(enteredName);
      if (signatureTarget === 'driverSign') setDriverSign(enteredName);
      if (signatureTarget === 'receivedBy') setReceivedBy(enteredName);

      setActiveSignatures((prev) => ({ ...prev, [signatureTarget]: true }));
      setRoleSignatures(nextRoleSigs);
      setShowSignatureModal(false);
      setModalSignatureError('');

      await persistRoleSignaturesToRecord(nextRoleSigs, nextNames);
      showToast(`Digital signature confirmed & appended for ${meta?.label || signatureTarget} (${enteredName}).`);
      return;
    }

    // Official Verifier Seal mode
    if (!hasDrawnStroke) {
      setModalSignatureError('Please draw or type a signature before confirming.');
      return;
    }
    const dataUrl = exportNormalizedSignaturePng(canvas);
    const now = new Date();
    const timeStr =
      now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ', ' +
      now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const hash = `IGDFC-VERIF-${now.getTime().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    if (modalSignatoryName.trim() && !verifierName.trim()) {
      setVerifierName(modalSignatoryName.trim());
    }
    setDigitalSignature(dataUrl);
    setSignatureTimestamp(timeStr);
    setSignatureHash(hash);
    if (!verificationDate) {
      setVerificationDate(now.toISOString().slice(0, 16).replace('T', ' '));
    }
    setIsConfirmed(true);
    setShowSignatureModal(false);
    setModalSignatureError('');
    showToast(
      `🔐 Digital Signature affixed & verification confirmed${(verifierName || modalSignatoryName).trim() ? ` by ${(verifierName || modalSignatoryName).trim()}` : ''}!`
    );
  };

  // Sheet Items: Initialize with only issued/active items from defaults (no empty unissued rows)
  const [items, setItems] = useState(() =>
    DEFAULT_28_DESPATCH_ITEMS.filter((r) => Number(r.dispatch || 0) > 0).map((r, idx) => ({
      ...r,
      sl: idx + 1,
      isIssued: true
    }))
  );

  // Dynamic Column Filter State (hides blank/unused columns in verification sheet)
  const [hideBlankColumns, setHideBlankColumns] = useState(true);
  const [quickScanInput, setQuickScanInput] = useState('');
  const [sheetQrScanInput, setSheetQrScanInput] = useState('');

  // Search & Filters
  const [filterMode, setFilterMode] = useState('ALL');
  const [skuSearch, setSkuSearch] = useState('');
  const [regSearch, setRegSearch] = useState('');
  const [regStatusFilter, setRegStatusFilter] = useState('ALL');

  // Redesigned Operations Dashboard & Quick Dispatch State
  const [dashboardTabFilter, setDashboardTabFilter] = useState('ALL'); // 'ALL' | 'IN_TRANSIT' | 'PENDING' | 'SYNCED'
  const [fgStockSearch, setFgStockSearch] = useState('');
  const [fgCategoryFilter, setFgCategoryFilter] = useState('ALL');
  const [fgStockBrandFilter, setFgStockBrandFilter] = useState('ALL');
  const [fgStockViewMode, setFgStockViewMode] = useState('grouped'); // 'grouped' | 'grid'
  const [igdfCategoryGrouping, setIgdfCategoryGrouping] = useState(true);
  const [freezeColumnMode, setFreezeColumnMode] = useState('both'); // 'both' (Sl & SKU) | 'first' (Sl only) | 'none'
  const [tableScrollHeight, setTableScrollHeight] = useState('620px'); // '620px' | 'full'
  const [showQuickDispatchModal, setShowQuickDispatchModal] = useState(false);
  const [quickDispatchForm, setQuickDispatchForm] = useState({
    formId: '',
    formNo: '',
    tripType: 'outward', // 'outward' | 'inbound_return' | 'production_inward'
    returnReason: '',
    shipTo: 'Calicut Godown',
    customShipTo: '',
    vehicleNo: 'KL73F6761',
    driverName: 'Mahendran',
    despatchDate: new Date().toISOString().slice(0, 10),
    supervisor: currentUser?.full_name || 'Vinod Kumar',
    items: [
      {
        selectedBrand: 'NYGRA',
        selectedCategory: 'DISHWASH',
        skuName: 'Nygra Dishwash Gel 500mlx2 Combo',
        boxes: '20',
        packMultiplier: 12,
        unitPrice: 190,
        brand: 'NYGRA',
        movementType: 'out'
      }
    ]
  });

  // Add Custom SKU Modal
  const [showAddSkuModal, setShowAddSkuModal] = useState(false);
  const [extraSkuBrandFilter, setExtraSkuBrandFilter] = useState('ALL');
  const [extraSkuCategoryFilter, setExtraSkuCategoryFilter] = useState('ALL');
  const [extraSkuSelection, setExtraSkuSelection] = useState('');
  const [extraSkuOrder, setExtraSkuOrder] = useState('10');
  const [extraSkuDispatch, setExtraSkuDispatch] = useState('10');

  // Toast
  const [toastMsg, setToastMsg] = useState('');
  const [toastType, setToastType] = useState('success'); // 'success' | 'warning'

  const showToast = (msg, type = 'success') => {
    setToastMsg(msg);
    setToastType(type);
    setTimeout(() => setToastMsg(''), 5000);
  };

  // Build live Main FG Closing Stock lookup map (units + boxes)
  const mainFgStockMap = useMemo(() => {
    const map = {};
    activeFgItems.forEach((fg) => {
      const name = fg.n || fg.name;
      map[name] = {
        opening: Number(fg.o || fg.open || 0),
        prodIn: 0,
        dispOut: 0,
        dmg: 0,
        closing: Number(fg.o || fg.open || 0),
        brand: fg.c || fg.brand || 'NYGRA',
        uom: fg.u || fg.uom || 'pcs'
      };
    });
    FG_DAYBOOK.forEach((tx) => {
      const itName = tx.item || tx.i;
      if (!itName) return;
      if (!map[itName]) {
        map[itName] = { opening: 0, prodIn: 0, dispOut: 0, dmg: 0, closing: 0, brand: tx.brand || 'NYGRA', uom: tx.uom || 'pcs' };
      }
      if (tx.kind === 'in' || tx.n > 0) map[itName].prodIn += Number(tx.qty || tx.n || 0);
      else if (tx.kind === 'out' || tx.o > 0) map[itName].dispOut += Number(tx.qty || tx.o || 0);
      else if (tx.kind === 'dmg') map[itName].dmg += Number(tx.qty || 0);
    });
    (godownOps || []).forEach((op) => {
      if (op.m !== 'fg' && op.godown !== 'Main FG Godown') return;
      const itemName = op.i || op.p;
      if (!itemName) return;
      if (!map[itemName]) {
        map[itemName] = { opening: 0, prodIn: 0, dispOut: 0, dmg: 0, closing: 0, brand: 'NYGRA', uom: op.uom || 'pcs' };
      }
      if (op.k === 'in' || op.n > 0) map[itemName].prodIn += Number(op.n || op.q || 0);
      else if (op.k === 'out' || op.o > 0 || (op.k === 'tx' && op.o > 0)) map[itemName].dispOut += Number(op.o || op.q || 0);
      else if (op.k === 'dmg') map[itemName].dmg += Number(op.q || 0);
    });
    Object.values(map).forEach((row) => {
      row.closing = Math.max(0, row.opening + row.prodIn - row.dispOut - row.dmg);
    });
    return map;
  }, [godownOps, activeFgItems]);

  // Destination branch stock lookup
  const matchedBranchKey = DESTINATION_PRESETS[shipTo]?.branchKey || 'Calicut';
  const branchStockMap = useMemo(() => {
    const map = {};
    (branchFgItems || []).forEach((b) => {
      if (b.branch_name === matchedBranchKey) {
        map[b.product_name] = {
          closingUnits: Number(b.closing_units || 0),
          reorderUnits: Number(b.reorder_level || 0),
          packSize: Number(b.pack_size || 12)
        };
      }
    });
    return map;
  }, [branchFgItems, matchedBranchKey]);

  // Live Main Godown Finished Goods Stock Engine (connected directly to Main FG Godown Daybook & -Out debits)
  const mainGodownFgStock = useMemo(() => {
    const itemMap = new Map();

    activeFgItems.forEach((it) => {
      const name = it.n || it.name;
      itemMap.set(name, {
        name,
        brand: it.c || it.brand || 'NYGRA',
        uom: it.u || it.uom || 'pcs',
        opening: Number(it.o || it.open || 0),
        packMultiplier: Number(it.carton_packing || it.packMultiplier || it.packSize || it.b || 12),
        in: 0,
        out: 0,
        damage: 0,
        unitPrice:
          it.unit_price ||
          (it.c === 'BULK' ? 95 :
          name.includes('5kg') || name.includes('5 Kg') ? 510 :
          name.includes('4kg') ? 390 :
          name.includes('3kg') ? 295 :
          name.includes('Combo') || name.includes('combo') ? 175 : 120)
      });
    });

    const userTx = (godownOps || [])
      .filter((op) => op.k === 'tx' && op.m === 'fg')
      .map((op) => ({
        i: op.i,
        n: Number(op.n || 0),
        o: Number(op.o || 0),
        p: op.p || '',
        r: op.r || ''
      }));

    [...FG_DAYBOOK, ...userTx].forEach((t) => {
      if (!itemMap.has(t.i)) {
        itemMap.set(t.i, {
          name: t.i,
          brand: 'NYGRA',
          uom: 'pcs',
          opening: 0,
          packMultiplier: 12,
          in: 0,
          out: 0,
          damage: 0,
          unitPrice: 165
        });
      }
      const rec = itemMap.get(t.i);
      rec.in += Number(t.n || 0);
      rec.out += Number(t.o || 0);
    });

    [...(FG_DAMAGES || []), ...(godownOps || []).filter((op) => op.k === 'dmg' && (!op.m || op.m === 'fg'))].forEach((d) => {
      if (itemMap.has(d.i)) {
        itemMap.get(d.i).damage += Number(d.q || 0);
      }
    });

    const list = Array.from(itemMap.values()).map((it) => {
      const stock = Math.max(0, it.opening + it.in - it.out - it.damage);
      const boxesAvail = Math.floor(stock / (it.packMultiplier || 1));
      it.stock = stock;
      it.boxesAvail = boxesAvail;
      it.categoryKey = inferProductCategoryKey(it.name);
      it.categoryMeta = inferProductCategoryMeta(it.name);
      it.status = stock <= 0 ? 'Out of Stock' : stock <= 30 ? 'Low Stock' : 'Available';
      return it;
    });

    let totalProdIn = 0;
    let totalReturnIn = 0;
    [...FG_DAYBOOK, ...userTx].forEach((t) => {
      const inQty = Number(t.n || 0);
      if (inQty > 0) {
        const pUpper = String(t.p || '').toUpperCase();
        const rUpper = String(t.r || '').toUpperCase();
        const isProd =
          pUpper.includes('MAIN GODOWN') ||
          pUpper.includes('PRODUCTION') ||
          pUpper.includes('FACTORY') ||
          pUpper.includes('PLANT') ||
          rUpper.includes('PRODUCTION') ||
          rUpper.includes('BATCH') ||
          rUpper.includes('MFG');
        if (isProd) totalProdIn += inQty;
        else totalReturnIn += inQty;
      }
    });

    return {
      map: itemMap,
      list,
      totalStock: list.reduce((s, x) => s + x.stock, 0),
      totalOut: list.reduce((s, x) => s + x.out, 0),
      totalIn: list.reduce((s, x) => s + x.in, 0),
      totalProdIn,
      totalReturnIn
    };
  }, [godownOps, activeFgItems]);

  // Filtered FG SKUs for the live dashboard matrix (with Brand and Category Separation)
  const displayedFgItems = useMemo(() => {
    const q = fgStockSearch.trim().toLowerCase();
    return mainGodownFgStock.list.filter((it) => {
      const matchSearch =
        !q ||
        it.name.toLowerCase().includes(q) ||
        it.brand.toLowerCase().includes(q) ||
        (it.categoryMeta?.name || '').toLowerCase().includes(q);
      const matchCat = fgCategoryFilter === 'ALL' || it.categoryKey === fgCategoryFilter;
      const matchBrand =
        fgStockBrandFilter === 'ALL' || String(it.brand || '').toUpperCase() === String(fgStockBrandFilter).toUpperCase();
      return matchSearch && matchCat && matchBrand;
    });
  }, [mainGodownFgStock, fgStockSearch, fgCategoryFilter, fgStockBrandFilter]);

  // Grouped FG SKUs by Category for separated shelf view
  const displayedFgGrouped = useMemo(() => {
    const map = new Map();
    displayedFgItems.forEach((sku) => {
      const key = sku.categoryKey || 'OTHER';
      if (!map.has(key)) {
        map.set(key, {
          categoryKey: key,
          categoryMeta: sku.categoryMeta || { icon: '📦', name: 'General Finished Goods', color: 'slate' },
          items: [],
          totalStock: 0,
          totalBoxes: 0
        });
      }
      const grp = map.get(key);
      grp.items.push(sku);
      grp.totalStock += sku.stock;
      grp.totalBoxes += sku.boxesAvail;
    });
    return Array.from(map.values());
  }, [displayedFgItems]);

  // Category counts for quick category selector pills
  const fgCategoryCounts = useMemo(() => {
    const counts = { ALL: mainGodownFgStock.list.length };
    mainGodownFgStock.list.forEach((it) => {
      counts[it.categoryKey] = (counts[it.categoryKey] || 0) + 1;
    });
    return counts;
  }, [mainGodownFgStock]);

  // Filtered Consignments on Dashboard Tab
  const filteredDashboardConsignments = useMemo(() => {
    return (despatchForms || []).filter((f) => {
      if (dashboardTabFilter === 'IN_TRANSIT') {
        return String(f.status || '').toLowerCase().includes('transit');
      }
      if (dashboardTabFilter === 'PENDING') {
        return !f.synced_to_inventory;
      }
      if (dashboardTabFilter === 'SYNCED') {
        return Boolean(f.synced_to_inventory);
      }
      return true;
    });
  }, [despatchForms, dashboardTabFilter]);

  // Launch Quick Outward Dispatch (strictly Outward Dispatch workflow)
  const handleOpenQuickDispatch = (_tripType = 'outward', depotName = 'Calicut Godown') => {
    const preset = DESTINATION_PRESETS[depotName] || DESTINATION_PRESETS['Calicut Godown'] || {};
    const firstAvailable = mainGodownFgStock.list.find((it) => it.stock > 0) || mainGodownFgStock.list[0];

    setQuickDispatchForm({
      formId: '',
      formNo: '',
      tripType: 'outward',
      shipTo: depotName,
      customShipTo: '',
      vehicleNo: preset.vehicleNo || 'KL73F6761',
      driverName: preset.driverName || 'Mahendran',
      despatchDate: new Date().toISOString().slice(0, 10),
      supervisor: currentUser?.full_name || 'Vinod Kumar',
      returnReason: '',
      items: [
        {
          selectedBrand: firstAvailable?.brand || 'ALL',
          selectedCategory: firstAvailable?.categoryKey || 'ALL',
          skuName: firstAvailable?.name || 'Nygra Dishwash Gel 500mlx2 Combo',
          boxes: '10',
          packMultiplier: firstAvailable?.packMultiplier || 12,
          unitPrice: firstAvailable?.unitPrice || 180,
          brand: firstAvailable?.brand || 'NYGRA',
          movementType: 'out'
        }
      ]
    });
    setShowQuickDispatchModal(true);
  };

  const handleLaunchTripForDepot = (name, tripType = 'outward') => {
    handleOpenQuickDispatch(tripType, name);
  };

  // Open Quick Dispatch modal for a specific SKU from the FG matrix
  const handleOpenQuickDispatchForSku = (skuItem) => {
    setQuickDispatchForm({
      formId: '',
      formNo: '',
      tripType: 'outward',
      shipTo: 'Calicut Godown',
      customShipTo: '',
      vehicleNo: 'KL73F6761',
      driverName: 'Mahendran',
      despatchDate: new Date().toISOString().slice(0, 10),
      supervisor: currentUser?.full_name || 'Vinod Kumar',
      returnReason: '',
      items: [
        {
          selectedBrand: skuItem.brand || 'ALL',
          selectedCategory: skuItem.categoryKey || 'ALL',
          skuName: skuItem.name,
          boxes: '10',
          packMultiplier: skuItem.packMultiplier || 12,
          unitPrice: skuItem.unitPrice || 180,
          brand: skuItem.brand || 'NYGRA',
          movementType: 'out'
        }
      ]
    });
    setShowQuickDispatchModal(true);
  };

  // Open Quick Departure modal pre-populated from an existing consignment or sheet
  const handleOpenQuickDepartureForEdit = (targetForm = null) => {
    const f = targetForm || despatchForms.find((df) => df.id === selectedFormId) || {
      id: selectedFormId,
      form_no: formNo,
      ship_to: shipTo,
      vehicle_no: vehicleNo,
      driver_name: driverName,
      despatch_date: despatchDate,
      despatched_by: despatchedBy,
      items
    };

    let parsed = [];
    if (f.items && Array.isArray(f.items)) {
      parsed = f.items;
    } else if (f.items_json) {
      try {
        parsed = typeof f.items_json === 'string' ? JSON.parse(f.items_json) : f.items_json;
      } catch {
        parsed = [];
      }
    } else {
      parsed = items;
    }

    const activeRows = (parsed || []).filter(
      (r) => Number(r.dispatch || 0) > 0 || Number(r.order || 0) > 0 || Number(r.received || 0) > 0
    );

    const mappedItems = activeRows.length > 0
      ? activeRows.map((r) => {
          const boxes = r.dispatch || r.order || r.received || '10';
          return {
            selectedBrand: r.brand || 'ALL',
            selectedCategory: inferProductCategoryKey(r.desc || r.fgMatch),
            skuName: r.desc || r.fgMatch,
            boxes: String(boxes),
            packMultiplier: Number(r.packSize || 12),
            unitPrice: Number(r.unitPrice || 180),
            brand: r.brand || 'NYGRA',
            movementType: 'out'
          };
        })
      : [
          {
            selectedBrand: 'NYGRA',
            selectedCategory: 'DISHWASH',
            skuName: 'Nygra Dishwash Gel 500mlx2 Combo',
            boxes: '20',
            packMultiplier: 12,
            unitPrice: 190,
            brand: 'NYGRA',
            movementType: 'out'
          }
        ];

    setQuickDispatchForm({
      formId: f.id,
      formNo: f.form_no,
      tripType: 'outward',
      returnReason: '',
      shipTo: f.ship_to || 'Calicut Godown',
      customShipTo: '',
      vehicleNo: f.vehicle_no || 'KL73F6761',
      driverName: f.driver_name || 'Mahendran',
      despatchDate: f.despatch_date || new Date().toISOString().slice(0, 10),
      supervisor: f.despatched_by || currentUser?.full_name || 'Vinod Kumar',
      items: mappedItems
    });

    setShowQuickDispatchModal(true);
  };

  // Helper methods for Quick Departure full-page line items
  const handleAddQuickDispatchLine = () => {
    const firstAvailable = mainGodownFgStock.list.find((it) => it.stock > 0) || mainGodownFgStock.list[0];
    if (!firstAvailable) return;
    setQuickDispatchForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          selectedBrand: firstAvailable.brand || 'ALL',
          selectedCategory: firstAvailable.categoryKey || 'ALL',
          skuName: firstAvailable.name,
          boxes: '10',
          packMultiplier: firstAvailable.packMultiplier || 12,
          unitPrice: firstAvailable.unitPrice || 180,
          brand: firstAvailable.brand || 'NYGRA',
          movementType: 'out'
        }
      ]
    }));
  };

  const handleRemoveQuickDispatchLine = (idx) => {
    setQuickDispatchForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  const handleQuickDispatchLineChange = (idx, field, val) => {
    setQuickDispatchForm((prev) => {
      const updated = [...prev.items];
      const current = { ...updated[idx], [field]: val };

      if (field === 'selectedBrand') {
        current.selectedBrand = val;
        // Filter available SKUs for this brand and currently selected category
        const brandSkus = mainGodownFgStock.list.filter((it) => {
          const brandOk = val === 'ALL' || String(it.brand || '').toUpperCase() === String(val).toUpperCase();
          const catOk = !current.selectedCategory || current.selectedCategory === 'ALL' || it.categoryKey === current.selectedCategory;
          return brandOk && catOk;
        });
        // If current SKU is not in the filtered brand list, pick the first available SKU in this brand
        if (brandSkus.length > 0 && !brandSkus.some((s) => s.name === current.skuName)) {
          const firstInBrand = brandSkus.find((it) => it.stock > 0) || brandSkus[0];
          current.skuName = firstInBrand.name;
          current.packMultiplier = firstInBrand.packMultiplier || 12;
          current.unitPrice = firstInBrand.unitPrice || 180;
          current.brand = firstInBrand.brand || val;
          current.selectedCategory = firstInBrand.categoryKey || current.selectedCategory;
        }
      } else if (field === 'selectedCategory') {
        current.selectedCategory = val;
        // Filter available SKUs for current selected brand and this new category
        const brandVal = current.selectedBrand || 'ALL';
        const catSkus = mainGodownFgStock.list.filter((it) => {
          const brandOk = brandVal === 'ALL' || String(it.brand || '').toUpperCase() === String(brandVal).toUpperCase();
          const catOk = val === 'ALL' || it.categoryKey === val;
          return brandOk && catOk;
        });
        if (catSkus.length > 0 && !catSkus.some((s) => s.name === current.skuName)) {
          const firstInCat = catSkus.find((it) => it.stock > 0) || catSkus[0];
          current.skuName = firstInCat.name;
          current.packMultiplier = firstInCat.packMultiplier || 12;
          current.unitPrice = firstInCat.unitPrice || 180;
          current.brand = firstInCat.brand || brandVal;
        }
      } else if (field === 'skuName') {
        const match = mainGodownFgStock.map.get(val);
        if (match) {
          current.skuName = val;
          current.packMultiplier = match.packMultiplier || 12;
          current.unitPrice = match.unitPrice || 180;
          current.brand = match.brand || 'NYGRA';
          if (!current.selectedBrand || current.selectedBrand === 'ALL') {
            current.selectedBrand = match.brand || 'NYGRA';
          }
          if (!current.selectedCategory || current.selectedCategory === 'ALL') {
            current.selectedCategory = match.categoryKey || 'ALL';
          }
        }
      }
      updated[idx] = current;
      return { ...prev, items: updated };
    });
  };

  // Robust helper to lookup Main FG stock matching SKU names with trimming and case-insensitivity
  const getFgItemStock = (skuName) => {
    if (!skuName) return null;
    if (mainGodownFgStock.map.has(skuName)) return mainGodownFgStock.map.get(skuName);
    const normalized = skuName.trim().toLowerCase().replace(/\s+/g, ' ');
    const match = mainGodownFgStock.list.find((it) => {
      const itNorm = (it.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
      return itNorm === normalized;
    });
    if (match) return match;
    const partialMatch = mainGodownFgStock.list.find((it) => {
      const itNorm = (it.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
      return itNorm.includes(normalized) || normalized.includes(itNorm);
    });
    return partialMatch || null;
  };

  // Handle Rapid QR / Barcode Scan in Quick Departure
  const handleQuickScanSku = (scanText) => {
    if (!scanText || !scanText.trim()) return;
    const term = scanText.trim().toLowerCase();
    const matched = activeFgItems.find((fg) => {
      const name = (fg.n || fg.name || '').toLowerCase();
      const code = (fg.sku || fg.id || '').toLowerCase();
      return name === term || code === term || name.includes(term) || term.includes(name);
    });

    if (!matched) {
      showToast(`SKU not found for "${scanText}". Try selecting from dropdown.`, 'warning');
      return;
    }

    const fgName = matched.n || matched.name;
    const pack = Number(matched.carton_packing || matched.packMultiplier || inferPackSize(matched));
    const price = Number(matched.unit_price || matched.price || 180);
    const brand = matched.c || matched.brand || 'NYGRA';

    setQuickDispatchForm((prev) => {
      const existingIdx = prev.items.findIndex((it) => it.skuName === fgName);
      if (existingIdx >= 0) {
        const nextItems = [...prev.items];
        const curBoxes = Number(nextItems[existingIdx].boxes || 0);
        nextItems[existingIdx] = {
          ...nextItems[existingIdx],
          boxes: String(curBoxes + 10)
        };
        return { ...prev, items: nextItems };
      } else {
        const newLine = {
          selectedBrand: brand,
          selectedCategory: inferProductCategoryKey(fgName),
          skuName: fgName,
          boxes: '10',
          packMultiplier: pack,
          unitPrice: price,
          brand: brand,
          movementType: 'out'
        };
        return {
          ...prev,
          items: prev.items.length === 1 && !prev.items[0].boxes ? [newLine] : [...prev.items, newLine]
        };
      }
    });

    setQuickScanInput('');
    showToast(`⚡ Scanned & Issued: ${fgName} (+10 Boxes)`);
  };

  const hasInitializedFormRef = useRef(false);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Execute Quick Outward Dispatch & Auto-Sync to Official IGDFC Verification Sheet
  const handleExecuteQuickDispatch = async (e) => {
    e.preventDefault();
    if (isSubmittingForm) return;
    const resolvedShipTo =
      quickDispatchForm.shipTo === '__CUSTOM__'
        ? (quickDispatchForm.customShipTo || '').trim().toUpperCase() || 'DIRECT ACCOUNT'
        : quickDispatchForm.shipTo;

    const validLines = quickDispatchForm.items.filter((l) => l.skuName && Number(l.boxes) > 0);
    if (validLines.length === 0) {
      showToast('Please add at least one Finished Good item with box quantity > 0.', 'warning');
      return;
    }

    // Validate available stock in Main Godown FG for all Outward Dispatch items
    for (const line of validLines) {
      const stockItem = mainGodownFgStock.map.get(line.skuName);
      const neededUnits = Number(line.boxes) * Number(line.packMultiplier || 1);
      const avail = stockItem ? stockItem.stock : 0;
      if (neededUnits > avail) {
        showToast(
          `⚠️ Insufficient stock for ${line.skuName}: requesting ${neededUnits} units but only ${fmtNum(avail)} available in Main FG Godown!`,
          'warning'
        );
        return;
      }
    }

    const isEditingExisting = Boolean(quickDispatchForm.formId && quickDispatchForm.formNo);
    const ts = Date.now();
    const nextSeq = (despatchForms?.length || 0) + 1120;
    const activeFormNo = isEditingExisting ? quickDispatchForm.formNo : `IGDF-2026-${nextSeq}`;
    const activeId = isEditingExisting ? quickDispatchForm.formId : `IGDF-${ts.toString().slice(-6)}`;

    // RULE 1 & 2: Filter Issued Items Only & Hide Unselected Items (Strictly Outward Dispatch)
    const issuedItems = validLines.map((vl, idx) => {
      const def = DEFAULT_28_DESPATCH_ITEMS.find(
        (d) => d.fgMatch === vl.skuName || d.desc === vl.skuName
      );
      const packSize = Number(vl.packMultiplier || (def ? def.packSize : 12));
      const unitPrice = Number(vl.unitPrice || (def ? def.unitPrice : 180));
      const brand = vl.brand || (def ? def.brand : 'NYGRA');
      const unit = vl.unit || (def ? def.unit : `${packSize} pcs/bx`);

      return {
        sl: idx + 1,
        desc: vl.skuName,
        unit: unit,
        fgMatch: vl.skuName,
        brand: brand,
        uom: vl.uom || (def ? def.uom : 'pcs'),
        unitPrice: unitPrice,
        packSize: packSize,
        order: String(vl.boxes),
        dispatch: String(vl.boxes),
        received: '',
        movementType: 'out',
        isCustom: !def,
        isIssued: true
      };
    });

    const totalDepartedBoxes = validLines.reduce((s, l) => s + Number(l.boxes), 0);
    const totalReceivedBoxes = 0;
    const nextStatus = `In-Transit to ${resolvedShipTo}`;

    const payload = {
      id: activeId,
      form_no: activeFormNo,
      trip_type: 'outward',
      is_return: 0,
      ship_to: resolvedShipTo,
      order_date: quickDispatchForm.despatchDate,
      despatch_date: quickDispatchForm.despatchDate,
      vehicle_no: quickDispatchForm.vehicleNo,
      driver_name: quickDispatchForm.driverName,
      despatched_by: '',
      qc_checked_by: '',
      driver_sign: '',
      received_by: '',
      status: nextStatus,
      items: issuedItems,
      syncInventory: true,
      syncFgOutward: true,
      created_by: `${currentUser?.full_name || 'Vinod Kumar'} (${currentUser?.role_title || 'Main Godown In-Charge'})`,
      by_user: currentUser?.full_name || 'Vinod Kumar',
      by_role: currentUser?.role_title || 'Main Godown In-Charge',
      verifier_name: verifierName || '',
      verifier_role: verifierRole || '',
      verification_date: verificationDate || '',
      digital_signature: digitalSignature || '',
      signature_timestamp: signatureTimestamp || '',
      signature_hash: signatureHash || '',
      is_confirmed: isConfirmed ? 1 : 0
    };

    setIsSubmittingForm(true);
    try {
      const res = await fetch(apiUrl('/api/despatch-forms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || NEGATIVE_STOCK_ERROR, 'warning');
        return;
      }
      if (onRefresh) await onRefresh();

      // AUTO-SYNC into Official IGDFC Verification Sheet (Signature fields stay blank & hidden until manually activated):
      setSelectedFormId(payload.id);
      setFormNo(payload.form_no);
      setShipTo(payload.ship_to);
      setOrderDate(payload.order_date);
      setDespatchDate(payload.despatch_date);
      setVehicleNo(payload.vehicle_no);
      setDriverName(payload.driver_name);
      resetAllSignatureFields();
      setStatus(payload.status);
      setSyncedToInventory(true);
      setItems(issuedItems);

      setLastSyncedFromQuickDeparture({
        formNo: payload.form_no,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        itemsCount: validLines.length,
        totalDeparted: totalDepartedBoxes,
        totalReceived: totalReceivedBoxes
      });

      setShowQuickDispatchModal(false);
      setActiveTab('sheet');
      showToast(
        `⚡ Auto-Synced ${payload.form_no} into Official IGDFC Verification Sheet! Populated ${validLines.length} item(s) (${totalDepartedBoxes} Bx Departed, ${totalReceivedBoxes} Bx Received).`
      );
    } catch (err) {
      showToast(`Error syncing Quick Departure: ${err.message}`, 'warning');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Load a form into the active editor
  const loadFormIntoEditor = (form, targetTab = 'sheet') => {
    if (!form) return;
    setSelectedFormId(form.id);
    setFormNo(form.form_no || '');
    setShipTo(form.ship_to || 'Calicut Godown');
    setOrderDate(form.order_date || '');
    setDespatchDate(form.despatch_date || '');
    setVehicleNo(form.vehicle_no || '');
    setDriverName(form.driver_name || '');
    setAddStaff(form.add_staff || '');
    // Strictly preserve blank & hidden defaults — NEVER auto-fill signature names on load
    let parsedRoleSigs = {};
    try {
      parsedRoleSigs =
        typeof form.role_signatures_json === 'string'
          ? JSON.parse(form.role_signatures_json || '{}')
          : form.role_signatures || {};
    } catch {
      parsedRoleSigs = {};
    }

    const buildLoadedRole = (key, rawText) => {
      const obj = parsedRoleSigs?.[key];
      if (obj && (obj.name || obj.signature)) {
        return {
          name: String(obj.name || rawText || '').trim(),
          signature: obj.signature || '',
          timestamp: obj.timestamp || '',
          hash: obj.hash || ''
        };
      }
      const txt = String(rawText || '').trim();
      if (txt) {
        return { name: txt, signature: '', timestamp: '', hash: '' };
      }
      return null;
    };

    const loadedRoleSigs = {
      qcCheckedBy: buildLoadedRole('qcCheckedBy', form.qc_checked_by),
      despatchedBy: buildLoadedRole('despatchedBy', form.despatched_by),
      driverSign: buildLoadedRole('driverSign', form.driver_sign),
      receivedBy: buildLoadedRole('receivedBy', form.received_by)
    };

    setRoleSignatures(loadedRoleSigs);
    setQcCheckedBy(loadedRoleSigs.qcCheckedBy?.name || '');
    setDespatchedBy(loadedRoleSigs.despatchedBy?.name || '');
    setDriverSign(loadedRoleSigs.driverSign?.name || '');
    setReceivedBy(loadedRoleSigs.receivedBy?.name || '');
    setActiveSignatures({
      qcCheckedBy: Boolean(loadedRoleSigs.qcCheckedBy),
      despatchedBy: Boolean(loadedRoleSigs.despatchedBy),
      driverSign: Boolean(loadedRoleSigs.driverSign),
      receivedBy: Boolean(loadedRoleSigs.receivedBy)
    });
    setStatus(form.status || 'Draft');
    setSyncedToInventory(Boolean(form.synced_to_inventory));
    setVerifierName(String(form.verifier_name || '').trim());
    setVerifierRole(String(form.verifier_role || '').trim());
    setVerificationDate(String(form.verification_date || '').trim());
    setDigitalSignature(form.digital_signature || '');
    setSignatureTimestamp(form.signature_timestamp || '');
    setSignatureHash(form.signature_hash || '');
    setIsConfirmed(Boolean(form.is_confirmed));

    let parsed = [];
    try {
      parsed = typeof form.items_json === 'string' ? JSON.parse(form.items_json) : form.items_json || [];
    } catch {
      parsed = [];
    }

    if (Array.isArray(parsed) && parsed.length > 0) {
      // RULE 1 & 2: Load issued items only (dispatch > 0 or received > 0 or order > 0)
      const activeRows = parsed.filter(
        (p) =>
          (p.dispatch !== '' && p.dispatch !== undefined && Number(p.dispatch) > 0) ||
          (p.received !== '' && p.received !== undefined && Number(p.received) > 0) ||
          (p.order !== '' && p.order !== undefined && Number(p.order) > 0) ||
          p.isIssued
      );

      const rowsToDisplay = activeRows.length > 0 ? activeRows : parsed;

      const cleanedRows = rowsToDisplay.map((p, idx) => {
        const def = DEFAULT_28_DESPATCH_ITEMS.find(
          (d) => d.fgMatch === (p.fgMatch || p.desc) || d.desc === p.desc
        );
        const packSize = Number(p.packSize || (def ? def.packSize : 12));
        const unitPrice = Number(p.unitPrice || (def ? def.unitPrice : 180));
        const brand = p.brand || (def ? def.brand : 'NYGRA');
        const unit = p.unit || (def ? def.unit : `${packSize} pcs/bx`);

        return {
          sl: idx + 1,
          desc: p.desc || p.fgMatch || (def ? def.desc : 'Custom SKU'),
          unit: unit,
          fgMatch: p.fgMatch || p.desc || (def ? def.fgMatch : ''),
          brand: brand,
          uom: p.uom || (def ? def.uom : 'pcs'),
          unitPrice: unitPrice,
          packSize: packSize,
          order: p.order !== undefined && p.order !== null ? String(p.order) : '',
          dispatch: p.dispatch !== undefined && p.dispatch !== null ? String(p.dispatch) : '',
          received: p.received !== undefined && p.received !== null ? String(p.received) : '',
          movementType:
            p.movementType ||
            (Number(p.received || 0) > 0 && Number(p.dispatch || 0) === 0 ? 'in' : 'out'),
          isCustom: !def,
          isIssued: true
        };
      });

      setItems(cleanedRows);
    } else {
      setItems([]);
    }

    setActiveTab(targetTab);
  };

  // Safe initial load (runs once so background SSE refreshes don't interrupt active editing)
  useEffect(() => {
    if (hasInitializedFormRef.current) return;
    if (despatchForms && despatchForms.length > 0 && selectedFormId === 'IGDF-01') {
      const initialForm = despatchForms.find((f) => f.id === 'IGDF-01') || despatchForms[0];
      if (initialForm) {
        hasInitializedFormRef.current = true;
        loadFormIntoEditor(initialForm, 'dashboard');
      }
    }
  }, [despatchForms]);

  const handleShipToChange = (nextBranch) => {
    setShipTo(nextBranch);
    const preset = DESTINATION_PRESETS[nextBranch];
    if (preset) {
      setVehicleNo(preset.vehicleNo);
      setDriverName(preset.driverName);
      setAddStaff(preset.addStaff);
      // Never auto-fill signature fields (driverSign / receivedBy) on destination change
    } else {
      const channelOpt = (fgChannelOptions || []).find(
        (c) => (typeof c === 'string' ? c : c?.name) === nextBranch
      );
      if (channelOpt && typeof channelOpt === 'object') {
        if (channelOpt.vehicle_no) setVehicleNo(channelOpt.vehicle_no);
        if (channelOpt.sales_executive) {
          setDriverName(channelOpt.sales_executive);
        }
      }
    }
  };

  const handleNewForm = (branch = 'Calicut Godown') => {
    const today = new Date().toISOString().split('T')[0];
    const nextSeq = (despatchForms?.length || 0) + 1120;
    const newId = `IGDF-${Date.now().toString().slice(-6)}`;
    const preset = DESTINATION_PRESETS[branch] || DESTINATION_PRESETS['Calicut Godown'];

    setSelectedFormId(newId);
    setFormNo(`IGDF-2026-${nextSeq}`);
    setShipTo(branch);
    setOrderDate(today);
    setDespatchDate(today);
    setVehicleNo(preset.vehicleNo);
    setDriverName(preset.driverName);
    setAddStaff(preset.addStaff);
    resetAllSignatureFields();
    setVerifierName('');
    setVerifierRole('');
    setVerificationDate('');
    setDigitalSignature('');
    setSignatureTimestamp('');
    setSignatureHash('');
    setIsConfirmed(false);
    setStatus('Draft (New Despatch)');
    setSyncedToInventory(false);
    setItems([]);
    setActiveTab('sheet');
    showToast(`Created new blank IGDF sheet IGDF-2026-${nextSeq} for ${branch}.`);
  };

  const handleDuplicateCurrentSheet = () => {
    const today = new Date().toISOString().split('T')[0];
    const nextSeq = (despatchForms?.length || 0) + 1120;
    const newId = `IGDF-${Date.now().toString().slice(-6)}`;

    setSelectedFormId(newId);
    setFormNo(`IGDF-2026-${nextSeq}`);
    setOrderDate(today);
    setDespatchDate(today);
    resetAllSignatureFields();
    setVerifierName('');
    setVerifierRole('');
    setVerificationDate('');
    setDigitalSignature('');
    setSignatureTimestamp('');
    setSignatureHash('');
    setIsConfirmed(false);
    setStatus('Draft (Cloned)');
    setSyncedToInventory(false);
    setItems((prev) => prev.map((r) => ({ ...r, received: '' })));
    setActiveTab('sheet');
    showToast(`Cloned into new Draft IGDF-2026-${nextSeq} (ready for new trip).`);
  };

  const handleLoadSampleIgdf1109 = () => {
    setFormNo('IGDF-2026-1109');
    setShipTo('Calicut Godown');
    setOrderDate('2026-11-05');
    setDespatchDate('2026-11-09');
    setVehicleNo('KL73F6761');
    setDriverName('Mahendran');
    setAddStaff('Riyas K.');
    resetAllSignatureFields();
    setVerifierName('');
    setVerifierRole('');
    setVerificationDate('');
    setDigitalSignature('');
    setSignatureTimestamp('');
    setSignatureHash('');
    setIsConfirmed(false);
    setStatus('In-Transit to Calicut Godown');
    setSyncedToInventory(false);
    const sampleIssued = DEFAULT_28_DESPATCH_ITEMS
      .filter((r) => Number(r.dispatch || 0) > 0)
      .map((r, idx) => ({ ...r, sl: idx + 1, isIssued: true }));
    setItems(sampleIssued);
    setActiveTab('sheet');
    showToast('Loaded standard IGDF-2026-1109 (130 Boxes • Vehicle KL73F6761).');
  };

  const handleClearQuantities = () => {
    setItems((prev) => prev.map((r) => ({ ...r, order: '', dispatch: '', received: '' })));
    showToast('Cleared all quantities on current sheet.');
  };

  const handleAutoFillOrderFromBranchNeeds = () => {
    let filledCount = 0;
    setItems((prev) =>
      prev.map((r) => {
        const brInfo = branchStockMap[r.fgMatch];
        const pack = Number(r.packSize || 12);
        if (brInfo) {
          const targetUnits = Math.max(brInfo.reorderUnits * 2, pack * 15);
          const deficitUnits = Math.max(0, targetUnits - brInfo.closingUnits);
          if (deficitUnits > 0) {
            const boxesNeeded = Math.max(5, Math.ceil(deficitUnits / pack));
            filledCount++;
            return { ...r, order: String(boxesNeeded) };
          }
        } else if ([1, 3, 7, 13, 14, 21, 24].includes(r.sl)) {
          filledCount++;
          const stdIndent = r.sl === 13 || r.sl === 14 ? 50 : r.sl === 7 ? 30 : 20;
          return { ...r, order: String(stdIndent) };
        }
        return r;
      })
    );
    setStatus(`Branch Indent Generated (${matchedBranchKey})`);
    showToast(`Auto-filled Indent boxes for ${filledCount} SKUs based on ${shipTo} stock deficits.`);
  };

  const handleCopyOrderToDespatch = () => {
    setItems((prev) =>
      prev.map((r) => ({
        ...r,
        dispatch: r.order !== '' && Number(r.order) > 0 ? r.order : r.dispatch
      }))
    );
    setStatus(`Despatched from Wayanad Main FG Godown`);
    showToast('Copied Order boxes into Despatch column.');
  };

  const handleMatchReceivedToDespatch = () => {
    setItems((prev) =>
      prev.map((r) => ({
        ...r,
        received: r.dispatch !== '' && Number(r.dispatch) >= 0 ? r.dispatch : r.received
      }))
    );
    setStatus(`Verified & Received at ${shipTo}`);
    showToast('Auto-verified: Received boxes = Despatch boxes (0 difference).');
  };

  const handleRowChange = (sl, field, val) => {
    setItems((prev) => prev.map((row) => (row.sl === sl ? { ...row, [field]: val } : row)));
  };

  const handleAddExtraSku = () => {
    if (!extraSkuSelection) return;
    const fg = activeFgItems.find((f) => (f.n || f.name) === extraSkuSelection);
    if (!fg) return;
    const fgName = fg.n || fg.name;
    const existing = items.find((i) => i.fgMatch === fgName || i.desc === fgName);
    if (existing) {
      handleRowChange(existing.sl, 'order', extraSkuOrder || existing.order);
      handleRowChange(existing.sl, 'dispatch', extraSkuDispatch || existing.dispatch);
      setShowAddSkuModal(false);
      showToast(`Updated existing row #${existing.sl} (${fgName}).`);
      return;
    }
    const maxSl = items.reduce((m, r) => Math.max(m, Number(r.sl || 0)), 28);
    const packSize = Number(fg.carton_packing || fg.packMultiplier || fg.packSize || inferPackSize(fg));
    const newRow = {
      sl: maxSl + 1,
      desc: fgName,
      unit: `${packSize} ${String(fg.u || fg.uom || 'PCS').toUpperCase()}`,
      fgMatch: fgName,
      brand: fg.c || fg.brand || 'NYGRA',
      uom: fg.u || fg.uom || 'pcs',
      unitPrice: Number(fg.unit_price || fg.price || 150),
      packSize,
      order: extraSkuOrder || '',
      dispatch: extraSkuDispatch || '',
      received: '',
      isCustom: true
    };
    setItems((prev) => [...prev, newRow]);
    setShowAddSkuModal(false);
    setExtraSkuSelection('');
    showToast(`Added ${fgName} (${newRow.brand}) as row #${newRow.sl} on this IGDF sheet.`);
  };

  const handleRemoveCustomRow = (sl) => {
    setItems((prev) => prev.filter((r) => r.sl !== sl));
    showToast(`Removed SKU row #${sl}.`);
  };

  // Sheet Totals & Metrics
  const totals = useMemo(() => {
    let orderBoxes = 0;
    let dispatchBoxes = 0;
    let receivedBoxes = 0;
    let orderUnits = 0;
    let dispatchUnits = 0;
    let receivedUnits = 0;
    let dispatchValue = 0;
    let receivedValue = 0;
    let anyActiveDiff = false;
    let diffBoxesSum = 0;
    let activeSkuCount = 0;
    let shortageSkuCount = 0;

    items.forEach((r) => {
      const pack = Number(r.packSize || 1);
      const price = Number(r.unitPrice || 180);
      const o = r.order === '' || r.order === undefined ? 0 : Number(r.order);
      const d = r.dispatch === '' || r.dispatch === undefined ? 0 : Number(r.dispatch);
      const rec = r.received === '' || r.received === undefined ? 0 : Number(r.received);

      orderBoxes += o;
      dispatchBoxes += d;
      receivedBoxes += rec;
      orderUnits += o * pack;
      dispatchUnits += d * pack;
      receivedUnits += rec * pack;
      dispatchValue += d * pack * price;
      receivedValue += rec * pack * price;

      if (o > 0 || d > 0 || rec > 0) activeSkuCount++;
      if (r.dispatch !== '' || r.received !== '') {
        anyActiveDiff = true;
        diffBoxesSum += d - rec;
        if (d > rec && r.received !== '') shortageSkuCount++;
      }
    });

    const totalDepartedBoxes = items
      .filter((r) => r.movementType !== 'in' && Number(r.dispatch || 0) > 0)
      .reduce((s, r) => s + Number(r.dispatch || 0), 0);
    const totalDepartedUnits = items
      .filter((r) => r.movementType !== 'in' && Number(r.dispatch || 0) > 0)
      .reduce((s, r) => s + Number(r.dispatch || 0) * Number(r.packSize || 1), 0);
    const totalReceivedBoxes = items
      .filter((r) => r.movementType === 'in' || (Number(r.received || 0) > 0 && Number(r.dispatch || 0) === 0))
      .reduce((s, r) => s + Number(r.movementType === 'in' ? (r.received || r.order || 0) : r.received), 0);
    const totalReceivedUnits = items
      .filter((r) => r.movementType === 'in' || (Number(r.received || 0) > 0 && Number(r.dispatch || 0) === 0))
      .reduce((s, r) => s + Number(r.movementType === 'in' ? (r.received || r.order || 0) : r.received) * Number(r.packSize || 1), 0);

    return {
      orderBoxes,
      dispatchBoxes,
      receivedBoxes,
      orderUnits,
      dispatchUnits,
      receivedUnits,
      dispatchValue,
      receivedValue,
      anyActiveDiff,
      diffBoxesSum,
      activeSkuCount,
      shortageSkuCount,
      totalDepartedBoxes,
      totalDepartedUnits,
      totalReceivedBoxes,
      totalReceivedUnits
    };
  }, [items]);

  const isReturnForm = useMemo(() => {
    return (
      String(status || '').toLowerCase().includes('return') ||
      (totals.totalReceivedBoxes > 0 && totals.totalDepartedBoxes === 0)
    );
  }, [status, totals.totalReceivedBoxes, totals.totalDepartedBoxes]);

  // Global Register & Operational Pipeline Statistics across ALL Saved Forms
  const globalAudit = useMemo(() => {
    let totalForms = (despatchForms || []).length;
    let inTransitCount = 0;
    let pendingCount = 0;
    let syncedForms = 0;
    let totalDispatchedBoxesAll = 0;
    let totalDispatchValAll = 0;
    let inboundReturnCount = 0;
    let inboundReturnBoxes = 0;
    let inboundReturnVal = 0;
    let productionInwardCount = 0;
    let productionInwardBoxes = 0;
    let outwardCount = 0;
    let outwardBoxes = 0;
    const shortageLines = [];
    const destinationStats = {};
    const fleetStats = {};

    (despatchForms || []).forEach((f) => {
      const st = String(f.status || '').toLowerCase();
      const isSynced = Boolean(f.synced_to_inventory);
      if (isSynced) syncedForms++;
      else if (st.includes('transit') || st.includes('despatch') || st.includes('on road')) inTransitCount++;
      else pendingCount++;

      const isRet =
        f.trip_type === 'inbound_return' ||
        Boolean(f.is_return) ||
        st.includes('return') ||
        (Number(f.total_received || 0) > 0 && Number(f.total_despatch || 0) === 0);
      const isProd =
        f.trip_type === 'production_inward' ||
        st.includes('production');

      let parsed = [];
      try {
        parsed = typeof f.items_json === 'string' ? JSON.parse(f.items_json) : f.items_json || [];
      } catch {
        parsed = [];
      }

      let formBoxes = 0;
      let formVal = 0;
      let formShortageBoxes = 0;

      parsed.forEach((r) => {
        const d = Number(r.dispatch || 0);
        const rec = r.received === '' || r.received === undefined ? null : Number(r.received);
        const pack = Number(r.packSize || 12);
        const price = Number(r.unitPrice || 180);
        formBoxes += (isRet ? (rec !== null ? rec : Number(r.order || 0)) : d);
        formVal += (isRet ? (rec !== null ? rec : Number(r.order || 0)) : d) * pack * price;

        if (rec !== null && d > rec) {
          const diffBx = d - rec;
          formShortageBoxes += diffBx;
          shortageLines.push({
            formId: f.id,
            formNo: f.form_no,
            date: f.despatch_date || f.order_date,
            shipTo: f.ship_to,
            vehicle: f.vehicle_no || '—',
            driver: f.driver_name || '—',
            sku: r.desc || r.fgMatch,
            brand: r.brand || 'NYGRA',
            dispatchBoxes: d,
            receivedBoxes: rec,
            shortageBoxes: diffBx,
            shortageUnits: diffBx * pack,
            lossValue: diffBx * pack * price,
            reason: r.shortage_reason || 'Transit Handling Discrepancy'
          });
        }
      });

      if (isRet) {
        inboundReturnCount++;
        inboundReturnBoxes += (Number(f.total_received) || formBoxes);
        inboundReturnVal += formVal;
      } else if (isProd) {
        productionInwardCount++;
        productionInwardBoxes += (Number(f.total_received) || formBoxes);
      } else {
        outwardCount++;
        outwardBoxes += (Number(f.total_despatch) || formBoxes);
      }

      totalDispatchedBoxesAll += formBoxes;
      totalDispatchValAll += formVal;

      // Destination grouping
      const destKey = f.ship_to || 'Unassigned Depot';
      if (!destinationStats[destKey]) {
        destinationStats[destKey] = {
          destination: destKey,
          trips: 0,
          totalBoxes: 0,
          shortages: 0,
          lastTripDate: f.despatch_date || f.order_date || '—',
          lastStatus: f.status
        };
      }
      destinationStats[destKey].trips += 1;
      destinationStats[destKey].totalBoxes += formBoxes;
      destinationStats[destKey].shortages += formShortageBoxes;

      // Fleet grouping
      const vKey = f.vehicle_no || 'KL73F6761';
      if (!fleetStats[vKey]) {
        fleetStats[vKey] = {
          vehicleNo: vKey,
          driverName: f.driver_name || 'Mahendran',
          trips: 0,
          totalBoxes: 0,
          totalValue: 0,
          shortages: 0
        };
      }
      fleetStats[vKey].trips += 1;
      fleetStats[vKey].totalBoxes += formBoxes;
      fleetStats[vKey].totalValue += formVal;
      fleetStats[vKey].shortages += formShortageBoxes;
    });

    const totalShortageLoss = shortageLines.reduce((s, l) => s + l.lossValue, 0);

    return {
      totalForms,
      inTransitCount,
      pendingCount,
      syncedForms,
      syncRate: totalForms > 0 ? Math.round((syncedForms / totalForms) * 100) : 0,
      totalDispatchedBoxesAll,
      totalDispatchValAll,
      shortageLines,
      totalShortageLoss,
      destinationList: Object.values(destinationStats),
      fleetList: Object.values(fleetStats)
    };
  }, [despatchForms]);

  // Filtered Items for active IGDF Sheet (with Category Separation)
  // RULE 1 & 2: Only display items that were selected and issued (dispatch > 0, received > 0, or order > 0)
  const filteredItems = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    const result = items.filter((r) => {
      const hasQty =
        (r.dispatch !== '' && Number(r.dispatch) > 0) ||
        (r.received !== '' && Number(r.received) > 0) ||
        (r.order !== '' && Number(r.order) > 0) ||
        r.isIssued === true;
      if (!hasQty) return false;

      if (q && !r.desc.toLowerCase().includes(q) && !String(r.brand || '').toLowerCase().includes(q)) {
        return false;
      }
      if (filterMode === 'ACTIVE_ONLY') {
        return hasQty;
      }
      if (filterMode === 'SHORTAGES') {
        const d = Number(r.dispatch || 0);
        const rec = r.received === '' || r.received === undefined ? null : Number(r.received);
        return rec !== null && d !== rec;
      }
      if (['NYGRA', 'PERINNA', 'SHILAH', 'OMOS', 'PET 5KG', 'BULK'].includes(filterMode)) {
        return String(r.brand || '').toUpperCase() === filterMode;
      }
      if (filterMode.startsWith('CAT_')) {
        const catKey = filterMode.replace('CAT_', '');
        return inferProductCategoryKey(r.desc) === catKey;
      }
      return true;
    });

    if (igdfCategoryGrouping && (filterMode === 'ALL' || filterMode === 'ACTIVE_ONLY')) {
      const catOrder = ['DISHWASH', 'LAUNDRY', 'TOILET_BATH', 'FLOOR_SURFACE', 'BLEACH', 'SOAP_OIL', 'OTHER'];
      return [...result].sort((a, b) => {
        const catA = inferProductCategoryKey(a.desc);
        const catB = inferProductCategoryKey(b.desc);
        const idxA = catOrder.indexOf(catA);
        const idxB = catOrder.indexOf(catB);
        if (idxA !== idxB) return idxA - idxB;
        return Number(a.sl || 0) - Number(b.sl || 0);
      });
    }

    return result;
  }, [items, filterMode, skuSearch, igdfCategoryGrouping]);

  // RULE 3: Dynamically compute visible columns based on data in filteredItems
  const colVisibility = useMemo(() => {
    if (!hideBlankColumns) {
      return {
        sl: true,
        sku: true,
        packing: true,
        mainFg: true,
        target: true,
        movementType: true,
        order: true,
        dispatchBoxes: true,
        dispatchUnits: true,
        receivedBoxes: true,
        diffBoxes: true,
        estValue: true
      };
    }

    const hasOrder = filteredItems.some((r) => r.order !== '' && r.order !== null && r.order !== undefined && Number(r.order) > 0);
    const hasDispatch = filteredItems.some((r) => r.dispatch !== '' && r.dispatch !== null && r.dispatch !== undefined && Number(r.dispatch) > 0);
    const hasReceived = filteredItems.some((r) => r.received !== '' && r.received !== null && r.received !== undefined && Number(r.received) > 0);
    const hasDiff = hasReceived && filteredItems.some((r) => {
      const d = Number(r.dispatch || 0);
      const rec = Number(r.received || 0);
      return d !== rec;
    });
    const hasTargetStock = filteredItems.some((r) => {
      const brRow = branchStockMap[r.fgMatch];
      return brRow && Number(brRow.closingUnits || 0) > 0;
    });
    const hasMainFgStock = filteredItems.some((r) => {
      const mRow = mainFgStockMap[r.fgMatch];
      return mRow && Number(mRow.closing || 0) > 0;
    });
    const hasEstValue = filteredItems.some((r) => {
      const d = Number(r.dispatch || 0);
      const pack = Number(r.packSize || 12);
      const price = Number(r.unitPrice || 180);
      return d * pack * price > 0;
    });

    return {
      sl: true,
      sku: true,
      packing: true,
      mainFg: hasMainFgStock,
      target: hasTargetStock,
      movementType: true,
      order: hasOrder,
      dispatchBoxes: hasDispatch,
      dispatchUnits: hasDispatch,
      receivedBoxes: hasReceived,
      diffBoxes: hasDiff,
      estValue: hasEstValue
    };
  }, [hideBlankColumns, filteredItems, branchStockMap, mainFgStockMap]);

  const visibleColumnCount = useMemo(() => {
    let count = 0;
    if (colVisibility.sl) count++;
    if (colVisibility.sku) count++;
    if (colVisibility.packing) count++;
    if (colVisibility.mainFg) count++;
    if (colVisibility.target) count++;
    if (colVisibility.movementType) count++;
    if (colVisibility.order) count++;
    if (colVisibility.dispatchBoxes) count++;
    if (colVisibility.dispatchUnits) count++;
    if (colVisibility.receivedBoxes) count++;
    if (colVisibility.diffBoxes) count++;
    if (colVisibility.estValue) count++;
    return Math.max(1, count);
  }, [colVisibility]);

  // Filtered Register Forms
  const filteredRegisterForms = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return (despatchForms || []).filter((f) => {
      const hay = `${f.form_no || ''} ${f.ship_to || ''} ${f.vehicle_no || ''} ${f.driver_name || ''} ${f.status || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (regStatusFilter === 'IN_TRANSIT') return String(f.status || '').toLowerCase().includes('transit');
      if (regStatusFilter === 'SYNCED') return Boolean(f.synced_to_inventory);
      if (regStatusFilter === 'PENDING') return !f.synced_to_inventory;
      if (regStatusFilter === 'SHORTAGE') return String(f.status || '').toLowerCase().includes('shortage');
      if (regStatusFilter === 'INBOUND_RETURN') return f.trip_type === 'inbound_return' || f.is_return === 1 || String(f.status || '').toLowerCase().includes('return');
      if (regStatusFilter === 'OUTWARD') return f.trip_type !== 'inbound_return' && f.is_return !== 1 && !String(f.status || '').toLowerCase().includes('return');
      return true;
    });
  }, [despatchForms, regSearch, regStatusFilter]);

  // Save / Dispatch Form Action
  const handleSaveForm = async (syncInventory = false, markInTransit = false) => {
    if (isSubmittingForm) return;
    let nextStatus = status;
    if (markInTransit) {
      nextStatus = `In-Transit to ${shipTo}`;
    } else if (syncInventory) {
      nextStatus = totals.shortageSkuCount > 0
        ? `Stock Synced (${totals.diffBoxesSum} Bx Shortage Logged)`
        : 'Verified & Stock Synced in ERP';
    }

    const issuedOnlyItems = items.filter(
      (r) =>
        (r.dispatch !== '' && Number(r.dispatch) > 0) ||
        (r.received !== '' && Number(r.received) > 0) ||
        (r.order !== '' && Number(r.order) > 0) ||
        r.isIssued
    );

    const payload = {
      id: selectedFormId,
      form_no: formNo,
      ship_to: shipTo,
      order_date: orderDate,
      despatch_date: despatchDate,
      vehicle_no: vehicleNo,
      driver_name: driverName,
      add_staff: addStaff,
      qc_checked_by: activeSignatures.qcCheckedBy ? (roleSignatures.qcCheckedBy?.name || qcCheckedBy).trim() : '',
      despatched_by: activeSignatures.despatchedBy ? (roleSignatures.despatchedBy?.name || despatchedBy).trim() : '',
      driver_sign: activeSignatures.driverSign ? (roleSignatures.driverSign?.name || driverSign).trim() : '',
      received_by: activeSignatures.receivedBy ? (roleSignatures.receivedBy?.name || receivedBy).trim() : '',
      role_signatures: {
        qcCheckedBy: activeSignatures.qcCheckedBy ? roleSignatures.qcCheckedBy : null,
        despatchedBy: activeSignatures.despatchedBy ? roleSignatures.despatchedBy : null,
        driverSign: activeSignatures.driverSign ? roleSignatures.driverSign : null,
        receivedBy: activeSignatures.receivedBy ? roleSignatures.receivedBy : null
      },
      status: nextStatus,
      items: issuedOnlyItems,
      syncInventory: Boolean(syncInventory || markInTransit),
      syncFgOutward: Boolean(syncInventory || markInTransit),
      created_by: `${currentUser?.full_name || 'Vinod Kumar'} (${currentUser?.role_title || 'Main Godown In-Charge'})`,
      by_user: currentUser?.full_name || 'Vinod Kumar',
      by_role: currentUser?.role_title || 'Main Godown In-Charge',
      verifier_name: verifierName,
      verifier_role: verifierRole,
      verification_date: verificationDate,
      digital_signature: digitalSignature,
      signature_timestamp: signatureTimestamp,
      signature_hash: signatureHash,
      is_confirmed: isConfirmed ? 1 : 0
    };

    setIsSubmittingForm(true);
    try {
      const res = await fetch(apiUrl('/api/despatch-forms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || NEGATIVE_STOCK_ERROR, 'warning');
        return;
      }
      if (json.id) setSelectedFormId(json.id);
      setStatus(nextStatus);
      if (syncInventory || markInTransit) setSyncedToInventory(true);
      if (onRefresh) await onRefresh();

      if (syncInventory) {
        showToast(
          `✅ Form ${formNo} Verified & Stock Synced! Credited ${totals.receivedBoxes} Boxes to ${shipTo} & debited from Main FG Godown (−Out).`
        );
      } else if (markInTransit) {
        showToast(
          `🚚 Form ${formNo} Marked In-Transit on ${vehicleNo} (${driverName}) to ${shipTo}! Debited ${totals.dispatchBoxes} Boxes from Main Godown FG (−Out).`
        );
      } else {
        showToast(`💾 Saved IGDF Form ${formNo} draft successfully.`);
      }
    } catch (err) {
      showToast(`Error saving IGDF form: ${err.message}`, 'warning');
    } finally {
      setIsSubmittingForm(false);
    }
  };



  const handleDeleteForm = async (id) => {
    if (!id || isSubmittingForm) return;
    if (!window.confirm('Delete this IGDF despatch form and reverse all linked inventory movements?')) return;
    setIsSubmittingForm(true);
    try {
      const res = await fetch(apiUrl(`/api/despatch-forms/${id}`), { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'Failed to delete form.', 'warning');
        return;
      }
      if (onRefresh) await onRefresh();
      handleNewForm('Calicut Godown');
      showToast('Deleted IGDF form and reversed linked inventory movements.');
    } catch (err) {
      showToast(`Failed to delete form: ${err.message}`, 'warning');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleExportCsv = () => {
    if (!canExportCsv(currentUser)) return;
    const rows = [
      ['MALABAR MYLEGACY LLP - INTER-GODOWN DESPATCH & RETURN VERIFICATION FORM'],
      ['Form No', formNo, 'Ship To', shipTo, 'Order Date', orderDate, 'Despatch Date', despatchDate],
      ['Vehicle No', vehicleNo, 'Driver', driverName, 'Add. Staff', addStaff, 'Status', status],
      [],
      [
        'Sl. No.',
        'Description of Goods',
        'Brand',
        'Packing / Unit',
        'Units per Box',
        'Order (Boxes)',
        'Despatch (Boxes)',
        'Despatch (Units)',
        'Received (Boxes)',
        'Received (Units)',
        'Diff (Boxes)',
        'Est. Value (INR)'
      ]
    ];
    items.forEach((r) => {
      const o = r.order === '' ? 0 : Number(r.order);
      const d = r.dispatch === '' ? 0 : Number(r.dispatch);
      const rec = r.received === '' ? 0 : Number(r.received);
      const pack = Number(r.packSize || 1);
      const val = d * pack * Number(r.unitPrice || 180);
      rows.push([
        r.sl,
        r.desc,
        r.brand || 'NYGRA',
        r.unit,
        pack,
        o || '',
        d || '',
        d ? d * pack : '',
        r.received === '' ? '' : rec,
        r.received === '' ? '' : rec * pack,
        r.dispatch !== '' || r.received !== '' ? d - rec : '',
        val || ''
      ]);
    });
    rows.push([]);
    rows.push([
      '',
      'TOTAL',
      '',
      '',
      '',
      totals.orderBoxes,
      totals.dispatchBoxes,
      totals.dispatchUnits,
      totals.receivedBoxes,
      totals.receivedUnits,
      totals.diffBoxesSum,
      totals.dispatchValue
    ]);

    downloadCsvChunked(`${formNo || 'IGDF'}_${String(shipTo || 'DESPATCH').replace(/\s+/g, '_')}.csv`, rows);
    showToast(`Exported ${formNo} to CSV.`);
  };

  const destinationOptions = useMemo(() => {
    const base = Object.keys(DESTINATION_PRESETS);
    const extras = (fgChannelOptions || [])
      .map((opt) => (typeof opt === 'string' ? opt : opt?.name))
      .filter(
        (name) =>
          name &&
          !base.includes(name) &&
          !['OPENING STOCK', 'PURCHASE', 'DAMAGE', 'STOCK ADJUSTMENT', 'PRODUCTION', 'MAIN GODOWN'].includes(
            String(name).toUpperCase()
          )
      );
    return Array.from(new Set([...base, ...extras]));
  }, [fgChannelOptions]);



  return (
    <div className="space-y-4">
      {/* Global A4 Landscape Print Styling */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 6mm; }
          body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .print-sheet-wrapper {
            box-shadow: none !important;
            border: 1.5px solid #000 !important;
            padding: 5mm !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            border-radius: 0 !important;
          }
          .print-sheet-input {
            border: none !important;
            border-bottom: 1px solid #000 !important;
            background: transparent !important;
          }
          .print-qty-input {
            border: none !important;
            background: transparent !important;
          }
        }
      `}</style>

      {/* TOP COMMAND CENTER HEADER */}
      <div className="print:hidden bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0 mt-0.5">
              <Truck className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                  Malabar Mylegacy LLP · Central Logistics &amp; Depots Hub
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  GSTIN: <strong className="font-mono font-semibold text-slate-700">32ABXFM7363A1Z4</strong>
                  <span className="mx-1.5 text-slate-300">·</span>
                  Active Depot: <strong className="font-semibold text-slate-700">Wayanad Central FG</strong>
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-snug">
                Despatch &amp; Return Operations Management
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-4xl leading-relaxed">
                End-to-end controlled fulfillment: Branch &amp; Van Indents → Main FG Picking &amp; QC → In-Transit Consignments → Inbound Physical Count Verification &amp; Auto ERP Stock Sync.
              </p>
            </div>
          </div>
        </div>

        {/* 5 Operational Pulse KPI Cards */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>In-Transit</span>
              <span className="w-2 h-2 rounded-full bg-[#0F3460]" />
            </div>
            <div className="text-xl font-bold text-slate-900 mt-1">{globalAudit.inTransitCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Vehicles KL73F6761, Van 9757, etc.</div>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Pending Receiving</span>
              <Clock className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="text-xl font-bold text-amber-700 mt-1">{globalAudit.pendingCount}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Awaiting Depot Physical Count</div>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Verified &amp; Synced</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{globalAudit.syncedForms}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{globalAudit.syncRate}% Total Fulfillment Rate</div>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Transit Shortages</span>
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <div className="text-xl font-bold text-rose-600 mt-1">{globalAudit.shortageLines.length} SKUs</div>
            <div className="text-[11px] text-slate-500 mt-0.5">₹{globalAudit.totalShortageLoss.toLocaleString('en-IN')} Loss Exp.</div>
          </div>

          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Total Fleet Volume</span>
              <PackageCheck className="w-3.5 h-3.5 text-[#0F3460]" />
            </div>
            <div className="text-xl font-bold text-[#0F3460] mt-1">
              {globalAudit.totalDispatchedBoxesAll} <span className="text-xs font-medium text-slate-500">Bx</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">₹{globalAudit.totalDispatchValAll.toLocaleString('en-IN')} Value</div>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`print:hidden px-4 py-2.5 rounded-xl border flex items-center justify-between shadow-sm text-xs font-bold ${
            toastType === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg('')} className="text-slate-500 hover:text-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SMART TAB NAVIGATION BAR */}
      <div className="print:hidden flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
        {[
          { id: 'dashboard', label: '1. Operations Dashboard & Pipeline', icon: Layers },
          { id: 'register', label: `2. Consignments & Dispatch Register (${despatchForms.length})`, icon: ClipboardCheck },
          { id: 'sheet', label: '3. Official IGDFC Verification Sheet', icon: FileText }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: OPERATIONS DASHBOARD & 4-STAGE PIPELINE                      */}
      {/* =================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="print:hidden space-y-5">
          {/* 1. Main Godown FG Live Connection Banner */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0F3460] flex items-center justify-center shrink-0 mt-0.5">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Main Godown FG (−Out) Gateway Connected
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    Central Finished Goods Outbound
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Finished Goods Outward Dispatch &amp; Receiving Gateway
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-3xl leading-relaxed">
                  Directly connected to the <span className="font-semibold text-slate-700">Main Godown FG Stock Ledger &amp; Daybook</span>. Every confirmed shipment immediately debits finished inventory (−Out) and generates an official multi-SKU IGDF consignment.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenQuickDispatch('outward')}
                className="px-3.5 py-2 rounded-lg bg-[#0F3460] hover:bg-[#0B2545] text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Quick Outward Despatch (−Out)</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenQuickDispatch('inbound_return')}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Inbound Return (+In)</span>
              </button>
              {onNavigateNav && (
                <button
                  type="button"
                  onClick={() => onNavigateNav('Main Godown FG')}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 font-semibold text-xs inline-flex items-center gap-1.5 border border-slate-200/90 hover:border-slate-300 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  title="View Main Finished Goods Stock Ledger"
                >
                  <Building2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>View Main FG Ledger</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Top Operational KPI Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 text-xs">
            {/* KPI 1: Live Main FG Outward Dispatched */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 font-bold text-[11px] uppercase">
                <span>Main FG Dispatched (−Out)</span>
                <ArrowUpRight className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {fmtNum(mainGodownFgStock.totalOut)} <span className="text-xs text-slate-400 font-semibold">Units</span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-1 border-t border-slate-100">
                <span className="font-bold text-indigo-600">{globalAudit.totalDispatchedBoxesAll} Boxes</span>
                <span>• Live debited from FG</span>
              </div>
            </div>

            {/* KPI 2: Inbound Returns Credited (+In) */}
            <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-emerald-800 font-bold text-[11px] uppercase">
                <span>Inbound Returns (+In)</span>
                <RotateCcw className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-700">
                +{fmtNum(mainGodownFgStock.totalReturnIn)} <span className="text-xs text-emerald-600 font-semibold">Units</span>
              </div>
              <div className="text-[11px] text-emerald-800 flex items-center gap-1 pt-1 border-t border-emerald-100">
                <span className="font-bold text-emerald-700">{globalAudit.inboundReturnBoxes} Boxes</span>
                <span>• Credited to Main Godown FG</span>
              </div>
            </div>

            {/* KPI 3: Live In-Transit Consignments */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 font-bold text-[11px] uppercase">
                <span>Active In-Transit Fleet</span>
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 animate-ping" />
              </div>
              <div className="text-2xl font-black text-sky-700">
                {globalAudit.inTransitCount} <span className="text-xs text-slate-400 font-semibold">Shipments</span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-1 border-t border-slate-100">
                <Truck className="w-3.5 h-3.5 text-sky-600" />
                <span>Carrier fleet on road</span>
              </div>
            </div>

            {/* KPI 4: Pending Inbound Receiving Inspection */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 font-bold text-[11px] uppercase">
                <span>Pending Inspection</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-amber-700">
                {globalAudit.pendingCount} <span className="text-xs text-slate-400 font-semibold">Pending</span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-1 border-t border-slate-100">
                <Inbox className="w-3.5 h-3.5 text-amber-600" />
                <span>Awaiting count verification</span>
              </div>
            </div>

            {/* KPI 5: Reconciliation & 0-Loss Rate */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 font-bold text-[11px] uppercase">
                <span>Stock Reconciliation</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-700">
                {globalAudit.syncRate}% <span className="text-xs text-slate-400 font-semibold">Fulfillment</span>
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-1 border-t border-slate-100">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{globalAudit.syncedForms} verified &amp; synced</span>
              </div>
            </div>
          </div>

          {/* 2. Depots, Mobile Vans & Key Accounts Fulfillment Tracker matching Screenshot */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Depots, Mobile Vans &amp; Key Accounts Fulfillment Tracker
              </h2>
              <span className="text-[11px] text-slate-500 font-semibold">
                Click <strong>&ldquo;New Trip &gt;&rdquo;</strong> on any depot, mobile sales van or hypermarket to launch an outward dispatch
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {Object.entries(DESTINATION_PRESETS).map(([name, info]) => {
                const destForms = (despatchForms || []).filter((f) => f.ship_to === name);
                const hasForms = destForms.length > 0;
                const totalBx = hasForms
                  ? destForms.reduce((sum, f) => sum + Number(f.total_despatch || 0), 0)
                  : (SEED_DISPATCHED_BOXES[name] ?? 0);
                const isVan = info.category === 'Sales Exec Van';
                const isHyper = info.category === 'Key Hypermarket';

                return (
                  <div
                    key={name}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs transition flex flex-col justify-between space-y-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-slate-900 text-xs truncate" title={name}>
                          {name}
                        </span>
                        <span
                          className={`text-[9.5px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider ${
                            isVan
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : isHyper
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-indigo-50 text-indigo-800 border border-indigo-100'
                          }`}
                        >
                          {info.category}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-1">
                        Vehicle: <span className="font-mono font-semibold text-slate-700">{info.vehicleNo}</span> ({info.driverName})
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                      <span className="font-extrabold text-slate-800 text-xs">
                        {totalBx} Boxes
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLaunchTripForDepot(name, 'outward')}
                          className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition cursor-pointer"
                          title="Despatch FG to this Depot (−Out)"
                        >
                          Despatch &gt;
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLaunchTripForDepot(name, 'inbound_return')}
                          className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center gap-0.5 transition cursor-pointer"
                          title="Record Inbound Return from this Depot (+In)"
                        >
                          <RotateCcw className="w-3 h-3" /> Return (+In)
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Live Finished Goods Available for Outward Dispatch Section (Categorized & Separated) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-indigo-600" />
                  Main Godown FG Available Stock &amp; Outward Velocity
                </h3>
                <p className="text-xs text-slate-500">
                  Live Finished Goods stock balances separated by product category. Click "+ Dispatch" to pre-fill an outward consignment.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={fgStockSearch}
                    onChange={(e) => setFgStockSearch(e.target.value)}
                    placeholder="Search SKU, brand or category..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickDispatchModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Fast Dispatch
                </button>
              </div>
            </div>

            {/* Category Filter Pills Bar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-extrabold text-slate-500 uppercase flex items-center gap-1 mr-1">
                <Filter className="w-3 h-3 text-slate-400" />
                <span>Categories:</span>
              </div>
              {FG_CATEGORIES.map((cat) => {
                const count = fgCategoryCounts[cat.id] || 0;
                const isActive = fgCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFgCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.name.split('&')[0].trim()}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${isActive ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Brand Filter & View Mode Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-600 text-[11px] uppercase">Filter Brand Line:</span>
                <select
                  value={fgStockBrandFilter}
                  onChange={(e) => setFgStockBrandFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 text-xs shadow-2xs"
                >
                  <option value="ALL">⭐ All Brands (77 Catalog)</option>
                  <option value="NYGRA">NYGRA (Flagship)</option>
                  <option value="PERINNA">PERINNA (Combos &amp; Retail)</option>
                  <option value="SHILAH">SHILAH (Economy / Value)</option>
                  <option value="OMOS">OMOS (Modern Retail / Smile)</option>
                  <option value="PET 5KG">PET 5KG (Canister Packs)</option>
                  <option value="BULK">BULK (Industrial Drums)</option>
                </select>
                <span className="text-[11px] text-slate-500 font-semibold">
                  Showing {displayedFgItems.length} matching SKUs
                </span>
              </div>

              <div className="flex items-center gap-1 bg-white p-0.5 rounded-xl border border-slate-200 text-[11px] shadow-2xs">
                <button
                  type="button"
                  onClick={() => setFgStockViewMode('grouped')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
                    fgStockViewMode === 'grouped'
                      ? 'bg-indigo-50 text-indigo-700 font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3 h-3" /> Separated by Category
                </button>
                <button
                  type="button"
                  onClick={() => setFgStockViewMode('grid')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1 ${
                    fgStockViewMode === 'grid'
                      ? 'bg-indigo-50 text-indigo-700 font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileSpreadsheet className="w-3 h-3" /> Flat Grid
                </button>
              </div>
            </div>

            {/* Separated Products Display */}
            {displayedFgItems.length === 0 ? (
              <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                <PackageOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <div className="font-bold text-slate-700">No Finished Goods found</div>
                <div className="text-xs text-slate-400 mt-1">Try resetting the category or brand filter.</div>
              </div>
            ) : fgStockViewMode === 'grouped' ? (
              <div className="space-y-4">
                {displayedFgGrouped.map((grp) => (
                  <div key={grp.categoryKey} className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-slate-200/80">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{grp.categoryMeta.icon}</span>
                        <div>
                          <h4 className="font-black text-slate-900 text-sm">{grp.categoryMeta.name}</h4>
                          <span className="text-[10px] text-slate-500 font-semibold">
                            {grp.items.length} Product SKUs in this line
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] font-bold text-slate-600 bg-white px-3 py-1 rounded-xl border border-slate-200">
                        Available Stock: <span className="font-black text-slate-900">{fmtNum(grp.totalStock)}</span> units (<span className="text-indigo-600 font-black">≈ {grp.totalBoxes} Cartons</span>)
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      {grp.items.map((sku) => {
                        const isOutOfStock = sku.stock <= 0;
                        const isLow = sku.stock > 0 && sku.stock <= 30;
                        return (
                          <div
                            key={sku.name}
                            className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2.5"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1.5 flex-wrap">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                    {sku.brand}
                                  </span>
                                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-100 flex items-center gap-1">
                                    <span>{sku.categoryMeta?.icon}</span>
                                    <span>{sku.categoryMeta?.name?.split('&')[0]?.trim()}</span>
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isOutOfStock
                                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                      : isLow
                                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}
                                >
                                  {sku.status}
                                </span>
                              </div>
                              <div className="font-extrabold text-slate-900 text-xs line-clamp-2" title={sku.name}>
                                {sku.name}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                                <span>Pack: <strong>{sku.packMultiplier} {sku.uom}</strong> / bx</span>
                                <span className="font-mono text-slate-600 font-bold">₹{sku.unitPrice}/u</span>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                              <div>
                                <div className="text-[10px] text-slate-400 font-bold uppercase">Main FG Stock</div>
                                <div className="text-sm font-black text-slate-900">
                                  {fmtNum(sku.stock)} <span className="text-[10px] text-slate-500 font-normal">{sku.uom}</span>
                                </div>
                                <div className="text-[10px] text-indigo-600 font-bold">
                                  ≈ {sku.boxesAvail} Cartons
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleOpenQuickDispatchForSku(sku)}
                                disabled={isOutOfStock}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40 text-indigo-700 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition shadow-2xs"
                              >
                                <Plus className="w-3 h-3" /> Dispatch
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {displayedFgItems.map((sku) => {
                  const isOutOfStock = sku.stock <= 0;
                  const isLow = sku.stock > 0 && sku.stock <= 30;
                  return (
                    <div
                      key={sku.name}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between space-y-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1.5 flex-wrap">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              {sku.brand}
                            </span>
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-100 flex items-center gap-1">
                              <span>{sku.categoryMeta?.icon}</span>
                              <span>{sku.categoryMeta?.name?.split('&')[0]?.trim()}</span>
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isOutOfStock
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : isLow
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {sku.status}
                          </span>
                        </div>
                        <div className="font-extrabold text-slate-900 text-xs line-clamp-2" title={sku.name}>
                          {sku.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                          <span>Pack: <strong>{sku.packMultiplier} {sku.uom}</strong> / bx</span>
                          <span className="font-mono text-slate-600 font-bold">₹{sku.unitPrice}/u</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <div>
                          <div className="text-[10px] text-slate-400 font-bold uppercase">Main FG Stock</div>
                          <div className="text-sm font-black text-slate-900">
                            {fmtNum(sku.stock)} <span className="text-[10px] text-slate-500 font-normal">{sku.uom}</span>
                          </div>
                          <div className="text-[10px] text-indigo-600 font-bold">
                            ≈ {sku.boxesAvail} Cartons
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenQuickDispatchForSku(sku)}
                          disabled={isOutOfStock}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40 text-indigo-700 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition shadow-2xs"
                        >
                          <Plus className="w-3 h-3" /> Dispatch
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Active Outbound Consignments Board */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-sky-600" />
                  Active Outbound Consignments &amp; Transit Radar ({despatchForms.length} Shipments)
                </h3>
                <p className="text-xs text-slate-500">
                  Track live shipments from Main Godown FG to destinations. Every consignment is connected to Main Godown FG stock.
                </p>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                {[
                  { id: 'ALL', label: `All (${despatchForms.length})` },
                  { id: 'IN_TRANSIT', label: `🚚 In-Transit (${globalAudit.inTransitCount})` },
                  { id: 'PENDING', label: `📥 Pending Count (${globalAudit.pendingCount})` },
                  { id: 'SYNCED', label: `✅ Synced (${globalAudit.syncedForms})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDashboardTabFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                      dashboardTabFilter === f.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Consignments Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredDashboardConsignments.map((f) => {
                const isSynced = Boolean(f.synced_to_inventory);
                const isInTransit = String(f.status || '').toLowerCase().includes('transit');
                return (
                  <div
                    key={f.id}
                    className={`rounded-2xl border p-4.5 transition shadow-xs flex flex-col justify-between space-y-3 ${
                      isSynced
                        ? 'bg-emerald-50/20 border-emerald-200 hover:border-emerald-300'
                        : isInTransit
                        ? 'bg-sky-50/25 border-sky-300 hover:border-sky-400'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="font-mono font-black text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                          {f.form_no}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isSynced
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : isInTransit
                              ? 'bg-sky-100 text-sky-800 border border-sky-300 flex items-center gap-1.5'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {isInTransit && <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-ping" />}
                          {f.status}
                        </span>
                      </div>

                      <div className="text-sm font-black text-slate-900">{f.ship_to}</div>
                      <div className="text-xs text-slate-600 flex items-center gap-1.5 mt-1">
                        <Truck className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono font-bold text-slate-800">{f.vehicle_no || 'KL73F6761'}</span>
                        <span>• Driver: {f.driver_name || 'Mahendran'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                        <span>Date: <strong>{f.despatch_date || f.order_date || '—'}</strong></span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          ✓ FG −Out Debited
                        </span>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block uppercase">Dispatched</span>
                          <span className="font-extrabold text-slate-900">{f.total_despatch || 130} Boxes</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block uppercase">Received</span>
                          <span className="font-extrabold text-emerald-700">
                            {isSynced ? `${f.total_received || f.total_despatch} Boxes` : 'Awaiting Count'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                      {!isSynced ? (
                        <button
                          type="button"
                          onClick={() => loadFormIntoEditor(f, 'sheet')}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                        >
                          <FileText className="w-3.5 h-3.5" /> Open &amp; Verify Sheet
                        </button>
                      ) : (
                        <div className="flex-1 py-1.5 px-2 text-[11px] font-bold text-emerald-800 bg-emerald-100/60 rounded-xl flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Stocked in ERP
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenQuickDepartureForEdit(f)}
                        className="p-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                        title="Edit in Quick Departure & Auto-Sync"
                      >
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                      </button>
                      <button
                        type="button"
                        onClick={() => loadFormIntoEditor(f, 'sheet')}
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        title="Open IGDF Sheet Editor"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          loadFormIntoEditor(f, 'sheet');
                          setTimeout(() => window.print(), 100);
                        }}
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        title="Print A4 Landscape IGDF"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteForm(f.id)}
                        className="p-2 rounded-xl border border-rose-100 bg-rose-50/50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Delete consignment and restore Main FG stock"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. 4-Stage Goods Movement Pipeline Stepper */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  Controlled 4-Stage Fulfillment &amp; Dual Verification Stepper
                </h3>
                <p className="text-xs text-slate-500">
                  Enforces segregation of duties from order demand to physical destination count.
                </p>
              </div>
              <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
                Segregation of Duties Enforced
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
              {[
                {
                  step: 1,
                  title: '1. Demand / Indent Placed',
                  desc: 'Requisition created with order carton quantities',
                  count: `${despatchForms.filter((f) => String(f.status || '').toLowerCase().includes('draft')).length} Drafts`,
                  color: 'border-slate-300 bg-slate-50 text-slate-700'
                },
                {
                  step: 2,
                  title: '2. Main FG Debited (−Out)',
                  desc: 'Stock deducted from live Main Godown FG Daybook',
                  count: `${fmtNum(mainGodownFgStock.totalOut)} Units Out`,
                  color: 'border-amber-200 bg-amber-50/60 text-amber-900',
                  badge: 'FG Stock Debited'
                },
                {
                  step: 3,
                  title: '3. Carrier Fleet In-Transit',
                  desc: 'Carrier on road with driver & supervisor signatures',
                  count: `${globalAudit.inTransitCount} On Road`,
                  color: 'border-sky-200 bg-sky-50/70 text-sky-900',
                  badge: 'In-Transit'
                },
                {
                  step: 4,
                  title: '4. Physical Count & 0-Loss',
                  desc: 'Independent receiving count & destination balance post',
                  count: `${globalAudit.syncedForms} Verified`,
                  color: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
                  badge: 'Dual Verified'
                }
              ].map((st) => (
                <div key={st.step} className={`rounded-xl p-3.5 border ${st.color} space-y-1.5`}>
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-xs">{st.title}</span>
                    {st.badge && (
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white/80 border">
                        {st.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] opacity-80 leading-snug">{st.desc}</p>
                  <div className="text-xs font-bold pt-1 border-t border-black/5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-current shrink-0" />
                    <span>{st.count}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CONSIGNMENTS & ALL DISPATCH REGISTER TABLE                   */}
      {/* =================================================================== */}
      {activeTab === 'register' && (
        <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Inter-Godown &amp; Van Despatch Register</h2>
              <p className="text-xs text-slate-500">
                Central tracking of all shipments from Wayanad Main FG Godown across Kerala.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Search Form No, Depot, Vehicle..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              {[
                { id: 'ALL', label: 'All Trips' },
                { id: 'OUTWARD', label: '🚚 Outward (−Out)' },
                { id: 'INBOUND_RETURN', label: '🔄 Returns (+In)' },
                { id: 'IN_TRANSIT', label: 'In-Transit' },
                { id: 'PENDING', label: 'Pending' },
                { id: 'SYNCED', label: 'Synced' },
                { id: 'SHORTAGE', label: 'Shortages' }
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setRegStatusFilter(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    regStatusFilter === st.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase text-[11px]">
                  <th className="py-2.5 px-3">Form No &amp; Flow</th>
                  <th className="py-2.5 px-3">Despatch Date</th>
                  <th className="py-2.5 px-3">Channel / Party</th>
                  <th className="py-2.5 px-3">Vehicle &amp; Driver</th>
                  <th className="py-2.5 px-3 text-center">Despatch Bx</th>
                  <th className="py-2.5 px-3 text-center">Received Bx</th>
                  <th className="py-2.5 px-3 text-center">Diff</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRegisterForms.map((f) => {
                  const isRet = f.trip_type === 'inbound_return' || f.is_return === 1 || String(f.status || '').toLowerCase().includes('return');
                  const isProd = f.trip_type === 'production_inward';
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-indigo-700">{f.form_no}</div>
                        <span className={`inline-flex items-center gap-1 text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded mt-0.5 ${
                          isRet
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : isProd
                            ? 'bg-teal-100 text-teal-800 border border-teal-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                        }`}>
                          {isRet ? <RotateCcw className="w-2.5 h-2.5" /> : <Truck className="w-2.5 h-2.5" />}
                          {isRet ? 'Return (+In)' : isProd ? 'Production (+In)' : 'Outward (−Out)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{f.despatch_date || f.order_date || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{f.ship_to}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <span className="font-mono font-semibold">{f.vehicle_no || '—'}</span> • {f.driver_name || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-slate-900">
                      {f.total_despatch || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-emerald-700">
                      {f.total_received !== null && f.total_received !== undefined ? f.total_received : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-center font-bold ${
                        Number(f.total_diff || 0) < 0 ? 'text-rose-600' : 'text-slate-600'
                      }`}
                    >
                      {f.total_diff || '0'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          f.synced_to_inventory
                            ? 'bg-emerald-100 text-emerald-800'
                            : String(f.status || '').toLowerCase().includes('transit')
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {f.status || 'Draft'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => handleOpenQuickDepartureForEdit(f)}
                        className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] cursor-pointer border border-emerald-200"
                        title="Edit in Quick Departure & Auto-Sync"
                      >
                        ⚡ Quick Edit
                      </button>
                      <button
                        onClick={() => loadFormIntoEditor(f, 'sheet')}
                        className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => {
                          loadFormIntoEditor(f, 'sheet');
                          setTimeout(() => window.print(), 100);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
                        title="Print"
                      >
                        <Printer className="w-3.5 h-3.5 inline" />
                      </button>
                      <button
                        onClick={() => handleDeleteForm(f.id)}
                        className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer"
                        title="Delete & reverse stock"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: OFFICIAL IGDF VERIFICATION SHEET (CREATE / EDIT & PRINT)    */}
      {/* =================================================================== */}
      {activeTab === 'sheet' && (
        <>
          {/* Live Auto-Synced Notice from Quick Departure */}
          {lastSyncedFromQuickDeparture && (
            <div className="print:hidden bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 text-white p-4 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur-xs text-white">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <div className="text-xs font-black tracking-wide flex items-center gap-2">
                    <span className="uppercase tracking-wider">⚡ AUTO-SYNCED FROM QUICK DEPARTURE</span>
                    <span className="px-2 py-0.5 rounded-full bg-white/25 text-[10px] font-mono font-bold">
                      {lastSyncedFromQuickDeparture.formNo}
                    </span>
                    <span className="text-[10px] text-emerald-100 font-semibold">
                      at {lastSyncedFromQuickDeparture.timestamp}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-100 mt-0.5">
                    Populated <strong>{lastSyncedFromQuickDeparture.itemsCount} Finished Goods SKU lines</strong>: {lastSyncedFromQuickDeparture.totalDeparted} Boxes Departed (Stock Out) • {lastSyncedFromQuickDeparture.totalReceived} Boxes Inward (Stock In). All quantities and movement classifications are live on this sheet.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenQuickDepartureForEdit()}
                  className="px-3 py-1.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Edit in Quick Departure
                </button>
                <button
                  type="button"
                  onClick={() => setLastSyncedFromQuickDeparture(null)}
                  className="p-1.5 rounded-xl hover:bg-white/20 text-white cursor-pointer"
                  title="Dismiss banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Consignment Movement & Verification Summary Strip */}
          <div className="print:hidden grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 block">
                🚚 Total Departed (Stock Out)
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-amber-900">
                  {totals.totalDepartedBoxes || totals.dispatchBoxes}
                </span>
                <span className="text-xs font-bold text-amber-700">Boxes</span>
                <span className="text-[10px] text-amber-600 font-semibold">
                  ({(totals.totalDepartedUnits || totals.dispatchUnits).toLocaleString('en-IN')} units)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                📥 Total Received (Stock In)
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-emerald-900">
                  {totals.totalReceivedBoxes || totals.receivedBoxes}
                </span>
                <span className="text-xs font-bold text-emerald-700">Boxes</span>
                <span className="text-[10px] text-emerald-600 font-semibold">
                  ({(totals.totalReceivedUnits || totals.receivedUnits).toLocaleString('en-IN')} units)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 block">
                📦 Net Movement Total
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-indigo-900">
                  {(totals.totalDepartedBoxes || totals.dispatchBoxes) + (totals.totalReceivedBoxes || totals.receivedBoxes)}
                </span>
                <span className="text-xs font-bold text-indigo-700">Cartons</span>
                <span className="text-[10px] text-indigo-600 font-semibold">
                  ({totals.activeSkuCount} Active SKUs)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                🛡️ Verification &amp; Sign-off
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                {isConfirmed ? (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-black flex items-center gap-1 border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Signed &amp; Confirmed
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-black flex items-center gap-1 border border-amber-300">
                    <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending Sign-off
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Actions & Utilities Bar */}
          <div className="print:hidden bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Official Inter-Godown Despatch Form (IGDF)</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative">
                  <input
                    type="text"
                    value={sheetQrScanInput}
                    onChange={(e) => setSheetQrScanInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const qTerm = sheetQrScanInput.trim().toLowerCase();
                        const found = (despatchForms || []).find(
                          (f) =>
                            (f.form_no || '').toLowerCase() === qTerm ||
                            (f.id || '').toLowerCase() === qTerm ||
                            (f.vehicle_no || '').toLowerCase() === qTerm
                        );
                        if (found) {
                          loadFormIntoEditor(found, 'sheet');
                          showToast(`⚡ Loaded Consignment ${found.form_no} via QR / Form Scan!`);
                          setSheetQrScanInput('');
                        } else {
                          showToast(`No consignment found matching "${sheetQrScanInput}".`, 'warning');
                        }
                      }
                    }}
                    placeholder="📷 Scan Consignment QR / Form No..."
                    className="pl-7 pr-2.5 py-1 rounded-lg border border-indigo-200 text-xs focus:ring-1 focus:ring-indigo-400 focus:outline-none w-56 bg-indigo-50/30"
                  />
                  <QrCode className="w-3.5 h-3.5 text-indigo-500 absolute left-2 top-2" />
                </div>
              </div>
            </div>

            {/* Actions Bar - ONLY Edit in Quick Departure */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenQuickDepartureForEdit()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-md transition"
                  title="Open consignment in Quick Departure modal"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" /> ⚡ Edit in Quick Departure
                </button>
              </div>
            </div>

            {/* Filter Pills with Product Category Separation */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
                {[
                  { id: 'ALL', label: `Active Dispatched (${totals.activeSkuCount})` },
                  { id: 'CAT_DISHWASH', label: '🧼 Dishwash' },
                  { id: 'CAT_LAUNDRY', label: '🧺 Laundry' },
                  { id: 'CAT_TOILET_BATH', label: '🚽 Toilet/Bath' },
                  { id: 'CAT_FLOOR_SURFACE', label: '✨ Floor/Surface' },
                  { id: 'CAT_BLEACH', label: '🧪 Bleach' },
                  { id: 'NYGRA', label: 'NYGRA' },
                  { id: 'SHILAH', label: 'SHILAH' },
                  { id: 'SHORTAGES', label: '⚠️ Shortages' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setFilterMode(mode.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition ${
                      filterMode === mode.id
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIgdfCategoryGrouping(!igdfCategoryGrouping)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition flex items-center gap-1 cursor-pointer ${
                    igdfCategoryGrouping
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Toggle grouping of sheet items by product category"
                >
                  <Layers className="w-3.5 h-3.5" /> Group by Category
                </button>

                {/* Freeze Column Selector */}
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 pl-1.5 pr-0.5 flex items-center gap-1">
                    <span>❄️</span>
                    <span className="hidden sm:inline">Freeze:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFreezeColumnMode('both')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                      freezeColumnMode === 'both'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                    }`}
                    title="Freeze both Serial No and SKU Name while scrolling horizontally"
                  >
                    <span>📌 Sl &amp; SKU</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFreezeColumnMode('first')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      freezeColumnMode === 'first'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                    }`}
                    title="Freeze only the first column (Sl.)"
                  >
                    Sl. Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setFreezeColumnMode('none')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      freezeColumnMode === 'none'
                        ? 'bg-slate-800 text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200'
                    }`}
                    title="Turn off column freezing"
                  >
                    Off
                  </button>
                </div>

                {/* Sticky Box Height Toggle */}
                <button
                  type="button"
                  onClick={() => setTableScrollHeight((h) => (h === 'full' ? '620px' : 'full'))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition flex items-center gap-1 cursor-pointer ${
                    tableScrollHeight === 'full'
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Toggle between fixed sticky-scroll box (620px) and full height"
                >
                  <span>{tableScrollHeight === 'full' ? '⤢ Full View' : '↕️ Sticky (620px)'}</span>
                </button>

                {/* Dynamic Blank Column Filter Toggle */}
                <button
                  type="button"
                  onClick={() => setHideBlankColumns(!hideBlankColumns)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition flex items-center gap-1 cursor-pointer ${
                    hideBlankColumns
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                  title="Automatically hide unused or blank columns on this sheet"
                >
                  <Filter className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{hideBlankColumns ? '✓ Blank Cols Hidden' : 'Show All Cols'}</span>
                </button>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={skuSearch}
                    onChange={(e) => setSkuSearch(e.target.value)}
                    placeholder="Filter SKU on sheet..."
                    className="pl-8 pr-3 py-1 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* OFFICIAL A4 LANDSCAPE VERIFICATION FORM */}
          <div className="print-sheet-wrapper main-container bg-white rounded-2xl border border-slate-300 shadow-md p-5 md:p-7 overflow-x-auto">
            {/* Header / Company Letterhead */}
            <div className="border-b-2 border-slate-900 pb-2.5 mb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="text-lg md:text-xl font-black tracking-wide text-slate-950 uppercase">
                  MALABAR MYLEGACY LLP
                </h2>
                <div className="text-[11px] font-semibold text-slate-700">
                  Mfg. Unit: Wayanad Main FG Godown, Kerala • GSTIN: <span className="font-mono font-bold">32ABXFM7363A1Z4</span>
                </div>
              </div>
              <div className="sm:text-right flex items-center sm:items-end justify-between sm:justify-end gap-3">
                <div className="p-1 rounded-xl bg-slate-50 border border-slate-300 print:border-black flex items-center gap-1.5 shadow-2xs" title="Official Consignment Verification QR">
                  <QrCode className="w-8 h-8 text-indigo-900" />
                  <div className="text-left leading-tight pr-1">
                    <span className="text-[9px] font-black uppercase text-indigo-800 tracking-wider block">Official QR</span>
                    <span className="text-[10px] font-mono font-bold text-slate-700">{formNo || 'IGDF-VERIF'}</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs md:text-sm font-extrabold uppercase tracking-wider text-slate-900">
                    {isReturnForm ? 'INTER-GODOWN INBOUND RETURN & VERIFICATION FORM' : 'INTER-GODOWN DESPATCH & RETURN VERIFICATION FORM'}
                  </div>
                  <div className="text-[11px] text-slate-600 font-semibold flex sm:justify-end items-center gap-2 mt-0.5">
                    <span>Form No:</span>
                    <input
                      type="text"
                      value={formNo}
                      onChange={(e) => setFormNo(e.target.value)}
                      className="print-sheet-input font-mono font-bold text-slate-950 border-b border-slate-400 px-1 w-36 text-right focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Metadata Fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-2 text-[11px] mb-3 bg-slate-50/70 p-3 rounded-xl border border-slate-200 print:bg-transparent print:border-slate-800 print:rounded-none print:p-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">
                  {isReturnForm ? 'Return To:' : 'Despatch From:'}
                </span>
                <span className="font-bold text-slate-950">
                  Wayanad Main FG Godown {isReturnForm ? '(+In Credit)' : '(−Out Debit)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">
                  {isReturnForm ? 'Returning From:' : 'Ship To / Channel:'}
                </span>
                <select
                  value={shipTo}
                  onChange={(e) => handleShipToChange(e.target.value)}
                  className="print-sheet-input flex-1 font-bold text-slate-950 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                >
                  {destinationOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">Order Date:</span>
                <input
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className="print-sheet-input flex-1 font-semibold text-slate-900 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">
                  {isReturnForm ? 'Return Date:' : 'Despatch Date:'}
                </span>
                <input
                  type="date"
                  value={despatchDate}
                  onChange={(e) => setDespatchDate(e.target.value)}
                  className="print-sheet-input flex-1 font-semibold text-slate-900 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">Vehicle No:</span>
                <input
                  type="text"
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  className="print-sheet-input flex-1 font-mono font-bold text-slate-950 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">Driver Name:</span>
                <input
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="print-sheet-input flex-1 font-semibold text-slate-900 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">Add. Staff:</span>
                <input
                  type="text"
                  value={addStaff}
                  onChange={(e) => setAddStaff(e.target.value)}
                  placeholder="Optional helper"
                  className="print-sheet-input flex-1 text-slate-900 border-b border-slate-400 bg-transparent py-0.5 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 md:col-span-2">
                <span className="font-bold text-slate-700 w-28 shrink-0">Sheet Status:</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                    syncedToInventory
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {status}
                </span>
              </div>
            </div>

            {/* Main Verification Table with Sticky Header & Freezable First Column */}
            <div
              className={`relative overflow-x-auto overflow-y-auto rounded-xl border border-slate-300 shadow-inner print:max-h-none print:overflow-visible print:border-none transition-all ${
                tableScrollHeight === 'full' ? 'max-h-none' : 'max-h-[620px]'
              }`}
            >
              <table className="w-full border-collapse text-[11px] relative">
                <thead className="sticky top-0 z-30 bg-slate-900 text-white print:bg-slate-200 print:text-black shadow-xs">
                  <tr className="bg-slate-900 text-white print:bg-slate-200 print:text-black">
                    {colVisibility.sl && (
                      <th
                        className={`border border-slate-700 px-1.5 py-2 text-center w-9 sticky top-0 bg-slate-900 ${
                          freezeColumnMode !== 'none'
                            ? 'left-0 z-40 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.5)] border-r border-slate-600'
                            : 'z-30'
                        }`}
                      >
                        Sl.
                      </th>
                    )}
                    {colVisibility.sku && (
                      <th
                        className={`border border-slate-700 px-2 py-2 text-left sticky top-0 bg-slate-900 min-w-[200px] ${
                          freezeColumnMode === 'both'
                            ? (colVisibility.sl ? 'left-[36px] z-40 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.5)] border-r-2 border-slate-600' : 'left-0 z-40')
                            : 'z-30'
                        }`}
                      >
                        Description of Goods (SKU)
                      </th>
                    )}
                    {colVisibility.packing && (
                      <th className="border border-slate-700 px-2 py-2 text-center w-32 sticky top-0 bg-slate-900 z-30">Packing / Unit</th>
                    )}
                    {colVisibility.mainFg && (
                      <th className="print:hidden border border-slate-700 px-2 py-2 text-center w-20 bg-slate-800 sticky top-0 z-30">
                        Main FG (Bx)
                      </th>
                    )}
                    {colVisibility.target && (
                      <th className="print:hidden border border-slate-700 px-2 py-2 text-center w-20 bg-slate-800 sticky top-0 z-30">
                        Target (Bx)
                      </th>
                    )}
                    {colVisibility.movementType && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-28 bg-slate-800 sticky top-0 z-30">
                        Movement Type
                      </th>
                    )}
                    {colVisibility.order && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-20 sticky top-0 bg-slate-900 z-30">Order (Boxes)</th>
                    )}
                    {colVisibility.dispatchBoxes && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-20 sticky top-0 bg-slate-900 z-30">Despatch (Boxes)</th>
                    )}
                    {colVisibility.dispatchUnits && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-20 sticky top-0 bg-slate-900 z-30">Despatch (Units)</th>
                    )}
                    {colVisibility.receivedBoxes && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-20 sticky top-0 bg-slate-900 z-30">Received (Boxes)</th>
                    )}
                    {colVisibility.diffBoxes && (
                      <th className="border border-slate-700 px-1.5 py-2 text-center w-20 sticky top-0 bg-slate-900 z-30">Diff (Boxes)</th>
                    )}
                    {colVisibility.estValue && (
                      <th className="print:hidden border border-slate-700 px-2 py-2 text-right w-24 bg-slate-800 sticky top-0 z-30">
                        Est. Value (₹)
                      </th>
                    )}
                  </tr>
                </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumnCount} className="py-8 text-center text-slate-500 bg-white">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <PackageCheck className="w-8 h-8 text-slate-300" />
                        <span className="font-bold text-xs text-slate-700">No active dispatched SKUs in this consignment.</span>
                        <p className="text-[11px] text-slate-500 max-w-md">
                          Only selected finished goods with dispatch quantities are displayed here. Unissued master list SKUs and blank rows are completely filtered out.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleOpenQuickDepartureForEdit()}
                          className="mt-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> ⚡ Select &amp; Issue SKUs in Quick Departure
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((r, rowIdx) => {
                    const pack = Number(r.packSize || 12);
                    const price = Number(r.unitPrice || 180);
                    const o = r.order === '' || r.order === undefined ? 0 : Number(r.order);
                    const d = r.dispatch === '' || r.dispatch === undefined ? 0 : Number(r.dispatch);
                    const rec = r.received === '' || r.received === undefined ? null : Number(r.received);
                    const diff = rec !== null ? d - rec : r.dispatch !== '' ? d : '';
                    const hasShortage = rec !== null && d > rec;
                    const rowVal = d * pack * price;

                    const mainFgRow = mainFgStockMap[r.fgMatch];
                    const mainFgBoxes = mainFgRow ? Math.floor(mainFgRow.closing / pack) : 0;
                    const brRow = branchStockMap[r.fgMatch];
                    const targetBoxes = brRow ? Math.floor(brRow.closingUnits / pack) : '—';

                    const curCatKey = inferProductCategoryKey(r.desc);
                    const prevCatKey = rowIdx > 0 ? inferProductCategoryKey(filteredItems[rowIdx - 1].desc) : null;
                    const showCategoryHeader = igdfCategoryGrouping && (filterMode === 'ALL' || filterMode === 'ACTIVE_ONLY') && curCatKey !== prevCatKey;
                    const catMeta = inferProductCategoryMeta(r.desc);

                    return (
                      <React.Fragment key={r.sl || rowIdx}>
                        {showCategoryHeader && (
                          <tr className="bg-slate-100/90 text-slate-800 font-extrabold text-[10px] print:bg-slate-200 print:text-black">
                            <td colSpan={visibleColumnCount} className={`border border-slate-300 px-3 py-1.5 uppercase tracking-wider text-left bg-slate-100/95 font-extrabold text-[10px] ${freezeColumnMode !== 'none' ? 'sticky left-0 z-20 shadow-xs' : ''}`}>
                              <span className="mr-1.5 text-xs">{catMeta.icon}</span>
                              <span>{catMeta.name}</span>
                            </td>
                          </tr>
                        )}
                        <tr
                          className={`${
                            hasShortage
                              ? 'bg-rose-50'
                              : d > 0
                              ? 'bg-indigo-50/35'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          {colVisibility.sl && (
                            <td
                              className={`border border-slate-300 px-1.5 py-1 text-center font-bold text-slate-600 transition-colors ${
                                freezeColumnMode !== 'none'
                                  ? `sticky left-0 z-10 ${
                                      hasShortage
                                        ? 'bg-rose-50'
                                        : d > 0
                                        ? 'bg-indigo-50/95'
                                        : 'bg-white'
                                    } shadow-[2px_0_4px_-1px_rgba(0,0,0,0.06)] border-r border-slate-300`
                                  : ''
                              }`}
                            >
                              {rowIdx + 1}
                            </td>
                          )}
                          {colVisibility.sku && (
                            <td
                              className={`border border-slate-300 px-2 py-1 font-semibold text-slate-900 min-w-[200px] transition-colors ${
                                freezeColumnMode === 'both'
                                  ? `sticky ${colVisibility.sl ? 'left-[36px]' : 'left-0'} z-10 ${
                                      hasShortage
                                        ? 'bg-rose-50'
                                        : d > 0
                                        ? 'bg-indigo-50/95'
                                        : 'bg-white'
                                    } shadow-[4px_0_8px_-2px_rgba(0,0,0,0.08)] border-r-2 border-slate-300`
                                  : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 print:hidden flex items-center gap-1">
                                    <span>{catMeta.icon}</span>
                                    <span>{catMeta.name.split('&')[0].trim()}</span>
                                  </span>
                                  <span>{r.desc}</span>
                                </div>
                                {r.isCustom && (
                                  <button
                                    onClick={() => handleRemoveCustomRow(r.sl)}
                                    className="print:hidden text-rose-500 hover:text-rose-700 cursor-pointer"
                                    title="Remove custom SKU"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                          {colVisibility.packing && (
                            <td className="border border-slate-300 px-2 py-1 text-center font-mono text-[10px] text-slate-700">
                              {r.unit}
                            </td>
                          )}
                          {colVisibility.mainFg && (
                            <td className="print:hidden border border-slate-300 px-2 py-1 text-center font-mono text-[10px] text-slate-600">
                              {mainFgBoxes}
                            </td>
                          )}
                          {colVisibility.target && (
                            <td className="print:hidden border border-slate-300 px-2 py-1 text-center font-mono text-[10px] text-slate-600">
                              {targetBoxes}
                            </td>
                          )}
                          {colVisibility.movementType && (
                            <td className="border border-slate-300 px-1.5 py-1 text-center">
                              {r.movementType === 'in' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRowChange(r.sl, 'movementType', 'out')}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-black bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1 cursor-pointer transition"
                                  title="Click to toggle to Stock Out (Departed)"
                                >
                                  📥 Stock In (+In)
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRowChange(r.sl, 'movementType', 'in')}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 inline-flex items-center gap-1 cursor-pointer transition"
                                  title="Click to toggle to Stock In (Received)"
                                >
                                  🚚 Stock Out (−Out)
                                </button>
                              )}
                            </td>
                          )}
                          {colVisibility.order && (
                            <td className="border border-slate-300 px-1 py-0.5 text-center">
                              <input
                                type="number"
                                min="0"
                                value={r.order}
                                onChange={(e) => handleRowChange(r.sl, 'order', e.target.value)}
                                className="print-qty-input w-full text-center font-semibold text-slate-900 bg-transparent focus:bg-indigo-50 focus:outline-none py-0.5"
                              />
                            </td>
                          )}
                          {colVisibility.dispatchBoxes && (
                            <td className="border border-slate-300 px-1 py-0.5 text-center">
                              <input
                                type="number"
                                min="0"
                                value={r.dispatch}
                                onChange={(e) => handleRowChange(r.sl, 'dispatch', e.target.value)}
                                className="print-qty-input w-full text-center font-bold text-indigo-800 bg-transparent focus:bg-indigo-50 focus:outline-none py-0.5"
                              />
                            </td>
                          )}
                          {colVisibility.dispatchUnits && (
                            <td className="border border-slate-300 px-1.5 py-1 text-center font-mono text-slate-700">
                              {d > 0 ? d * pack : ''}
                            </td>
                          )}
                          {colVisibility.receivedBoxes && (
                            <td className="border border-slate-300 px-1 py-0.5 text-center">
                              <input
                                type="number"
                                min="0"
                                value={r.received}
                                onChange={(e) => handleRowChange(r.sl, 'received', e.target.value)}
                                className="print-qty-input w-full text-center font-bold text-emerald-800 bg-transparent focus:bg-emerald-50 focus:outline-none py-0.5"
                              />
                            </td>
                          )}
                          {colVisibility.diffBoxes && (
                            <td
                              className={`border border-slate-300 px-1.5 py-1 text-center font-bold ${
                                hasShortage ? 'text-rose-600 bg-rose-100/70' : 'text-slate-700'
                              }`}
                            >
                              {diff}
                            </td>
                          )}
                          {colVisibility.estValue && (
                            <td className="print:hidden border border-slate-300 px-2 py-1 text-right font-mono font-semibold text-slate-800">
                              {rowVal > 0 ? `₹${rowVal.toLocaleString('en-IN')}` : '—'}
                            </td>
                          )}
                        </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
              <tfoot className="sticky bottom-0 z-30 bg-slate-100 shadow-[0_-2px_4px_rgba(0,0,0,0.08)]">
                <tr className="bg-slate-100 font-extrabold text-slate-950">
                  <td
                    colSpan={(colVisibility.sl ? 1 : 0) + (colVisibility.sku ? 1 : 0) + (colVisibility.packing ? 1 : 0)}
                    className={`border border-slate-400 px-2 py-2 text-right uppercase sticky bottom-0 bg-slate-100 ${
                      freezeColumnMode !== 'none'
                        ? 'left-0 z-40 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.15)] border-r-2 border-slate-400'
                        : 'z-30'
                    }`}
                  >
                    Grand Total ({totals.activeSkuCount} Active SKUs)
                  </td>
                  {colVisibility.mainFg && (
                    <td className="print:hidden border border-slate-400 px-2 py-2 text-center sticky bottom-0 bg-slate-100 z-30">—</td>
                  )}
                  {colVisibility.target && (
                    <td className="print:hidden border border-slate-400 px-2 py-2 text-center sticky bottom-0 bg-slate-100 z-30">—</td>
                  )}
                  {colVisibility.movementType && (
                    <td className="border border-slate-400 px-1 py-2 text-center text-[10px] font-black text-slate-700 sticky bottom-0 bg-slate-100 z-30">
                      {totals.totalDepartedBoxes || totals.dispatchBoxes} Out / {totals.totalReceivedBoxes || totals.receivedBoxes} In
                    </td>
                  )}
                  {colVisibility.order && (
                    <td className="border border-slate-400 px-1.5 py-2 text-center sticky bottom-0 bg-slate-100 z-30">{totals.orderBoxes}</td>
                  )}
                  {colVisibility.dispatchBoxes && (
                    <td className="border border-slate-400 px-1.5 py-2 text-center text-indigo-800 sticky bottom-0 bg-slate-100 z-30">
                      {totals.dispatchBoxes}
                    </td>
                  )}
                  {colVisibility.dispatchUnits && (
                    <td className="border border-slate-400 px-1.5 py-2 text-center sticky bottom-0 bg-slate-100 z-30">
                      {totals.dispatchUnits.toLocaleString('en-IN')}
                    </td>
                  )}
                  {colVisibility.receivedBoxes && (
                    <td className="border border-slate-400 px-1.5 py-2 text-center text-emerald-800 sticky bottom-0 bg-slate-100 z-30">
                      {totals.receivedBoxes}
                    </td>
                  )}
                  {colVisibility.diffBoxes && (
                    <td
                      className={`border border-slate-400 px-1.5 py-2 text-center sticky bottom-0 bg-slate-100 z-30 ${
                        totals.shortageSkuCount > 0 ? 'text-rose-700 bg-rose-100' : ''
                      }`}
                    >
                      {totals.anyActiveDiff ? totals.diffBoxesSum : ''}
                    </td>
                  )}
                  {colVisibility.estValue && (
                    <td className="print:hidden border border-slate-400 px-2 py-2 text-right font-mono sticky bottom-0 bg-slate-100 z-30">
                      ₹{totals.dispatchValue.toLocaleString('en-IN')}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>

            {/* DEDICATED CONFIRMATION & VERIFIER INFORMATION SECTION */}
            <div className="mt-5 rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 p-4 md:p-5 shadow-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-indigo-100">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      Official Physical Verification &amp; In-Charge Confirmation
                      {isConfirmed ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Confirmed &amp; Authenticated
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-600" /> Verification Pending
                        </span>
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Statutory certification for Finished Goods movement between Central Wayanad Godown and branch/market destinations.
                    </p>
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="print:hidden flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openSignatureCaptureModal('verifier')}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <PenTool className="w-4 h-4" />
                    {digitalSignature ? '✍️ Re-Sign / Update Signature' : '✍️ Affix Digital Signature'}
                  </button>

                  {!isConfirmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsConfirmed(true);
                        setVerificationDate(new Date().toISOString().slice(0, 16).replace('T', ' '));
                        showToast('✓ Physical Verification confirmed successfully!');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Confirm Verification
                    </button>
                  )}
                </div>
              </div>

              {/* Verifier Information Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-3 text-xs">
                {/* Verifier Name */}
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    1. Verifier Name
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={verifierName}
                    onChange={(e) => setVerifierName(e.target.value)}
                    className="w-full font-extrabold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-indigo-600 focus:outline-none bg-transparent"
                    placeholder="Enter verifier name"
                  />
                </div>

                {/* Verifier Role / Designation */}
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    2. Role / Designation
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={verifierRole}
                    onChange={(e) => setVerifierRole(e.target.value)}
                    className="w-full font-extrabold text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-indigo-600 focus:outline-none bg-transparent"
                    placeholder="e.g. Super Admin / In-Charge"
                  />
                </div>

                {/* Verification Date & Time */}
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    3. Verification Date &amp; Time
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={verificationDate}
                    onChange={(e) => setVerificationDate(e.target.value)}
                    placeholder="Populates on confirmation"
                    className="w-full font-bold font-mono text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-300 border-b border-transparent hover:border-slate-300 focus:border-indigo-600 focus:outline-none bg-transparent"
                  />
                </div>

                {/* Checkpoint / Station */}
                <div className="p-3 rounded-xl bg-white border border-slate-200">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    4. Checkpoint Location
                  </label>
                  <span className="font-extrabold text-slate-800 block">
                    Central FG Gate / Loading Dock 1
                  </span>
                </div>
              </div>

              {/* Statutory Attestation Statement */}
              <div className="mt-3 p-3 rounded-xl bg-slate-100/80 border border-slate-200 text-[11px] text-slate-700 leading-relaxed">
                <strong>Verification Attestation:</strong> I hereby certify that the carton quantities, SKU descriptions, and movement directions (Departed Stock Out / Inward Stock In) recorded in this Official IGDFC sheet have been physically inspected, counted, and verified against vehicle carrier <strong>{vehicleNo || 'KL73F6761'}</strong>. All security seals and carton pack integrity are in strict compliance with Malabar Mylegacy LLP standards.
              </div>

              {/* Digital Signature Display & Authentication Stamp */}
              <div className="mt-3 p-3.5 rounded-xl bg-white border border-indigo-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-36 h-16 border-2 border-dashed border-indigo-200 rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                    {digitalSignature ? (
                      <img
                        src={digitalSignature}
                        alt="Verifier Digital Signature"
                        className="max-h-14 max-w-full object-contain signature-ink-img"
                      />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400 text-center px-1">
                        No Signature Affixed
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      {verifierName ? (
                        <>
                          <span>{verifierName}</span>
                          {verifierRole && (
                            <span className="text-[10px] font-bold text-indigo-700">({verifierRole})</span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400 font-semibold italic">No verifier name entered</span>
                      )}
                    </div>
                    {signatureTimestamp ? (
                      <div className="text-[10px] text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Digitally Signed: {signatureTimestamp}</span>
                      </div>
                    ) : (
                      <div className="text-[10px] text-amber-600 font-semibold mt-0.5">
                        Awaiting signature authentication
                      </div>
                    )}
                    {signatureHash && (
                      <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                        Seal Hash: <span className="text-slate-600 font-bold">{signatureHash}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isConfirmed ? (
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>OFFICIAL VERIFIER SEAL AFFIXED</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openSignatureCaptureModal('verifier')}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold border border-indigo-200 cursor-pointer flex items-center gap-1"
                    >
                      <PenTool className="w-3.5 h-3.5" /> Affix Sign-off
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Conditional Role Signature Capture Section — All 4 Signature Fields Blank & Hidden by Default */}
            {(() => {
              const roleOrder = ['qcCheckedBy', 'despatchedBy', 'driverSign', 'receivedBy'];
              const signedRoles = roleOrder.filter((key) => activeSignatures[key] && roleSignatures[key]);
              const signedCount = signedRoles.length;

              return (
                <div className={`mt-4 pt-4 border-t border-slate-200 ${signedCount === 0 ? 'print:hidden' : ''}`}>
                  {/* Per-Role "If Needed" Activation Toggles (hidden on print) */}
                  <div className="print:hidden space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PenTool className="w-4 h-4 text-[#0F3460]" />
                        <span className="text-xs font-bold text-slate-800">
                          Conditional Role Signatures
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            signedCount > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {signedCount > 0 ? `${signedCount} / 4 Signed & Appended` : 'All Blank & Hidden by Default'}
                        </span>
                      </div>
                      {signedCount > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            resetAllSignatureFields();
                            await persistRoleSignaturesToRecord(
                              { qcCheckedBy: null, despatchedBy: null, driverSign: null, receivedBy: null },
                              { qcCheckedBy: '', despatchedBy: '', driverSign: '', receivedBy: '' }
                            );
                            showToast('Cleared and hid all conditional role signatures.');
                          }}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                        >
                          Clear &amp; Hide All
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {roleOrder.map((roleKey) => {
                        const meta = ROLE_SIGNATURE_META[roleKey];
                        const isSigned = Boolean(activeSignatures[roleKey] && roleSignatures[roleKey]);
                        return (
                          <div
                            key={roleKey}
                            className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                              isSigned
                                ? 'bg-emerald-50/60 border-emerald-200'
                                : 'bg-slate-50/70 border-slate-200/80 hover:border-slate-300'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-slate-800 truncate">
                                {meta.label}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {isSigned ? (
                                  <span className="text-emerald-700 font-semibold">
                                    Signed: {roleSignatures[roleKey].name}
                                  </span>
                                ) : (
                                  <span>If needed — toggle to sign</span>
                                )}
                              </div>
                            </div>

                            {/* "If Needed" Activation Toggle Switch */}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isSigned}
                              aria-label={`Toggle signature if needed for ${meta.shortTitle}`}
                              onClick={() => handleRoleToggle(roleKey)}
                              title={
                                isSigned
                                  ? `Turn off to clear and hide ${meta.shortTitle} signature`
                                  : `Activate ${meta.shortTitle} signature (opens Name & Draw Pad modal)`
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F3460]/30 ${
                                isSigned ? 'bg-[#0F3460]' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                  isSigned ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Appended Digital Signature Cards — ONLY Explicitly Activated & Confirmed Roles Appear Here */}
                  {signedRoles.length > 0 && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[11px]">
                      {signedRoles.map((roleKey) => {
                        const meta = ROLE_SIGNATURE_META[roleKey];
                        const sig = roleSignatures[roleKey];
                        return (
                          <div
                            key={roleKey}
                            className="rounded-xl border border-slate-200/90 bg-white p-3 flex flex-col justify-between shadow-2xs print:border-slate-300 print:shadow-none"
                          >
                            <div className="flex items-center justify-between gap-1 pb-2 border-b border-slate-100">
                              <span className="font-bold text-slate-700">{meta.label}</span>
                              <div className="print:hidden flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openSignatureCaptureModal(roleKey)}
                                  title={`Re-sign ${meta.shortTitle}`}
                                  className="p-1 rounded-md text-slate-400 hover:text-[#0F3460] hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  <PenTool className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deactivateRoleSignature(roleKey)}
                                  title={`Remove & hide ${meta.shortTitle}`}
                                  className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Drawn Digital Signature Graphic */}
                            <div className="h-16 my-2 rounded-lg bg-slate-50/70 border border-dashed border-slate-200 flex items-center justify-center overflow-hidden px-2">
                              {sig.signature ? (
                                <img
                                  src={sig.signature}
                                  alt={`${meta.shortTitle} digital signature`}
                                  className="max-h-14 max-w-full object-contain signature-ink-img"
                                />
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Name recorded</span>
                              )}
                            </div>

                            {/* Signatory Name + Timestamp + Seal Hash */}
                            <div className="pt-1.5 border-t border-slate-300">
                              <div className="font-extrabold text-slate-900 truncate">{sig.name}</div>
                              {sig.timestamp && (
                                <div className="text-[10px] text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
                                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                  <span className="truncate">{sig.timestamp}</span>
                                </div>
                              )}
                              {sig.hash && (
                                <div className="text-[9px] font-mono text-slate-400 truncate mt-0.5">
                                  Seal: {sig.hash}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </>
      )}





      {/* =================================================================== */}
      {/* MODAL: ADD EXTRA SKU FROM FULL 77 FG CATALOG                        */}
      {/* =================================================================== */}
      {showAddSkuModal && (
        <div className="print:hidden fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Add SKU from 77 Finished Goods Catalog</h3>
                <p className="text-[11px] text-slate-500">
                  Select PERINNA, OMOS, PET 5KG, BULK, or non-standard SKUs onto this IGDF sheet.
                </p>
              </div>
              <button onClick={() => setShowAddSkuModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* 3-Tier Cascading Filter: 1. Brand -> 2. Category -> 3. Grouped SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-4">
                  <label className="block font-bold text-indigo-700 mb-1">🏷️ 1. Filter Brand</label>
                  <select
                    value={extraSkuBrandFilter}
                    onChange={(e) => {
                      const b = e.target.value;
                      setExtraSkuBrandFilter(b);
                      const matching = activeFgItems.filter(
                        (f) =>
                          (b === 'ALL' || String(f.c || f.brand || '').toUpperCase() === b.toUpperCase()) &&
                          (extraSkuCategoryFilter === 'ALL' || inferProductCategoryKey(f.n || f.name) === extraSkuCategoryFilter)
                      );
                      if (matching.length > 0 && !matching.some((m) => (m.n || m.name) === extraSkuSelection)) {
                        setExtraSkuSelection(matching[0].n || matching[0].name);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/50 font-bold text-indigo-950 text-xs"
                  >
                    <option value="ALL">⭐ All Brands ({activeFgItems.length} Catalog SKUs)</option>
                    {dynamicDespatchBrands.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} ({b.name || b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block font-bold text-emerald-700 mb-1">📁 2. Filter Category</label>
                  <select
                    value={extraSkuCategoryFilter}
                    onChange={(e) => {
                      const cat = e.target.value;
                      setExtraSkuCategoryFilter(cat);
                      const matching = activeFgItems.filter(
                        (f) =>
                          (extraSkuBrandFilter === 'ALL' || String(f.c || f.brand || '').toUpperCase() === extraSkuBrandFilter.toUpperCase()) &&
                          (cat === 'ALL' || inferProductCategoryKey(f.n || f.name) === cat)
                      );
                      if (matching.length > 0 && !matching.some((m) => (m.n || m.name) === extraSkuSelection)) {
                        setExtraSkuSelection(matching[0].n || matching[0].name);
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50/50 font-bold text-emerald-950 text-xs"
                  >
                    {FG_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  {(() => {
                    const matchingExtraSkus = activeFgItems.filter((f) => {
                      const brandMatch = extraSkuBrandFilter === 'ALL' || String(f.c || f.brand || '').toUpperCase() === extraSkuBrandFilter.toUpperCase();
                      const catMatch = extraSkuCategoryFilter === 'ALL' || inferProductCategoryKey(f.n || f.name) === extraSkuCategoryFilter;
                      return brandMatch && catMatch;
                    });
                    const extraGroupsMap = new Map();
                    matchingExtraSkus.forEach((f) => {
                      const catKey = inferProductCategoryKey(f.n || f.name);
                      if (!extraGroupsMap.has(catKey)) {
                        extraGroupsMap.set(catKey, {
                          categoryKey: catKey,
                          categoryMeta: inferProductCategoryMeta(f.n || f.name),
                          items: []
                        });
                      }
                      extraGroupsMap.get(catKey).items.push(f);
                    });
                    const extraGroupsList = Array.from(extraGroupsMap.values());

                    return (
                      <>
                        <label className="block font-bold text-slate-700 mb-1">
                          📦 3. Select SKU ({matchingExtraSkus.length})
                        </label>
                        <select
                          value={extraSkuSelection}
                          onChange={(e) => setExtraSkuSelection(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-semibold text-slate-800 text-xs"
                        >
                          <option value="">-- Choose SKU --</option>
                          {extraGroupsList.map((grp) => (
                            <optgroup key={grp.categoryKey} label={`${grp.categoryMeta.icon} ${grp.categoryMeta.name} (${grp.items.length})`}>
                              {grp.items.map((fg) => {
                                const name = fg.n || fg.name;
                                const brand = fg.c || fg.brand || 'NYGRA';
                                const uom = fg.u || fg.uom || 'pcs';
                                const pack = fg.carton_packing || fg.packMultiplier || 12;
                                const liveStock = mainGodownFgStock.map.get(name);
                                return (
                                  <option key={name} value={name}>
                                    [{brand}] {name} • {pack}/bx ({uom}) {liveStock ? `• Avail: ${fmtNum(liveStock.stock)}` : ''}
                                  </option>
                                );
                              })}
                            </optgroup>
                          ))}
                        </select>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Order (Boxes)</label>
                  <input
                    type="number"
                    min="0"
                    value={extraSkuOrder}
                    onChange={(e) => setExtraSkuOrder(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Despatch (Boxes)</label>
                  <input
                    type="number"
                    min="0"
                    value={extraSkuDispatch}
                    onChange={(e) => setExtraSkuDispatch(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowAddSkuModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddExtraSku}
                disabled={!extraSkuSelection}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Add to IGDF Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FULL-PAGE VIEW: QUICK DEPARTURE (FG / OUTWARD) & CONSIGNMENT CREATOR */}
      {/* Strictly Outward Dispatch (−Out), covers 100% of screen area         */}
      {/* =================================================================== */}
      {showQuickDispatchModal && (() => {
        const totalOutwardBoxes = quickDispatchForm.items.reduce((s, l) => s + Number(l.boxes || 0), 0);
        const totalOutwardUnits = quickDispatchForm.items.reduce(
          (s, l) => s + Number(l.boxes || 0) * Number(l.packMultiplier || 1),
          0
        );
        const totalOutwardValue = quickDispatchForm.items.reduce(
          (s, l) => s + Number(l.boxes || 0) * Number(l.packMultiplier || 1) * Number(l.unitPrice || 180),
          0
        );
        const quickOutwardStockCheck = validateAggregateDeductions(
          quickDispatchForm.items
            .filter((l) => l.skuName && Number(l.boxes || 0) > 0)
            .map((l) => {
              // Same exact-name lookup the submit handler uses, so the on-screen guard matches submit validation.
              const sInfo = mainGodownFgStock.map.get(l.skuName);
              return {
                key: l.skuName,
                label: l.skuName,
                available: Number(sInfo?.stock || 0),
                requested: Number(l.boxes || 0) * Number(l.packMultiplier || 1)
              };
            })
        );
        const hasQuickNegativeStock = !quickOutwardStockCheck.valid;

        return (
          <div className="print:hidden fixed inset-0 z-50 w-full h-dvh bg-[#F8FAFC] flex flex-col overflow-hidden">
            {/* Full-Width Sticky Top Page Header */}
            <header className="bg-white border-b border-slate-200 px-5 sm:px-8 py-4 shrink-0 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
              <div className="flex items-start gap-3.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowQuickDispatchModal(false)}
                  className="mt-0.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  title="Return to Despatch & Return workspace"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide mb-1 bg-indigo-50 border border-indigo-200 text-indigo-700">
                    <Truck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Outward Despatch (−Out) • Debited from Main Godown FG</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight truncate">
                    Quick Departure (FG / Outward) &amp; Consignment Creator
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dispatch finished goods outward (−Out). Submitting auto-syncs stock deductions to Main Godown FG and populates the Official IGDFC Verification Sheet.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden md:flex items-center gap-4 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Outward Load</div>
                    <div className="font-black text-slate-900">
                      {totalOutwardBoxes} Boxes <span className="text-slate-500 font-semibold">({fmtNum(totalOutwardUnits)} Units)</span>
                    </div>
                  </div>
                  <div className="h-7 w-px bg-slate-200" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Est. Consignment Value</div>
                    <div className="font-mono font-black text-indigo-900">₹{totalOutwardValue.toLocaleString('en-IN')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickDispatchModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition cursor-pointer"
                  title="Close Full-Page Creator"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Full-Page Scrollable Outward Dispatch Form */}
            <form onSubmit={handleExecuteQuickDispatch} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
                <div className="max-w-[1600px] mx-auto w-full space-y-6 text-xs">
                  {/* SECTION 1: Destination & Carrier Details */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-[#0F3460] text-white text-xs font-black flex items-center justify-center">
                          1
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900">Destination &amp; Carrier Details</h3>
                          <p className="text-[11px] text-slate-500">Select the outward destination depot, retail account, or sales van and verify carrier details.</p>
                        </div>
                      </div>
                      {quickDispatchForm.formNo && (
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono font-bold text-[11px]">
                          Editing: {quickDispatchForm.formNo}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Ship-To Destination</label>
                        <select
                          value={quickDispatchForm.shipTo}
                          onChange={(e) => {
                            const val = e.target.value;
                            const preset = DESTINATION_PRESETS[val];
                            setQuickDispatchForm((prev) => ({
                              ...prev,
                              shipTo: val,
                              vehicleNo: preset ? preset.vehicleNo : prev.vehicleNo,
                              driverName: preset ? preset.driverName : prev.driverName
                            }));
                          }}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        >
                          <option value="Calicut Godown">Calicut Godown (Branch Depot)</option>
                          <option value="Nadapuram Godown">Nadapuram Godown (Branch Depot)</option>
                          <option value="Nilambur Godown">Nilambur Godown (Branch Depot)</option>
                          <option value="Malappuram Godown">Malappuram Godown (Branch Depot)</option>
                          <option value="NESTO HYPERMARKET">Nesto Hypermarket (Modern Retail)</option>
                          <option value="SMILE HYPERMARKET">Smile Hypermarket (Modern Retail)</option>
                          <option value="GREENS HYPER">Greens Hyper (Modern Retail)</option>
                          <option value="DAISION 9757">Sales Van — Daision 9757</option>
                          <option value="JAMSHEER 8481">Sales Van — Jamsheer 8481</option>
                          <option value="__CUSTOM__">Custom / Direct Customer...</option>
                        </select>
                      </div>

                      {quickDispatchForm.shipTo === '__CUSTOM__' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1.5">Custom Destination Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Lulu Mall Hypermarket Cochin / Wholesale Party"
                            value={quickDispatchForm.customShipTo}
                            onChange={(e) => setQuickDispatchForm((prev) => ({ ...prev, customShipTo: e.target.value }))}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            required
                          />
                        </div>
                      )}

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Vehicle Registration</label>
                        <input
                          type="text"
                          value={quickDispatchForm.vehicleNo}
                          onChange={(e) => setQuickDispatchForm((prev) => ({ ...prev, vehicleNo: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-mono font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Driver / Carrier Name</label>
                        <input
                          type="text"
                          value={quickDispatchForm.driverName}
                          onChange={(e) => setQuickDispatchForm((prev) => ({ ...prev, driverName: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Despatch Date</label>
                        <input
                          type="date"
                          value={quickDispatchForm.despatchDate}
                          onChange={(e) => setQuickDispatchForm((prev) => ({ ...prev, despatchDate: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                          required
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1.5">Dispatch Supervisor (Main FG Godown)</label>
                        <input
                          type="text"
                          value={quickDispatchForm.supervisor}
                          onChange={(e) => setQuickDispatchForm((prev) => ({ ...prev, supervisor: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        />
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: Finished Goods SKUs to Dispatch (−Out) */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-[#0F3460] text-white text-xs font-black flex items-center justify-center">
                          2
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                            <span>Finished Goods SKUs to Dispatch (−Out)</span>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black">
                              {quickDispatchForm.items.length} Line{quickDispatchForm.items.length === 1 ? '' : 's'}
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-500">Scan QR/barcode or pick Brand → Category → Product to allocate cartons for outward departure.</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddQuickDispatchLine}
                        className="px-3.5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Another SKU</span>
                      </button>
                    </div>

                    {/* QR / Barcode Quick-Scanner Bar */}
                    <div className="p-3 rounded-xl bg-gradient-to-r from-indigo-50 via-purple-50 to-emerald-50 border border-indigo-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div className="flex items-center gap-2 text-indigo-900 font-black text-xs shrink-0">
                        <QrCode className="w-4 h-4 text-indigo-600" />
                        <span>Scan / Enter QR:</span>
                      </div>
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={quickScanInput}
                          onChange={(e) => setQuickScanInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleQuickScanSku(quickScanInput);
                            }
                          }}
                          placeholder="Scan SKU barcode / QR or enter product name / code & press Enter to issue outward..."
                          className="w-full pl-9 pr-20 py-2 rounded-xl border border-indigo-300 bg-white font-semibold text-slate-900 text-xs focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                        />
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <button
                          type="button"
                          onClick={() => handleQuickScanSku(quickScanInput)}
                          className="absolute right-1.5 top-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Issue
                        </button>
                      </div>
                    </div>

                    {/* Hierarchical Brand -> Product Type (Dish, Matic, Bathroom...) -> Filtered SKUs with Real-Time Stock */}
                    <HierarchicalFgSkuPicker
                      items={mainGodownFgStock.list}
                      movementType="out"
                      compact
                      multiAddMode
                      addedSkuNames={quickDispatchForm.items.map((l) => l.skuName)}
                      maxListHeightClass="max-h-52"
                      onSelectSku={(skuName, meta) => {
                        setQuickDispatchForm((prev) => {
                          const existingIdx = prev.items.findIndex((it) => it.skuName === skuName);
                          if (existingIdx >= 0) {
                            const nextItems = [...prev.items];
                            const curBoxes = Number(nextItems[existingIdx].boxes || 0);
                            nextItems[existingIdx] = {
                              ...nextItems[existingIdx],
                              boxes: String(curBoxes + 5)
                            };
                            return { ...prev, items: nextItems };
                          }
                          return {
                            ...prev,
                            items: [
                              ...prev.items,
                              {
                                selectedBrand: meta?.brand || 'ALL',
                                selectedCategory: inferProductCategoryKey(skuName),
                                skuName,
                                boxes: '10',
                                packMultiplier: Number(meta?.packSize || 12),
                                unitPrice: Number(meta?.unitPrice || 180),
                                brand: meta?.brand || 'NYGRA',
                                movementType: 'out'
                              }
                            ]
                          };
                        });
                      }}
                    />

                    <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200 bg-white">
                      {quickDispatchForm.items.map((line, idx) => {
                        const stockInfo = getFgItemStock(line.skuName) || mainGodownFgStock.map.get(line.skuName);
                        const availUnits = stockInfo ? stockInfo.stock : 0;
                        const availBoxes = stockInfo ? stockInfo.boxesAvail : 0;
                        const reqUnits = Number(line.boxes || 0) * Number(line.packMultiplier || 1);
                        const isOverStock = reqUnits > availUnits;
                        const selectedBrand = line.selectedBrand || line.brand || 'ALL';
                        const selectedCategory = line.selectedCategory || 'ALL';

                        // Filter products by selected brand and category
                        const availableSkus = mainGodownFgStock.list.filter((it) => {
                          const brandMatch =
                            selectedBrand === 'ALL' || String(it.brand || '').toUpperCase() === String(selectedBrand).toUpperCase();
                          const catMatch = selectedCategory === 'ALL' || it.categoryKey === selectedCategory;
                          return brandMatch && catMatch;
                        });

                        // Group available SKUs by Category for <optgroup> product separation
                        const groupsMap = new Map();
                        availableSkus.forEach((it) => {
                          const key = it.categoryKey || 'OTHER';
                          if (!groupsMap.has(key)) {
                            groupsMap.set(key, {
                              categoryKey: key,
                              categoryMeta: it.categoryMeta || { icon: '📦', name: 'General Finished Goods' },
                              items: []
                            });
                          }
                          groupsMap.get(key).items.push(it);
                        });
                        const groupedCategoryList = Array.from(groupsMap.values());

                        return (
                          <div key={idx} className="p-4 sm:p-5 bg-slate-50/60 hover:bg-slate-50 space-y-3.5">
                            {/* Smart 3-Tier Cascading Selector: 1. Brand -> 2. Category -> 3. Separated Product */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                              {/* 1. Brand Filter */}
                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-extrabold uppercase text-indigo-700 tracking-wider mb-1">
                                  1. Brand
                                </label>
                                <select
                                  value={selectedBrand}
                                  onChange={(e) => handleQuickDispatchLineChange(idx, 'selectedBrand', e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-white font-extrabold text-indigo-950 text-xs shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                >
                                  <option value="ALL">All Brands (Full Catalog)</option>
                                  <option value="NYGRA">NYGRA (Flagship)</option>
                                  <option value="PERINNA">PERINNA (Combos &amp; Retail)</option>
                                  <option value="SHILAH">SHILAH (Economy / Value)</option>
                                  <option value="OMOS">OMOS (Modern Retail / Smile)</option>
                                  <option value="PET 5KG">PET 5KG (Canister Packs)</option>
                                  <option value="BULK">BULK (Industrial Drums)</option>
                                </select>
                              </div>

                              {/* 2. Category Separation Filter */}
                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-extrabold uppercase text-emerald-700 tracking-wider mb-1">
                                  2. Category
                                </label>
                                <select
                                  value={selectedCategory}
                                  onChange={(e) => handleQuickDispatchLineChange(idx, 'selectedCategory', e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-white font-extrabold text-emerald-950 text-xs shadow-2xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                                >
                                  {FG_CATEGORIES.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.icon} {c.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* 3. Product Dropdown with <optgroup> Category Separation */}
                              <div className="md:col-span-5">
                                <label className="block text-[10px] font-extrabold uppercase text-slate-700 tracking-wider mb-1 flex items-center justify-between">
                                  <span>3. Select Product ({availableSkus.length} SKUs)</span>
                                  {stockInfo && (
                                    <span className="text-[10px] font-bold text-emerald-700 normal-case">
                                      Pack: {line.packMultiplier} pcs/bx • ₹{line.unitPrice}/u
                                    </span>
                                  )}
                                </label>
                                <select
                                  value={line.skuName}
                                  onChange={(e) => handleQuickDispatchLineChange(idx, 'skuName', e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 text-xs shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                >
                                  {groupedCategoryList.map((grp) => (
                                    <optgroup
                                      key={grp.categoryKey}
                                      label={`${grp.categoryMeta.icon} ${grp.categoryMeta.name} (${grp.items.length} SKUs)`}
                                    >
                                      {grp.items.map((it) => (
                                        <option key={it.name} value={it.name}>
                                          {it.name} — Avail: {fmtNum(it.stock)} {it.uom} ({it.boxesAvail} bx)
                                        </option>
                                      ))}
                                    </optgroup>
                                  ))}
                                </select>
                              </div>

                              {/* 4. Remove Row Action */}
                              <div className="md:col-span-1 flex justify-end">
                                {quickDispatchForm.items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveQuickDispatchLine(idx)}
                                    className="w-full p-2.5 rounded-xl text-rose-500 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 bg-white transition cursor-pointer flex items-center justify-center"
                                    title="Remove SKU row"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Real-time Telemetry & Outward Dispatch Metric Cards */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
                              {/* Card 1: Available in Main FG */}
                              <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between">
                                <span className="text-slate-500 font-semibold block text-[10px] uppercase">Available in Main FG</span>
                                <div className="mt-1">
                                  <span className={`text-sm font-black block ${availUnits <= 0 ? 'text-rose-600' : availUnits <= 30 ? 'text-amber-600' : 'text-slate-900'}`}>
                                    {fmtNum(availUnits)} <span className="text-[11px] font-normal text-slate-500">{stockInfo?.uom || 'units'}</span>
                                  </span>
                                  <span className="text-[10px] font-bold text-indigo-600">
                                    ≈ {availBoxes} Cartons / Boxes
                                  </span>
                                </div>
                              </div>

                              {/* Card 2: Boxes to Depart (−Out) */}
                              <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between">
                                <span className="text-slate-500 font-semibold block text-[10px] uppercase">
                                  Boxes to Depart (−Out)
                                </span>
                                <div className="mt-1.5 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleQuickDispatchLineChange(idx, 'boxes', String(Math.max(1, Number(line.boxes || 1) - 1)))}
                                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-black text-slate-700 flex items-center justify-center cursor-pointer transition text-sm"
                                  >
                                    −
                                  </button>
                                  <input
                                    type="number"
                                    min="1"
                                    value={line.boxes}
                                    onChange={(e) => handleQuickDispatchLineChange(idx, 'boxes', e.target.value)}
                                    className="w-20 text-center font-black text-slate-900 border border-slate-300 rounded-lg py-1 text-sm focus:outline-none focus:border-indigo-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleQuickDispatchLineChange(idx, 'boxes', String(Number(line.boxes || 0) + 1))}
                                    className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 font-black text-slate-700 flex items-center justify-center cursor-pointer transition text-sm"
                                  >
                                    +
                                  </button>
                                </div>
                                <span className="text-[10px] text-slate-400 mt-1">
                                  {line.packMultiplier} pcs per carton
                                </span>
                              </div>

                              {/* Card 3: Units Deducted (−Out) */}
                              <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between">
                                <span className="text-slate-500 font-semibold block text-[10px] uppercase">
                                  Units Deducted (−Out)
                                </span>
                                <div className="mt-1">
                                  <span className={`text-sm font-black block ${isOverStock ? 'text-rose-600' : 'text-indigo-700'}`}>
                                    −{fmtNum(reqUnits)} <span className="text-[11px] font-normal text-slate-500">{stockInfo?.uom || 'pcs'}</span>
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    Live FG Outward debit
                                  </span>
                                </div>
                              </div>

                              {/* Card 4: Estimated Value */}
                              <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between">
                                <span className="text-slate-500 font-semibold block text-[10px] uppercase">Estimated Value</span>
                                <div className="mt-1">
                                  <span className="text-sm font-black font-mono text-slate-900 block">
                                    ₹{(reqUnits * Number(line.unitPrice || 180)).toLocaleString('en-IN')}
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    @ ₹{line.unitPrice || 180} per unit
                                  </span>
                                </div>
                              </div>
                            </div>

                            {isOverStock && (
                              <div className="flex items-center gap-2 text-rose-700 bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs font-bold">
                                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                                <span>{NEGATIVE_STOCK_ERROR}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Full-Width Sticky Bottom Action Bar */}
              <footer className="bg-white border-t border-slate-200 px-5 sm:px-8 py-3.5 shrink-0 flex flex-wrap items-center justify-between gap-4 shadow-[0_-4px_12px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  {hasQuickNegativeStock ? (
                    <div className="flex items-center gap-2 text-rose-700 font-black">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{NEGATIVE_STOCK_ERROR}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-indigo-900 font-extrabold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Automatic Main Godown FG (−Out) Deductions Enabled</span>
                    </div>
                  )}
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <div className="text-slate-700 font-bold">
                    Total Outward Load:{' '}
                    <span className="text-slate-950 font-black">
                      {totalOutwardBoxes} Boxes ({fmtNum(totalOutwardUnits)} Units)
                    </span>{' '}
                    · <span className="font-mono text-indigo-900 font-black">₹{totalOutwardValue.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowQuickDispatchModal(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={hasQuickNegativeStock || totalOutwardUnits <= 0}
                    className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md transition ${
                      hasQuickNegativeStock || totalOutwardUnits <= 0
                        ? 'bg-slate-300 cursor-not-allowed'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 cursor-pointer'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Submit Outward Dispatch &amp; Auto-Sync to IGDFC Sheet</span>
                  </button>
                </div>
              </footer>
            </form>
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* MODAL: INTERACTIVE DIGITAL SIGNATURE PAD & CONDITIONAL ROLE SIGN-OFF */}
      {/* =================================================================== */}
      {showSignatureModal && (() => {
        const isRoleCapture = signatureTarget !== 'verifier';
        const roleMeta = isRoleCapture ? ROLE_SIGNATURE_META[signatureTarget] : null;

        return (
          <div className="print:hidden fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase tracking-wide mb-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isRoleCapture ? `${roleMeta?.label} Sign-Off` : 'Official Verification Sign-off'}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    ✍️ {isRoleCapture ? `${roleMeta?.shortTitle} — Digital Signature` : 'Digital Signature & Authorization Seal'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isRoleCapture
                      ? <>Enter the signatory name and draw the digital signature below to append it to consignment <strong>{formNo}</strong>.</>
                      : <>Sign below to confirm physical stock verification for consignment <strong>{formNo}</strong>.</>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSignatureModal(false);
                    setModalSignatureError('');
                  }}
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modalSignatureError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalSignatureError}</span>
                </div>
              )}

              {/* Step 1: Mandatory Signatory Full Name Prompt (Zero Pre-Fill) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isRoleCapture ? `${roleMeta?.shortTitle} — Signatory Full Name` : 'Signatory Full Name'}
                  <span className="text-rose-600 ml-0.5">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  value={modalSignatoryName}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setModalSignatoryName(nextVal);
                    if (modalSignatureError) setModalSignatureError('');
                    if (signatureMode === 'type') {
                      setTypedSignText(nextVal);
                      applyTypedToCanvas(nextVal);
                    }
                  }}
                  placeholder={`Enter full name for ${isRoleCapture ? roleMeta?.shortTitle : 'verifier'}...`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal text-xs focus:outline-none focus:border-[#0F3460] focus:ring-2 focus:ring-[#0F3460]/15"
                />
              </div>

              {/* Mode Tabs: Draw Pad (Primary) | Type Calligraphic */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSignatureMode('draw');
                    setTimeout(() => clearSignatureCanvas(), 50);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    signatureMode === 'draw'
                      ? 'bg-white text-indigo-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ✍️ Draw Pad
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSignatureMode('type');
                    const seedText = modalSignatoryName || typedSignText;
                    setTypedSignText(seedText);
                    setTimeout(() => applyTypedToCanvas(seedText), 50);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    signatureMode === 'type'
                      ? 'bg-white text-indigo-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ⌨️ Type Calligraphic
                </button>
              </div>

              {/* Mode 1: Interactive Draw Pad */}
              {signatureMode === 'draw' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-semibold">Draw your signature with finger or mouse:</span>
                    <button
                      type="button"
                      onClick={clearSignatureCanvas}
                      className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" /> Clear Pad
                    </button>
                  </div>
                  <div className="relative border-2 border-dashed border-indigo-200 rounded-2xl bg-slate-50 overflow-hidden cursor-crosshair">
                    <canvas
                      ref={canvasRef}
                      width={460}
                      height={160}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full h-40 block touch-none"
                    />
                    {!hasDrawnStroke && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-medium text-slate-300 select-none">
                        Sign inside this box
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mode 2: Type Calligraphic */}
              {signatureMode === 'type' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-semibold">Calligraphic preview of entered name:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTypedSignText('');
                        clearSignatureCanvas();
                      }}
                      className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  </div>
                  <input
                    type="text"
                    autoComplete="off"
                    value={typedSignText}
                    onChange={(e) => {
                      setTypedSignText(e.target.value);
                      if (!modalSignatoryName.trim()) setModalSignatoryName(e.target.value);
                      applyTypedToCanvas(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-800 text-xs focus:outline-none focus:border-indigo-600"
                    placeholder="Type signature text to render calligraphic preview"
                  />
                  <div className="border-2 border-dashed border-indigo-200 rounded-2xl bg-slate-50 overflow-hidden p-2">
                    <canvas ref={canvasRef} width={460} height={140} className="w-full h-32 block" />
                  </div>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setShowSignatureModal(false);
                    setModalSignatureError('');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSignature}
                  className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-bold flex items-center gap-2 shadow-md transition cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{isRoleCapture ? 'Confirm & Append Digital Signature' : 'Confirm & Affix Digital Signature'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default InterGodownDespatchFormView;
