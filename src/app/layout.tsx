import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import type { Metadata } from "next";
import { brand } from "@/config/brand";
import "./globals.css";
export const metadata: Metadata = {
  title: `${brand.name} · Seu espaço de gestão`,
  description: "Sua plataforma de gestão e assinaturas para barbearias.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
