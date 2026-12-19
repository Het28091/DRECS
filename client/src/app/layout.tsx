import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

// Per-request script nonces require dynamic HTML.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    template: '%s | DRECS',
    default: 'DRECS — Disaster Response & Emergency Coordination System',
  },
  description:
    'Coordinate incident reports, volunteer support, shelters and emergency supplies.',
  icons: {
    icon: [{url:'/favicon.svg?v=3',type:'image/svg+xml'},{url:'/drecs-32.png',sizes:'32x32'}],
    shortcut: '/favicon.svg?v=3',
    apple: '/drecs-180.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
