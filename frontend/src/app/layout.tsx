import type { Metadata } from "next";
import { Doto, Geist, Geist_Mono } from "next/font/google";

import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";

import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const doto = Doto({ variable: "--font-doto", subsets: ["latin"], weight: ["600", "800"] });

export const metadata: Metadata = {
  title: { default: "FaultLens", template: "%s · FaultLens" },
  description: "Machine-failure risk from six operating readings, with verified evaluation results. A university demo on the synthetic AI4I 2020 dataset.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${doto.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-ground text-ink">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
