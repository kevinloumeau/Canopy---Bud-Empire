// Stock the shelves: the back room mini-game (Kevin, 2026-12-07). A delivery rolls in on a conveyor one item at a
// time under an oak shelving unit; tap a shelf to send the front item there. The first of a product can go on any
// empty shelf and makes it that product's shelf; the rest of that product belongs with it. A shelf that holds
// something else, a second shelf for a product that has one, or an item off the end of the belt is a miss.
// Nothing fails: misses only cost stars, and stars set the pay.
//
// Pure rules: restock-belt-ui.js draws it on the card from restock-shell.js. A plan is {stage,items,ramp}, with
// items[i]={kind,at}: `kind` an index into the product pictures, `at` the second it comes onto the belt.

// How it grows with restocks done: products in the delivery and bins on the rack (always the same number, so no
// shelf is left empty: Kevin, 2026-12-07), then the belt's speed and the gap between items at the start and the end.
export const BELT_STAGES=[
  {kinds:4,bins:4,speed:[.2,.24],gap:[1.9,1.5]},
  {kinds:4,bins:4,speed:[.23,.29],gap:[1.55,1.15]},
  {kinds:6,bins:6,speed:[.22,.28],gap:[1.6,1.15]},
  {kinds:6,bins:6,speed:[.24,.32],gap:[1.4,.95]}];
// A shelf is one row of three, and every product comes as exactly three: what the place guides show is what fits
// (Kevin's notes, 2026-12-07: guides for six with three on the shelf read as a mistake).
export const BELT_PLACES=3;
export function beltStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
const lerp=(a,b,t)=>a+(b-a)*t;
function shuffle(list,random){for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
// The delivery: a row or a whole shelf of each product, shuffled so the same thing never comes three
// times running where that can be helped.
export function beltPlan(stage,random=Math.random,products=9){
  const kinds=shuffle(Array.from({length:products},(v,k)=>k),random).slice(0,stage.kinds),bag=[];
  kinds.forEach(kind=>{for(let k=0;k<BELT_PLACES;k++)bag.push(kind);});
  const runs=list=>list.some((k,i)=>i>1&&list[i-1]===k&&list[i-2]===k);
  let order=shuffle(bag.slice(),random);for(let n=0;n<60&&runs(order);n++)order=shuffle(bag.slice(),random);
  let at=.25;const items=order.map((kind,i)=>{const it={kind,at};at+=lerp(stage.gap[0],stage.gap[1],i/(order.length-1));return it;});
  return {stage,items,ramp:items[items.length-1].at};}
// A game in play: what each bin holds (-1: nothing yet) and how many.
export function beltStart(plan){return {kind:Array.from({length:plan.stage.bins},()=>-1),fill:Array.from({length:plan.stage.bins},()=>0)};}
// Which bin item `i` may go in right now: its product's bin once it has one, otherwise any empty bin.
export function beltFits(plan,state,i,bin){const kind=plan.items[i].kind,own=state.kind.indexOf(kind);return own>=0?bin===own:state.kind[bin]===-1;}
// Sends item `i` to `bin`. True when it went in; false is a miss and the rack is unchanged.
export function beltPlace(plan,state,i,bin){if(!beltFits(plan,state,i,bin))return false;state.kind[bin]=plan.items[i].kind;state.fill[bin]++;return true;}
// Stars are the misses you can still afford (Kevin's notes, 2026-12-07: one miss must not show three stars):
// none keeps all three, one or two keeps two, three or more leaves one.
export function beltStars(misses){return misses<1?3:misses<3?2:1;}
// How far the belt has run by time t, in belt lengths: its speed climbs evenly until the last item is on, then holds.
export function beltRun(plan,t){const [v0,v1]=plan.stage.speed,T=plan.ramp,u=Math.max(0,Math.min(T,t));
  return v0*u+(v1-v0)*u*u/(2*T)+v1*Math.max(0,t-T);}
// Where item i is at time t: under 0 not yet on, 0 the start of the belt, 1 the end (off it).
export function itemAt(plan,i,t){return t<plan.items[i].at?-1:beltRun(plan,t)-beltRun(plan,plan.items[i].at);}
// When the last item would run off: the longest the round can last.
export function beltLength(plan){const last=plan.items[plan.items.length-1].at,[,v1]=plan.stage.speed;return last+1/v1;}
// What a delivery pays, in seconds of the shop's income by stars (canopy reward sizing: a floor call is 10 to 28 s
// for 3 s of work, an event tip 30 to 90 s). Never under $100.
export const PAY_SECONDS=[40,60,90];
export function restockPay(income,stars){const s=PAY_SECONDS[Math.max(1,Math.min(3,stars))-1];
  return Math.max(100,Math.round(Math.max(0,Number.isFinite(income)?income:0)*s));}
// Deliveries come on played time: the first of a save after 4 minutes, then one every 10; its chip waits 2 minutes.
// Saved as state.restock: deliveries done, seconds to the next, seconds the waiting chip has left, and whether the
// player has been told what the chip is.
export const DELIVERY_FIRST=240,DELIVERY_EVERY=600,DELIVERY_WAITS=120;
export function migrateRestock(old){const o=old&&typeof old==='object'?old:{},num=(v,d,lo,hi)=>Number.isFinite(Number(v))?Math.max(lo,Math.min(hi,Number(v))):d;
  return {done:Math.floor(num(o.done,0,0,1e6)),next:num(o.next,DELIVERY_FIRST,0,DELIVERY_EVERY),left:num(o.left,0,0,DELIVERY_WAITS),told:o.told===true};}
// Runs the delivery clock by `dt` played seconds (`hold` while its card is open). Returns 'here' when one pulls up
// and 'gone' when its chip runs out untouched.
export function tickDelivery(r,dt,hold=false){if(!(dt>0)||hold)return '';
  if(r.left>0){r.left=Math.max(0,r.left-dt);if(r.left===0){r.next=DELIVERY_EVERY;return 'gone';}return '';}
  r.next=Math.max(0,r.next-dt);if(r.next===0){r.left=DELIVERY_WAITS;return 'here';}return '';}
// A delivery shelved: it counts, and the next one is a full wait away.
export function deliveryDone(r){r.done++;r.left=0;r.next=DELIVERY_EVERY;}

