const INDIAN_PHONE_ERROR =
  'Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.';

const STRONG_PASSWORD_ERROR =
  'Password must be at least 8 characters and include at least 1 letter, 1 number, and 1 special character (!@#$%^&*...).';

function validateIndianPhone(phone, required = true) {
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

function validateStrongPassword(password, required = true) {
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

function normalizeAadhaarDigits(raw) {
  return String(raw ?? '').replace(/\D/g, '').slice(0, 12);
}

module.exports = {
  INDIAN_PHONE_ERROR,
  STRONG_PASSWORD_ERROR,
  validateIndianPhone,
  validateStrongPassword,
  normalizeAadhaarDigits
};
