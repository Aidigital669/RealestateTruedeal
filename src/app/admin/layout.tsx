import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Anv Reealty | Website Admin Panel & CMS',
  description: 'Manage Anv Reealty luxury public website, inventory, and digital editorial content.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-[#fafafb]">{children}</div>;
}
