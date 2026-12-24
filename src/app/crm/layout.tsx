import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'TrueDeal Realty CRM',
  description: 'Internal CRM dashboard for TrueDeal Realty.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
