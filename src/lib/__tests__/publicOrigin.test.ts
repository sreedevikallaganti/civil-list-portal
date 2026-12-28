import { afterEach, describe, expect, it } from 'vitest';
import { getRedirectUri, publicOrigin } from '../googleAuth';

const req = (origin: string, headers: Record<string, string> = {}) => ({ headers: new Headers(headers), nextUrl: { origin } });

describe('publicOrigin', () => {
  const saved = { APP_URL: process.env.APP_URL, NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL };
  afterEach(() => { process.env.APP_URL = saved.APP_URL; process.env.NEXT_PUBLIC_APP_URL = saved.NEXT_PUBLIC_APP_URL; });

  it('prefers APP_URL', () => {
    process.env.APP_URL = 'https://meetings.brihaspathi.in/';
    expect(publicOrigin(req('http://localhost:3000'))).toBe('https://meetings.brihaspathi.in');
  });
  it('uses the proxy headers when APP_URL is empty', () => {
    process.env.APP_URL = ''; process.env.NEXT_PUBLIC_APP_URL = '';
    expect(publicOrigin(req('http://localhost:3000', { 'x-forwarded-host': 'meetings.brihaspathi.in', 'x-forwarded-proto': 'https' }))).toBe('https://meetings.brihaspathi.in');
    expect(publicOrigin(req('http://localhost:3000', { 'x-forwarded-host': 'meetings.brihaspathi.in' }))).toBe('https://meetings.brihaspathi.in');
  });
  it('falls back to the request', () => {
    process.env.APP_URL = ''; process.env.NEXT_PUBLIC_APP_URL = '';
    expect(publicOrigin(req('http://localhost:3000'))).toBe('http://localhost:3000');
    expect(publicOrigin(req('http://localhost:3000', { 'x-forwarded-host': 'evil.com/path' }))).toBe('http://localhost:3000');
  });
  it('builds the callback from it', () => {
    expect(getRedirectUri('https://meetings.brihaspathi.in')).toMatch(/^(https:\/\/meetings\.brihaspathi\.in\/api\/google\/callback|.+)$/);
  });
});
