import test from 'node:test';
import assert from 'node:assert/strict';
import {collect,linksFrom,evidence} from './update.mjs';
import {validateRelease} from './schema.mjs';
const now=Date.UTC(2026,11,24),checked='2026-12-24';
const links=['https://www.theguardian.com/test','https://www.hk01.com/test','https://senken.co.jp/test','https://madridsecreto.co/test'];
const examples=[{cue:'邀请朋友一起出发',spoken:'Ready to roll?',neutral:'Are you ready to leave?'},{cue:'说已经准备好出门',spoken:"I'm ready to roll.",neutral:"I'm ready to go."}];
const card={lang:'en',key:'ready',source:0,group:'朋友',topics:['outings'],target:'ready to roll',title:'问朋友能不能出发',register:'英语口语 · 熟人',tip:'出门前确认大家是否准备好。',match:['ready to go','ready to leave','准备好了吗'],published:'2026-12-20',publisher:'Test',examples};
const {source,...seed}=card;
const old={...seed,key:'early',target:'early bird',url:'https://www.theguardian.com/earlier',examples:examples.map(e=>Object.values(e))};
const data={checked:'2026-12-21',items:[old]};
const html='<meta property="article:published_time" content="2026-12-20T00:00:00Z"><p>Ready to <b>roll</b>?</p>';
function fake({items=[card],skip=false,page=html,broken=false}={}){
 let count=0;
 return async (url,opts)=>{
  if(url!=='https://api.openai.com/v1/responses'){
   assert.equal(url,links[0]);assert.equal(opts.headers.Authorization,undefined);
   return new Response(page,{status:broken?503:200,headers:{'content-type':'text/html'}})
  }
  assert.equal(opts.headers.Authorization,'Bearer test-only');
  const body=JSON.parse(opts.body);
  assert.equal(body.store,false);
  assert.ok(!opts.body.includes('test-only'));
  if(count<4){
   const link=links[count++];
   assert.equal(body.tools[0].type,'web_search');
   assert.equal(body.max_tool_calls,3);
   return Response.json({status:'completed',output:[
    ...skip?[]:[{type:'web_search_call',status:'completed',action:{type:'search',sources:[{url:link+'?utm_source=example'}]}}],
    {type:'message',content:[{type:'output_text',text:'public report'}]}
   ]})
  }
  assert.equal(body.text.format.strict,true);
  assert.equal(body.tools,undefined);
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({cards:items})}]}]})
 }
}
const run=(opts={},changes={})=>collect({data,builtins:[],key:'test-only',fetcher:fake(opts),now,...changes});
test('evidence needs a dated original, whole phrase and visible text',()=>{
 assert.ok(evidence(html,card));
 assert.ok(!evidence(html.replace('roll','roller'),card));
 assert.ok(!evidence(html.replace('2026','2025'),card));
 assert.ok(!evidence(html.replace('<p>','<script>').replace('</p>','</script>'),card));
 assert.ok(evidence(html.replace('Ready to <b>roll</b>','週末去打卡啦'),{...card,target:'打卡'}))
});
test('only public allowlisted source URLs, no arbitrary downloads',()=>{
 for(const url of ['file:///etc/hosts','https://example.org/link','https://theguardian.com/a.pdf','https://theguardian.com.evil.org/x','https://theguardian.com/link?redirect=1']){
  assert.throws(()=>linksFrom({output:[{type:'web_search_call',status:'completed',action:{sources:[{url}]}}],parts:[]},'en'))
 }
});
test('four searches then edit, deduplicate and preserve keys',async()=>{
 const {result,changed}=await run({items:[card,card]});
 assert.equal(result.checked,checked);assert.equal(changed,1);assert.equal(result.items.length,2);
 assert.equal(result.items[1].url,links[0]);
 const earlier={...result.items[1],key:'existing-key',published:'2026-12-01',url:'https://theguardian.com/another'};
 const updated=await run({},{data:{checked,items:[earlier]}});
 assert.equal(updated.result.items[0].key,'existing-key');
 assert.equal(updated.result.items[0].published,card.published)
});
test('reject ungrounded, expired, misattributed, duplicate builtin and empty results',async()=>{
 for(const delta of [{source:7},{source:1},{published:'2024-01-01'},{tip:'<script>'},{key:'early'},{published:'2026-12-19'},{lang:'ja'},{match:['a']}]){
  assert.equal((await run({items:[{...card,...delta}]})).changed,0)
 }
 assert.equal((await run({},{builtins:[card]})).changed,0);
 assert.deepEqual((await run({items:[]})).result.items,data.items);
 assert.throws(()=>validateRelease({checked,items:[{...old,extra:'extra'}]}))
});
test('missing key, failed tool, unavailable originals and outage fail closed',async()=>{
 await assert.rejects(run({},{key:''}));
 await assert.rejects(run({skip:true}));
 await assert.rejects(run({broken:true}));
 await assert.rejects(run({},{fetcher:async()=>new Response('',{status:429})}));
 assert.equal(data.checked,'2026-12-21');assert.equal(data.items.length,1)
});
