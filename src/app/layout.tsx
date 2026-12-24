import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PropertyComparisonProvider } from "@/context/PropertyComparisonContext";
import { SavedPropertiesProvider } from "@/context/SavedPropertiesContext";
import { ClientLayoutWidgets } from "@/components/public/ClientLayoutWidgets";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://anvreeality.com';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ffffff',
};

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "Real Estate | TrueDeal",
    template: "%s | TrueDeal"
  },
  description: "Anv Reealty - Pune's premier luxury real estate advisory and verified buyer-seller marketplace for residential apartments, penthouses, and commercial spaces.",
  alternates: {
    canonical: '/',
  },
  icons: {
    icon: "/Logoo.png",
    shortcut: "/Logoo.png",
    apple: "/Logoo.png",
  },
  openGraph: {
    title: "Real Estate | TrueDeal",
    description: "Pune's premier luxury real estate advisory and verified buyer-seller marketplace.",
    url: baseUrl,
    siteName: "ANV REEALTY",
    images: [
      {
        url: "/Logoo.png",
        width: 416,
        height: 132,
        alt: "TrueDeal Real Estate",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Real Estate | TrueDeal",
    description: "Pune's premier luxury real estate advisory and verified buyer-seller marketplace.",
    images: ["/Logoo.png"],
  },
  robots: {
    index: true,
    follow: true,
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
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} min-h-full antialiased w-full`}
    >
      <head>
        <meta name="business-profile-verification" content="aQBSflTMxTG_fdJI-2nj3rnr0zV1zG7FA5M_TT3gIsk" />
        {/* Google Tag Manager */}
        <script
          id="google-tag-manager"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
              new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
              j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
              'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
              })(window,document,'script','dataLayer','GTM-KPGR7QT3');
            `,
          }}
        />
        {/* End Google Tag Manager */}
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://www.googletagmanager.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
      </head>
      <body className="min-h-full flex flex-col w-full max-w-full" suppressHydrationWarning>
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-KPGR7QT3"
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* End Google Tag Manager (noscript) */}
        <SavedPropertiesProvider>
          <PropertyComparisonProvider>
            {children}
            <ClientLayoutWidgets />
          </PropertyComparisonProvider>
        </SavedPropertiesProvider>
      </body>
    </html>
  );
}
