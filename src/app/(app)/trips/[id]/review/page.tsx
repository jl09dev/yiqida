import { Suspense } from "react";
import { Splash } from "@/components/ui";
import TripReview from "./TripReview";

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <TripReview />
    </Suspense>
  );
}
