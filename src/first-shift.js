// The first shift (Kevin, 2026-12-08, picked from a breakdown of how Monopoly Go scripts a new player's first session:
// "to hook a new player, you have to let them taste a win"). The first minutes after a new shop opens are authored so
// the good things all happen in one sitting, in the open and with nothing rigged against the player afterwards:
//
//   0:45  the first big spender walks in (otherwise up to three minutes away)
//   2:30  the first delivery pulls up (otherwise four minutes in), on the easiest rack
//   any   the first lucky spin is a Welcome spin that says it lands the jackpot, and does (spin.js)
//   4:00+ once all three are done, or at 8:00 whatever happened, a "First shift done" card adds it up and hands over a
//         boost. That card is the session's high point, so later moments (the rating ask) hang off its close.
//
// Pure: main.js keeps it in the save as state.firstShift, sends the spender and the delivery when a cue comes back, and
// shows the card. A save that had already opened its shop before this existed starts with the shift done.
export const FIRST_SHIFT={spender:45,delivery:150,least:240,ends:480,gift:1};
export function freshFirstShift(){return {t:0,from:0,sold:0,cued:{spender:false,delivery:false},spender:false,delivery:0,spin:'',done:false};}
const num=(v,lo,hi,d)=>Number.isFinite(Number(v))?Math.min(hi,Math.max(lo,Number(v))):d;
// `opened`: the save being read had its shop open already. Without a first shift of its own that is an older player,
// who is past all this.
export function migrateFirstShift(old,opened){const s=freshFirstShift();
  if(!old||typeof old!=='object'){s.done=!!opened;return s;}
  s.t=num(old.t,0,1e7,0);s.from=num(old.from,0,Number.MAX_VALUE,0);s.sold=Math.floor(num(old.sold,0,1e12,0));
  s.cued={spender:!!(old.cued&&old.cued.spender),delivery:!!(old.cued&&old.cued.delivery)};
  s.spender=old.spender===true;s.delivery=Math.floor(num(old.delivery,0,3,0));s.spin=typeof old.spin==='string'?old.spin.slice(0,40):'';s.done=old.done===true;return s;}
// The shop just opened: where the shift's earnings and bags count from.
export function startFirstShift(s,lifetime,sold){if(s.done||s.t>0)return;s.from=Math.max(0,lifetime||0);s.sold=Math.max(0,Math.floor(sold||0));}
// Runs the shift's clock by `dt` played seconds and returns the cues that came due, each once: 'spender', 'delivery'.
export function tickFirstShift(s,dt){if(s.done||!(dt>0))return [];s.t+=dt;const cues=[];
  if(!s.cued.spender&&s.t>=FIRST_SHIFT.spender){s.cued.spender=true;cues.push('spender');}
  if(!s.cued.delivery&&s.t>=FIRST_SHIFT.delivery){s.cued.delivery=true;cues.push('delivery');}
  return cues;}
// Every beat the player can still do is done. `spinOpen`: a Welcome spin is still waiting (an install that has spun
// before, say after Start over, has none, and the shift does not wait for it).
export function beatsDone(s,spinOpen){return s.spender&&s.delivery>0&&(!!s.spin||!spinOpen);}
// Time for the card: after the least time with every beat done, or at the end whatever happened.
export function recapDue(s,spinOpen){return !s.done&&(s.t>=FIRST_SHIFT.ends||s.t>=FIRST_SHIFT.least&&beatsDone(s,spinOpen));}
// What the card shows: bags sold and cash earned since the doors opened.
export function recapTotals(s,lifetime,sold){return {bags:Math.max(0,Math.floor((sold||0)-s.sold)),cash:Math.max(0,(lifetime||0)-s.from)};}
