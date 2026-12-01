"use client";

import { useParams } from "next/navigation";
import { JoinAction, TripInfo } from "@/components/Trip";
import { Card, Empty, Splash, TopBar } from "@/components/ui";
import { useData, useNow } from "@/lib/data/hooks";
import { getTrip } from "@/lib/data/trips";

export default function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const { data, error, loading, reload } = useData(() => getTrip(id), [id]);

  if (!now || (loading && !data)) return <Splash />;
  if (!data) {
    return (
      <div className="flex flex-col">
        <TopBar title="行程明細" back="/" />
        <div className="space-y-3 p-4">
          <Empty>{error ?? "目前無法讀取行程"}</Empty>
          <button className="w-full rounded-xl border border-line bg-white py-2.5 text-sm" onClick={reload}>重新載入</button>
        </div>
      </div>
    );
  }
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
