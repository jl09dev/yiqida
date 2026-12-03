export function DemoBanner() {
  if (process.env.NEXT_PUBLIC_DEV_LOGIN !== "true") return null;
  return (
    <div className="fixed inset-x-0 top-0 z-40 mx-auto flex h-(--banner-h) max-w-[480px] items-center justify-center bg-zinc-900 px-3 text-xs text-white">
      測試版
    </div>
  );
}
