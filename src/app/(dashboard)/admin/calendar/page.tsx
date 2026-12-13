import { Suspense } from "react";
import { Loading } from "@/components/shared";
import { CalendarScreen } from "@/features/admin/calendar-screen";

export default function CalendarRoute() {
  return (
    <Suspense fallback={<Loading />}>
      <CalendarScreen />
    </Suspense>
  );
}
