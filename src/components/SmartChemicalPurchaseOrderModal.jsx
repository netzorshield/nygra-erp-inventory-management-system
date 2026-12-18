import React, { useState, useEffect, useMemo, useRef } from 'react';
import { apiUrl } from '../utils/apiClient.js';
import {
  ShoppingCart,
  Send,
  Mail,
  Printer,
  Image,
  Copy,
  Check,
  X,
  Building2,
  Clock,
  Phone,
  DollarSign,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
  Trash2,
  Camera,
  Save,
  RotateCcw,
  Edit3,
  Eye,
  Sliders
} from 'lucide-react';
import { CHEMICAL_VENDORS } from '../data/nygraGodownRegistersData.js';
import { DynamicCustomFields, useFormRules, useSystemConfig } from '../context/SystemConfigContext.jsx';

// Pre-configured vendor directories with verified phone numbers & GSTINs
const VENDOR_DIRECTORY = {
  'Mahavir SS Chemicals': {
    contact: 'Rajesh Shah',
    phone: '+91 98201 44552',
    email: 'orders@mahavirchem.com',
    gstin: '27AAACM1234F1Z5',
    city: 'Mumbai, Maharashtra',
    leadDays: 3,
    terms: '30 Days Net from Delivery'
  },
  'Galaxy Surfactants Ltd': {
    contact: 'Anil Kulkarni',
    phone: '+91 98210 77114',
    email: 'sales@galaxysurfactants.com',
    gstin: '27AAACG9876Q1Z2',
    city: 'Navi Mumbai, Maharashtra',
    leadDays: 5,
    terms: '30 Days Net'
  },
  'Tata Chemicals Ltd': {
    contact: 'Suresh Mehta',
    phone: '+91 98402 33118',
    email: 'supply@tatachemicals.com',
    gstin: '24AAACT2244P1Z3',
    city: 'Mithapur, Gujarat',
    leadDays: 7,
    terms: '45 Days LC'
  },
  'Nirma Chemical Division': {
    contact: 'Vikram Patel',
    phone: '+91 98250 88220',
    email: 'industrial@nirma.co.in',
    gstin: '24AAACN3399R1Z9',
    city: 'Ahmedabad, Gujarat',
    leadDays: 4,
    terms: '30 Days Net'
  },
  'Grasim Industries Ltd': {
    contact: 'Ramesh Agarwal',
    phone: '+91 98290 66334',
    email: 'orders@grasim.adityabirla.com',
    gstin: '23AAACG0425M1Z8',
    city: 'Nagda, Madhya Pradesh',
    leadDays: 6,
    terms: '30 Days Net'
  },
  'Sambhar Salts Ltd': {
    contact: 'Dinesh Sharma',
    phone: '+91 94140 55112',
    email: 'procurement@sambharsalts.gov.in',
    gstin: '08AAACS1100K1Z1',
    city: 'Jaipur, Rajasthan',
    leadDays: 2,
    terms: '100% Advance / Net 15'
  },
  'Aroma & Fine Perfumery': {
    contact: 'Deepak Verma',
    phone: '+91 98110 33990',
    email: 'sales@aromafine.com',
    gstin: '07AAACA5522H1Z6',
    city: 'New Delhi',
    leadDays: 4,
    terms: '30 Days Net'
  },
  'IFF Fragrances India': {
    contact: 'Meera Nair',
    phone: '+91 98410 44221',
    email: 'orders.india@iff.com',
    gstin: '33AAACI6611J1Z4',
    city: 'Chennai, Tamil Nadu',
    leadDays: 5,
    terms: '30 Days Net'
  },
  'Rathi Dye Chem Ltd': {
    contact: 'Prakash Rathi',
    phone: '+91 98220 99443',
    email: 'dispatch@rathidye.com',
    gstin: '27AAACR7788L1Z7',
    city: 'Pune, Maharashtra',
    leadDays: 3,
    terms: '21 Days Net'
  },
  'Pidilite Speciality Chemicals': {
    contact: 'Sunil Joshi',
    phone: '+91 98200 11885',
    email: 'b2b@pidilite.com',
    gstin: '27AAACP0123D1Z0',
    city: 'Mumbai, Maharashtra',
    leadDays: 4,
    terms: '30 Days Net'
  }
};

const MATERIAL_SPECS = {
  'SLES Paste 70%': { hsn: '3402 90 90', grade: 'Technical Grade (70% Active)', pack: '50 KG HDPE Carboys', hazmat: 'Non-Hazardous' },
  'Acid Slurry( LABSA)- HMW': { hsn: '3402 11 00', grade: 'High Molecular Weight 90%', pack: '220 KG HM-HDPE Drums', hazmat: 'Class 8 Corrosive' },
  'Acid Slurry Labsa (LMW)': { hsn: '3402 11 00', grade: 'Low Molecular Weight 88%', pack: '220 KG HM-HDPE Drums', hazmat: 'Class 8 Corrosive' },
  'SODA ASH LIGHT': { hsn: '2836 20 00', grade: 'Dense Powder 99.2%', pack: '50 KG PP Laminated Bags', hazmat: 'Non-Hazardous' },
  'CAUSTIC SODA FLAKES': { hsn: '2815 11 00', grade: 'Rayon Grade 99.5%', pack: '25 KG Moisture-Proof Bags', hazmat: 'Class 8 Corrosive' },
  'COCOAMIDOPROPYL BETAINE(CAPB)': { hsn: '3402 13 00', grade: 'Cosmetic Grade 30%', pack: '200 KG Blue Drums', hazmat: 'Non-Hazardous' },
  'Coco Diethanolamide (CDEA)': { hsn: '3402 13 00', grade: 'Foam Booster 85%', pack: '200 KG Blue Drums', hazmat: 'Non-Hazardous' },
  'Salt': { hsn: '2501 00 20', grade: 'Industrial Refined Free Flow', pack: '50 KG Woven Polybags', hazmat: 'Non-Hazardous' },
  'Perfume - Rose IVY Inde': { hsn: '3302 90 10', grade: 'Fine Fragrance Essence', pack: '25 KG Aluminium Canisters', hazmat: 'Class 3 Flammable' },
  'Perfume: Citronella': { hsn: '3302 90 10', grade: 'Natural Terpene Extract', pack: '25 KG Amber HDPE Carboys', hazmat: 'Class 3 Flammable' },
  'Perfume - Lavender Millennium 8096': { hsn: '3302 90 10', grade: 'Micro-Encapsulated Fragrance', pack: '25 KG Aluminium Canisters', hazmat: 'Class 3 Flammable' },
  'Colour - Acid Blue 80': { hsn: '3204 12 19', grade: 'Water Soluble Dye 100%', pack: '10 KG Fibre Drums', hazmat: 'Non-Hazardous' },
  'Colour - Acid Rhodamine BL (CP009)': { hsn: '3204 12 19', grade: 'Brilliant Pink Pigment Dye', pack: '10 KG Fibre Drums', hazmat: 'Non-Hazardous' },
  'Pidicare TH 1002 HS(F)-Thickner': { hsn: '3906 90 90', grade: 'Acrylic Emulsion Rheology Modifier', pack: '50 KG Carboys', hazmat: 'Non-Hazardous' }
};

export const DEFAULT_LETTERHEAD = {
  company_name: 'MALABAR MYLEGACY LLP',
  tagline: 'CENTRAL MANUFACTURING COMPLEX • WAYANAD HUB, KERALA',
  address: 'KINFRA Industrial Park, Chundale, Wayanad, Kerala - 673123',
  gstin: '32AABCN9481Q1ZX',
  state_info: 'Kerala (32)',
  cin: 'U24246KL2021PLC068912',
  doc_badge: 'PURCHASE ORDER',
  logo_url: null, // base64 Data URL or null for default NYGRA green badge
  
  // Destination defaults
  destination_title: 'Nygra Central Chemical Godown',
  receiving_gates: 'Gate 2, Factory Receiving (8:00 AM - 5:00 PM)',
  dispatch_mode: 'Dedicated Lorry / Transport Carrier'
};

