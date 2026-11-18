import { GoogleTagManager } from "@next/third-parties/google";
import type { Metadata } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { headers } from "next/headers";

import { getGtmId } from "@/lib/analytics/gtm";

import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Una sorpresa para ti",
    template: "%s · Una sorpresa para ti",
  },
  description: "Una experiencia de cumpleaños muy personal.",
  applicationName: "Birthday Experience",
  // The whole experience is private: no crawler should ever index it.
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const gtmId = getGtmId();
  /*
   * The proxy forwards the per-request CSP nonce. GTM needs it on its inline
   * bootstrap script, and passes it on to the scripts it injects. Every page
   * is already rendered per request because of the nonce, so reading the
   * headers here does not change caching.
   */
  const nonce = gtmId ? (await headers()).get("x-nonce") : null;

  return (
    <html lang="es" className={`${cormorant.variable} ${inter.variable}`}>
      {gtmId ? (
        <GoogleTagManager gtmId={gtmId} {...(nonce ? { nonce } : {})} />
      ) : null}
      <body className="min-h-dvh antialiased">
        {/*
          If scripting is unavailable the entrance animations never run, so
          the content is forced into its final, visible state.
        */}
        <noscript>
          <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
