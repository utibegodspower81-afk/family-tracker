/**
 * Client-side SHA-256 hashing helper using the standard Web Crypto API.
 * Used on Starter Tier to avoid persisting plaintext invite codes or FCM tokens.
 * Note: For brute-force resistance with a server-side pepper + rate limiting,
 * upgrade to Blaze and move invite hashing into Cloud Functions (see backend-reference/).
 */
export async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
