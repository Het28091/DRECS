import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Shelter supplies' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
