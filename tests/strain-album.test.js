import test from 'node:test';import assert from 'node:assert/strict';
import {ALBUM_SETS,ALBUM_TYPES,ALBUM_CARDS,NEW_ODDS,CARD_IDS,cardId,cardSet,cardType,setCards,freshAlbum,migrateAlbum,missing,setCount,setDone,albumFull,owedCard,drawCard,addCard,dealCard,lookAt,collectAlbum,setPay,albumPay,repeatPay,nearestSet,SET_MINUTES,ALBUM_MINUTES,REPEAT_MINUTES} from '../src/strain-album.js';
import {freshStore,migrateStore} from '../src/store.js';
// A small seeded generator, so a run of cards is the same every time.
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
test('twelve cards in four sets of three',()=>{
  assert.equal(ALBUM_CARDS,12);assert.equal(CARD_IDS.length,12);assert.equal(new Set(CARD_IDS).size,12);
  for(let s=0;s<ALBUM_SETS;s++){assert.equal(setCards(s).length,ALBUM_TYPES);setCards(s).forEach((id,t)=>{assert.equal(cardSet(id),s);assert.equal(cardType(id),t);assert.equal(id,cardId(s,t));});}});
test('the first card is always new',()=>{for(const r of [0,.5,.99])for(const p of [0,.5,.99]){const d=drawCard(freshAlbum(),r,p);assert.equal(d.isNew,true);assert.ok(CARD_IDS.includes(d.id));}});
test('a set one card short gets that card next, whatever the roll',()=>{const a=freshAlbum();a.have=['1-0','1-2','0-0'];
  assert.equal(owedCard(a),'1-1');
  for(const r of [0,.69,.7,.999])assert.deepEqual(drawCard(a,r,.5),{id:'1-1',isNew:true,owed:true});
  const got=dealCard(a,.999,.5);assert.deepEqual(got,{id:'1-1',isNew:true,set:1,full:false});assert.ok(setDone(a,1));assert.deepEqual(a.paid,[1]);});
test('a card is new 7 times in 10 before that, and a repeat never follows a repeat',()=>{const a=freshAlbum();a.have=['0-0','1-0','2-0','3-0'];
  assert.equal(owedCard(a),null);
  assert.equal(drawCard(a,NEW_ODDS-.001,.3).isNew,true);
  const rep=drawCard(a,NEW_ODDS,.3);assert.equal(rep.isNew,false);assert.ok(a.have.includes(rep.id));
  const out=addCard(a,rep);assert.deepEqual(out,{id:rep.id,isNew:false,set:null,full:false});assert.equal(a.have.length,4);assert.equal(a.repeat,true);
  assert.equal(drawCard(a,.999,.3).isNew,true,'the card after a repeat is new');});
test('new cards are never ones already in the album',()=>{const rand=seeded(7),a=freshAlbum();
  for(let i=0;i<200&&!albumFull(a);i++){const before=a.have.slice(),d=drawCard(a,rand(),rand());
    if(d.isNew)assert.ok(!before.includes(d.id));else assert.ok(before.includes(d.id));addCard(a,d);}
  assert.ok(albumFull(a));assert.equal(missing(a).length,0);assert.deepEqual(a.paid.slice().sort(),[0,1,2,3]);});
test('an album fills in 12 to 20 cards, about 15 on average',()=>{let total=0,worst=0;const runs=2000;
  for(let k=0;k<runs;k++){const rand=seeded(k+1),a=freshAlbum();let n=0;while(!albumFull(a)){dealCard(a,rand(),rand());n++;assert.ok(n<=20,'run '+k);}
    assert.equal(a.cards,n);total+=n;worst=Math.max(worst,n);}
  const mean=total/runs;assert.ok(mean>13.5&&mean<16,'mean '+mean);assert.ok(worst<=20);});
test('every finished set is reported once, and the last card reports a full album',()=>{const rand=seeded(3),a=freshAlbum(),sets=[];let full=0;
  while(!albumFull(a)){const got=dealCard(a,rand(),rand());if(got.set!==null)sets.push(got.set);if(got.full)full++;}
  assert.deepEqual(sets.slice().sort(),[0,1,2,3]);assert.equal(full,1);});
test('a full album deals repeats until it is collected, then starts over',()=>{const a=freshAlbum();a.have=CARD_IDS.slice();a.paid=[0,1,2,3];
  const d=drawCard(a,0,.5);assert.equal(d.isNew,false);
  assert.equal(collectAlbum(a),true);assert.deepEqual(a.have,[]);assert.deepEqual(a.paid,[]);assert.equal(a.done,1);
  assert.equal(collectAlbum(a),false,'an unfinished album cannot be collected');assert.equal(a.done,1);});
test('new cards wear a mark until the album is opened',()=>{const a=freshAlbum();dealCard(a,0,0);dealCard(a,0,0);
  assert.equal(a.fresh.length,2);assert.equal(lookAt(a),2);assert.deepEqual(a.fresh,[]);assert.equal(a.have.length,2);});
test('rewards are sized in sales and never empty',()=>{
  assert.equal(setPay(10),10*SET_MINUTES*60);assert.equal(albumPay(10),10*ALBUM_MINUTES*60);assert.equal(repeatPay(10),10*REPEAT_MINUTES*60);
  assert.equal(setPay(0),100);assert.equal(albumPay(0),500);assert.equal(repeatPay(0),20);});
test('the nearest set is the fullest unfinished one',()=>{const a=freshAlbum();assert.deepEqual(nearestSet(a),{set:0,count:0});
  a.have=['2-0','2-1','0-0'];assert.deepEqual(nearestSet(a),{set:2,count:2});assert.equal(setCount(a,2),2);
  a.have=CARD_IDS.slice();assert.equal(nearestSet(a),null);});
test('a save keeps the album, drops junk, and old saves start one',()=>{
  assert.deepEqual(migrateStore({}).album,freshAlbum());assert.deepEqual(freshStore().album,freshAlbum());
  const a=migrateAlbum({have:['0-0','0-0','9-9','1-1','0-1','0-2',7],fresh:['1-1','3-0'],paid:[0,1,0,'x'],repeat:true,done:2.7,cards:3});
  assert.deepEqual(a.have,['0-0','1-1','0-1','0-2']);assert.deepEqual(a.fresh,['1-1']);assert.deepEqual(a.paid,[0],'a set is only paid if its cards are there');
  assert.equal(a.repeat,true);assert.equal(a.done,2);assert.equal(a.cards,4);
  assert.deepEqual(migrateAlbum(JSON.parse(JSON.stringify(a))),a);});
