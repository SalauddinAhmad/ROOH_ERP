/**
 * Headers every page and API answer carries. HTTPS-only (HSTS) belongs to Caddy, which owns the certificate.
 * A full Content-Security-Policy needs the inline start-up scripts of TanStack Start to be allowed first.
 */
const SECURITY_HEADERS = {
  // Another website may not show the ERP inside a hidden frame and catch clicks.
  "content-security-policy": "frame-ancestors 'self'",
  "x-frame-options": "SAMEORIGIN",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS))
    if (!headers.has(name)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
