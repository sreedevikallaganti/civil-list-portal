// src/app/layout.tsx
import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/Toaster';
import ShareMeetingHost from '@/components/meetings/ShareMeetingHost';
import { AuthProvider } from '@/contexts/AuthContext';
import AppShell from '@/components/AppShell';
import GlobalTooltips from '@/components/GlobalTooltips';
import PwaSetup from '@/components/PwaSetup';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
/* serif display face for page titles and big numbers (theme: Royal Blue & Gold) */
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', axes: ['opsz'] });

export const metadata: Metadata = {
  title: 'Brihaspathi Meetings - Meeting Management',
  description: 'Professional meeting management system for civil servants',
  applicationName: 'Brihaspathi Meetings',
  // installed on an iPhone / iPad home screen (Share → Add to Home Screen)
  appleWebApp: { capable: true, title: 'Brihaspathi Meetings', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false }, // phone numbers are shown as text, links are added on purpose
};

/* phone app look: status-bar colour, and room for the iPhone notch / home bar */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1E3A8A',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="font-sans">
        {/* installable app: service worker (offline page) + "Install app" support */}
        <PwaSetup />
        <AuthProvider>
          {/* AppShell renders /login standalone and your original sidebar
              layout for authenticated routes, with central auth redirects. */}
          <AppShell>{children}</AppShell>
          <Toaster />
          {/* "Meeting ready — share it" (Meet / Zoom link, copy, WhatsApp) after a meeting is saved */}
          <ShareMeetingHost />
          {/* styled tooltips for every title / data-tooltip / icon-only button in the app */}
          <GlobalTooltips />
        </AuthProvider>
      </body>
    </html>
  );
}