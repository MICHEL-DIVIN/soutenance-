import { AppShell } from "@/components/layout/AppShell";
import { DIRECTION_USER } from "@/lib/nav-config";

export default function DirectionLayout({
  children,
}: LayoutProps<"/direction">) {
  return (
    <AppShell role="direction" user={DIRECTION_USER}>
      {children}
    </AppShell>
  );
}
