import { PublicShell } from "@/features/public/site";
import { PublicStudioHydration } from "@/features/public/hydration";
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PublicStudioHydration>
      <PublicShell>{children}</PublicShell>
    </PublicStudioHydration>
  );
}
