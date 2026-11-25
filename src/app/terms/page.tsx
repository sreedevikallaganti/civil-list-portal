// src/app/terms/page.tsx — the public Terms of Service (open without signing in: Google's OAuth review links to it).
// Company / contact / jurisdiction details: src/lib/legal.ts.
import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { Contact, Ul, type LegalSection } from '@/components/legal/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = {
  title: `Terms of Service · ${LEGAL.appName}`,
  description: `The terms for using ${LEGAL.appDescription}.`,
};

const P = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="font-medium text-violet-700 hover:underline">{children}</Link>
);

const sections: LegalSection[] = [
  {
    id: 'acceptance', title: 'Agreement to these terms',
    body: <>
      <p>These Terms of Service (&ldquo;Terms&rdquo;) are an agreement between you and <strong>{LEGAL.company}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;) for the use of {LEGAL.appDescription} (&ldquo;the application&rdquo;).</p>
      <p>By signing in or using the application, you agree to these Terms and to our <P href="/privacy">Privacy Policy</P>. If you do not agree, do not use the application.</p>
    </>,
  },
  {
    id: 'who-may-use', title: 'Who may use the application',
    body: <>
      <p>The application is a private tool for {LEGAL.company} and the organisations it serves. Only people given an account by an administrator may use it. You must be at least 18 years old and use it for official work.</p>
      <p>Access is given with a role — <strong>Admin</strong>, <strong>Editor</strong> or <strong>Viewer</strong> — and to one organisation. You may only use the features and data your role and organisation allow.</p>
    </>,
  },
  {
    id: 'accounts', title: 'Your account and its security',
    body: <Ul>
      <li>Keep your password secret and do not share your account. You are responsible for what is done with it.</li>
      <li>Use a strong password, and sign out on shared computers.</li>
      <li>Tell an administrator at once if you think someone else has used your account.</li>
      <li>Administrators may change roles, reset passwords, or disable accounts, for example when someone leaves.</li>
    </Ul>,
  },
  {
    id: 'acceptable-use', title: 'Acceptable use',
    body: <>
      <p>You agree not to:</p>
      <Ul>
        <li>use the application, or the information in it, for anything other than official meeting and contact management;</li>
        <li>copy, export, sell or share directory or meeting data outside the organisation without authorisation;</li>
        <li>enter information that is false, unlawful, or that you have no right to use — including sensitive personal data such as health, financial, caste or religious details;</li>
        <li>try to get into accounts, data or organisations you are not given access to, or get around roles and permissions;</li>
        <li>upload files with viruses or harmful code, or overload, probe or disrupt the application;</li>
        <li>send unwanted or misleading invitations or emails through the application.</li>
      </Ul>
    </>,
  },
  {
    id: 'your-data', title: 'Data you enter or import',
    body: <>
      <p>You are responsible for the information you add — meetings, minutes, photos, and directory records including files imported into Associates. Make sure it is accurate and that the organisation is allowed to hold it.</p>
      <p>The organisation keeps ownership of its data. We hold and process it only to provide the application, as described in the <P href="/privacy">Privacy Policy</P>. Imports go through a check and approval step before anything is added, but the person who approves them remains responsible for their content.</p>
    </>,
  },
  {
    id: 'connected-services', title: 'Google and other connected services',
    body: <>
      <p>The application can connect to Google Calendar and Google Meet, email (Gmail), Zoom, and AI assistant providers. When you connect an account or use these features:</p>
      <Ul>
        <li>you allow the application to act on that account only for the features described in the Privacy Policy, such as creating calendar events and sending invitations;</li>
        <li>those services&rsquo; own terms also apply, including the <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-violet-700 hover:underline">Google Terms of Service</a>;</li>
        <li>you can disconnect a Google account at any time under <strong>Settings → Google accounts</strong>.</li>
      </Ul>
      <p>We are not responsible for outages or changes in services run by others.</p>
    </>,
  },
  {
    id: 'ai-assistant', title: 'The AI assistant',
    body: <>
      <p>The optional <strong>Ask AI</strong> assistant answers questions using the application&rsquo;s data and an AI model. Its answers can be incomplete or wrong. Check important facts — names, dates, batches, postings — before relying on them, and review any meeting it drafts before saving it. The assistant only suggests; nothing is scheduled or sent until you confirm it.</p>
    </>,
  },
  {
    id: 'availability', title: 'Availability and changes to the application',
    body: <>
      <p>We work to keep the application available and the data backed up, but we do not promise it will always be available, error-free or uninterrupted. We may carry out maintenance, add or change features, or stop features, and we will try to give notice of significant changes.</p>
    </>,
  },
  {
    id: 'ownership', title: 'Ownership of the application',
    body: <>
      <p>The application — its software, design, name and logo — belongs to {LEGAL.company} or its licensors. These Terms give you a limited, personal, non-transferable right to use it for official work while your account is active. You may not copy, modify, resell or reverse-engineer it.</p>
      <p>Directory data drawn from published civil lists remains subject to the terms of its original sources.</p>
    </>,
  },
  {
    id: 'confidentiality', title: 'Confidentiality',
    body: <>
      <p>Meetings, minutes and contact details in the application are confidential to the organisation. Do not share them with anyone not authorised to see them, during or after your use of the application.</p>
    </>,
  },
  {
    id: 'suspension', title: 'Suspension and ending access',
    body: <>
      <p>We or your administrator may suspend or end your access at any time if you break these Terms, if your role ends, or to protect the application or its data. When access ends, your right to use the application stops; the organisation&rsquo;s data stays with the organisation as set out in the Privacy Policy.</p>
    </>,
  },
  {
    id: 'liability', title: 'Disclaimers and limitation of liability',
    body: <>
      <p>The application is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the extent the law allows, we make no warranties, express or implied, including about fitness for a particular purpose or the accuracy of data entered by users or drawn from outside sources.</p>
      <p>To the extent the law allows, {LEGAL.company} is not liable for indirect or consequential losses — such as missed meetings, lost data or lost opportunities — arising from use of the application or of connected services. Nothing in these Terms limits liability that cannot be limited by law.</p>
    </>,
  },
  {
    id: 'law', title: 'Governing law and disputes',
    body: <>
      <p>These Terms are governed by the laws of India. Any dispute will first be raised with the contact below so we can try to resolve it; if it is not resolved, the courts at {LEGAL.jurisdiction} will have exclusive jurisdiction.</p>
    </>,
  },
  {
    id: 'changes-contact', title: 'Changes to these terms and contact',
    body: <>
      <p>We may update these Terms. We will change the effective date above and tell users in the application before significant changes take effect. Continuing to use the application after that means you accept the updated Terms.</p>
      <p>Questions about these Terms:</p>
      <Contact />
    </>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      kind="terms"
      title="Terms of Service"
      intro={<p>Please read these Terms carefully. They explain who may use {LEGAL.appDescription}, how it may be used, and the responsibilities of everyone who uses it. How we handle personal information is explained in the <P href="/privacy">Privacy Policy</P>.</p>}
      sections={sections}
    />
  );
}
