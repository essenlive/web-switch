import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Nunito } from 'next/font/google'
import { Header } from "@/components/header";
import { Toaster } from "@/components/ui/toaster"
import { Suspense } from 'react'
import Script from 'next/script'
import { MotionProvider } from "@/components/motion-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { THEME_IDS } from "@/lib/themes"
import { Pwa } from "@/components/pwa"
import { GestureGuard } from "@/components/gestureGuard"


const nunito = Nunito({
  subsets: ['latin'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: "switch",
  description: "Switch lines mini game",
  appleWebApp: { capable: true, title: "switch", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#101828" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {  

  return (
    <html lang="en" className={nunito.className} suppressHydrationWarning>

      {process.env.NODE_ENV !== "development" && process.env.NEXT_PUBLIC_ANALYTICS_SERVER_URL && 
      <Script 
          defer
          src={`${process.env.NEXT_PUBLIC_ANALYTICS_SERVER_URL}/script.js` }
          data-website-id={process.env.NEXT_PUBLIC_ANALYTICS_ID}
          strategy="afterInteractive" 
        />
    }

      <body>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            themes={THEME_IDS}
            disableTransitionOnChange
          >
            <main  className={`overscroll-none antialiased  text-foreground relative flex flex-col p-4 space-y-2 justify-start min-h-dvh max-w-xl mx-auto`}>

            <MotionProvider>
            <Header />
            <Suspense>
              { children }

            </Suspense>
            </MotionProvider>

            </main>
          <Toaster />
          <Pwa />
          <GestureGuard />
        </ThemeProvider>
      </body>
    </html>
  );
}
