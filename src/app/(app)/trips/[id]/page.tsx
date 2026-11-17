import { Suspense } from "react";
import { Splash } from "@/components/ui";
import TripDetail from "./TripDetail";

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <TripDetail />
    </Suspense>
  );
}