export function SmartChemicalPurchaseOrderModal({
  open,
  poData, // { poNo, date, vendor, material, qty, unitPrice, expectedDate, status, viewOnly }
  chemicalCatalog = [],
  chemicalVendors = [],
  currentUser,
  onClose,
  onSubmitPo
}) {
  const [activeTab, setActiveTab] = useState('preview'); // 'form' | 'preview'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [copiedText, setCopiedText] = useState(false);
  const [isExportingImage, setIsExportingImage] = useState(false);

  // Database-backed Letterhead State (Zero localStorage — syncs across all devices)
  const [letterhead, setLetterhead] = useState(DEFAULT_LETTERHEAD);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch(apiUrl('/api/settings/po_letterhead'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!active || !json?.value) return;
        const parsed = { ...json.value };
        if (parsed.company_name === 'NYGRA CHEMICALS & CONSUMER PRODUCTS LTD') {
          parsed.company_name = 'MALABAR MYLEGACY LLP';
        }
        setLetterhead({ ...DEFAULT_LETTERHEAD, ...parsed });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [open]);

  const persistLetterheadToDb = async (nextVal) => {
    try {
      await fetch(apiUrl('/api/settings/po_letterhead'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: nextVal, updated_by: currentUser?.full_name || 'Procurement' })
      });
    } catch (err) {
      console.warn('Database letterhead save failed:', err);
    }
  };

  const [isEditingDoc, setIsEditingDoc] = useState(false);
  const [saveStatusMsg, setSaveStatusMsg] = useState('');
  const logoInputRef = useRef(null);
  const lastOpenedRef = useRef(false);

  // Form State
  const [form, setForm] = useState({
    po_no: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_date: '',
    vendor: 'Mahavir SS Chemicals',
    contact_person: '',
    vendor_phone: '+91 98201 44552',
    vendor_email: 'orders@mahavirchem.com',
    vendor_gstin: '',
    vendor_city: '',
    payment_terms: '30 Days Net from Delivery',
    material: 'SLES Paste 70%',
    hsn_code: '3402 90 90',
    grade: 'Technical Grade (70% Active)',
    pack_spec: '50 KG HDPE Carboys',
    qty: 1500,
    rate: 82.5,
    gst_percent: 18,
    delivery_location: 'Central Chemical Godown, Wayanad Hub Complex, Kerala -',
    coa_required: true,
    special_notes: 'Mandatory Certificate of Analysis (COA) to accompany lorry delivery. Unload only during factory receiving (8:00 AM - 5:00 PM).',
    authorized_by: 'EMIL',
    authorized_role: 'Chemicals Stock Manager',
    custom_fields: {}
  });

  // Load PO Data into state when modal opens
  useEffect(() => {
    if (!open) {
      lastOpenedRef.current = false;
      return;
    }

    // Only initialize form and initial active tab once per modal opening
    // This prevents background parent re-renders (e.g. from data refreshing) from resetting activeTab back to 'form'
    if (!lastOpenedRef.current) {
      lastOpenedRef.current = true;
      const today = new Date().toISOString().slice(0, 10);
      const vName = poData?.vendor || poData?.v || 'Mahavir SS Chemicals';
      const vMeta = VENDOR_DIRECTORY[vName] || {
        contact: 'Procurement Desk',
        phone: '+91 98200 00000',
        email: 'sales@chemicalsupplier.com',
        gstin: '32AABCN9900Q1ZX',
        city: 'Industrial Area',
        leadDays: 4,
        terms: '30 Days Net from Delivery'
      };

      const mat = poData?.material || poData?.mat || 'SLES Paste 70%';
      const mSpec = MATERIAL_SPECS[mat] || {
        hsn: '3402 90 90',
        grade: 'Industrial Grade',
        pack: '50 KG HDPE Carboys',
        hazmat: 'Non-Hazardous'
      };

      const leadEta = new Date(Date.now() + (vMeta.leadDays || 4) * 86400000).toISOString().slice(0, 10);

      setForm({
        po_no: poData?.poNo || poData?.no || `PO-CH-2026-${Math.floor(120 + Math.random() * 880)}`,
        order_date: poData?.date || poData?.d || today,
        expected_date: poData?.expectedDate || poData?.eta || leadEta,
        vendor: vName,
        contact_person: vMeta.contact || '',
        vendor_phone: vMeta.phone || '+91 98201 44552',
        vendor_email: vMeta.email || 'orders@supplier.com',
        vendor_gstin: vMeta.gstin || '27AAACM1234F1Z5',
        vendor_city: vMeta.city || 'Mumbai, Maharashtra',
        payment_terms: vMeta.terms || '30 Days Net from Delivery',
        material: mat,
        hsn_code: mSpec.hsn,
        grade: mSpec.grade,
        pack_spec: mSpec.pack,
        qty: Number(poData?.qty || poData?.q || 1500),
        rate: Number(poData?.unitPrice ?? poData?.pr ?? poData?.rate ?? 82.5),
        gst_percent: 18,
        delivery_location: 'Central Chemical Godown, Wayanad Hub Complex, Kerala -',
        coa_required: true,
        special_notes: 'Mandatory Certificate of Analysis (COA) to accompany lorry delivery. Unload only during factory receiving (8:00 AM - 5:00 PM).',
        authorized_by: currentUser?.full_name || 'EMIL',
        authorized_role: currentUser?.role_title || 'Chemicals Stock Manager',
        custom_fields: poData?.custom_fields && typeof poData.custom_fields === 'object' ? { ...poData.custom_fields } : {}
      });

      // Default to document preview if existing PO, or form if new creation
      setSubmitError('');
      setActiveTab(poData?.viewOnly ? 'preview' : (poData?.isNew ? 'form' : 'preview'));
    }
  }, [open, poData, currentUser]);

  const materialOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    const addName = (raw) => {
      const n = String(raw || '').trim();
      if (!n) return;
      const key = n.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(n);
      }
    };
    Object.keys(MATERIAL_SPECS).forEach(addName);
    (chemicalCatalog || []).forEach((c) => addName(c?.name || c?.n));
    addName(form.material);
    return list;
  }, [chemicalCatalog, form.material]);

  const vendorOptions = useMemo(() => {
    const map = new Map();
    Object.entries(VENDOR_DIRECTORY).forEach(([k, v]) => {
      map.set(k.toLowerCase(), { name: k, city: v.city || '', meta: v });
    });
    (chemicalVendors || []).forEach((v) => {
      const name = String(v?.vendor || v?.name || v?.c || '').trim();
      if (!name) return;
      const lower = name.toLowerCase();
      if (!map.has(lower)) {
        map.set(lower, {
          name,
          city: v.city || v.address || 'Approved Supplier',
          meta: {
            contact: v.contact || v.contact_person || '',
            phone: v.phone || '',
            email: v.email || '',
            gstin: v.gstin || '',
            city: v.city || v.address || '',
            terms: v.terms || v.payment_terms || '30 Days Net from Delivery',
            leadDays: Number(v.leadDays || v.lead_days || 4)
          }
        });
      }
    });
    if (form.vendor && !map.has(String(form.vendor).trim().toLowerCase())) {
      map.set(String(form.vendor).trim().toLowerCase(), {
        name: form.vendor,
        city: form.vendor_city || 'Supplier',
        meta: {}
      });
    }
    return Array.from(map.values());
  }, [chemicalVendors, form.vendor, form.vendor_city]);

  // Handle Logo Upload from Local Computer (PNG, JPG, SVG, WebP)
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WebP, SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      setLetterhead((prev) => {
        const updated = { ...prev, logo_url: dataUrl };
        persistLetterheadToDb(updated);
        return updated;
      });
      showSaveFeedback('Custom Company Logo uploaded & synced to database!');
    };
    reader.readAsDataURL(file);
  };

  // Remove Custom Logo & Reset to Default NY Monogram
  const handleRemoveLogo = (e) => {
    e?.stopPropagation();
    setLetterhead((prev) => {
      const updated = { ...prev, logo_url: null };
      persistLetterheadToDb(updated);
      return updated;
    });
    showSaveFeedback('Reset to default NY monogram badge');
  };

  // Save current letterhead & company settings to centralized database
  const handleSaveLetterheadDefaults = async () => {
    await persistLetterheadToDb(letterhead);
    showSaveFeedback('Company letterhead & details synced across all computers!');
  };

  // Reset all company info back to original standard defaults
  const handleResetToFactoryDefaults = async () => {
    if (window.confirm('Reset company letterhead, address, GSTIN and destination back to standard factory defaults?')) {
      setLetterhead(DEFAULT_LETTERHEAD);
      await persistLetterheadToDb(DEFAULT_LETTERHEAD);
      showSaveFeedback('Reset to standard factory defaults.');
    }
  };

  const showSaveFeedback = (msg) => {
    setSaveStatusMsg(msg);
    setTimeout(() => setSaveStatusMsg(''), 3500);
  };

  // When vendor changes in form, auto-fill contact info
  const handleVendorChange = (vName) => {
    const liveMatch = vendorOptions.find((v) => v.name.toLowerCase() === String(vName || '').toLowerCase());
    const vMeta = VENDOR_DIRECTORY[vName] || liveMatch?.meta || {};
    const leadEta = new Date(Date.now() + (vMeta.leadDays || 4) * 86400000).toISOString().slice(0, 10);
    setForm((prev) => ({
      ...prev,
      vendor: vName,
      contact_person: vMeta.contact || prev.contact_person,
      vendor_phone: vMeta.phone || prev.vendor_phone,
      vendor_email: vMeta.email || prev.vendor_email,
      vendor_gstin: vMeta.gstin || prev.vendor_gstin,
      vendor_city: vMeta.city || prev.vendor_city,
      payment_terms: vMeta.terms || prev.payment_terms,
      expected_date: leadEta
    }));
  };

  // When material changes, auto-fill HSN & packaging specs
  const handleMaterialChange = (matName) => {
    const mSpec = MATERIAL_SPECS[matName] || {
      hsn: '3402 90 90',
      grade: 'Industrial Grade',
      pack: '50 KG HDPE Carboys'
    };

    // Also look up vendor rate if available
    const matchedVendor = CHEMICAL_VENDORS.find(
      (v) => v.material.toLowerCase() === matName.toLowerCase()
    );

    setForm((prev) => ({
      ...prev,
      material: matName,
      hsn_code: mSpec.hsn,
      grade: mSpec.grade,
      pack_spec: mSpec.pack,
      rate: matchedVendor?.unitPrice ? Number(matchedVendor.unitPrice) : prev.rate,
      vendor: matchedVendor?.vendor ? matchedVendor.vendor : prev.vendor
    }));

    if (matchedVendor?.vendor) {
      handleVendorChange(matchedVendor.vendor);
    }
  };

  // Calculated Financial Values
  const financialTotals = useMemo(() => {
    const qty = Number(form.qty || 0);
    const rate = Number(form.rate || 0);
    const taxable = qty * rate;
    const gstRate =
      form.gst_percent === '' || form.gst_percent === null || form.gst_percent === undefined
        ? 18
        : Number(form.gst_percent);
    const totalGst = Math.round((taxable * gstRate) / 100);
    const grandTotal = Math.round(taxable + totalGst);

    // If vendor is outside Kerala (state != 32), apply IGST. Otherwise CGST + SGST split evenly
    const isInterstate = !String(form.vendor_gstin || '').startsWith('32');
    const cgst = isInterstate ? 0 : Math.round(totalGst / 2);
    const sgst = isInterstate ? 0 : totalGst - cgst;
    const igst = isInterstate ? totalGst : 0;
    const halfGstRate = +(gstRate / 2).toFixed(2);

    return {
      taxable,
      gstRate,
      halfGstRate,
      totalGst,
      grandTotal,
      isInterstate,
      cgst,
      sgst,
      igst
    };
  }, [form.qty, form.rate, form.gst_percent, form.vendor_gstin]);

  // Formatted Text Message for WhatsApp & Clipboard
  const formattedTextMessage = useMemo(() => {
    return `*${letterhead.company_name}*
*${letterhead.doc_badge.toUpperCase()}: ${form.po_no}*
----------------------------------------
*Date:* ${form.order_date} | *ETA:* ${form.expected_date}
*Supplier:* ${form.vendor} (${form.contact_person})
*Delivery Hub:* ${letterhead.destination_title}
*Receiving Gates:* ${letterhead.receiving_gates}
*Dispatch Mode:* ${letterhead.dispatch_mode}

*ITEM ORDERED:*
• *Material:* ${form.material}
• *Specification:* ${form.grade}
• *HSN Code:* ${form.hsn_code}
• *Packaging:* ${form.pack_spec}
• *Order Quantity:* ${Number(form.qty).toLocaleString('en-IN')} KG
• *Unit Rate:* ₹${form.rate} / KG

*FINANCIAL SUMMARY:*
• Taxable Value: ₹${Math.round(financialTotals.taxable).toLocaleString('en-IN')}
• GST (${financialTotals.gstRate}%): ₹${financialTotals.totalGst.toLocaleString('en-IN')}
• *Total PO Amount: ₹${financialTotals.grandTotal.toLocaleString('en-IN')}*

*TERMS & MANDATES:*
• Payment Terms: ${form.payment_terms}
• Quality: Mandatory Certificate of Analysis (COA) with shipment
• Authorized By: ${form.authorized_by} (${form.authorized_role})

_Please acknowledge receipt and confirm loading dispatch date._`;
  }, [form, financialTotals, letterhead]);

  // WhatsApp Sender Handler
  const handleSendWhatsApp = () => {
    const rawPhone = String(form.vendor_phone || '').replace(/\D/g, '');
    const cleanPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const encodedText = encodeURIComponent(formattedTextMessage);
    const waUrl = cleanPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
      : `https://api.whatsapp.com/send?text=${encodedText}`;
    window.open(waUrl, '_blank');
  };

  // Email Sender Handler
  const handleSendEmail = () => {
    const subject = encodeURIComponent(`[${letterhead.doc_badge.toUpperCase()}] ${form.po_no} — ${letterhead.company_name}`);
    const body = encodeURIComponent(
      `Dear ${form.contact_person || 'Sales Team'},\n\nPlease find our official Purchase Order details below:\n\n${formattedTextMessage}\n\nKindly acknowledge this email with your order confirmation and dispatch schedule.\n\nBest Regards,\n${form.authorized_by}\n${form.authorized_role}\n${letterhead.company_name}\n${letterhead.address}\nTel: +91 85476 23017`
    );
    const mailtoUrl = `mailto:${form.vendor_email}?subject=${subject}&body=${body}`;
    window.location.href = mailtoUrl;
  };

  // Copy Formatted Text
  const handleCopyText = () => {
    navigator.clipboard.writeText(formattedTextMessage);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  // Print / Save as PDF
  const handlePrintPdf = () => {
    if (isEditingDoc) {
      setIsEditingDoc(false);
    }
    setTimeout(() => {
      window.print();
    }, 60);
  };

  // Export as High-Resolution PNG Image using HTML5 Canvas
  const handleDownloadImage = async () => {
    setIsExportingImage(true);
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = 1200;
      canvas.height = 1600;

      // Background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top Header Navy Bar
      ctx.fillStyle = '#0F3460';
      ctx.fillRect(0, 0, canvas.width, 160);

      // Logo handling on Canvas
      let hasCustomLogo = false;
      if (letterhead.logo_url) {
        try {
          const img = new window.Image();
          img.crossOrigin = 'anonymous';
          await new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve; // gracefully fallback
            img.src = letterhead.logo_url;
          });
          if (img.width > 0) {
            hasCustomLogo = true;
            // Draw clean white rounded container for logo
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(60, 35, 90, 90, 12);
            } else {
              ctx.rect(60, 35, 90, 90);
            }
            ctx.fill();
            ctx.drawImage(img, 65, 40, 80, 80);
          }
        } catch (e) {
          console.warn('Canvas logo load failed:', e);
        }
      }

      if (!hasCustomLogo) {
        // Draw white rounded container for logo
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(60, 35, 90, 90, 12);
        } else {
          ctx.rect(60, 35, 90, 90);
        }
        ctx.fill();

        // Draw official NYGRA green oval badge matching letterhead
        ctx.fillStyle = '#388E3C';
        ctx.beginPath();
        ctx.ellipse(105, 80, 36, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#81C784';
        ctx.stroke();

        // Leaf accent
        ctx.fillStyle = '#A5D6A7';
        ctx.beginPath();
        ctx.ellipse(118, 64, 6, 3.5, Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();

        // nygra text
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 18px "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('nygra', 105, 81);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      }

      const textOffsetX = 175;

      // Header Texts
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px Inter, sans-serif';
      ctx.fillText(letterhead.company_name.toUpperCase(), textOffsetX, 65);

      ctx.fillStyle = '#93C5FD';
      ctx.font = '500 15px Inter, sans-serif';
      ctx.fillText(letterhead.tagline, textOffsetX, 95);
      ctx.fillText(`${letterhead.address} | GSTIN: ${letterhead.gstin} | CIN: ${letterhead.cin}`, textOffsetX, 125);

      // PO Banner Strip
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(60, 190, 1080, 70);
      ctx.fillStyle = '#0F3460';
      ctx.font = 'bold 24px Inter, sans-serif';
      ctx.fillText(`${letterhead.doc_badge.toUpperCase()}: ${form.po_no}`, 80, 235);

      ctx.fillStyle = '#10B981';
      ctx.font = 'bold 16px Inter, sans-serif';
      ctx.fillText('STATUS: AUTHORISED & ISSUED', 850, 235);

      // 2-Column Info Boxes
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;

      // Left Box: Supplier
      ctx.strokeRect(60, 280, 520, 190);
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText('SUPPLIER / VENDOR DETAILS:', 80, 310);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 20px Inter, sans-serif';
      ctx.fillText(form.vendor, 80, 340);
      ctx.font = '500 15px Inter, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(`Attn: ${form.contact_person || 'Sales Desk'} | Phone: ${form.vendor_phone}`, 80, 370);
      ctx.fillText(`Email: ${form.vendor_email}`, 80, 395);
      ctx.fillText(`GSTIN: ${form.vendor_gstin || '27AAACM1234F1Z5'} | ${form.vendor_city}`, 80, 425);

      // Right Box: PO Schedule & Destination
      ctx.strokeRect(620, 280, 520, 190);
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText('DELIVERY DESTINATION & INVOICING:', 640, 310);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 18px Inter, sans-serif';
      ctx.fillText(letterhead.destination_title, 640, 340);
      ctx.fillStyle = '#334155';
      ctx.font = '500 14px Inter, sans-serif';
      ctx.fillText(`${form.delivery_location.slice(0, 55)}`, 640, 368);
      ctx.fillText(`Payment Terms: ${form.payment_terms}`, 640, 393);
      ctx.fillText(`Receiving: ${letterhead.receiving_gates.slice(0, 50)}`, 640, 418);
      ctx.fillText(`Dispatch Mode: ${letterhead.dispatch_mode}`, 640, 442);

      // Table Header
      ctx.fillStyle = '#0F3460';
      ctx.fillRect(60, 500, 1080, 45);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px Inter, sans-serif';
      ctx.fillText('#', 80, 530);
      ctx.fillText('Material Description & Grade', 120, 530);
      ctx.fillText('HSN Code', 540, 530);
      ctx.fillText('Quantity', 680, 530);
      ctx.fillText('Rate (₹/KG)', 840, 530);
      ctx.fillText('Taxable Amt (₹)', 990, 530);

      // Table Row
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(60, 545, 1080, 80);
      ctx.strokeStyle = '#E2E8F0';
      ctx.strokeRect(60, 545, 1080, 80);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px Inter, sans-serif';
      ctx.fillText('1', 80, 580);
      ctx.fillText(form.material, 120, 575);
      ctx.font = '500 13px Inter, sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText(`Grade: ${form.grade} | Pack: ${form.pack_spec}`, 120, 602);

      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillStyle = '#334155';
      ctx.fillText(form.hsn_code, 540, 585);
      ctx.fillText(`${Number(form.qty).toLocaleString('en-IN')} KG`, 680, 585);
      ctx.fillText(`₹${form.rate}`, 840, 585);
      ctx.fillText(`₹${Math.round(financialTotals.taxable).toLocaleString('en-IN')}`, 990, 585);

      // Financials Summary Card (Right aligned)
      ctx.strokeRect(700, 650, 440, 160);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(700, 650, 440, 160);

      ctx.fillStyle = '#334155';
      ctx.font = '500 15px Inter, sans-serif';
      ctx.fillText('Taxable Total:', 720, 680);
      ctx.fillText(`₹${Math.round(financialTotals.taxable).toLocaleString('en-IN')}`, 1020, 680);

      if (financialTotals.isInterstate) {
        ctx.fillText(`IGST (${financialTotals.gstRate}%):`, 720, 710);
        ctx.fillText(`₹${financialTotals.totalGst.toLocaleString('en-IN')}`, 1020, 710);
      } else {
        ctx.fillText(`CGST (${financialTotals.halfGstRate}%):`, 720, 705);
        ctx.fillText(`₹${financialTotals.cgst.toLocaleString('en-IN')}`, 1020, 705);
        ctx.fillText(`SGST (${financialTotals.halfGstRate}%):`, 720, 730);
        ctx.fillText(`₹${financialTotals.sgst.toLocaleString('en-IN')}`, 1020, 730);
      }

      ctx.strokeStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.moveTo(720, 750);
      ctx.lineTo(1120, 750);
      ctx.stroke();

      ctx.fillStyle = '#0F3460';
      ctx.font = 'bold 18px Inter, sans-serif';
      ctx.fillText('GRAND TOTAL (₹):', 720, 785);
      ctx.fillText(`₹${financialTotals.grandTotal.toLocaleString('en-IN')}`, 1000, 785);

      // Quality Compliance Mandates Box
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(60, 840, 1080, 115);
      ctx.strokeStyle = '#F59E0B';
      ctx.strokeRect(60, 840, 1080, 115);

      ctx.fillStyle = '#92400E';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText('MANDATORY CHEMICAL QUALITY & UNLOADING SPECIFICATIONS:', 80, 865);
      ctx.font = '500 13px Inter, sans-serif';
      ctx.fillText('• 100% Mandatory Certificate of Analysis (COA) and Manufacturer Batch Test Report required upon arrival.', 80, 890);
      ctx.fillText(`• Delivery window: ${letterhead.receiving_gates}. ${form.special_notes.slice(0, 95)}`, 80, 915);
      ctx.fillText('• Subject to independent laboratory assay testing before GRN Storekeeper unloading.', 80, 938);

      // Signatures
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 16px Inter, sans-serif';
      ctx.fillText(`Authorized Officer: ${form.authorized_by}`, 80, 1040);
      ctx.font = '500 14px Inter, sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText(`${form.authorized_role} | ${letterhead.company_name}`, 80, 1065);
      ctx.fillText('System Generated Document • Legally Binding under NYGRA Procurement Bylaws', 80, 1090);

      // Stamp Box
      ctx.strokeStyle = '#0F3460';
      ctx.lineWidth = 2;
      ctx.strokeRect(840, 990, 300, 120);
      ctx.fillStyle = '#0F3460';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText('PROCUREMENT SEAL', 910, 1030);
      ctx.font = '500 12px Inter, sans-serif';
      ctx.fillText('VERIFIED & AUDITED', 925, 1060);
      ctx.fillText('HEAD OF SUPPLY CHAIN', 905, 1085);

      // Export canvas to PNG
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${form.po_no}_PurchaseOrder.png`;
      a.click();
    } catch (err) {
      alert(`Image export failed: ${err.message}`);
    } finally {
      setIsExportingImage(false);
    }
  };

  // Studio-controlled field rules (Enterprise Configuration Studio → Forms) and the
  // central Payment Modes list (Studio → Dropdowns) used as Payment Terms suggestions.
  const poRules = useFormRules('chemicalPurchaseOrder');
  const { getDropdownOptions } = useSystemConfig();
  const paymentTermOptions = getDropdownOptions('paymentModes');

  // Submit & Save PO to ERP backend
  const handleSubmitForm = async (e) => {
    if (e && e.preventDefault) {
      e.preventDefault();
      e.stopPropagation();
    }
    const ruleError = poRules.validate(form, form.custom_fields || {});
    if (ruleError) {
      setSubmitError(ruleError);
      return;
    }
    setIsSubmitting(true);
    try {
      // Ensure ETA date is populated
      const safeEta = form.expected_date || new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
      const safePoNo = form.po_no || `PO-CH-2026-${Math.floor(100 + Math.random() * 900)}`;

      const unifiedPayload = {
        no: safePoNo,
        po_no: safePoNo,
        d: form.order_date || new Date().toISOString().slice(0, 10),
        order_date: form.order_date || new Date().toISOString().slice(0, 10),
        v: form.vendor || 'Mahavir SS Chemicals',
        vendor: form.vendor || 'Mahavir SS Chemicals',
        mat: form.material || 'SLES Paste 70%',
        material: form.material || 'SLES Paste 70%',
        q: Number(form.qty || 1500),
        qty: Number(form.qty || 1500),
        pr: Number(form.rate || 82.5),
        rate: Number(form.rate || 82.5),
        eta: safeEta,
        expected_date: safeEta,
        contact_person: form.contact_person,
        vendor_phone: form.vendor_phone,
        vendor_email: form.vendor_email,
        vendor_gstin: form.vendor_gstin,
        vendor_city: form.vendor_city,
        payment_terms: form.payment_terms,
        hsn_code: form.hsn_code,
        grade: form.grade,
        pack_spec: form.pack_spec,
        gst_percent: form.gst_percent,
        delivery_location: form.delivery_location,
        special_notes: form.special_notes,
        authorized_by: form.authorized_by,
        authorized_role: form.authorized_role,
        by_user: form.authorized_by,
        by_role: form.authorized_role,
        financials: financialTotals,
        letterhead: letterhead,
        // Persisted server-side with the PO (godown_ops.custom_fields_json): the standard
        // commercial terms plus any Studio-defined custom fields.
        custom_fields: {
          ...poRules.withCustomDefaults(form.custom_fields || {}),
          payment_terms: String(form.payment_terms || '').slice(0, 500),
          delivery_location: String(form.delivery_location || '').slice(0, 500),
          special_notes: String(form.special_notes || '').slice(0, 500)
        }
      };

      setSubmitError('');
      if (onSubmitPo) {
        const res = await onSubmitPo(unifiedPayload);
        if (res && (res.ok === false || res.error)) {
          throw new Error(res.error || 'Failed to record purchase order.');
        }
      }
      showSaveFeedback('✓ Purchase Order Recorded & Preview Generated!');
      setActiveTab('preview');
    } catch (err) {
      console.error('Error submitting chemical purchase order:', err);
      setSubmitError(err?.message || 'Unable to save Purchase Order. Please verify fields and retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="po-modal-overlay fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:p-0 print:m-0 print:bg-white print:static print:overflow-visible print:z-auto">
      {/* Scoped A4 Portrait Print Styles for Chemical Purchase Order */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }

          body {
            width: 100% !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .main-container {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          /* Hide background dashboard, sidebars, modal backdrop and non-print headers */
          body * {
            visibility: hidden !important;
          }

          /* Make ONLY the Purchase Order document container and its elements visible */
          #printable-po-document,
          #printable-po-document * {
            visibility: visible !important;
          }

          /* Reset modal container so it collapses cleanly to the print document */
          .po-modal-overlay,
          .po-modal-dialog,
          .po-modal-scroll {
            position: static !important;
            background: transparent !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            max-height: none !important;
            overflow: visible !important;
            border: none !important;
            box-shadow: none !important;
            transform: none !important;
            backdrop-filter: none !important;
          }

          /* Sit at the very top-left of the print sheet (top: 0; left: 0; width: 100%) without blank pages */
          #printable-po-document {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            box-shadow: none !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            background: #ffffff !important;
            z-index: 999999 !important;
          }

          /* Preserve exact background colors, navy banners and borders */
          #printable-po-document,
          #printable-po-document * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Hidden File Input for Logo Upload */}
      <input
        type="file"
        ref={logoInputRef}
        onChange={handleLogoUpload}
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
      />

      <div className="po-modal-dialog bg-white w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-150 print:border-none print:shadow-none print:p-0 print:m-0 print:w-full print:max-w-none print:rounded-none print:overflow-visible print:max-h-none">
        
        {/* MODAL HEADER WITH DUAL MODE SWITCH */}
        <div className="print:hidden px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-blue-400">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-white">
                  Chemical Purchase Order Dispatch Hub
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Live Smart Suite
                </span>
              </div>
              <p className="text-xs text-slate-400">
                PO: <strong className="text-white font-mono">{form.po_no}</strong> • Vendor:{' '}
                <strong className="text-slate-200">{form.vendor}</strong>
              </p>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-2">
            <div className="bg-slate-800 p-1 rounded-xl flex items-center gap-1 border border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab('form')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'form'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>✏️ Configure Order</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'preview'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>👁️ Document &amp; Dispatch</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="po-modal-scroll flex-1 overflow-y-auto print:overflow-visible print:p-0">
          {activeTab === 'form' ? (
            /* ================= MODE A: ORDER CONFIGURATION ================= */
            <form onSubmit={handleSubmitForm} className="p-6 space-y-6 max-w-4xl mx-auto">
              
              {/* BRANDING & LETTERHEAD SETTINGS ACCORDION */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-50/80 to-indigo-50/50 border border-blue-200/90 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700" />
                    <div>
                      <h4 className="text-xs font-black uppercase text-blue-950 tracking-wider">
                        Company Letterhead &amp; Custom Logo Branding
                      </h4>
                      <p className="text-[11px] text-blue-800/80">
                        Customize company legal name, tax IDs, and upload official logo printed on PO documents.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white border border-blue-300 text-blue-900 hover:bg-blue-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>{letterhead.logo_url ? 'Change Logo' : 'Upload Logo'}</span>
                    </button>
                    {letterhead.logo_url && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="px-2 py-1.5 rounded-xl text-red-600 hover:bg-red-50 text-xs font-bold transition cursor-pointer"
                        title="Remove custom logo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Logo Preview & Company Name Edit Fields */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                  <div className="flex items-center gap-3 md:col-span-1">
                    <div className="relative group w-16 h-16 rounded-2xl border-2 border-dashed border-blue-300 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                      {letterhead.logo_url ? (
                        <img
                          src={letterhead.logo_url}
                          alt="Custom Logo"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#0F3460] text-white flex items-center justify-center font-black text-lg">
                          NY
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="absolute inset-0 bg-slate-900/60 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold cursor-pointer"
                      >
                        <Camera className="w-4 h-4 mb-0.5" />
                        <span>Upload</span>
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      <p className="font-bold text-slate-800">
                        {letterhead.logo_url ? 'Custom Logo' : 'Standard NY Emblem'}
                      </p>
                      <p className="text-[10px] text-slate-500">PNG / JPG / SVG</p>
                    </div>
                  </div>

                  <div className="md:col-span-3 space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                        Company Registered Name *
                      </label>
                      <input
                        type="text"
                        value={letterhead.company_name}
                        onChange={(e) => setLetterhead({ ...letterhead, company_name: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-black text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Subtitle / Manufacturing Hub
                        </label>
                        <input
                          type="text"
                          value={letterhead.tagline}
                          onChange={(e) => setLetterhead({ ...letterhead, tagline: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Company GSTIN
                        </label>
                        <input
                          type="text"
                          value={letterhead.gstin}
                          onChange={(e) => setLetterhead({ ...letterhead, gstin: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveLetterheadDefaults}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Letterhead as Default</span>
                  </button>
                </div>
              </div>

              {/* Banner with Direct Preview Jump */}
              <div className="p-4 rounded-2xl bg-[#0F3460] text-white flex items-center justify-between shadow-md">
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <div>
                    <h3 className="text-sm font-black">Configure Chemical Purchase Order</h3>
                    <p className="text-xs text-blue-200/90">
                      Fill in chemical material, vendor, pricing, and dispatch schedule.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className="px-3.5 py-2 rounded-xl bg-white text-[#0F3460] hover:bg-blue-50 text-xs font-extrabold shadow-sm transition cursor-pointer"
                >
                  Skip to Document Preview →
                </button>
              </div>

              {/* CARD 1: Chemical Material & Specifications */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-4">
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                  <Tag className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>1. Chemical Material &amp; Technical Specifications</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Chemical Raw Material *
                    </label>
                    <select
                      value={form.material}
                      onChange={(e) => handleMaterialChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-blue-950 focus:outline-none focus:border-blue-500 shadow-2xs"
                    >
                      {materialOptions.map((mat) => (
                        <option key={mat} value={mat}>
                          {mat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Technical Grade &amp; Purity Spec
                    </label>
                    <input
                      type="text"
                      value={form.grade}
                      onChange={(e) => setForm({ ...form, grade: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      HSN / CAS Code
                    </label>
                    <input
                      type="text"
                      value={form.hsn_code}
                      onChange={(e) => setForm({ ...form, hsn_code: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Packaging Specification
                    </label>
                    <input
                      type="text"
                      value={form.pack_spec}
                      onChange={(e) => setForm({ ...form, pack_spec: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* CARD 2: Approved Supplier & Direct Communications */}
              <div className="p-5 rounded-2xl bg-blue-50/40 border border-blue-200/80 space-y-4">
                <h4 className="text-xs font-black uppercase text-blue-950 tracking-wider flex items-center gap-1.5 border-b border-blue-200 pb-2">
                  <Building2 className="w-3.5 h-3.5 text-blue-700" />
                  <span>2. Approved Chemical Supplier &amp; Contact Directory</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {poRules.label('vendor', 'Approved Vendor')} *
                    </label>
                    <select
                      value={form.vendor}
                      onChange={(e) => handleVendorChange(e.target.value)}
                      className="w-full rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-blue-500 shadow-2xs"
                    >
                      {vendorOptions.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name}{v.city ? ` (${v.city})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      value={form.contact_person}
                      onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp Phone Number (for Direct Share) *
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={form.vendor_phone}
                        onChange={(e) => setForm({ ...form, vendor_phone: e.target.value })}
                        placeholder="+91 98201 44552"
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Supplier Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={form.vendor_email}
                        onChange={(e) => setForm({ ...form, vendor_email: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Supplier GSTIN
                    </label>
                    <input
                      type="text"
                      value={form.vendor_gstin}
                      onChange={(e) => setForm({ ...form, vendor_gstin: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* CARD 3: Order Quantities, Rates & Financials */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-4">
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                  <DollarSign className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>3. Order Quantities, Rates &amp; Financial Schedule</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Order Qty (KG) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={form.qty}
                      onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono font-black text-blue-950 shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Unit Rate (₹ / KG) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      min="0.1"
                      value={form.rate}
                      onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono font-black text-slate-900 shadow-2xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      GST Rate (%)
                    </label>
                    <select
                      value={form.gst_percent}
                      onChange={(e) => setForm({ ...form, gst_percent: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs"
                    >
                      <option value={18}>18% GST (Standard)</option>
                      <option value={12}>12% GST</option>
                      <option value={28}>28% GST</option>
                      <option value={5}>5% GST</option>
                      <option value={0}>0% (Exempt)</option>
                    </select>
                  </div>

                  {!poRules.isHidden('payment_terms') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {poRules.label('payment_terms', 'Payment Terms')}{poRules.isRequired('payment_terms') ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      data-field="payment_terms"
                      list="po-payment-terms-options"
                      value={form.payment_terms}
                      required={poRules.isRequired('payment_terms')}
                      readOnly={poRules.isReadOnly('payment_terms')}
                      onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 read-only:bg-slate-100"
                    />
                    <datalist id="po-payment-terms-options">
                      {paymentTermOptions.map((opt) => (
                        <option key={opt.id || opt.label} value={opt.label} />
                      ))}
                    </datalist>
                  </div>
                  )}
                </div>

                {/* Calculation Summary Bar */}
                <div className="p-3.5 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Taxable Value</span>
                    <span className="font-bold">₹{Math.round(financialTotals.taxable).toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      {financialTotals.isInterstate
                        ? `IGST (${financialTotals.gstRate}%)`
                        : `CGST + SGST (${financialTotals.halfGstRate}%+${financialTotals.halfGstRate}%)`}
                    </span>
                    <span className="font-bold text-amber-300">
                      ₹{financialTotals.totalGst.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Total Gross PO Value</span>
                    <span className="font-black text-emerald-400 text-sm">
                      ₹{financialTotals.grandTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* CARD 4: Delivery Location & Special Quality Instructions */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/90 space-y-4">
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>4. Delivery Schedule, Gate Instructions &amp; Lab QC Notes</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Expected Delivery ETA *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.expected_date}
                      onChange={(e) => setForm({ ...form, expected_date: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-mono font-bold text-slate-800"
                    />
                  </div>

                  {!poRules.isHidden('delivery_location') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {poRules.label('delivery_location', 'Receiving Godown Hub')}{poRules.isRequired('delivery_location') ? ' *' : ''}
                    </label>
                    <input
                      type="text"
                      data-field="delivery_location"
                      value={form.delivery_location}
                      required={poRules.isRequired('delivery_location')}
                      readOnly={poRules.isReadOnly('delivery_location')}
                      onChange={(e) => setForm({ ...form, delivery_location: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 read-only:bg-slate-100"
                    />
                  </div>
                  )}
                </div>

                {!poRules.isHidden('special_notes') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {poRules.label('special_notes', 'Special QC Conditions & Mandatory Instructions')}{poRules.isRequired('special_notes') ? ' *' : ''}
                  </label>
                  <textarea
                    rows={2}
                    data-field="special_notes"
                    value={form.special_notes}
                    required={poRules.isRequired('special_notes')}
                    readOnly={poRules.isReadOnly('special_notes')}
                    onChange={(e) => setForm({ ...form, special_notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-800 read-only:bg-slate-100"
                  />
                </div>
                )}
              </div>

              <DynamicCustomFields
                formKey="chemicalPurchaseOrder"
                values={form.custom_fields || {}}
                onChange={(next) => setForm((prev) => ({ ...prev, custom_fields: next }))}
              />

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {submitError}
                </div>
              )}

              {/* ACTION FOOTER */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-black shadow-md cursor-pointer transition-all flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Clock className="w-3.5 h-3.5 animate-spin text-blue-200" />
                        <span>Recording PO...</span>
                      </>
                    ) : (
                      <>
                        <span>Save &amp; Preview Official PO →</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* ================= MODE B: OFFICIAL DOCUMENT & DISPATCH HUB ================= */
            <div className="p-6 space-y-5 max-w-5xl mx-auto print:p-0 print:m-0 print:space-y-0 print:max-w-none">
              
              {/* TOP MULTI-PLATFORM DISPATCH SUITE */}
              <div className="print:hidden p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-[#0F3460] to-blue-950 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Ready for Multi-Platform Dispatch
                  </span>
                  <h3 className="text-base font-black text-white mt-1">
                    Send Purchase Order #{form.po_no} to {form.vendor}
                  </h3>
                  <p className="text-xs text-blue-200/80">
                    Dispatch directly via WhatsApp, official email, or export as clean A4 PDF or PNG image.
                  </p>
                </div>

                {/* Instant Share Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* WhatsApp */}
                  <button
                    type="button"
                    onClick={handleSendWhatsApp}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                    title="Send instant formatted order directly to vendor on WhatsApp"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-200" />
                    <span>Send on WhatsApp</span>
                  </button>

                  {/* Email */}
                  <button
                    type="button"
                    onClick={handleSendEmail}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                    title="Send official procurement email with structured quotation body"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-200" />
                    <span>Send via Email</span>
                  </button>

                  {/* PDF Download / Print */}
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 border border-slate-700 cursor-pointer shadow-sm transition"
                    title="Print or Save as PDF"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-300" />
                    <span>Print / PDF</span>
                  </button>

                  {/* Image Export (PNG) */}
                  <button
                    type="button"
                    onClick={handleDownloadImage}
                    disabled={isExportingImage}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    title="Export crisp high-resolution image to send on WhatsApp or Telegram"
                  >
                    <Image className="w-3.5 h-3.5 text-indigo-200" />
                    <span>{isExportingImage ? 'Rendering...' : 'Save Image (PNG)'}</span>
                  </button>

                  {/* Copy Text */}
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Copy text summary to clipboard"
                  >
                    {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
                    <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
                  </button>
                </div>
              </div>

              {/* INTERACTIVE CUSTOMIZATION & LOGO CONTROL TOOLBAR */}
              <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingDoc(!isEditingDoc)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 transition-all cursor-pointer ${
                      isEditingDoc
                        ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'
                        : 'bg-blue-50 hover:bg-blue-100 text-[#0F3460] border border-blue-200'
                    }`}
                  >
                    {isEditingDoc ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>✓ Done Editing (Clean View)</span>
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                        <span>✏️ Edit Header, Details &amp; Letterhead</span>
                      </>
                    )}
                  </button>

                  {/* Upload Logo Trigger Button */}
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                    title="Upload official company logo image"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{letterhead.logo_url ? 'Change Logo' : 'Upload Logo'}</span>
                  </button>

                  {letterhead.logo_url && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="px-2.5 py-2 rounded-xl border border-red-200 hover:bg-red-50 text-red-600 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                      title="Reset to default NY monogram badge"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Reset Logo</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {saveStatusMsg && (
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 animate-in fade-in">
                      <Check className="w-3.5 h-3.5" />
                      {saveStatusMsg}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveLetterheadDefaults}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-blue-950 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                    title="Save current company header, address, GSTIN and destination as company defaults for all future POs"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Save as Default</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetToFactoryDefaults}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    title="Reset to factory original defaults"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* EDIT MODE CALLOUT NOTICE */}
              {isEditingDoc && (
                <div className="print:hidden p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs flex items-center justify-between gap-3 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-amber-700 shrink-0" />
                    <p>
                      <strong>Live Header &amp; Info Edit Mode:</strong> You can edit company name, address, GSTIN, CIN, vendor info, dates, and destination directly on the document card below. Click <strong>"Save as Default"</strong> when finished.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingDoc(false)}
                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Close Edit Mode
                  </button>
                </div>
              )}

              {/* OFFICIAL PURCHASE ORDER DOCUMENT PREVIEW (PRINTABLE CANVAS - MATCHES UPLOADED EXAMPLE) */}
              <div
                id="printable-po-document"
                className="main-container bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4 text-slate-800 print:border-none print:shadow-none print:p-0 print:space-y-3.5 print:m-0"
              >
                {/* 1. TOP SOLID NAVY LETTERHEAD BANNER (MATCHES UPLOADED EXAMPLE) */}
                <div className="bg-[#0F3460] text-white p-5 rounded-xl flex items-center justify-between gap-4 -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-4 print:-mx-0 print:-mt-0 print:rounded-none">
                  <div className="flex items-center gap-4">
                    {/* Logo Container */}
                    <div
                      onClick={() => logoInputRef.current?.click()}
                      title="Click to Upload / Change Logo"
                      className="w-14 h-14 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer shadow-xs relative group"
                    >
                      {letterhead.logo_url ? (
                        <img
                          src={letterhead.logo_url}
                          alt="Company Logo"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <svg viewBox="0 0 100 100" className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
                          <ellipse cx="50" cy="50" rx="46" ry="36" fill="#388E3C" stroke="#81C784" strokeWidth="2.5" />
                          <path d="M 68 28 C 72 22 80 24 81 29 C 81 34 74 36 68 33 Z" fill="#A5D6A7" />
                          <text
                            x="49"
                            y="57"
                            fill="#FFFFFF"
                            fontFamily="'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
                            fontWeight="900"
                            fontSize="22"
                            letterSpacing="-0.5"
                            textAnchor="middle"
                          >
                            nygra
                          </text>
                        </svg>
                      )}
                      <div className="print:hidden absolute inset-0 bg-slate-900/60 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[9px] font-bold">
                        <Camera className="w-3.5 h-3.5 mb-0.5" />
                        <span>Logo</span>
                      </div>
                    </div>

                    {/* Company Legal Title & Plant Metadata */}
                    <div className="space-y-0.5">
                      {isEditingDoc ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={letterhead.company_name}
                            onChange={(e) => setLetterhead({ ...letterhead, company_name: e.target.value })}
                            className="w-full text-base font-black text-slate-900 bg-white rounded px-2 py-0.5"
                          />
                          <input
                            type="text"
                            value={letterhead.tagline}
                            onChange={(e) => setLetterhead({ ...letterhead, tagline: e.target.value })}
                            className="w-full text-xs font-semibold text-slate-800 bg-white rounded px-2 py-0.5"
                          />
                          <input
                            type="text"
                            value={`${letterhead.address} | GSTIN: ${letterhead.gstin} | CIN: ${letterhead.cin}`}
                            onChange={(e) => {
                              const parts = e.target.value.split('|').map((s) => s.trim());
                              const nextAddress = parts[0] || letterhead.address;
                              const gstPart = parts.find((p) => p.toUpperCase().startsWith('GSTIN:'));
                              const cinPart = parts.find((p) => p.toUpperCase().startsWith('CIN:'));
                              setLetterhead({
                                ...letterhead,
                                address: nextAddress,
                                gstin: gstPart ? gstPart.replace(/^GSTIN:\s*/i, '').trim() : letterhead.gstin,
                                cin: cinPart ? cinPart.replace(/^CIN:\s*/i, '').trim() : letterhead.cin
                              });
                            }}
                            className="w-full text-[11px] text-slate-800 bg-white rounded px-2 py-0.5"
                          />
                        </div>
                      ) : (
                        <>
                          <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide uppercase leading-tight">
                            {letterhead.company_name}
                          </h1>
                          <p className="text-xs font-bold text-blue-200 uppercase tracking-wider">
                            {letterhead.tagline}
                          </p>
                          <p className="text-[11px] text-blue-200/90 font-medium">
                            {letterhead.address} | GSTIN: {letterhead.gstin} | CIN: {letterhead.cin}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. SUB-STRIP: PO NUMBER & STATUS (MATCHES UPLOADED EXAMPLE) */}
                <div className="bg-[#F1F5F9] px-6 py-2.5 rounded-lg flex items-center justify-between border border-slate-200/80">
                  <h2 className="text-sm font-black text-[#0F3460] uppercase tracking-wide">
                    {letterhead.doc_badge.toUpperCase()}: {form.po_no}
                  </h2>
                  <span className="text-xs font-black text-emerald-600 uppercase tracking-wider">
                    STATUS: AUTHORISED &amp; ISSUED
                  </span>
                </div>

                {/* 3. 2-COLUMN VENDOR VS DELIVERY CARDS (MATCHES UPLOADED EXAMPLE) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* Left: Supplier */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      SUPPLIER / VENDOR DETAILS:
                    </span>
                    {isEditingDoc ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={form.vendor}
                          onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                          className="w-full text-sm font-black text-slate-900 border border-blue-300 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={form.contact_person}
                          onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                          placeholder="Contact Person"
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={form.vendor_phone}
                          onChange={(e) => setForm({ ...form, vendor_phone: e.target.value })}
                          placeholder="Phone"
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="email"
                          value={form.vendor_email}
                          onChange={(e) => setForm({ ...form, vendor_email: e.target.value })}
                          placeholder="Email"
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={form.vendor_gstin}
                          onChange={(e) => setForm({ ...form, vendor_gstin: e.target.value })}
                          placeholder="GSTIN"
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                      </div>
                    ) : (
                      <>
                        <h3 className="text-base font-black text-slate-900">{form.vendor}</h3>
                        <p className="text-slate-600">
                          Attn: {form.contact_person || 'Sales Desk'} | Phone: {form.vendor_phone}
                        </p>
                        <p className="text-slate-600">
                          Email: {form.vendor_email}
                        </p>
                        <p className="text-slate-600 font-mono">
                          GSTIN: {form.vendor_gstin || '27AAACM1234F1Z5'} | {form.vendor_city}
                        </p>
                      </>
                    )}
                  </div>

                  {/* Right: Delivery Destination & Invoicing */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      DELIVERY DESTINATION &amp; INVOICING:
                    </span>
                    {isEditingDoc ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={letterhead.destination_title}
                          onChange={(e) => setLetterhead({ ...letterhead, destination_title: e.target.value })}
                          className="w-full text-sm font-black text-slate-900 border border-blue-300 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={form.delivery_location}
                          onChange={(e) => setForm({ ...form, delivery_location: e.target.value })}
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={form.payment_terms}
                          onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={letterhead.receiving_gates}
                          onChange={(e) => setLetterhead({ ...letterhead, receiving_gates: e.target.value })}
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                        <input
                          type="text"
                          value={letterhead.dispatch_mode}
                          onChange={(e) => setLetterhead({ ...letterhead, dispatch_mode: e.target.value })}
                          className="w-full text-xs border border-blue-200 rounded px-2 py-0.5"
                        />
                      </div>
                    ) : (
                      <>
                        <h3 className="text-base font-black text-slate-900">{letterhead.destination_title}</h3>
                        <p className="text-slate-600">{form.delivery_location}</p>
                        <p className="text-slate-600">
                          Payment Terms: {form.payment_terms}
                        </p>
                        <p className="text-slate-600">
                          Receiving: {letterhead.receiving_gates}
                        </p>
                        <p className="text-slate-600">
                          Dispatch Mode: {letterhead.dispatch_mode}
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* 4. TABLE (MATCHES UPLOADED EXAMPLE) */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0F3460] text-white text-[11px] font-bold uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3 w-10 text-center">#</th>
                        <th className="py-2.5 px-4">Material Description &amp; Grade</th>
                        <th className="py-2.5 px-3">HSN Code</th>
                        <th className="py-2.5 px-4 text-center">Quantity</th>
                        <th className="py-2.5 px-4 text-center">Rate (₹/KG)</th>
                        <th className="py-2.5 px-4 text-right">Taxable Amt (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      <tr>
                        <td className="py-3 px-3 text-center font-bold text-slate-800">1</td>
                        <td className="py-3 px-4">
                          <p className="font-extrabold text-slate-900 text-xs">{form.material}</p>
                          <p className="text-slate-500 text-[11px]">
                            Grade: {form.grade} | Pack: {form.pack_spec}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700">{form.hsn_code}</td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-900">
                          {Number(form.qty).toLocaleString('en-IN')} KG
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-slate-900">
                          ₹{form.rate}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                          ₹{Math.round(financialTotals.taxable).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 5. FINANCIAL TOTALS (RIGHT ALIGNED, MATCHES UPLOADED EXAMPLE) */}
                <div className="flex justify-end pt-1">
                  <div className="w-full sm:w-80 space-y-1.5 text-xs border border-slate-200 rounded-xl p-3.5 bg-slate-50/70">
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable Total:</span>
                      <span className="font-mono font-bold text-slate-900">
                        ₹{Math.round(financialTotals.taxable).toLocaleString('en-IN')}
                      </span>
                    </div>

                    {financialTotals.isInterstate ? (
                      <div className="flex justify-between text-slate-600">
                        <span>IGST ({financialTotals.gstRate}%):</span>
                        <span className="font-mono font-bold text-slate-900">
                          ₹{financialTotals.totalGst.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST ({financialTotals.halfGstRate}%):</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{financialTotals.cgst.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST ({financialTotals.halfGstRate}%):</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{financialTotals.sgst.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </>
                    )}

                    <div className="border-t border-slate-300 pt-2 flex justify-between font-black text-slate-900 text-sm">
                      <span>GRAND TOTAL (₹):</span>
                      <span className="text-[#0F3460] font-mono font-black text-base">
                        ₹{financialTotals.grandTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 6. QUALITY SPECIFICATIONS (MATCHES UPLOADED EXAMPLE) */}
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                  <h4 className="font-bold uppercase tracking-wider text-[11px] text-amber-900">
                    MANDATORY CHEMICAL QUALITY &amp; UNLOADING SPECIFICATIONS:
                  </h4>
                  <ul className="space-y-0.5 text-amber-900 text-[11px] leading-relaxed">
                    <li>• 100% Mandatory Certificate of Analysis (COA) and Manufacturer Batch Test Report required upon arrival.</li>
                    <li>• Delivery window: {letterhead.receiving_gates}. {form.special_notes || 'Mandatory Certificate of Analysis (COA) to accompany lorry delivery. Unload only during factory receiving.'}</li>
                    <li>• Subject to independent laboratory assay testing before GRN Storekeeper unloading.</li>
                  </ul>
                </div>

                {/* 7. SIGNATURE & STAMP FOOTER (MATCHES UPLOADED EXAMPLE) */}
                <div className="pt-3 flex flex-wrap items-end justify-between gap-6 text-xs">
                  <div className="space-y-1">
                    <p className="font-extrabold text-slate-900 text-sm">
                      Authorized Officer: {form.authorized_by}
                    </p>
                    <p className="text-slate-600 font-medium">
                      {form.authorized_role} | {letterhead.company_name}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      System Generated Document • Legally Binding under NYGRA Procurement Bylaws
                    </p>
                  </div>

                  <div className="p-3 rounded-lg border-2 border-[#0F3460] text-center w-64 space-y-0.5 bg-white">
                    <p className="font-black text-[#0F3460] text-xs uppercase tracking-wider">
                      PROCUREMENT SEAL
                    </p>
                    <p className="text-[10px] text-[#0F3460] font-bold">
                      VERIFIED &amp; AUDITED
                    </p>
                    <p className="text-[10px] text-[#0F3460]">
                      HEAD OF SUPPLY CHAIN
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SmartChemicalPurchaseOrderModal;
