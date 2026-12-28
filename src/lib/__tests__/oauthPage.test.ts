import { describe, expect, it } from 'vitest';
import { CALLBACK_CSP, callbackHtml, oauthErrorText } from '../oauthPage';

describe('Google callback page', () => {
  it('escapes title and body', () => {
    const html = callbackHtml('<script>alert(1)</script>', `<img src=x onerror="steal()">'`);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=&quot;steal()&quot;&gt;&#39;');
  });

  it('never echoes an unknown error code from the URL', () => {
    const evil = '<img src=x onerror=fetch(1)>';
    expect(oauthErrorText(evil)).not.toContain('img');
    expect(oauthErrorText('access_denied')).toMatch(/Permission wasn’t given/);
    expect(oauthErrorText(null)).toBe('No authorization code received.');
  });

  it('forbids scripts', () => {
    expect(CALLBACK_CSP).toContain("default-src 'none'");
    expect(CALLBACK_CSP).not.toContain('script-src');
  });
});
