// The back room restock (Kevin, 2026-12-07: "a mini pop up organizing puzzle game ... organizing a store BOH,
// restocking, putting products in their places"). A delivery has been shelved in a hurry: every strain has its own
// shelf, the jars are mixed up, and the delivery cart is the one spare place to park them. Lift the top jar of any
// shelf (or the cart) and put it on any shelf with room. Done when every shelf holds only its own strain.
//
// Any jar may go on any shelf with room, so a move can always be taken back and the puzzle can never dead-end: the
// skill is doing it quickly, not avoiding a trap. Faster pays more (three stars), and nothing is lost by being slow.
//
// Pure rules: restock-ui.js draws the card, main.js opens it and pays. A layout is {kinds,caps,bays}: bays[i] lists
// the jars on shelf i from the bottom up, each a strain index; shelf i < kinds is strain i's own, the last bay is the cart.

// How the puzzle grows with restocks done: strains on the shelves, jars per shelf, places on the cart, and how many
// jars start out of place (`mess`). The first one is a few moves, to teach it.
// The cart is always one place short of a shelf, so a shelf can never be emptied and its bottom jar never leaves: the
// bottom row always shows whose shelf it is, and `mess` can be at most kinds x (cap - 1).
export const STAGES=[{kinds:3,cap:3,cart:2,mess:4},{kinds:3,cap:3,cart:2,mess:6},{kinds:4,cap:3,cart:2,mess:8},{kinds:4,cap:4,cart:3,mess:11}];
export function stageIndex(done){const n=Math.max(0,Math.floor(Number(done)||0));return n<1?0:n<3?1:n<7?2:3;}
export function stageFor(done){return STAGES[stageIndex(done)];}

export function solvedLayout(stage){const bays=[];for(let i=0;i<stage.kinds;i++)bays.push(Array(stage.cap).fill(i));bays.push([]);
  return {kinds:stage.kinds,caps:bays.map((b,i)=>i<stage.kinds?stage.cap:stage.cart),bays};}
export function cloneLayout(l){return {kinds:l.kinds,caps:l.caps.slice(),bays:l.bays.map(b=>b.slice())};}
// Jars on shelf i that are already home: its own strain, counted from the bottom until the first stranger.
export function settled(l,i){if(i>=l.kinds)return 0;const b=l.bays[i];let n=0;while(n<b.length&&b[n]===i)n++;return n;}
// Jars still out of place. Each has to move at least once, so this is also the fewest moves that could be left.
export function left(l){let n=0;l.bays.forEach((b,i)=>{n+=b.length-settled(l,i)});return n;}
export function solved(l){return left(l)===0;}
export function shelfDone(l,i){return i<l.kinds&&settled(l,i)===l.caps[i];}
export function canMove(l,from,to){return from!==to&&!!l.bays[from]&&!!l.bays[to]&&l.bays[from].length>0&&l.bays[to].length<l.caps[to];}
export function move(l,from,to){if(!canMove(l,from,to))return false;l.bays[to].push(l.bays[from].pop());return true;}

// A way to finish from here, as [from,to] pairs (a short one, not always the shortest): best-first on moves made plus
// twice the moves that must still come (a jar out of place is one; a home jar sitting on a stranger is two, out and
// back). Null if `budget` layouts were looked at first. It sets how long the stars last, and is the tests' proof that
// every deal can be finished.
const key=l=>l.bays.map(b=>b.join('')).join('|');
function need(l){let n=0;l.bays.forEach((b,i)=>{const s=settled(l,i);for(let k=s;k<b.length;k++)n+=b[k]===i?2:1});return n;}
export function solve(start,budget=20000){
  const seen=new Map([[key(start),0]]),buckets=[];let looked=0,low=0;
  const push=(l,g,path)=>{const f=g+2*need(l);(buckets[f]||(buckets[f]=[])).push({l,g,path});if(f<low)low=f;};
  push(start,0,[]);
  while(low<buckets.length){const bucket=buckets[low];if(!bucket||!bucket.length){low++;continue;}
    const {l,g,path}=bucket.pop();if(solved(l))return path;if(++looked>budget)return null;
    for(let from=0;from<l.bays.length;from++){if(!l.bays[from].length)continue;
      // A settled jar never needs to move again.
      if(from<l.kinds&&settled(l,from)===l.bays[from].length)continue;
      for(let to=0;to<l.bays.length;to++){if(!canMove(l,from,to))continue;
        const next=cloneLayout(l);move(next,from,to);const k=key(next);if(seen.has(k)&&seen.get(k)<=g+1)continue;
        seen.set(k,g+1);push(next,g+1,path.concat([[from,to]]));}}}
  return null;}

// A fresh delivery: start from tidy shelves and take random moves (never straight back) until `mess` jars are out of
// place and no shelf is still finished. Made of legal moves only, so it can always be put right. `par` is the length
// of a good solution.
export function deal(stage,random=Math.random){
  for(let attempt=0;attempt<40;attempt++){const l=solvedLayout(stage);let last=null;
    for(let step=0;step<400;step++){
      if(left(l)>=stage.mess&&!l.bays.some((b,i)=>shelfDone(l,i)))break;
      const moves=[];for(let a=0;a<l.bays.length;a++)for(let b=0;b<l.bays.length;b++)if(canMove(l,a,b)&&!(last&&last[0]===b&&last[1]===a))moves.push([a,b]);
      if(!moves.length)break;last=moves[Math.min(moves.length-1,Math.floor(Math.max(0,random())*moves.length))];move(l,last[0],last[1]);}
    if(left(l)<stage.mess)continue;
    const path=solve(l);if(path&&path.length)return {layout:l,par:path.length};}
  // Never reached in practice (the tests deal thousands): a one-move puzzle rather than none.
  const l=solvedLayout(stage);move(l,0,stage.kinds);return {layout:l,par:1};}

// Stars run on the clock, from the first jar lifted: three while the first third of the meter lasts, two through the
// second, one after that for as long as it takes. A third is 4 s plus 1.5 s a move of the deal's par.
export function starTimes(par){const three=4+1.5*Math.max(1,par);return {three,two:three*2,total:three*3};}
export function starsAt(elapsed,par){const t=starTimes(par);return elapsed<=t.three?3:elapsed<=t.two?2:1;}
// What a restock pays, in seconds of the shop's income by stars (canopy reward sizing: a floor call is 10 to 28 s for
// 3 s of work, an event tip 30 to 90 s). Never under $100.
export const PAY_SECONDS=[40,60,90];
export function restockPay(income,stars){const s=PAY_SECONDS[Math.max(1,Math.min(3,stars))-1];
  return Math.max(100,Math.round(Math.max(0,Number.isFinite(income)?income:0)*s));}
