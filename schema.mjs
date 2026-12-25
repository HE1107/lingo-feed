const day=86400000;
export const feedTopics=['gaming', 'coffee', 'sleep', 'friends', 'outings', 'online', 'work', 'study', 'wellness', 'music', 'shopping', 'tech'];
const groups=['游戏','网络','朋友','同事'];
const dayOK=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const valid=(s,n)=>typeof s==='string'&&!!s.trim()&&s===s.trim()&&s.length<=n&&!/[<>\u0000-\u001f\u007f\u202a-\u202e]/u.test(s);
const need=(ok,label)=>{if(!ok)throw Error('流行口语数据有误 · '+label)};
export function validateFeed(data,now=Date.now()){
 need(dayOK(data?.checked)&&Date.parse(data.checked)<=now+day,'核对日期');
 need(Array.isArray(data.items)&&data.items.length>0&&data.items.length<=600,'条目数');
 const keys=new Set(),targets=new Set();
 const items=data.items.map(v=>{
  const {key,lang,group,topics,target,title,register,tip,match,published,publisher,url,examples}=v;
  const id=lang+':slang:'+key;
  need(/^[a-z][a-z0-9-]{1,48}$/.test(key)&&['en','yue','ja','es'].includes(lang)&&!keys.has(id),id);
  keys.add(id);
  need(groups.includes(group)&&Array.isArray(topics)&&topics.length>=1&&topics.length<=4&&topics.every(t=>feedTopics.includes(t)),id+' 话题');
  need(!topics.includes('work')||group==='同事',id+' 工作场合');
  for(const [k,n] of Object.entries({target:64,title:50,register:75,tip:260,publisher:90,url:550}))need(valid(v[k],n),id+' '+k);
  const token=lang+':'+target.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu,'');
  need(!targets.has(token),id+' 相同表达');targets.add(token);
  const link=new URL(url);
  need(link.protocol==='https:'&&!link.username&&!link.password&&!link.port&&/\.[a-z]{2,}$/i.test(link.hostname)&&!/(?:^|\.)(?:localhost|local|internal|test|example|invalid)$/i.test(link.hostname),id+' 来源');
  need(dayOK(published)&&published<=data.checked,id+' 来源日期');
  need(Array.isArray(match)&&match.length>=2&&match.length<=12&&match.every(s=>valid(s,56)&&s.length>=2),id+' 触发词');
  need(Array.isArray(examples)&&examples.length===2&&examples[0][0]!==examples[1][0]&&examples.every(pair=>Array.isArray(pair)&&pair.length===3&&pair[1]!==pair[2]&&pair.every(t=>valid(t,240))),id+' 例句');
  return {id,kind:'slang',lang,group,topics,target,title,register,tip,match,published,publisher,url:link.href,examples}
 });
 return {checked:data.checked,items}
}

// Only the public vocabulary data and this validation contract are shared with the publisher.
export const sites={
 en:['theguardian.com','abc.net.au','bbc.com','apnews.com','time.com','dazeddigital.com','collinsdictionary.com','merriam-webster.com','dictionary.cambridge.org','oup.com','wired.com','valorantesports.com','theverge.com','npr.org','cbc.ca','dictionary.com','espn.com','teachertapp.com'],
 yue:['hk01.com','rthk.hk','mingpao.com','cosmopolitan.com.hk','etnet.com.hk','ulifestyle.com.hk','weekendhk.com','am730.com.hk','hk.yahoo.com','timeout.com','on.cc','hk.ulifestyle.com.hk','hket.com','skypost.hk','hkfp.com','dotdotnews.com'],
 ja:['senken.co.jp','simeji.me','impress.co.jp','mynavi.jp','oricon.co.jp','asahi.com','kodansha.co.jp','nikkei.com','nhk.or.jp','itmedia.co.jp','j-cast.com','shibuya109.co.jp','yomiuri.co.jp','mainichi.jp','natalie.mu'],
 es:['madridsecreto.co','rtve.es','elpais.com','cadenaser.com','lavanguardia.com','elfinanciero.com.mx','fundeu.es','rae.es','infobae.com','timeout.es','lanacion.com.ar','elespanol.com','as.com','20minutos.es','eluniversal.com.mx']
};
export const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu,'');
export function sourceURL(lang,raw){
 const u=new URL(raw);
 need(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname.length>1&&
  !/\.(?:exe|zip|pdf|dmg|docx?|gz|mp[34]|js|json|xml|csv|apk)\/?$/i.test(u.pathname)&&
  !u.search&&!u.hash&&sites[lang]?.some(d=>u.hostname===d||u.hostname==='www.'+d||u.hostname.endsWith('.'+d)),'来源域名');
 return u.href
}
export function validateRelease(data,{previous,builtins=[],now=Date.now()}={}){
 const feed=validateFeed(data,now);
 const fields='key lang group topics target title register tip match published publisher url examples'.split(' ');
 need(Object.keys(data).every(k=>k==='checked'||k==='items'),'词库字段');
 need(data.items.every(row=>Object.keys(row).length===fields.length&&fields.every(k=>Object.hasOwn(row,k))),'卡片字段');
 const ids=new Set(builtins.map(x=>x.id)),labels=new Set(builtins.map(x=>x.lang+':'+norm(x.target)));
 for(const item of feed.items){
  need(!ids.has(item.id)&&!labels.has(item.lang+':'+norm(item.target)),'内置词条冲突');
  // The initial dataset includes a syndicated article hosted by AOL.
  if(item.url!=='https://www.aol.com/articles/gen-alpha-slang-got-even-141555000.html')sourceURL(item.lang,item.url);
 }
 if(previous){
  need(feed.checked>=previous.checked,'过期版本');
  const byId=new Map(feed.items.map(x=>[x.id,x]));
  for(const old of previous.items){
   const next=byId.get(old.id);
   if(!next&&Date.parse(feed.checked)-Date.parse(old.published)>150*day)continue;
   need(next&&norm(old.target)===norm(next.target)&&next.published>=old.published,'词条回退或丢失');
   need(next.published===old.published||next.url!==old.url,'不能给旧来源换日期');
  }
 }
 return feed
}
