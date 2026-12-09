import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "PungMu · 함께 보는 가계부",
  description: "이호섭과 박서윤의 가계부와 사업 할 일",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
