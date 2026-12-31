export const INDIAN_PHONE_ERROR =
  'Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.';

export const STRONG_PASSWORD_ERROR =
  'Password must be at least 8 characters and include at least 1 letter, 1 number, and 1 special character (!@#$%^&*...).';

export function normalizePhone10(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '').slice(-10);
}

export function validateIndianPhone(
  phone: unknown,
  required = true
): { valid: boolean; digits: string; error: string | null } {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) {
    return required
      ? { valid: false, digits: '', error: INDIAN_PHONE_ERROR }
      : { valid: true, digits: '', error: null };
  }
  if (
    digits.length !== 10 ||
    !/^[6-9]\d{9}$/.test(digits) ||
    /0123$/.test(digits) ||
    /^(\d)\1{9}$/.test(digits)
  ) {
    return { valid: false, digits, error: INDIAN_PHONE_ERROR };
  }
  return { valid: true, digits, error: null };
}

export function validateStrongPassword(
  password: unknown,
  required = true
): { valid: boolean; error: string | null } {
  const pwd = String(password ?? '');
  if (!pwd) {
    return required
      ? { valid: false, error: STRONG_PASSWORD_ERROR }
      : { valid: true, error: null };
  }
  if (
    pwd.length < 8 ||
    !/[A-Za-z]/.test(pwd) ||
    !/\d/.test(pwd) ||
    !/[!@#$%^&*()_+\-=[\]{}|;:'",.<>?/`~\\]/.test(pwd)
  ) {
    return { valid: false, error: STRONG_PASSWORD_ERROR };
  }
  return { valid: true, error: null };
}

export function formatAadhaarSpaced(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function normalizeAadhaarDigits(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '').slice(0, 12);
}
