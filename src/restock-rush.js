// Stock rush (Kevin picked it, 2026-12-06): a delivery rolls in on the back room's belt, one product at a time, and
// each has to go in its own bin before it runs off the end. Tap the bin the front item belongs in (or drag any item
// to its bin). A wrong bin or an item off the end is a miss. Nothing fails: misses only cost stars.
//
// Pure rules: restock-rush-ui.js draws it. A plan is the whole delivery worked out up front (what comes, and when), so
// the round is the same at any frame rate and a test or a screenshot can ask where everything is at time t.

// How it grows with restocks done: bins, items in the delivery, the belt's speed at the start and the end (belt
// lengths a second) and the gap between items at the start and the end (seconds).
export const RUSH_STAGES=[
  {bins:3,count:12,speed:[.24,.3],gap:[1.5,1.15]},
  {bins:3,count:16,speed:[.27,.35],gap:[1.3,.9]},
  {bins:4,count:18,speed:[.27,.35],gap:[1.35,.95]},
  {bins:4,count:22,speed:[.29,.38],gap:[1.2,.8]}];
export function rushStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
const lerp=(a,b,t)=>a+(b-a)*t;
// The delivery: items[i]={kind,at}. Never three of a kind in a row, and every bin gets something.
export function rushPlan(stage,random=Math.random){
  const items=[];let at=.7;
  for(let i=0;i<stage.count;i++){let kind;
    do kind=Math.min(stage.bins-1,Math.floor(Math.max(0,random())*stage.bins));while(i>1&&items[i-1].kind===kind&&items[i-2].kind===kind);
    items.push({kind,at});at+=lerp(stage.gap[0],stage.gap[1],i/(stage.count-1));}
  for(let k=0;k<stage.bins;k++)if(!items.some(it=>it.kind===k)){const swap=items.findIndex((it,i)=>items.filter(o=>o.kind===it.kind).length>1&&(i<1||items[i-1].kind!==k)&&(i>items.length-2||items[i+1].kind!==k));items[Math.max(0,swap)].kind=k;}
  return {stage,items,ramp:items[items.length-1].at};}
// How far the belt has run by time t, in belt lengths: its speed climbs evenly until the last item is on, then holds.
export function beltRun(plan,t){const [v0,v1]=plan.stage.speed,T=plan.ramp,u=Math.max(0,Math.min(T,t));
  return v0*u+(v1-v0)*u*u/(2*T)+v1*Math.max(0,t-T);}
// Where item i is at time t: under 0 not yet on, 0 the start of the belt, 1 the end (off it).
export function itemAt(plan,i,t){return t<plan.items[i].at?-1:beltRun(plan,t)-beltRun(plan,plan.items[i].at);}
// When the last item would run off: the longest the round can last.
export function rushLength(plan){const last=plan.items[plan.items.length-1].at,[,v1]=plan.stage.speed;return last+1/v1;}
// Stars come from misses: three with one miss or none, two with up to four, one after that.
export const RUSH_MISSES=[2,5];
export function rushStars(misses){return misses<RUSH_MISSES[0]?3:misses<RUSH_MISSES[1]?2:1;}
// The meter's three bars for a miss count (star one first): each bar is the misses that star can still take.
export function rushBars(misses){const [a,b]=RUSH_MISSES;return [1,Math.max(0,Math.min(1,1-(misses-a)/(b-a))),Math.max(0,1-misses/a)];}
