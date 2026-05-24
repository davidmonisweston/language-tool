import type { Metadata } from "next";
import { Nunito } from "next/font/google";
import "@/app/globals.css";
import { DEFAULT_BRAND } from "@/lib/config/brand";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: DEFAULT_BRAND.productName,
  description: "Turn passive Dutch into usable Dutch.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={nunito.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
