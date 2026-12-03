"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Empty, Splash, StatusBadge, TopBar } from "@/components/ui";
import { tripTime } from "@/lib/format";
import { listMyChats, subscribeChatList, type ChatSummary } from "@/lib/data/chat";
import { useData, useNow } from "@/lib/data/hooks";
import type { Unread } from "@/lib/data/notifications";

/** 共用 layout 的未讀狀態，只顯示聊天計數；清除由 layout 處理。 */
export default function ChatList({ unread }: { unread: Unread }) {
  const now = useNow();
  const { data, loading, error, reload } = useData(listMyChats, []);
  useEffect(() => subscribeChatList(), []);
  if (!now || loading) return <Splash />;
  const chats = data?.chats ?? [];
  const active = chats.filter((chat) => !["completed", "cancelled"].includes(chat.status));
  const past = chats.filter((chat) => ["completed", "cancelled"].includes(chat.status));
  function rows(list: ChatSummary[]) {
    return <ul className="divide-y divide-line rounded-2xl border border-line bg-white">{list.map((chat) => {
      const count = unread[chat.id]?.chat ?? 0;
      const expired = chat.status === "recruiting" && Date.parse(chat.departAt) < now;
      return <li key={chat.id}><Link href={`/trips/${chat.id}/chat`} className="block space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 flex-1 break-words font-medium">{chat.destination}</span>
          {expired ? <span className="text-xs text-muted">已過出發時間</span> : <StatusBadge status={chat.status} />}
          {count > 0 && <span aria-label={`${count} 則未讀訊息`} className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{count > 99 ? "99+" : count}</span>}
        </div>
        <p className="text-xs text-muted">{tripTime(chat.departAt, now)} 出發</p>
        <div className="flex items-baseline gap-3 text-sm text-muted">
          <p className="min-w-0 flex-1 truncate">{chat.lastMessage?.content ?? "還沒有訊息，來打聲招呼吧"}</p>
          {chat.lastMessage && <time dateTime={chat.lastMessage.createdAt} className="shrink-0 text-xs">{tripTime(chat.lastMessage.createdAt, now)}</time>}
        </div>
      </Link></li>;
    })}</ul>;
  }
  return <div><TopBar title="聊天" /><div className="space-y-5 p-4">
    {error && <div role="alert" className="text-sm">{error}<button className="ml-3 underline" onClick={reload}>重新讀取</button></div>}
    {!error && chats.length === 0 && <Empty>加入行程後，聊天室會出現在這裡<br /><Link href="/" className="mt-3 inline-block rounded-xl bg-brand px-4 py-3 text-white">去找團</Link></Empty>}
    {active.length > 0 && <section aria-label="進行中的聊天">{rows(active)}</section>}
    {past.length > 0 && <section><h2 className="mb-2 text-sm font-medium text-muted">過去的聊天</h2>{rows(past)}</section>}
  </div></div>;
}
