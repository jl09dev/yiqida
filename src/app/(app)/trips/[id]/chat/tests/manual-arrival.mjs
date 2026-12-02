// 從專案根目錄執行：node 'src/app/(app)/trips/[id]/chat/tests/manual-arrival.mjs'
// 僅模擬 RPC 回應，不讀取 .env.local、不連線資料庫。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
let reply;
let changes = 0;
let calls = 0;
const exported = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/data/chat.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, {
  exports: exported,
  require(name) {
    if (name === '@/lib/supabase/client') return {
      getSupabase: () => ({ rpc: async (action, args) => {
        assert.equal(action, 'confirm_arrival');
        assert.equal(args.p_trip_id, 'test-trip');
        assert.equal(args.p_user_id, 'test-member');
        calls++;
        return reply;
      } }),
    };
    if (name === './hooks') return { emitDataChanged: () => changes++ };
    throw new Error(`Unexpected import: ${name}`);
  },
});
(async () => {
  for (const code of ['PGRST202', '42883', 'PGRST203']) {
    reply = { data: null, error: { code, message: 'schema mismatch' } };
    const result = await exported.confirmArrival('test-trip', 'test-member');
    assert.equal(result.ok, false);
    assert.match(result.reason, /請通知管理者/);
    assert.ok(result.reason.includes(code));
  }
  assert.equal(changes, 0, 'RPC 失敗不可宣告資料更新');
  reply = { data: { ok: false, reason: '只有主揪可以手動確認到場' }, error: null };
  assert.equal((await exported.confirmArrival('test-trip', 'test-member')).reason, '只有主揪可以手動確認到場');
  reply = { data: null, error: { code: '42501', message: 'permission denied' } };
  assert.match((await exported.confirmArrival('test-trip', 'test-member')).reason, /permission denied/);
  reply = { data: { ok: true }, error: null };
  assert.equal((await exported.confirmArrival('test-trip', 'test-member')).ok, true);
  assert.equal(changes, 1);
  assert.equal(calls, 6, '每次確認僅呼叫一次 RPC，沒有改走直接 UPDATE');
  console.log('PASS: 缺少函式、簽章衝突、權限拒絕、成功更新與無隱藏重試');
})().catch(error => { console.error(error); process.exitCode = 1; });
