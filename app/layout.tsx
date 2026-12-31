import './mercadopago.css';
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./proar-keyboard-palette.css";
import "./proar-unified-layout.css";
import "./global-feedback.css";
import "./experience-design.css";
import "./tender-radar-design.css";
import "./catalog-pricing.css";
import "./proar520-layout-a11y.css";
import "./form-density.css";
import "./attendance-color-system.css";
import "./proar-semantic-accents.css";
import "./dashboard-accents.css";
import "./visual-priority-system.css";
import "./proar-brand-palette.css";
import "./proar-density.css";
import "./proar-operation-colors.css";
import "./proar-client-names.css";
import "./proar-quick-guide.css";
import "./operational-layout-standard.css";
import "./audit-detail-corrections.css";
import {SystemAppearance} from "@/components/SystemAppearance";
import { GlobalFeedback } from "@/components/GlobalFeedback";
import { GlobalProarAssistant } from "@/components/GlobalProarAssistant";
import { SessionLockListener } from "@/components/SessionLockButton";
import { ProarQuickGuide } from "@/components/ProarQuickGuide";

const geistSans = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = { themeColor: "#243746" };

export const metadata: Metadata = {
  title: "ProAR Gestão de Serviços — BY TAV's",
  description: "ProAR Gestão de Serviços — BY TAV's | Sistema de Gestão Operacional, Comercial e Financeira.",
  manifest: "/manifest-system.webmanifest",
  icons: {
    icon: "/brand/proar-system-32.png?v=20261015",
    shortcut: "/brand/proar-system-192.png?v=20261015",
    apple: "/brand/proar-system-180.png?v=20261015",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <SessionLockListener/>
        {children}
        <Suspense fallback={null}>
          <ProarQuickGuide />
          <GlobalProarAssistant/>
        </Suspense>
        <GlobalFeedback />
        <SystemAppearance />
      </body>
    </html>
  );
}
