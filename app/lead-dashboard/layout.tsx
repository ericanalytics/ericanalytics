import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Lead Manager | Eric Analytics',
  robots: { index: false, follow: false },
};

export default function LeadDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
