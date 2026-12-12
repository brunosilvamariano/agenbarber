import { PlatformProvider } from "@/components/providers/platform-provider";
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PlatformProvider>{children}</PlatformProvider>;
}
