import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  PenTool,
  AlertTriangle,
  Undo2,
  UserCheck
} from 'lucide-react';

/**
 * Official Verification and Confirmation of Production Planner block
 * for Production Planner — Production Voucher & Packing Journal pages.
 *
 * - Planner Fields: Production Planner Name + Inline Digital Signature (Draw Pad / Type Signature).
 * - Confirmation Action: Confirm button verifies planner approval / take-up and automatically
 *   displays the affixed digital signature and authentication seal right on the voucher.
 */
export function OfficialPhysicalVerificationBlock({
  voucherType = 'production', // 'production' | 'packing'
  referenceNo = '',
  batchNo = '',
  finishedProduct = '',
  defaultPlannerName = '',
  checkpointLabel,
  subtitle,
  value = {},
  onChange,
  readOnly = false,
  onNotify
}) {
  const isPacking = voucherType === 'packing';
  const defaultCheckpoint =
    checkpointLabel ||
    (isPacking ? 'Packing Line / FG Staging Gate 1' : 'Production Floor / Compounding Bay 1');
  const resolvedSubtitle =
    subtitle ||
    (isPacking
      ? 'Production Planner confirmation verifying packing journal approval and material allocation.'
      : 'Production Planner confirmation verifying voucher review and production take-up.');

  const verifierName = value.verifier_name || '';
  const verificationDate = value.verification_date || '';
  const digitalSignature = value.digital_signature || '';
  const signatureTimestamp = value.signature_timestamp || '';
  const signatureHash = value.signature_hash || '';
  const isConfirmed = Boolean(value.is_verified);

  // Inline Production Planner signature state
  const [inlineSignMode, setInlineSignMode] = useState('draw'); // 'draw' | 'type'
  const [inlineTypedText, setInlineTypedText] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [isInlineDrawing, setIsInlineDrawing] = useState(false);
  const [hasInlineStroke, setHasInlineStroke] = useState(false);
  const [isEditingConfirmed, setIsEditingConfirmed] = useState(false);
  const inlineCanvasRef = useRef(null);

  const [isDarkTheme, setIsDarkTheme] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const root = document.documentElement;
    const sync = () => setIsDarkTheme(root.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Reset inline editing mode if parent resets form (e.g., after posting a voucher)
  useEffect(() => {
    if (!isConfirmed && !digitalSignature) {
      setIsEditingConfirmed(false);
      setInlineError('');
      setInlineTypedText('');
      const c = inlineCanvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, c.width, c.height);
      }
      setHasInlineStroke(false);
    }
  }, [isConfirmed, digitalSignature]);

  const updateFields = (patch) => {
    if (readOnly || !onChange) return;
    onChange({
      ...value,
      verification_checkpoint: value.verification_checkpoint || defaultCheckpoint,
      ...patch
    });
  };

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

  // Recolor live canvas strokes if user switches Light/Dark theme mid-signing
  useEffect(() => {
    const canvas = inlineCanvasRef.current;
    if (!canvas || !hasInlineStroke) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = isDarkTheme ? '#FFFFFF' : '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }, [isDarkTheme, hasInlineStroke]);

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

  const renderCalligraphicSignatureToCanvas = (canvas, text, inkColor, accentColor) => {
    if (!canvas) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cleaned = String(text || '').trim();
    if (!cleaned) return false;
    const fontSize = canvas.height <= 120 ? 28 : 34;
    ctx.font = `italic ${fontSize}px "Brush Script MT", "Caveat", "Dancing Script", cursive, sans-serif`;
    ctx.fillStyle = inkColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleaned, canvas.width / 2, canvas.height / 2 - 6);
    const halfLine = Math.min(125, Math.max(70, cleaned.length * 6.5));
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2 - halfLine, canvas.height / 2 + 16);
    ctx.bezierCurveTo(
      canvas.width / 2 - halfLine * 0.35,
      canvas.height / 2 + 8,
      canvas.width / 2 + halfLine * 0.35,
      canvas.height / 2 + 24,
      canvas.width / 2 + halfLine + 8,
      canvas.height / 2 + 13
    );
    ctx.lineWidth = 2;
    ctx.strokeStyle = accentColor;
    ctx.stroke();
    return true;
  };

  const generateAutoCalligraphicPng = (nameText) => {
    if (typeof document === 'undefined') return '';
    const offscreen = document.createElement('canvas');
    offscreen.width = 460;
    offscreen.height = 140;
    const ok = renderCalligraphicSignatureToCanvas(offscreen, nameText, '#0F172A', '#0F3460');
    return ok ? offscreen.toDataURL('image/png') : '';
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

  const clearInlineCanvas = () => {
    const canvas = inlineCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInlineStroke(false);
  };

  const startInlineDrawing = (e) => {
    if (e.touches) e.preventDefault();
    const canvas = inlineCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasPoint(e, canvas);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getSignatureInkColor();
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setIsInlineDrawing(true);
    setHasInlineStroke(true);
    if (inlineError) setInlineError('');
  };

  const drawInline = (e) => {
    if (!isInlineDrawing) return;
    if (e.touches) e.preventDefault();
    const canvas = inlineCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasPoint(e, canvas);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getSignatureInkColor();
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasInlineStroke(true);
  };

  const stopInlineDrawing = () => setIsInlineDrawing(false);

  const applyInlineTypedToCanvas = (text) => {
    const canvas = inlineCanvasRef.current;
    if (!canvas) return;
    const drew = renderCalligraphicSignatureToCanvas(
      canvas,
      text,
      getSignatureInkColor(),
      getSignatureAccentColor()
    );
    setHasInlineStroke(drew);
    if (drew && inlineError) setInlineError('');
  };

  const handleConfirmPlanner = () => {
    const cleanName = String(verifierName || '').trim();
    if (!cleanName) {
      setInlineError("Please enter the Production Planner's Name before confirming.");
      return;
    }

    let sigDataUrl = '';
    if (hasInlineStroke && inlineCanvasRef.current) {
      sigDataUrl = exportNormalizedSignaturePng(inlineCanvasRef.current);
    } else if (digitalSignature && !isEditingConfirmed) {
      sigDataUrl = digitalSignature;
    } else {
      sigDataUrl = generateAutoCalligraphicPng(inlineTypedText.trim() || cleanName);
    }

    const now = new Date();
    const nowStr = now.toISOString().slice(0, 16).replace('T', ' ');
    const timeStr =
      now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ', ' +
      now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const prefix = isPacking ? 'PJ-PLANNER' : 'PV-PLANNER';
    const hash = `${prefix}-${now.getTime().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    updateFields({
      verifier_name: cleanName,
      verifier_role: 'Production Planner',
      verification_date: nowStr,
      digital_signature: sigDataUrl,
      signature_timestamp: timeStr,
      signature_hash: hash,
      is_verified: true
    });

    setInlineError('');
    setIsEditingConfirmed(false);
    if (onNotify) {
      onNotify(
        isPacking
          ? `🔐 Packing Journal approved & confirmed by ${cleanName} — digital signature affixed!`
          : `🔐 Production Voucher confirmed & taken up by ${cleanName} — digital signature affixed!`
      );
    }
  };

  const showInputPad = !readOnly && (!isConfirmed || isEditingConfirmed);
  const confirmedBadgeLabel = isPacking
    ? 'Confirmed & Packing Approved'
    : 'Confirmed & Production Taken Up';
  const confirmedSealLabel = isPacking
    ? 'PACKING APPROVED & CONFIRMED'
    : 'PRODUCTION TAKEN UP & CONFIRMED';

  return (
    <div className="mt-5 rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 p-4 md:p-5 shadow-xs">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-indigo-100">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
              Official Verification and Confirmation of Production Planner
              {isConfirmed ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {confirmedBadgeLabel}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600" /> Planner Confirmation Pending
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500">{resolvedSubtitle}</p>
          </div>
        </div>

        {!readOnly && (
          <div className="print:hidden flex flex-wrap items-center gap-2 shrink-0">
            {isConfirmed && !isEditingConfirmed ? (
              <button
                type="button"
                onClick={() => {
                  setIsEditingConfirmed(true);
                  setInlineSignMode('draw');
                  setHasInlineStroke(false);
                  setTimeout(() => clearInlineCanvas(), 40);
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" /> Re-Sign / Edit Confirmation
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConfirmPlanner}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm</span>
              </button>
            )}
          </div>
        )}
      </div>

      {inlineError && (
        <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{inlineError}</span>
        </div>
      )}

      {/* Production Planner Input Fields (Name + Digital Signature) */}
      {showInputPad && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-3.5 text-xs">
          {/* Field 1: Production Planner Name */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>1. Production Planner Name *</span>
                </label>
                {defaultPlannerName && verifierName !== defaultPlannerName && (
                  <button
                    type="button"
                    onClick={() => {
                      updateFields({ verifier_name: defaultPlannerName });
                      if (inlineError) setInlineError('');
                      if (inlineSignMode === 'type') {
                        setInlineTypedText(defaultPlannerName);
                        applyInlineTypedToCanvas(defaultPlannerName);
                      }
                    }}
                    className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                  >
                    Use {defaultPlannerName}
                  </button>
                )}
              </div>
              <input
                type="text"
                autoComplete="off"
                value={verifierName}
                onChange={(e) => {
                  const nextName = e.target.value;
                  updateFields({ verifier_name: nextName });
                  if (inlineError) setInlineError('');
                  if (inlineSignMode === 'type') {
                    setInlineTypedText(nextName);
                    applyInlineTypedToCanvas(nextName);
                  }
                }}
                placeholder="Enter Production Planner full name..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-extrabold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-indigo-50/60 border border-indigo-100 text-[11px] text-slate-600 leading-snug">
              {isPacking ? (
                <>
                  By clicking <strong className="text-emerald-700">Confirm</strong>, the Production Planner approves packing material allocation for batch{' '}
                  <strong className="font-mono text-slate-800">{batchNo || referenceNo || 'ACTIVE BATCH'}</strong>
                  {finishedProduct ? ` (${finishedProduct})` : ''} prior to issue into Issued Packing.
                </>
              ) : (
                <>
                  By clicking <strong className="text-emerald-700">Confirm</strong>, the Production Planner certifies that batch{' '}
                  <strong className="font-mono text-slate-800">{batchNo || referenceNo || 'ACTIVE BATCH'}</strong>
                  {finishedProduct ? ` (${finishedProduct})` : ''} has been verified and taken up for production.
                </>
              )}
            </div>
          </div>

          {/* Field 2: Production Planner Digital Signature */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                <PenTool className="w-3.5 h-3.5 text-indigo-600" />
                <span>2. Production Planner Digital Signature</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setInlineSignMode('draw');
                    setTimeout(() => clearInlineCanvas(), 30);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                    inlineSignMode === 'draw'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Draw Pad
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInlineSignMode('type');
                    const seed = inlineTypedText || verifierName;
                    setInlineTypedText(seed);
                    setTimeout(() => applyInlineTypedToCanvas(seed), 30);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                    inlineSignMode === 'type'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Type Signature
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInlineTypedText('');
                    clearInlineCanvas();
                  }}
                  className="px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" /> Clear
                </button>
              </div>
            </div>

            {inlineSignMode === 'type' && (
              <input
                type="text"
                autoComplete="off"
                value={inlineTypedText}
                onChange={(e) => {
                  const txt = e.target.value;
                  setInlineTypedText(txt);
                  if (!verifierName.trim()) updateFields({ verifier_name: txt });
                  applyInlineTypedToCanvas(txt);
                }}
                placeholder="Type signature text (or auto-uses Planner Name on Confirm)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:bg-white focus:border-indigo-600 focus:outline-none"
              />
            )}

            <div className="relative border-2 border-dashed border-indigo-200 rounded-xl bg-slate-50 overflow-hidden cursor-crosshair">
              <canvas
                ref={inlineCanvasRef}
                width={460}
                height={110}
                onMouseDown={inlineSignMode === 'draw' ? startInlineDrawing : undefined}
                onMouseMove={inlineSignMode === 'draw' ? drawInline : undefined}
                onMouseUp={inlineSignMode === 'draw' ? stopInlineDrawing : undefined}
                onMouseLeave={inlineSignMode === 'draw' ? stopInlineDrawing : undefined}
                onTouchStart={inlineSignMode === 'draw' ? startInlineDrawing : undefined}
                onTouchMove={inlineSignMode === 'draw' ? drawInline : undefined}
                onTouchEnd={inlineSignMode === 'draw' ? stopInlineDrawing : undefined}
                className="w-full h-24 block touch-none"
              />
              {!hasInlineStroke && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-medium text-slate-400 select-none text-center px-3">
                  {inlineSignMode === 'draw'
                    ? 'Draw digital signature here (or click Confirm to auto-sign with Planner Name)'
                    : 'Calligraphic digital signature preview'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmed Digital Signature Display on Voucher (Automatically Displayed Once Confirmed, or in Print Slip) */}
      {(isConfirmed || readOnly) && (
        <div className="mt-3 p-3.5 rounded-xl bg-white border border-indigo-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-40 h-16 border-2 border-dashed border-indigo-200 rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {digitalSignature ? (
                <img
                  src={digitalSignature}
                  alt="Production Planner Digital Signature"
                  className="max-h-14 max-w-full object-contain signature-ink-img"
                />
              ) : (
                <span className="text-[10px] font-bold text-slate-400 text-center px-1">
                  No Signature Affixed
                </span>
              )}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Production Planner Sign-Off
              </div>
              <div className="text-xs font-black text-slate-900 flex flex-wrap items-center gap-1.5 mt-0.5">
                {verifierName ? (
                  <>
                    <span>{verifierName}</span>
                    <span className="text-[10px] font-bold text-indigo-700">(Production Planner)</span>
                  </>
                ) : (
                  <span className="text-slate-400 font-semibold italic">No Production Planner name entered</span>
                )}
              </div>
              {signatureTimestamp || verificationDate ? (
                <div className="text-[10px] text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Confirmed &amp; Digitally Signed: {signatureTimestamp || verificationDate}</span>
                </div>
              ) : (
                <div className="text-[10px] text-amber-600 font-semibold mt-0.5">
                  Awaiting Production Planner confirmation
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
                <span>{confirmedSealLabel}</span>
              </div>
            ) : (
              <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>PENDING CONFIRMATION</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default OfficialPhysicalVerificationBlock;
