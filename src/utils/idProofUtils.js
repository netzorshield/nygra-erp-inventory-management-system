// Canonical Government ID Card definitions, input formatters, and validators
// Shared between Add New User, Edit User, Member Directory, and Express API

export const GOVERNMENT_ID_TYPES = [
  {
    key: 'Aadhaar Card',
    label: 'Aadhaar Card',
    numberLabel: 'Aadhaar Card Number',
    placeholder: '1234 5678 9012',
    hint: '12-digit UIDAI Aadhaar number (auto-spaced as XXXX XXXX XXXX)',
    maxLength: 14,
    inputMode: 'numeric'
  },
  {
    key: 'Passport',
    label: 'Passport',
    numberLabel: 'Passport Number',
    placeholder: 'e.g. A1234567',
    hint: '6 to 15 alphanumeric characters (e.g. Indian Passport: 1 letter + 7 digits)',
    maxLength: 15,
    inputMode: 'text'
  },
  {
    key: 'PAN Card',
    label: 'PAN Card',
    numberLabel: 'PAN Card Number',
    placeholder: 'e.g. ABCDE1234F',
    hint: '10-character PAN format (5 letters, 4 digits, 1 letter)',
    maxLength: 10,
    inputMode: 'text'
  },
  {
    key: 'Driving License',
    label: 'Driving License',
    numberLabel: 'Driving License Number',
    placeholder: 'e.g. KL11 20180012345',
    hint: 'State RTO code + license number (8 to 20 alphanumeric characters)',
    maxLength: 22,
    inputMode: 'text'
  },
  {
    key: 'Voter ID (EPIC)',
    label: 'Voter ID (EPIC)',
    numberLabel: 'Voter ID (EPIC) Number',
    placeholder: 'e.g. KLX1234567',
    hint: '8 to 12 alphanumeric EPIC characters',
    maxLength: 12,
    inputMode: 'text'
  },
  {
    key: 'Other Government ID',
    label: 'Other ID Card',
    numberLabel: 'ID Card Number',
    placeholder: 'Enter official ID card number',
    hint: 'Enter the card name (e.g. Ration Card, ESIC, Employee ID) and 4–30 char ID number',
    maxLength: 32,
    inputMode: 'text'
  }
];

const KNOWN_KEYS = new Set(GOVERNMENT_ID_TYPES.map((t) => t.key));

export function getIdTypeMeta(typeKey) {
  return GOVERNMENT_ID_TYPES.find((t) => t.key === typeKey) || null;
}

export function parseStoredIdType(storedType, fallbackIdNumber = '') {
  const raw = String(storedType || '').trim();
  if (!raw) {
    const numDigits = String(fallbackIdNumber || '').replace(/\s+/g, '');
    if (/^\d{12}$/.test(numDigits)) {
      return { selectedType: 'Aadhaar Card', customLabel: '', displayLabel: 'Aadhaar Card' };
    }
    return { selectedType: '', customLabel: '', displayLabel: '' };
  }
  if (KNOWN_KEYS.has(raw)) {
    return { selectedType: raw, customLabel: '', displayLabel: raw };
  }
  if (raw.toLowerCase().startsWith('other:')) {
    const custom = raw.slice(6).trim();
    return {
      selectedType: 'Other Government ID',
      customLabel: custom,
      displayLabel: custom || 'Other Government ID'
    };
  }
  return {
    selectedType: 'Other Government ID',
    customLabel: raw,
    displayLabel: raw
  };
}

export function serializeStoredIdType(selectedType, customLabel = '') {
  const sel = String(selectedType || '').trim();
  if (!sel) return '';
  if (sel === 'Other Government ID') {
    const custom = String(customLabel || '').trim();
    return custom ? `Other: ${custom}` : 'Other Government ID';
  }
  return sel;
}

export function formatIdNumberInput(selectedType, rawValue) {
  const raw = String(rawValue || '');
  if (selectedType === 'Aadhaar Card') {
    const digits = raw.replace(/\D/g, '').slice(0, 12);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  }
  if (selectedType === 'PAN Card') {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  }
  if (selectedType === 'Passport') {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
  }
  if (selectedType === 'Voter ID (EPIC)') {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  }
  if (selectedType === 'Driving License') {
    return raw.toUpperCase().replace(/[^A-Z0-9\s\-/]/g, '').slice(0, 22);
  }
  return raw.toUpperCase().replace(/[^A-Z0-9\s\-/]/g, '').slice(0, 32);
}

