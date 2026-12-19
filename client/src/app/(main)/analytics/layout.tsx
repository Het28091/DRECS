import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Response analytics' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
