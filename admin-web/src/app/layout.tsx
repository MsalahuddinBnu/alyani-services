import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Alyani Services | Admin",
  description: "Alyani Services operations and provider management dashboard",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
