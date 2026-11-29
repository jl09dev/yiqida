"use client";

/**
 * 頁面讀資料用的共用 hook（擁有者：A）。
 *
 * 用法：
 *   const { data, error, loading, reload } = useData(() => getTrip(id), [id]);
 *
 * 資料有變動時（加團、發訊息、評分…）資料函式要呼叫 emitDataChanged()，
 * 畫面上所有 useData 會自動重新讀取，不用每頁自己處理。
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Result } from "./types";

// ---- 資料變動通知 ----

const changeListeners = new Set<() => void>();

/** 資料寫入成功後呼叫，讓所有 useData 重新讀取 */
export function emitDataChanged() {
  changeListeners.forEach((l) => l());
}

export function onDataChanged(cb: () => void) {
  changeListeners.add(cb);
  return () => {
    changeListeners.delete(cb);
  };
}

// ---- 讀資料 ----

export interface DataState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * 呼叫一個回傳 Result 的資料函式並追蹤結果。
 * deps 改變、或 emitDataChanged() 被呼叫時會重新讀取；重新讀取期間保留舊資料，畫面不會閃爍。
 */
export function useData<T extends object>(load: () => Promise<Result<T>>, deps: unknown[]): DataState<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => onDataChanged(reload), [reload]);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (r) => {
        if (cancelled) return;
        if (r.ok) setState({ data: r, error: null, loading: false });
        else setState((s) => ({ data: s.data, error: r.reason, loading: false }));
      },
      (e: unknown) => {
        if (!cancelled) setState((s) => ({ data: s.data, error: e instanceof Error ? e.message : "讀取失敗", loading: false }));
      },
    );
    return () => {
      cancelled = true;
    };
    // load 每次 render 都是新函式，只依 deps 與 version 決定何時重讀
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  return { ...state, reload };
}

// ---- 目前時間（每 30 秒更新一次） ----

let nowCache = 0;
const nowListeners = new Set<() => void>();
let nowTimer: ReturnType<typeof setInterval> | null = null;

function subscribeNow(cb: () => void) {
  nowListeners.add(cb);
  if (!nowTimer) {
    nowTimer = setInterval(() => {
      nowCache = Date.now();
      nowListeners.forEach((l) => l());
    }, 30_000);
  }
  return () => {
    nowListeners.delete(cb);
    if (nowListeners.size === 0 && nowTimer) {
      clearInterval(nowTimer);
      nowTimer = null;
    }
  };
}

/** 目前時間（毫秒）。伺服器預先渲染時為 0，頁面看到 0 要顯示載入中 */
export function useNow(): number {
  return useSyncExternalStore(
    subscribeNow,
    () => {
      if (nowCache === 0) nowCache = Date.now();
      return nowCache;
    },
    () => 0,
  );
}

const noop = () => () => {};

/** 是否已在瀏覽器完成 hydrate（伺服器預先渲染時為 false） */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
