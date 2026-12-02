import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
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
const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-VXHM9WXKHR';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ffffff',
};

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "Anv Reealty | Luxury Real Estate & Verified Properties in Pune",
    template: "%s | ANV REEALTY"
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
    title: "Anv Reealty | Luxury Real Estate & Verified Properties in Pune",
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
    title: "Anv Reealty | Luxury Real Estate & Verified Properties in Pune",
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
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        <link rel="preconnect" href="https://www.googletagmanager.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
      </head>
      <body className="min-h-full flex flex-col w-full max-w-full" suppressHydrationWarning>
        {/* Google tag (gtag.js) - loaded with lazyOnload to prioritize page render speed */}
        <Script
          strategy="lazyOnload"
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        />
        <Script
          id="google-tag-gtag"
          strategy="lazyOnload"
        >
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());

            gtag('config', '${GA_MEASUREMENT_ID}', {
              page_path: window.location.pathname,
            });
          `}
        </Script>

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