export function formatDisplayIdNumber(storedType, idNumber) {
  const raw = String(idNumber || '').trim();
  if (!raw) return '';
  const { selectedType } = parseStoredIdType(storedType);
  if (selectedType === 'Aadhaar Card' || (!selectedType && /^\d{12}$/.test(raw.replace(/\s+/g, '')))) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 12) {
      return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    }
  }
  return raw;
}

export function validateIdProof(selectedType, rawIdNumber, customLabel = '') {
  const sel = String(selectedType || '').trim();
  const formatted = formatIdNumberInput(sel, rawIdNumber).trim();

  // Optional when neither ID card type nor ID number is provided
  if (!sel && !formatted) {
    return { valid: true, error: '', normalizedNumber: '', resolvedType: '' };
  }

  if (!sel && formatted) {
    return {
      valid: false,
      error: 'Please select an ID card type from the dropdown first.',
      normalizedNumber: formatted,
      resolvedType: ''
    };
  }

  if (sel === 'Other Government ID' && !String(customLabel || '').trim()) {
    return {
      valid: false,
      error: 'Please specify the ID card name (e.g. Ration Card, ESIC Card).',
      normalizedNumber: formatted,
      resolvedType: serializeStoredIdType(sel, customLabel)
    };
  }

  const meta = getIdTypeMeta(sel);
  const resolvedType = serializeStoredIdType(sel, customLabel);
  const displayName = sel === 'Other Government ID' ? String(customLabel || '').trim() || 'ID Card' : (meta?.label || sel);

  if (!formatted) {
    return {
      valid: false,
      error: `Please enter the ${displayName} number.`,
      normalizedNumber: '',
      resolvedType
    };
  }

  if (sel === 'Aadhaar Card') {
    const digits = formatted.replace(/\D/g, '');
    if (digits.length !== 12) {
      return {
        valid: false,
        error: 'Aadhaar number must be exactly 12 digits (e.g. 1234 5678 9012).',
        normalizedNumber: formatted,
        resolvedType
      };
    }
    return { valid: true, error: '', normalizedNumber: digits.replace(/(\d{4})(?=\d)/g, '$1 '), resolvedType };
  }

  if (sel === 'Passport') {
    if (!/^[A-Z0-9]{6,15}$/.test(formatted)) {
      return {
        valid: false,
        error: 'Passport number must be 6 to 15 alphanumeric characters (e.g. A1234567).',
        normalizedNumber: formatted,
        resolvedType
      };
    }
    return { valid: true, error: '', normalizedNumber: formatted, resolvedType };
  }

  if (sel === 'PAN Card') {
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(formatted)) {
      return {
        valid: false,
        error: 'PAN Card must follow the 10-character format ABCDE1234F.',
        normalizedNumber: formatted,
        resolvedType
      };
    }
    return { valid: true, error: '', normalizedNumber: formatted, resolvedType };
  }

  if (sel === 'Driving License') {
    const compact = formatted.replace(/[\s\-/]/g, '');
    if (!/^[A-Z0-9]{8,20}$/.test(compact)) {
      return {
        valid: false,
        error: 'Driving License number must contain 8 to 20 alphanumeric characters.',
        normalizedNumber: formatted,
        resolvedType
      };
    }
    return { valid: true, error: '', normalizedNumber: formatted, resolvedType };
  }

  if (sel === 'Voter ID (EPIC)') {
    if (!/^[A-Z0-9]{8,12}$/.test(formatted)) {
      return {
        valid: false,
        error: 'Voter ID (EPIC) must be 8 to 12 alphanumeric characters (e.g. KLX1234567).',
        normalizedNumber: formatted,
        resolvedType
      };
    }
    return { valid: true, error: '', normalizedNumber: formatted, resolvedType };
  }

  const compact = formatted.replace(/[\s\-/]/g, '');
  if (compact.length < 4 || compact.length > 30) {
    return {
      valid: false,
      error: `${displayName} number must be between 4 and 30 characters.`,
      normalizedNumber: formatted,
      resolvedType
    };
  }

  return { valid: true, error: '', normalizedNumber: formatted, resolvedType };
}
