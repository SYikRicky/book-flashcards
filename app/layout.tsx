import Link from "next/link";
import type { ReactNode } from "react";
import { ServiceWorkerRegistration } from "../src/core/components/ServiceWorkerRegistration";
import "./globals.css";

export const metadata = {
  title: "book-flashcards",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Flashcards", statusBarStyle: "default" as const },
};
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#1d4ed8" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <header className="border-b border-zinc-200 dark:border-zinc-800">
          <div className="mx-auto flex max-w-2xl items-center px-4">
            <Link href="/" className="inline-flex min-h-11 items-center font-semibold">
              book-flashcards
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-6">{children}</main>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
