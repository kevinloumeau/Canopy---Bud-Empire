// Shop news (Kevin, 2026-12-08, from the Monopoly Go breakdown: timed events every three to four hours make the game
// feel alive and pull the player back). Canopy's version is real and only ever good news: while the game is shut, a
// named guest does something at the shop every three to four hours (a VIP tip, a big order, new regulars), up to
// NEWS_MAX per time away. Each one pays minutes of the shop's sales when the player comes back, shows as a tile on the
// welcome back card, and can send a notification at the moment it happens (reminders.js, only with reminders on).
//
// Pure. The plan is made when the game goes to the background, from the leaving time alone, so the notification the
// phone shows and the tile the card pays are the same event. A game that was closed without a plan (a crash, a kill)
// gets the same plan worked out from when it was last seen.
const HOUR=3600000;
export const NEWS_MAX=3,NEWS_GAP=[3*HOUR,4*HOUR];
// seconds: what it pays, in seconds of the shop's income (reward sizing: a live event tip is 30 to 90 s; these come
// three a half day at most). `line` is the tile's two words; `title` takes the guest's name for the notification.
export const NEWS_KINDS={
  vip:{line:'VIP tip',seconds:600,title:name=>name+' left a VIP tip',body:'It is in the till with your crew. Come and collect it.'},
  order:{line:'Big order',seconds:480,title:name=>name+' placed a big order',body:'Your crew packed it and rang it up. Come and see the takings.'},
  regulars:{line:'New regulars',seconds:300,title:name=>name+' brought new regulars',body:'New faces at the counter, and they spent well. Come and collect.'}};
export const NEWS_ORDER=['vip','order','regulars'];
export function freshNews(){return {left:0,plan:[],count:0};}
const num=(v,lo,hi,d)=>Number.isFinite(Number(v))?Math.min(hi,Math.max(lo,Number(v))):d;
const item=o=>o&&typeof o==='object'&&NEWS_KINDS[o.kind]&&Number.isFinite(o.at)?{at:o.at,kind:o.kind,who:Math.floor(num(o.who,0,999,0))}:null;
export function migrateNews(old){const n=freshNews();if(!old||typeof old!=='object')return n;
  n.left=num(old.left,0,8.64e15,0);n.count=Math.floor(num(old.count,0,1e9,0));
  if(Array.isArray(old.plan))n.plan=old.plan.map(item).filter(Boolean).slice(0,NEWS_MAX);return n;}
// A small seeded generator, so one leaving time always gives one plan.
function seeded(seed){let a=(Math.floor(seed/1000)^0x9e3779b9)>>>0;return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
// The news for a time away that starts at `leftAt`: one every three to four hours, the kinds taking turns from where
// the last time away stopped (`count`), each with a guest picked from `guests` faces.
export function planNews(leftAt,count=0,guests=25){const rnd=seeded(leftAt),plan=[];let at=leftAt;
  for(let i=0;i<NEWS_MAX;i++){at+=NEWS_GAP[0]+Math.floor(rnd()*(NEWS_GAP[1]-NEWS_GAP[0]));plan.push({at,kind:NEWS_ORDER[(count+i)%NEWS_ORDER.length],who:Math.floor(rnd()*guests)});}
  return plan;}
// Leaving: the plan for this time away is written down.
export function leaveNews(n,now,guests=25){n.left=now;n.plan=planNews(now,n.count,guests);return n.plan;}
// Coming back: the news that happened by `now`, taken off the plan. The saved plan is used when it belongs to this
// time away (it was written within ten minutes of `leftAt`); otherwise the plan is worked out from `leftAt`.
export function settleNews(n,leftAt,now,guests=25){
  const plan=n.plan.length&&Math.abs(n.left-leftAt)<600000?n.plan:planNews(leftAt,n.count,guests);
  const due=plan.filter(p=>p.at<=now).slice(0,NEWS_MAX);n.plan=[];n.left=0;n.count+=due.length;return due;}
// What one news item pays at `income` per second. Never under $100.
export function newsPay(kind,income){const k=NEWS_KINDS[kind];return k?Math.max(100,Math.round(Math.max(0,Number.isFinite(income)?income:0)*k.seconds)):0;}
// The notifications for a plan: the first two only, each named for its guest (`names[who]`).
export function newsReminders(plan,names){return plan.slice(0,2).map(p=>{const k=NEWS_KINDS[p.kind],name=names&&names[p.who%names.length]||'A guest';return {at:p.at,title:k.title(name),body:k.body};});}
