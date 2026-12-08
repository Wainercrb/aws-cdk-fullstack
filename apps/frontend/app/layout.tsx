import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Pending · Your tasks", description: "A simple space to organize your day." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
