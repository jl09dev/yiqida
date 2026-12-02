// 從專案根目錄執行；模擬 Realtime，不使用金鑰或實際連線。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let changes=0;
let status;
let removed=0;
let timers=[];
const handlers=[];
const channel={on(kind,filter,fn){handlers.push({kind,filter,fn});return this;},subscribe(fn){status=fn;return this;}};
const db={auth:{getUser:async()=>({data:{user:{id:'me'}}})},channel:()=>channel,removeChannel:()=>{removed++;}};
function compile(file,imports){
  const exported={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText,{exports:exported,require:name=>imports[name]??require(name),
    setTimeout:(fn,ms)=>{assert.ok(ms<=3000);timers.push(fn);return fn;},clearTimeout:fn=>{timers=timers.filter(t=>t!==fn);}});
  return exported;
}
const trips=compile('src/lib/data/trips.ts',{
  '@/lib/supabase/client':{getSupabase:()=>db}, './hooks':{emitDataChanged:()=>changes++}, '@/lib/format':{},
});
const effects=[];
const page=compile('src/app/(app)/trips/[id]/chat/TripChat.tsx',{
  react:{useState:v=>[v,()=>{}],useRef:()=>({current:null}),useEffect:fn=>effects.push(fn)},
  'next/link':()=>null,'next/navigation':{useParams:()=>({id:'trip-a'}),useRouter:()=>({})},
  '@/components/ui':{Splash:()=>null}, '@/lib/format':{},
  '@/lib/data/chat':{subscribeMessages:()=>()=>{}}, '@/lib/data/ratings':{},
  '@/lib/data/hooks':{useNow:()=>0,useData:()=>({data:null,loading:true,error:null})},
  '@/lib/data/trips':trips,
});
page.default();
const cleanup=effects.map(fn=>fn()).filter(fn=>typeof fn==='function');
await Promise.resolve();
assert.equal(handlers.length,3,'聊天室有註冊行程與成員訂閱');
assert.equal(handlers.filter(h=>h.filter.table==='trips'&&h.filter.event==='UPDATE'&&h.filter.filter==='id=eq.trip-a').length,1);
assert.equal(handlers.filter(h=>h.filter.table==='trip_members'&&h.filter.filter==='trip_id=eq.trip-a').length,2);
const flush=()=>{const pending=timers;timers=[];pending.forEach(fn=>fn());};
status('SUBSCRIBED');flush();assert.equal(changes,1,'連線後補讀');
for(const h of handlers)h.fn();flush();assert.equal(changes,2,'停止招募／加入／到場事件合併成一次更新');
status('SUBSCRIBED');flush();assert.equal(changes,3,'重新連線補讀');
handlers[0].fn();cleanup.forEach(fn=>fn());flush();assert.equal(changes,3,'離開時取消排程');assert.equal(removed,1,'離開時移除 channel');
status('SUBSCRIBED');flush();assert.equal(changes,3,'離開後不再更新');
console.log('PASS: 聊天室接上即時行程／成員訂閱，補讀、合併更新與清理通過');
