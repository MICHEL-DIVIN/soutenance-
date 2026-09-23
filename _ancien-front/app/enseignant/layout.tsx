import { AppShell } from "@/components/layout/AppShell";
import { ENSEIGNANT_USER } from "@/lib/nav-config";

export default function EnseignantLayout({
  children,
}: LayoutProps<"/enseignant">) {
  return (
    <AppShell role="enseignant" user={ENSEIGNANT_USER}>
      {children}
    </AppShell>
  );
}
