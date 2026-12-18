// =============================================================================
// NYGRA ERP — Hardened Client-Side Export Utilities
// Fixes:
//  1. CWE-1236 CSV / Excel Formula Injection neutralization (including leading whitespace)
//  2. RFC 4180 compliant quoting (handles commas, double-quotes, CR, LF)
//  3. Eliminates data:text/csv + encodeURI truncation on '#' and >2MB payloads
//  4. Chunked Blob assembly for large datasets + deferred URL.revokeObjectURL
//  5. Worksheet name sanitization + deduplication (prevents SheetJS crashes)
//  6. PII redaction helpers for Government IDs, bank numbers, and phone numbers
// =============================================================================

const FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;
const CSV_NEEDS_QUOTE_RE = /[",\r\n]/;
const UNSAFE_SHEET_CHARS_RE = /[\\/?*[\]:]/g;
const UNSAFE_FILENAME_CHARS_RE = /[^a-zA-Z0-9._-]+/g;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) on string values while
 * preserving genuine finite numeric values (including legitimate negative balances).
 */
export function sanitizeSpreadsheetCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  const s = String(val);
  if (FORMULA_TRIGGER_RE.test(s)) {
    return `'${s}`;
  }
  return s;
}

/**
 * Escapes a single cell for RFC 4180 CSV output with CWE-1236 formula protection.
 */
export function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '0';
  }
  const safe = String(sanitizeSpreadsheetCell(val));
  if (CSV_NEEDS_QUOTE_RE.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Sanitizes an export filename against path traversal and OS-illegal characters.
 */
export function sanitizeExportFilename(rawName, fallback = 'nygra_export.csv') {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/[/\\]+/g, '_')
    .replace(UNSAFE_FILENAME_CHARS_RE, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 140);
  return cleaned || fallback;
}

/**
 * Produces a guaranteed-valid, unique Excel worksheet name (<=31 chars, no \/?*[]:).
 */
export function sanitizeWorksheetName(rawName, usedNames = new Set(), fallbackPrefix = 'Sheet') {
  const base =
    String(rawName || '')
      .replace(UNSAFE_SHEET_CHARS_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 31) || fallbackPrefix;
  let candidate = base;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    candidate = `${base.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Masks sensitive identifiers (Aadhaar, PAN, Passport, Bank Account) keeping only the
 * trailing N characters visible so bulk CSV exports never expose raw PII.
 */
export function maskSensitiveIdentifier(rawValue, visibleTail = 4) {
  const s = String(rawValue ?? '').trim();
  if (!s || s === '-' || s === '—' || s.toUpperCase() === 'N/A') return '';
  const compact = s.replace(/\s+/g, '');
  if (compact.length <= visibleTail) return '****';
  return `${'*'.repeat(Math.min(10, Math.max(4, compact.length - visibleTail)))}${compact.slice(-visibleTail)}`;
}

/**
 * Safely triggers a browser file download from a Blob with deferred URL revocation
 * so Firefox, Safari, and busy browsers never abort downloads mid-flight.
 */
export function triggerSafeBlobDownload(blob, filename) {
  const safeName = sanitizeExportFilename(filename, 'export.dat');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    setTimeout(() => {
      try {
        if (a.parentNode) a.parentNode.removeChild(a);
      } catch {
        // ignore cleanup errors
      }
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore cleanup errors
      }
    }, 3000);
  }
}

/**
 * Builds a UTF-8 BOM CSV using chunked Blob parts (avoiding single giant string
 * allocations and eliminating data: URI truncation bugs on '#' or >2MB files).
 *
 * Accepts either:
 *   downloadCsvChunked(filename, headersArray, dataRowsArray)
 * OR (convenience form when rows already include header as row 0):
 *   downloadCsvChunked(filename, allRowsIncludingHeader)
 */
export function downloadCsvChunked(filename, headersOrAllRows, maybeRows = null, { chunkSize = 2000 } = {}) {
  const safeName = sanitizeExportFilename(filename, 'nygra_export.csv');
  const allRows = Array.isArray(maybeRows)
    ? [headersOrAllRows, ...maybeRows]
    : Array.isArray(headersOrAllRows)
      ? headersOrAllRows
      : [];

  const parts = ['\uFEFF'];
  const step = Math.max(200, Math.min(10000, Number(chunkSize) || 2000));
  for (let i = 0; i < allRows.length; i += step) {
    const end = Math.min(allRows.length, i + step);
    const lines = new Array(end - i);
    for (let j = i; j < end; j += 1) {
      const row = Array.isArray(allRows[j]) ? allRows[j] : [];
      lines[j - i] = row.map(escapeCsvCell).join(',');
    }
    parts.push(lines.join('\r\n'));
    if (end < allRows.length) parts.push('\r\n');
  }

  const blob = new Blob(parts, { type: 'text/csv;charset=utf-8;' });
  triggerSafeBlobDownload(blob, safeName);
  return { rowCount: Math.max(0, allRows.length - 1), byteLength: blob.size, filename: safeName };
}

/**
 * Validates that an image URL embedded into printable PDF HTML uses an explicit safe
 * protocol (https:, http:, relative '/', or raster data:image/*;base64) — never javascript: or SVG.
 */
export function isSafeExportImageUrl(url) {
  const s = String(url ?? '').trim();
  if (!s) return false;
  if (/^(javascript|vbscript|data:text\/html|data:image\/svg\+xml)/i.test(s)) return false;
  if (s.startsWith('data:')) {
    return /^data:image\/(png|jpeg|jpg|webp|gif|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=\s]+$/i.test(s);
  }
  if (s.startsWith('/')) return !s.startsWith('//');
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
