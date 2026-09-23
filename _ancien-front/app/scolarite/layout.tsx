import { AppShell } from "@/components/layout/AppShell";
import { SCOLARITE_USER } from "@/lib/nav-config";

export default function ScolariteLayout({
  children,
}: LayoutProps<"/scolarite">) {
  return (
    <AppShell role="scolarite" user={SCOLARITE_USER}>
      {children}
    </AppShell>
  );
}
