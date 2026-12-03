"use client";

import { useUnreadByTrip } from "@/lib/data/notifications";
import ChatList from "./ChatList";

export default function ChatsPage() {
  const unread = useUnreadByTrip();
  return <ChatList unread={unread} />;
}
