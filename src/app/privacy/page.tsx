// src/app/privacy/page.tsx — the public Privacy Policy (open without signing in: Google's OAuth review links to it).
// Company / contact details: src/lib/legal.ts. Keep this page in step with the "Privacy Policy" document.
import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { Contact, Table, Ul, type LegalSection } from '@/components/legal/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = {
  title: `Privacy Policy · ${LEGAL.appName}`,
  description: `How ${LEGAL.appDescription} collects, uses and protects personal information.`,
};

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-violet-700 hover:underline">{children}</a>
);

const sections: LegalSection[] = [
  {
    id: 'who-we-are', title: 'Who we are and what this policy covers',
    body: <>
      <p>{LEGAL.appName} is a private meeting-management application operated by <strong>{LEGAL.company}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;). It is used only by staff we authorise, to plan meetings with government officers, employees and associates, and to keep the records those meetings need.</p>
      <p>This policy explains what personal information the application holds, why, who it is shared with, and the choices people have. It applies to the application, its web address, and the Google, email and other services it connects to. It does not cover other websites that the application links to.</p>
      <p>We process personal data in line with India&rsquo;s Digital Personal Data Protection Act, 2023, and the Google API Services User Data Policy for data we receive from Google.</p>
    </>,
  },
  {
    id: 'information-we-collect', title: 'Information we collect',
    body: <>
      <p>The application holds the information below. Most of it is entered by authorised users or imported from official lists; we do not collect data from the public.</p>
      <Table head={['Category', 'What it includes', 'Where it comes from']} rows={[
        ['User accounts', 'Name, email, role (Admin, Editor, Viewer), organisation, password (stored only as a secure hash), profile settings', 'Created by an administrator or the user'],
        ['Meetings', 'Agenda, date, time, place, participants, notes and minutes, follow-ups, status history, video-call links', 'Entered by users'],
        ['Meeting photos and files', 'Photos and documents attached to meetings', 'Uploaded by users'],
        ['Officers directory', 'Name, service (IAS, IPS, IFS, IRS), batch year, cadre, designation, department, officer ID, official phone and email, date of birth, status', 'Published civil lists and user entries'],
        ['Employees', 'Name, designation, department, work contact details', "The organisation's HRMS and user entries"],
        ['Associates', 'Name, cadre, batch year, designation, department and any other fields an administrator adds (for example phone)', 'Excel or CSV files imported by users, and user entries'],
        ['Imported files', 'The original Excel or CSV file, its rows and the import history', 'Uploaded by users'],
        ['Key persons', 'Which officers and employees are starred as important', 'Chosen by users'],
        ['Activity log', 'Sign-ins and changes made in the application, with time and user', 'Recorded automatically'],
        ['Technical data', 'Session token in the browser, server logs (IP address, time, errors)', 'Recorded automatically'],
      ]} />
      <p>We do not knowingly collect sensitive data such as health, financial, caste or religious information. Please do not enter it in notes, minutes or imported files.</p>
    </>,
  },
  {
    id: 'how-we-use', title: 'How we use the information',
    body: <>
      <p>We use personal information only to run the application for our organisation:</p>
      <Ul>
        <li><strong>Scheduling meetings</strong> — creating meetings, checking for clashes, adding participants and video-call links.</li>
        <li><strong>Sending invitations and reminders</strong> — calendar invites, confirmation and reminder emails to participants.</li>
        <li><strong>Keeping meeting records</strong> — notes, minutes, follow-ups, photos and each participant&rsquo;s meeting history.</li>
        <li><strong>Maintaining directories</strong> — officers, employees and associates, including imports from Excel, duplicate checks and merging records.</li>
        <li><strong>Occasions</strong> — birthday, work-anniversary and retirement reminders shown to authorised users.</li>
        <li><strong>Reports and the assistant</strong> — summaries, yearly recaps, and answers from the optional AI assistant.</li>
        <li><strong>Security and support</strong> — signing users in, enforcing roles and organisation boundaries, keeping an activity log, and fixing errors.</li>
      </Ul>
      <p>We do not use personal information for advertising, profiling or selling, and we do not make automated decisions that have legal effects on anyone.</p>
    </>,
  },
  {
    id: 'google-user-data', title: 'Google user data',
    body: <>
      <p>Authorised staff can connect their Google account so the application can manage meetings in their Google Calendar. We request only these permissions:</p>
      <Table head={['Permission (scope)', 'What the application does with it']} rows={[
        [<code key="s" className="text-xs">calendar, calendar.events</code>, "Creates, updates and cancels the calendar events for meetings scheduled in the application, adds Google Meet links and invitees, and reads guests' responses (accepted, declined) and busy times to avoid double-booking"],
      ]} />
      <Ul>
        <li><strong>Sign-in happens on Google&rsquo;s own page.</strong> The application never sees or stores Google passwords.</li>
        <li><strong>What we store:</strong> only an access key (a refresh token) for each connected account, kept on our server and never shown in the browser. Calendar event IDs and links are stored with the meetings they belong to.</li>
        <li><strong>Limited use:</strong> {LEGAL.appName}&rsquo;s use and transfer of information received from Google APIs adheres to the <A href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</A>, including the Limited Use requirements. We use Google data only to provide the calendar features above. We do not sell it, use it for advertising, or use it to train AI models, and people at our organisation read it only when needed for support, security or the law.</li>
        <li><strong>Disconnecting:</strong> a user can disconnect at any time under <strong>Settings → Google accounts</strong>, or remove {LEGAL.appName}&rsquo;s access at <A href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</A>. We then delete the stored access key; events already created stay in the calendar unless deleted there.</li>
      </Ul>
    </>,
  },
  {
    id: 'services-we-use', title: 'Services we use',
    body: <>
      <p>The application sends only what each service needs to do its job:</p>
      <Table head={['Service', 'Used for', 'What it receives']} rows={[
        ['Google Calendar and Google Meet', 'Calendar events and Meet links', "Meeting title, time, place, description and invitees' names and emails"],
        ['Email (Gmail SMTP)', 'Invitations, confirmations and reminders', "Recipients' names and emails, and the meeting details in the message"],
        ['Zoom (if used)', 'Zoom meeting links', 'Meeting title and time'],
        ['AI assistant providers — Google Gemini, Groq, OpenRouter, Anthropic Claude or a self-hosted model (only those an administrator turns on)', 'Answering questions typed into Ask AI', 'The question, and directory or meeting details the assistant looks up to answer it (for example names, batch, cadre, designation)'],
        ['OpenStreetMap (Nominatim)', 'Placing meeting locations on the map', 'Place or city names only — no personal data'],
        ["The organisation's HRMS", 'The employees list', 'A request for the employee list; nothing is sent back to it'],
        ['Cloudflare or the hosting provider (where used)', 'Secure web address (HTTPS) and protection', 'Normal web traffic, such as IP addresses and pages requested'],
      ]} />
      <p>Each provider handles data under its own privacy policy. We choose providers that do not use our data to train their models where that option exists, and an administrator can switch the AI assistant off entirely.</p>
    </>,
  },
  {
    id: 'sharing', title: 'Who can see the information',
    body: <>
      <p>We never sell or rent personal information.</p>
      <Ul>
        <li><strong>Inside the application,</strong> access depends on role. Admins manage everything, Editors create and change records, and Viewers can only read. Each organisation sees only its own data.</li>
        <li><strong>Meeting participants</strong> receive the invitation and meeting details sent to them.</li>
        <li><strong>Service providers</strong> in Section 5 receive only what their task needs.</li>
        <li><strong>When the law requires it,</strong> we may disclose information to a court, government authority or law-enforcement body, or to protect people&rsquo;s safety or our legal rights.</li>
        <li><strong>If the organisation changes,</strong> for example through a merger, the data may move to the new owner under the same protections, and we will tell users first.</li>
      </Ul>
    </>,
  },
  {
    id: 'storage-security-retention', title: 'Storage, security and how long we keep data',
    body: <>
      <p><strong>Where it is stored.</strong> Data is kept in the application&rsquo;s own database (PocketBase) on a server controlled by our organisation, located in India. Uploaded files and access keys are stored on the same server.</p>
      <p><strong>How it is protected.</strong></p>
      <Ul>
        <li>All connections use HTTPS encryption.</li>
        <li>Passwords are stored only as secure hashes; Google access keys and other secrets stay on the server.</li>
        <li>Every request is checked against the user&rsquo;s role and organisation.</li>
        <li>Changes are recorded in an activity log, and deleted records are first archived so mistakes can be undone.</li>
        <li>The database is backed up regularly, and backups are kept securely.</li>
      </Ul>
      <p>No system is completely secure. If a breach affects personal data, we will inform the people affected and the authorities as the law requires.</p>
      <p><strong>How long we keep it.</strong></p>
      <Table head={['Data', 'Kept for']} rows={[
        ['User accounts', 'While the person needs access, then deleted or disabled'],
        ['Meetings, minutes and photos', 'As long as the organisation needs them as records'],
        ['Directory records (officers, employees, associates)', 'Until removed or replaced by a newer list'],
        ['Imported files', 'Until the import is deleted from the Imports page'],
        ['Archived (deleted) records and activity logs', 'Until an administrator clears them'],
        ['Backups', '14 days, then overwritten'],
      ]} />
    </>,
  },
  {
    id: 'your-rights', title: 'Your rights and choices',
    body: <>
      <p>Anyone whose information is in the application — users, officers, employees, associates and meeting participants — can ask us to:</p>
      <Ul>
        <li><strong>See</strong> the personal information we hold about them.</li>
        <li><strong>Correct</strong> information that is wrong or out of date.</li>
        <li><strong>Delete</strong> information we no longer need, unless we must keep it by law.</li>
        <li><strong>Withdraw consent</strong> where processing relies on it, such as a connected Google account.</li>
        <li><strong>Name someone</strong> to act for them, as the DPDP Act allows.</li>
      </Ul>
      <p>Users can also change their profile and password under <strong>Settings</strong>, and disconnect their Google account there at any time.</p>
      <p>To make a request, write to the contact in Section 10. We will reply within 30 days. If you are not satisfied, you may complain to the Data Protection Board of India.</p>
    </>,
  },
  {
    id: 'cookies', title: 'Cookies and browser storage',
    body: <>
      <p>The application uses no advertising or tracking cookies and no analytics.</p>
      <p>It stores a few things in the user&rsquo;s browser so it works properly: the sign-in session token, small preferences (such as an open folder or a collapsed menu), and files that let it load faster and show an offline page. Signing out removes the session; clearing the browser&rsquo;s site data removes the rest.</p>
    </>,
  },
  {
    id: 'contact', title: 'Children, changes and contact',
    body: <>
      <p><strong>Children.</strong> The application is for authorised staff only and is not meant for anyone under 18. We do not knowingly hold children&rsquo;s data.</p>
      <p><strong>Changes to this policy.</strong> We will update the effective date above when this policy changes, and tell users in the application before any significant change takes effect.</p>
      <p><strong>Contact.</strong> For questions or requests about personal data, contact our Grievance Officer:</p>
      <Contact />
    </>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      kind="privacy"
      title="Privacy Policy"
      intro={<p>This Privacy Policy describes how {LEGAL.company} handles personal information in {LEGAL.appDescription}. Using the application is also governed by our <Link href="/terms" className="font-medium text-violet-700 hover:underline">Terms of Service</Link>.</p>}
      sections={sections}
    />
  );
}
