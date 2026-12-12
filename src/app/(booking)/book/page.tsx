import { PublicShell } from "@/features/public/site";
import { BookingWizard } from "@/features/public/booking";
import { PublicStudioHydration } from "@/features/public/hydration";
export default function Page() {
  return (
    <PublicStudioHydration>
      <PublicShell>
        <BookingWizard />
      </PublicShell>
    </PublicStudioHydration>
  );
}
