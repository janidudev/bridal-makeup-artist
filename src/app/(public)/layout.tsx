import { editorialFonts } from "@/features/public/editorial-fonts";
import "./editorial.css";
import "@/features/public/consultation.css";
import { PublicShell } from "@/features/public/site";
import { PublicStudioHydration } from "@/features/public/hydration";
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PublicStudioHydration>
      <div className={editorialFonts}>
        <PublicShell>{children}</PublicShell>
      </div>
    </PublicStudioHydration>
  );
}
