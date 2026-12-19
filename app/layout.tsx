import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Jev Drive — Autonomous City', description: 'A live urban driving simulation powered exclusively by TypeSafe Jev. Real vehicle dynamics, deterministic traffic, transparent decisions.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
