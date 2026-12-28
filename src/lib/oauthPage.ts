// lib/oauthPage.ts — the small HTML page /api/google/callback answers with.
// Everything shown on it comes from the URL or from Google, so every value is escaped and the
// page runs no script at all (Content-Security-Policy), even if something slips through.

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Google's documented OAuth error codes → a plain sentence. Anything else gets a fixed message. */
const OAUTH_ERRORS: Record<string, string> = {
  access_denied: 'Permission wasn’t given on the Google screen. Click Connect again and choose Allow.',
  admin_policy_enforced: 'Your Google Workspace administrator doesn’t allow this app. Ask them to allow it, then click Connect again.',
  consent_required: 'Google needs you to approve access. Click Connect again and choose Allow.',
  interaction_required: 'Google needs you to finish signing in. Click Connect again.',
  login_required: 'Please sign in to Google, then click Connect again.',
  invalid_request: 'Google rejected the sign-in request. Click Connect again.',
  unauthorized_client: 'This app isn’t authorised for Google sign-in — check the Google client settings.',
  server_error: 'Google had a problem. Please try again in a moment.',
  temporarily_unavailable: 'Google is busy right now. Please try again in a moment.',
};

export function oauthErrorText(code: string | null | undefined): string {
  if (!code) return 'No authorization code received.';
  return OAUTH_ERRORS[code] || 'Google didn’t complete the sign-in. Click Connect again.';
}

export const CALLBACK_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The page's HTML — title and body are plain text (escaped here). */
export function callbackHtml(title: string, body: string): string {
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>
     <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:80px auto;text-align:center">
       <h2>${esc(title)}</h2><p style="color:#64748b">${esc(body)}</p>
       <p><a href="/settings#google" style="color:#4f46e5">Back to Settings → Google accounts</a></p>
     </div>`;
}
