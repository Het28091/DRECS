import Link from 'next/link';
import EmergencyDirectory from '@/components/EmergencyDirectory';

export const metadata = { title: 'Emergency contacts' };

export default function EmergencyContacts() {
  return <main className="mx-auto max-w-6xl px-4 py-6">
    <Link className="mb-5 inline-block font-semibold text-orange-800" href="/login">← DRECS · Sign in</Link>
    <EmergencyDirectory publicView />
  </main>;
}
