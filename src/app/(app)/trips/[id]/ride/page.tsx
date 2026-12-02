import { Suspense } from "react";
import { Splash } from "@/components/ui";
import Ride from "./Ride";

export default function Page() {
  return <Suspense fallback={<Splash />}><Ride /></Suspense>;
}
