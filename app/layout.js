import { DM_Sans, Oswald, Noto_Naskh_Arabic, Noto_Nastaliq_Urdu } from "next/font/google";
import { Providers } from "@/components/layout/providers";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans-body",
});

const display = Oswald({
  subsets: ["latin"],
  variable: "--font-display",
});

const urdu = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  variable: "--font-urdu",
  weight: ["400", "500", "600", "700"],
});

const nastaliq = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  variable: "--font-nastaliq",
  weight: ["400", "700"],
  display: "swap",
});

export const metadata = {
  title: "H&K Outfits POS",
  description: "Premium billing and inventory for H&K Outfits.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${urdu.variable} ${nastaliq.variable} h-full`}>
      <body className="min-h-full antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
