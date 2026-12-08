// The strain album: twelve cards, one for each strain in each type it sells as (flower, pre-rolls, edibles), in four
// sets of three, one set per strain. A card comes with every delivery stocked and every lucky spin. A finished set
// pays 30 minutes of sales, a full album pays the jackpot (4 hours of sales and a boost) and a new album starts.
// The rule that makes it fair, and the opposite of albums that hold the last stickers back: when a set is one card
// short, the next card IS that card. Before that a card is new 7 times in 10, never two repeats in a row, and a
// repeat still pays two minutes of sales. All pure; main.js owns the state (state.store.album) and pays.
export const ALBUM_SETS=4,ALBUM_TYPES=3,ALBUM_CARDS=ALBUM_SETS*ALBUM_TYPES;
export const NEW_ODDS=.7,SET_MINUTES=30,ALBUM_MINUTES=240,ALBUM_TOKENS=1,REPEAT_MINUTES=2;
export const cardId=(set,type)=>set+'-'+type;
export const CARD_IDS=Array.from({length:ALBUM_CARDS},(_,i)=>cardId(Math.floor(i/ALBUM_TYPES),i%ALBUM_TYPES));
export const cardSet=id=>Number(String(id).split('-')[0]);
export const cardType=id=>Number(String(id).split('-')[1]);
export const setCards=set=>CARD_IDS.filter(id=>cardSet(id)===set);

// have: the cards in the album. fresh: cards not looked at yet (they wear a "new" mark until the album is opened).
// paid: sets already paid. repeat: the last card was a repeat. done: albums finished. cards: every card ever dealt.
export function freshAlbum(){return {have:[],fresh:[],paid:[],repeat:false,done:0,cards:0};}
export function migrateAlbum(old){
  const a=freshAlbum();if(!old||typeof old!=='object')return a;
  const ids=list=>(Array.isArray(list)?list:[]).filter((id,i,all)=>CARD_IDS.includes(id)&&all.indexOf(id)===i);
  a.have=ids(old.have);a.fresh=ids(old.fresh).filter(id=>a.have.includes(id));
  a.paid=(Array.isArray(old.paid)?old.paid:[]).filter((s,i,all)=>Number.isInteger(s)&&s>=0&&s<ALBUM_SETS&&all.indexOf(s)===i&&setCards(s).every(id=>a.have.includes(id)));
  a.repeat=old.repeat===true;
  a.done=Number.isFinite(old.done)?Math.max(0,Math.min(9999,Math.floor(old.done))):0;
  a.cards=Number.isFinite(old.cards)?Math.max(a.have.length,Math.min(1e6,Math.floor(old.cards))):a.have.length;
  return a;
}
export const missing=a=>CARD_IDS.filter(id=>!a.have.includes(id));
export const setCount=(a,set)=>setCards(set).filter(id=>a.have.includes(id)).length;
export const setDone=(a,set)=>setCount(a,set)===ALBUM_TYPES;
export const albumFull=a=>a.have.length>=ALBUM_CARDS;
// The card a set is waiting for, when it is one short: the next card dealt. The fullest album's first such set wins.
export function owedCard(a){
  for(let s=0;s<ALBUM_SETS;s++){const left=setCards(s).filter(id=>!a.have.includes(id));if(left.length===1)return left[0];}
  return null;
}
// Which card comes next. r and pick are two random numbers in [0,1). Nothing is changed here.
export function drawCard(a,r,pick){
  const left=missing(a),at=(list,p)=>list[Math.min(list.length-1,Math.floor(Math.max(0,p)*list.length))];
  if(!left.length)return {id:at(a.have,pick),isNew:false,owed:false};
  const owed=owedCard(a);if(owed)return {id:owed,isNew:true,owed:true};
  if(!a.have.length||a.repeat||r<NEW_ODDS)return {id:at(left,pick),isNew:true,owed:false};
  return {id:at(a.have,pick),isNew:false,owed:false};
}
// Puts a drawn card in the album. Returns what happened: {id,isNew,set (a set this card finished, or null),full}.
export function addCard(a,draw){
  a.cards++;a.repeat=!draw.isNew;
  if(!draw.isNew)return {id:draw.id,isNew:false,set:null,full:false};
  if(!a.have.includes(draw.id))a.have.push(draw.id);
  if(!a.fresh.includes(draw.id))a.fresh.push(draw.id);
  const s=cardSet(draw.id),closed=setDone(a,s)&&!a.paid.includes(s);
  if(closed)a.paid.push(s);
  return {id:draw.id,isNew:true,set:closed?s:null,full:albumFull(a)};
}
export function dealCard(a,r,pick){return addCard(a,drawCard(a,r,pick));}
// Opening the album looks at the new cards.
export function lookAt(a){const had=a.fresh.length;a.fresh=[];return had;}
// A full album is collected for the jackpot and the next album starts empty.
export function collectAlbum(a){
  if(!albumFull(a))return false;
  a.have=[];a.fresh=[];a.paid=[];a.repeat=false;a.done++;return true;
}
// Rewards in dollars at today's income (per second), never less than a token amount.
const pay=(income,minutes,least)=>Math.max(least,Math.round((income||0)*minutes*60));
export const setPay=income=>pay(income,SET_MINUTES,100);
export const albumPay=income=>pay(income,ALBUM_MINUTES,500);
export const repeatPay=income=>pay(income,REPEAT_MINUTES,20);
// The set nearest to done that isn't finished (ties go to the first), for the one line that says what comes next.
export function nearestSet(a){
  let best=-1,most=-1;
  for(let s=0;s<ALBUM_SETS;s++){const n=setCount(a,s);if(n<ALBUM_TYPES&&n>most){most=n;best=s;}}
  return best<0?null:{set:best,count:most};
}
