export const BCRYPT_COST = 12;
export const MIN_PASSWORD_LENGTH = 12;

/** @param {unknown} value */
export function normalizeUsername(value) {
  if (typeof value !== "string") return null;
  const username = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,63}$/.test(username) ? username : null;
}

/** @param {unknown} value */
export function getPasswordError(value) {
  if (typeof value !== "string" || Array.from(value).length < MIN_PASSWORD_LENGTH) {
    return "Password must contain at least 12 characters.";
  }

  if (new TextEncoder().encode(value).length > 72) {
    return "Password must be at most 72 UTF-8 bytes.";
  }

  return null;
}
