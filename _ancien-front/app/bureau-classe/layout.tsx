import { AppShell } from "@/components/layout/AppShell";
import { BUREAU_CLASSE_USER } from "@/lib/nav-config";

export default function BureauClasseLayout({
  children,
}: LayoutProps<"/bureau-classe">) {
  return (
    <AppShell role="bureau-classe" user={BUREAU_CLASSE_USER}>
      {children}
    </AppShell>
  );
}
