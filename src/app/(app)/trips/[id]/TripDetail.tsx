"use client";

import { useParams } from "next/navigation";
import { JoinAction, TripInfo } from "@/components/Trip";
import { Card, Empty, Splash, TopBar } from "@/components/ui";
import { useData, useNow } from "@/lib/data/hooks";
import { getTrip } from "@/lib/data/trips";

export default function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const { data } = useData(() => getTrip(id), [id]);

  if (!now || !data) return <Splash />;
  const trip = data.trip;

  return (
    <div className="flex flex-col">
      <TopBar title={trip?.destination ?? "行程明細"} back="/" />
      <div className="p-4">
        {trip ? (
          <Card className="space-y-5">
            <TripInfo trip={trip} now={now} />
            <JoinAction trip={trip} now={now} />
          </Card>
        ) : (
          <Empty>找不到這個行程</Empty>
        )}
      </div>
    </div>
  );
}
