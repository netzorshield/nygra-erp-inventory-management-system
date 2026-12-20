// =============================================================================
// NYGRA ERP — User account rules shared by the Create User form, the Edit User form and the
// server (POST/PUT /api/users). One list of fields and one set of checks, so creating and
// editing a user can never drift apart.
// =============================================================================

// Every field the Create User form collects. The Edit User form exposes the same list, and
// PUT /api/users/:id saves every one of them.
export const USER_PROFILE_FIELDS = [
  'full_name',
  'email',
  'phone',
  'country_code',
  'place',
  'language',
  'dob',
  'marital_status',
  'spouse_name',
  'children_count',
  'address',
  'secular_edu',
  'other_edu',
  'profile_photo',
  'id_type',
  'id_number',
  'id_document_url',
  'bank_account_name',
  'bank_account_no',
  'bank_ifsc',
  'bank_name'
];

// Fields that shape what an account may do or where it sits in the organisation. Only a Super
// Admin may change them, and never on another Super Admin's account.
export const USER_PRIVILEGED_FIELDS = [
  'role_title',
  'role_category',
  'unit_id',
  'unit_name',
  'reports_to_role',
  'independence_badge',
  'is_special_coordinator',
  'special_program',
  'employee_id',
  'threshold_scope',
  'can_edit_thresholds'
];

export const USER_EDITABLE_FIELDS = [...USER_PROFILE_FIELDS, ...USER_PRIVILEGED_FIELDS, 'username'];

export const ACCOUNT_STATUSES = ['active', 'inactive', 'suspended'];
export const ACCOUNT_STATUS_LABELS = { active: 'Active', inactive: 'Inactive', suspended: 'Suspended' };

/** 'active' | 'inactive' | 'suspended' for a stored user row (older rows only have is_active). */
export function accountStatusOf(user) {
  const s = String(user?.account_status || '').toLowerCase();
  if (ACCOUNT_STATUSES.includes(s)) {
    // is_active is what sign-in reads; trust it if the two ever disagree
    if (s === 'active' && Number(user?.is_active) === 0) return 'inactive';
    if (s !== 'active' && Number(user?.is_active) !== 0 && user?.is_active !== undefined) return 'active';
    return s;
  }
  return Number(user?.is_active) === 0 ? 'inactive' : 'active';
}

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

const EMAIL_PATTERN = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i;

/** '' when the email is empty or valid, otherwise the error to show. */
export function emailProblem(value) {
  const email = normalizeEmail(value);
  if (!email) return '';
  if (email.length > 160 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address (for example name@company.com).';
  return '';
}

export function normalizeEmployeeId(value) {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

/** '' when the employee ID is empty or valid, otherwise the error to show. */
export function employeeIdProblem(value) {
  const empId = normalizeEmployeeId(value);
  if (!empId) return '';
  if (empId.length > 40 || !/^[A-Z0-9][A-Z0-9/_.-]*$/.test(empId)) {
    return 'Employee ID may use letters, digits and - / _ . only (up to 40 characters).';
  }
  return '';
}

/**
 * Checks shared by the create and edit forms and by the server. `mode` is 'create' or 'edit'.
 * In edit mode a field left out of `form` is not checked (it is not being changed).
 * Returns '' or the first error.
 */
export function userFormProblem(form, { mode = 'create' } = {}) {
  const f = form || {};
  const has = (k) => mode === 'create' || f[k] !== undefined;
  if (has('full_name') && !String(f.full_name ?? '').trim()) return 'Full Name is required.';
  if (has('phone') && !String(f.phone ?? '').trim()) return 'Phone Number is required.';
  if (has('email')) {
    const p = emailProblem(f.email);
    if (p) return p;
  }
  if (has('employee_id')) {
    const p = employeeIdProblem(f.employee_id);
    if (p) return p;
  }
  if (f.children_count !== undefined && f.children_count !== '' && f.children_count !== null) {
    const n = Number(f.children_count);
    if (!Number.isInteger(n) || n < 0 || n > 30) return 'Number of children must be a whole number from 0 to 30.';
  }
  if (f.dob) {
    const d = String(f.dob);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return 'Date of birth must be a valid date.';
    if (Date.parse(d) > Date.now()) return 'Date of birth cannot be in the future.';
  }
  if (has('role_title') && f.role_title !== undefined && !String(f.role_title ?? '').trim()) return 'Role / Title is required.';
  if (has('role_category') && f.role_category !== undefined && !String(f.role_category ?? '').trim()) return 'Role Category is required.';
  return '';
}
