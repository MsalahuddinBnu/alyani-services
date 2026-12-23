import type { Metadata } from "next";
import type { Viewport } from "next";
import "./globals.css";
import GoogleAuthProvider from "./google-auth-provider";

export const metadata: Metadata = {
  title: "Alyani Services",
  description: "Trusted home services in Pakistan",
  applicationName: "Alyani Services",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Alyani",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#060918",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <GoogleAuthProvider>{children}</GoogleAuthProvider>
      </body>
    </html>
  );
}
