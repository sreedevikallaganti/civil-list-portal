// app/api/google/callback/route.ts — receives the OAuth code and stores the new refresh token
import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { createOAuthClient, getRedirectUri, publicOrigin, saveRefreshToken, verifyState } from '@/lib/googleAuth';
import { getSender } from '@/lib/senders';
import { CALLBACK_CSP, callbackHtml, oauthErrorText } from '@/lib/oauthPage';

export const runtime = 'nodejs';

// title / body are plain text — callbackHtml escapes them, and the CSP blocks any script
const page = (title: string, body: string) =>
  new NextResponse(callbackHtml(title, body), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': CALLBACK_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const error = req.nextUrl.searchParams.get('error');
  if (!error && !code) {
    // opened directly — this address is only meant for Google to come back to after sign-in
    return page('Nothing to do here', 'This page is only used by Google after you sign in. To connect an account, go to Settings → Google accounts and click Connect.');
  }
  // never echo the URL's `error` value — only Google's known codes map to a message
  if (error || !code) return page('Google connection cancelled', oauthErrorText(error));
  const state = verifyState(req.nextUrl.searchParams.get('state'));
  if (!state) {
    return page('Link expired', 'The sign-in link is older than 10 minutes. Start again from Settings → Google accounts → Connect (admins only).');
  }

  try {
    const auth = createOAuthClient(getRedirectUri(publicOrigin(req)));
    const { tokens } = await auth.getToken(code);
    if (!tokens.refresh_token) {
      return page('No refresh token returned',
        'Remove this app at myaccount.google.com/permissions, then click Reconnect again.');
    }
    const sender = getSender(state.senderId);

    // the account that signed in must be the one being connected (its primary calendar id is its email)
    auth.setCredentials(tokens);
    const signedIn = await google.calendar({ version: 'v3', auth }).calendars.get({ calendarId: 'primary' })
      .then((r) => String(r.data.id || '').toLowerCase()).catch(() => '');
    if (sender.email && signedIn && signedIn !== sender.email.toLowerCase() && sender.id !== 'main') {
      return page('Wrong Google account',
        `You signed in as ${signedIn}, but this connects ${sender.email}. Click Connect again and choose ${sender.email}.`);
    }

    saveRefreshToken(tokens.refresh_token, sender.id);
    return page('✅ Google connected', `${signedIn || sender.label} is connected — Calendar, Meet and invites will be sent from it. You can close this tab.`);
  } catch (err: any) {
    console.error('[api/google/callback]', err?.response?.data || err);
    return page('Google connection failed', err?.response?.data?.error_description || err?.message || 'Unknown error');
  }
}
