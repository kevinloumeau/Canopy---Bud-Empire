// Stock the shelves, belt version (Kevin picked "Belt feeds the rack", 2026-12-07): Stock rush's belt feeding the
// steel rack. A delivery rolls in one item at a time; tap a bin on the rack to send the front item there. The first of
// a product can go in any empty bin and makes it that product's bin; the rest of that product belongs with it. A bin
// that holds something else, a second bin for a product that has one, or an item off the end of the belt is a miss.
// Nothing fails: misses only cost stars (restock-rush.js rushStars), and the belt's motion is restock-rush.js's too.
//
// Pure rules: restock-belt-ui.js draws it. A plan is {stage,items,ramp} like a rush plan, with items[i]={kind,at} and
// `kind` an index into the product pictures.

// How it grows with restocks done: products in the delivery and bins on the rack (always the same number, so no
// shelf is left empty: Kevin, 2026-12-07), how many products come as a double load, then the belt's speed and the gap between items at the start and the end.
export const BELT_STAGES=[
  {kinds:4,bins:4,doubles:1,speed:[.2,.24],gap:[1.9,1.5]},
  {kinds:4,bins:4,doubles:2,speed:[.21,.26],gap:[1.7,1.3]},
  {kinds:6,bins:6,doubles:1,speed:[.22,.28],gap:[1.6,1.15]},
  {kinds:6,bins:6,doubles:2,speed:[.23,.3],gap:[1.5,1.05]}];
export const BELT_PLACES=6;
export function beltStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
const lerp=(a,b,t)=>a+(b-a)*t;
function shuffle(list,random){for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
// The delivery: a row or a whole shelf of each product, shuffled so the same thing never comes three
// times running where that can be helped.
export function beltPlan(stage,random=Math.random,products=9){
  const kinds=shuffle(Array.from({length:products},(v,k)=>k),random).slice(0,stage.kinds),bag=[];
  // A product fills a row of its shelf (half the places) or, for a double load, the whole shelf: shelves end tidy.
  kinds.forEach((kind,n)=>{const count=n<stage.doubles?BELT_PLACES:BELT_PLACES/2;for(let k=0;k<count;k++)bag.push(kind);});
  const runs=list=>list.some((k,i)=>i>1&&list[i-1]===k&&list[i-2]===k);
  let order=shuffle(bag.slice(),random);for(let n=0;n<60&&runs(order);n++)order=shuffle(bag.slice(),random);
  let at=.7;const items=order.map((kind,i)=>{const it={kind,at};at+=lerp(stage.gap[0],stage.gap[1],i/(order.length-1));return it;});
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
