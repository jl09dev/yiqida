import { Suspense } from "react";
import { Splash } from "@/components/ui";
import TripChat from "./TripChat";

export default function Page() {
  return (
    <Suspense fallback={<Splash />}>
      <TripChat />
    </Suspense>
  );
}
