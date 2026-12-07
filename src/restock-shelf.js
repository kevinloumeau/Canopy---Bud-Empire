// Stock the shelves (Kevin, 2026-12-06: "a storage back room shelving unit with a line of products, accessories";
// 2026-12-07: no ghost items, then "rethink stock shelves game play"). A steel rack of empty bins in different widths,
// and a delivery of baskets on the floor. Nothing is labelled: you choose. Drag a basket onto a bin and it pours in
// until the bin is full or the basket is empty. A bin holds one product; small things sit one to a place, bulky ones
// (boxes, totes, cartons, bags) take two. Tap a stocked bin to send it back to its basket, so there are no dead ends.
// Done when the whole delivery is on the rack. Faster keeps more stars.
//
// Pure rules: restock-shelf-ui.js draws it. A deal is {stage,trays,baskets}: each tray {shelf,cols,home}, each basket
// {kind,count}. `kind` is an index into the product pictures.

// How it grows with restocks done: each shelf is a list of bin widths (a shelf is 6 wide, a bin is two rows deep),
// `kinds` is how many baskets arrive and `bulky` how many of them are two-place products.
export const SHELF_STAGES=[{shelves:[[3,3],[6]],kinds:3,bulky:0},{shelves:[[2,4],[3,3],[6]],kinds:3,bulky:1},{shelves:[[2,2,2],[4,2],[3,3]],kinds:4,bulky:1},{shelves:[[2,2,2],[4,2],[3,3]],kinds:4,bulky:2}];
export const SHELF_DEPTH=2;
// Which products are bulky, by their place in restock-shell.js PRODUCTS: box, tote, carton, bag.
export const SHELF_BULKY=[4,5,7,8],SHELF_SMALL=[0,1,2,3,6];
export const shelfSize=kind=>SHELF_BULKY.includes(kind)?2:1;
export const shelfHolds=(tray,kind)=>Math.floor(tray.cols/shelfSize(kind))*SHELF_DEPTH;
export function shelfStageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
function shuffle(list,random){for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
// Deals from a finished rack backwards: every product is given at least one bin (bulky ones only even-width bins, so
// their rows sit flush), the bins left over go to any product that suits them, and each basket holds exactly what its
// bins take. `home` on each tray is that answer; the player is free to find another.
export function shelfDeal(stage,random=Math.random){
  const trays=[];stage.shelves.forEach((row,shelf)=>row.forEach(cols=>trays.push({shelf,cols,home:-1})));
  const kinds=shuffle(SHELF_BULKY.slice(),random).slice(0,stage.bulky).concat(shuffle(SHELF_SMALL.slice(),random).slice(0,stage.kinds-stage.bulky));
  const free=even=>shuffle(trays.map((t,i)=>i).filter(i=>trays[i].home<0&&(!even||trays[i].cols%2===0)),random);
  kinds.forEach(kind=>{trays[free(shelfSize(kind)===2)[0]].home=kind;});
  free(false).forEach(i=>{const suits=kinds.filter(kind=>shelfSize(kind)===1||trays[i].cols%2===0);trays[i].home=suits[Math.floor(random()*suits.length)];});
  const baskets=shuffle(kinds.slice(),random).map(kind=>({kind,count:trays.reduce((sum,t)=>sum+(t.home===kind?shelfHolds(t,kind):0),0)}));
  return {stage,trays,baskets};}
// A game in play: what each bin holds (-1: empty) and how many, and what is left in each basket.
export function shelfStart(deal){return {kind:deal.trays.map(()=>-1),fill:deal.trays.map(()=>0),left:deal.baskets.map(b=>b.count)};}
// Pours basket `basket` into bin `tray`. Returns how many went in: 0 when the basket is empty or the bin is full,
// -1 when the bin already holds something else.
export function shelfPour(deal,state,basket,tray){const b=deal.baskets[basket],t=deal.trays[tray];if(!b||!t)return 0;
  if(state.kind[tray]>=0&&state.kind[tray]!==b.kind)return -1;
  const moved=Math.min(shelfHolds(t,b.kind)-state.fill[tray],state.left[basket]);if(moved<=0)return 0;
  state.kind[tray]=b.kind;state.fill[tray]+=moved;state.left[basket]-=moved;return moved;}
// Sends everything in bin `tray` back to its basket. Returns how many went back.
export function shelfBack(deal,state,tray){const kind=state.kind[tray],n=state.fill[tray]||0;if(kind===undefined||kind<0)return 0;
  state.left[deal.baskets.findIndex(b=>b.kind===kind)]+=n;state.kind[tray]=-1;state.fill[tray]=0;return n;}
export const shelfDone=(deal,state)=>state.left.every(n=>n===0);
// The clock: a third of the meter is 6 s plus 2.5 s a bin.
export function shelfTimes(trays){const three=6+2.5*trays;return {three,two:three*2,total:three*3};}
export function shelfStars(elapsed,trays){const t=shelfTimes(trays);return elapsed<=t.three?3:elapsed<=t.two?2:1;}
