import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./qa.css";
const pretendard = localFont({
  src: "./fonts/PretendardVariable.woff2",
  variable: "--font-logo",
  weight: "100 900",
  display: "swap",
});
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
export const metadata: Metadata = {
  title: "PungMu · 함께 보는 가계부",
  description: "이호섭과 박서윤의 가계부와 사업 할 일",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/push-icon.png" },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body>{children}</body>
    </html>
  );
}
