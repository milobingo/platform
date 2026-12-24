import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vlampie’s Oudejaarsbingo',
  description: 'Speel samen met je gezin de Oudejaarsbingo van Vlampie.',
  icons: { icon: '/assets/brand/logo.webp' },
  referrer: 'same-origin',
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#111a30',
};
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="nl" data-workspace="react-sterrenplein"><body><div id="root">{children}</div><noscript>Schakel JavaScript in om de showstudio en familie-app te gebruiken.</noscript></body></html>;
}
