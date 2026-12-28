import { describe, expect, it } from 'vitest';
import { occasionDraft, occasionEmail } from '../emailTemplates';

const sendAs = { signer: { name: 'Tejaswi' }, org: 'Brihaspathi Technologies' };

describe('occasion email — preview & edit', () => {
  it('the draft is the standard subject and message', () => {
    const d = occasionDraft({ kind: 'birthday', recipientName: 'Arjun Sharma', sendAs });
    const std = occasionEmail({ kind: 'birthday', recipientName: 'Arjun Sharma', sendAs });
    expect(d.subject).toBe(std.subject);
    expect(d.message.length).toBeGreaterThan(10);
    for (const line of d.message.split('\n\n')) expect(std.text).toContain(line);
  });

  it('uses the edited subject and paragraphs, keeping the greeting and signature', () => {
    const m = occasionEmail({ kind: 'birthday', recipientName: 'Arjun Sharma', sendAs, subject: 'Happy birthday, Sir', message: 'First line.\n\nSecond <b>line</b>.' });
    expect(m.subject).toBe('Happy birthday, Sir');
    expect(m.text).toContain('Dear Arjun Sharma,');
    expect(m.text).toContain('First line.');
    const std = occasionEmail({ kind: 'birthday', recipientName: 'Arjun Sharma', sendAs });
    expect(m.text.split('\n').slice(-3)).toEqual(std.text.split('\n').slice(-3)); // same signature
    expect(m.html).not.toContain('<b>line</b>'); // escaped, not injected
  });

  it('an empty edit falls back to the standard message', () => {
    const std = occasionEmail({ kind: 'service', recipientName: 'A', years: 25, sendAs });
    const m = occasionEmail({ kind: 'service', recipientName: 'A', years: 25, sendAs, message: '   ', subject: '' });
    expect(m.text).toBe(std.text);
    expect(m.subject).toBe(std.subject);
  });
});
