import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './globals.css'

export const metadata: Metadata = {
  title: 'PsicoBook',
  description: 'Agenda e financeiro do consultório',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'PsicoBook', statusBarStyle: 'default' },
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  manifest: '/manifest.webmanifest',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#F5F3EE' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  )
}
