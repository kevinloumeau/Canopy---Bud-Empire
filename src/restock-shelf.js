// Stock the shelves (Kevin, 2026-12-06: "a storage back room shelving unit with a line of products, accessories"):
// a back room shelving unit of empty trays, each labelled on the shelf edge with what it holds (no ghost items: Kevin), and a line of delivery baskets on the
// floor, three at a time. Tap a basket, then a tray that takes it: the tray fills. An emptied basket is replaced by
// the next one in the line. Done when every tray is full. Faster keeps more stars; a wrong tray costs a little time.
//
// Pure rules: restock-shelf-ui.js draws it. A deal is {stage,trays,baskets}: each tray {shelf,cols,cap,kind}, each
// basket {kind,count}, in the order they arrive. `kind` is an index into the product pictures.

// How it grows with restocks done: each shelf is a list of tray widths (a shelf is 6 wide, a tray is two rows deep),
// and `kinds` is how many different products the delivery brings.
export const SHELF_STAGES=[{shelves:[[3,3],[6]],kinds:3},{shelves:[[2,4],[3,3],[6]],kinds:4},{shelves:[[2,2,2],[4,2],[3,3]],kinds:5},{shelves:[[2,2,2],[4,2],[3,3]],kinds:7}];
export const SHELF_FLOOR=3,SHELF_DEPTH=2,SHELF_MISS=2;
export function shelfStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
function shuffle(list,random){for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
// Every product in the delivery gets at least one tray; the trays left over go to any of them. Each basket holds
// exactly what its trays take, so the unit ends full with nothing left on the floor.
export function shelfDeal(stage,random=Math.random,products=9){
  const trays=[];stage.shelves.forEach((row,shelf)=>row.forEach(cols=>trays.push({shelf,cols,cap:cols*SHELF_DEPTH,kind:-1})));
  const kinds=shuffle(Array.from({length:products},(v,k)=>k),random).slice(0,Math.min(stage.kinds,trays.length));
  shuffle(trays.map((t,i)=>i),random).forEach((t,n)=>{trays[t].kind=n<kinds.length?kinds[n]:kinds[Math.floor(random()*kinds.length)];});
  const baskets=shuffle(kinds.slice(),random).map(kind=>({kind,count:trays.reduce((sum,t)=>sum+(t.kind===kind?t.cap:0),0)}));
  return {stage,trays,baskets};}
// A game in play: how full each tray is, what is left in each basket, which baskets stand on the floor (-1: a gap).
export function shelfStart(deal){const floor=Array.from({length:SHELF_FLOOR},(v,k)=>k<deal.baskets.length?k:-1);
  return {fill:deal.trays.map(()=>0),left:deal.baskets.map(b=>b.count),floor,next:Math.min(SHELF_FLOOR,deal.baskets.length),misses:0};}
// Pours the basket in floor place `slot` into `tray`. Returns how many went in: 0 when the tray is already full or the
// place is empty, -1 (and a miss) when the tray is for something else.
export function shelfPour(deal,state,slot,tray){const b=state.floor[slot],t=deal.trays[tray];if(b===undefined||b<0||!t)return 0;
  if(t.kind!==deal.baskets[b].kind){state.misses++;return -1;}
  const moved=Math.min(t.cap-state.fill[tray],state.left[b]);if(moved<=0)return 0;
  state.fill[tray]+=moved;state.left[b]-=moved;
  if(state.left[b]===0)state.floor[slot]=state.next<deal.baskets.length?state.next++:-1;
  return moved;}
export const shelfDone=(deal,state)=>deal.trays.every((t,i)=>state.fill[i]===t.cap);
// The clock: a third of the meter is 4 s plus 1.6 s a tray, and each wrong tray counts as SHELF_MISS seconds.
export function shelfTimes(trays){const three=4+1.6*trays;return {three,two:three*2,total:three*3};}
export function shelfStars(elapsed,trays){const t=shelfTimes(trays);return elapsed<=t.three?3:elapsed<=t.two?2:1;}
