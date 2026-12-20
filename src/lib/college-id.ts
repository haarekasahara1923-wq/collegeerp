import crypto from "crypto";

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function computeChecksum(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const idx = CROCKFORD_ALPHABET.indexOf(body[i]);
    if (idx === -1) continue;
    sum = (sum * 31 + idx + i) % 32;
  }
  return CROCKFORD_ALPHABET[sum];
}

export function generateCollegeId(prefix = "CLG"): string {
  const bytes = crypto.randomBytes(7);
  let body = "";
  for (let i = 0; i < 7; i++) {
    body += CROCKFORD_ALPHABET[bytes[i] % 32];
  }
  const check = computeChecksum(body);
  return `${prefix}-${body}${check}`;
}

export function isValidCollegeIdFormat(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  const match = /^CLG-([0-9A-HJKMNP-TV-Z]{7})([0-9A-HJKMNP-TV-Z])$/.exec(normalized);
  if (!match) return false;
  const [, body, check] = match;
  return computeChecksum(body) === check;
}

export function normalizeCollegeId(code: string): string {
  return code.trim().toUpperCase();
}
