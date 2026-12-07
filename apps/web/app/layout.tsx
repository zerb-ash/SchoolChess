import type { Metadata } from 'next';
import '@fontsource/anton';
import '@fontsource-variable/archivo';
import '@fontsource/dm-serif-display/400-italic.css';
import './globals.css';
import { PageArt, BackToTop } from '../components/ui/Decor';
import { Navbar } from '../components/layout/Navbar';
import { ActiveGameDock } from '../components/board/ActiveGameDock';

export const metadata: Metadata = {
  title: 'XChess',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'XChess', statusBarStyle: 'black-translucent' },
  description: 'Pure, authentic online chess platform with multi-system ratings and fair-play integrity.',
};

export const viewport = { themeColor: '#0b0a0a', viewportFit: 'cover' as const };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var u=JSON.parse(localStorage.getItem('schoolchess_authenticated_user_v1'));if(u&&u.username){var h=document.documentElement;h.setAttribute('data-auth','in');if(u.username.toLowerCase()==='admin'){h.setAttribute('data-admin','')}var s='';try{s=String((u.ratings&&u.ratings.fide)||200)}catch(e){}h.style.setProperty('--me-rating',JSON.stringify(s));h.style.setProperty('--me-name',JSON.stringify(u.username));var a=u.avatarUrl;if(a&&a.indexOf('https://')===0){h.style.setProperty('--me-avatar','url('+JSON.stringify(a)+')')}else{h.style.setProperty('--me-initial',JSON.stringify(u.username.charAt(0).toUpperCase()))}}}catch(e){}try{if(localStorage.getItem('xchess_side')==='1'){document.documentElement.setAttribute('data-side','closed')}}catch(e){}(function(){try{var p=JSON.parse(localStorage.getItem('xchess_redesign_paint2'));var r=document.documentElement;for(var k in p.vars)r.style.setProperty(k,p.vars[k]);for(var a in p.attrs)r.setAttribute(a,p.attrs[a]);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-wood-950 text-parchment-100 flex flex-col antialiased selection:bg-brass-500 selection:text-wood-950">
        <Navbar />
        <main className="flex-1 flex flex-col min-w-0 lg:pl-[var(--side,14rem)] transition-[padding] duration-300 ease-in-out pb-20 lg:pb-0 relative"><PageArt />{children}</main>
        <ActiveGameDock />
        <BackToTop />
      </body>
    </html>
  );
}

