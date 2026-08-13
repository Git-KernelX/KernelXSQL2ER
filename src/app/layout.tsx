import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KernelX SQL → ER | Free SQL to ER Diagram Generator',
  description:
    'Free, privacy-first SQL to ER diagram generator. Paste your SQL schema and visualize your database directly in your browser. No account required.',
  keywords: [
    'SQL',
    'ER diagram',
    'entity relationship',
    'database schema',
    'visualizer',
    'PostgreSQL',
    'MySQL',
    'SQLite',
    'KernelX',
  ],
  openGraph: {
    title: 'KernelX SQL → ER',
    description: 'Paste SQL. Visualize your database. Free & private.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full bg-slate-950 text-slate-100">{children}</body>
    </html>
  );
}
