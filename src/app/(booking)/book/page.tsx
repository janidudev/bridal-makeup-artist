import { editorialFonts } from "@/features/public/editorial-fonts";
import "../../(public)/editorial.css";
import "@/features/public/consultation.css";
import { PublicShell } from "@/features/public/site";
import { BookingWizard } from "@/features/public/booking";
import { PublicStudioHydration } from "@/features/public/hydration";
export default function Page() {
  return (
    <PublicStudioHydration>
      <div className={editorialFonts}>
        <PublicShell>
          <div className="consultation-page">
            <BookingWizard />
          </div>
        </PublicShell>
      </div>
    </PublicStudioHydration>
  );
}
