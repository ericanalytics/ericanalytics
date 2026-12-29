import type { Metadata } from 'next';
import './globals.css';
import { getSiteSettings } from '../lib/siteSettings';
import { renderSnippet } from '../lib/renderSnippet';
import UtmCapture from '../components/feature/UtmCapture';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();

  return {
    metadataBase: new URL('https://ericanalytics.net'),
    alternates: {
      canonical: '/',
    },
    title: s.meta_title,
    description: s.meta_description,
    robots: { index: true, follow: true },
    icons: {
      icon: '/images/eric-analytics/favicon.ico',
    },
    openGraph: {
      title: s.og_title || s.meta_title,
      description: s.og_description || s.meta_description,
      type: 'website',
      url: 'https://ericanalytics.net/',
      images: [s.og_image],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getSiteSettings();
  const gtmId = settings.gtm_id.trim();

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/remixicon/4.5.0/remixicon.min.css"
        />

        {/* Google Tag Manager (managed from the admin panel) */}
        {gtmId && (
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtmId}');`,
            }}
          />
        )}
        {/* Custom head code (from the admin panel) */}
        {renderSnippet(settings.head_code, 'head', 'head')}
      </head>
      <body className="min-h-screen bg-[#080808] text-white"
      suppressHydrationWarning
      >
        {/* Google Tag Manager (noscript) */}
        {gtmId && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            />
          </noscript>
        )}
        {/* Custom code: start of body */}
        {renderSnippet(settings.body_start_code, 'bs', 'body')}

        <UtmCapture />

        {children}

        {/* Custom code: end of body */}
        {renderSnippet(settings.body_end_code, 'be', 'body')}
      </body>
    </html>
  );
}