import test from 'node:test';import assert from 'node:assert/strict';
import {RUSH_STAGES,rushStageIndex,rushPlan,beltRun,itemAt,rushLength,rushStars,rushBars} from '../src/restock-rush.js';
import {PACK_STAGES,packStageIndex,packDeal,emptyBoard,fits,place,lift,packed,packTimes,packStars} from '../src/restock-pack.js';
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
test('a rush delivery uses every bin, never three of a kind in a row, and comes in order',()=>{
  RUSH_STAGES.forEach((stage,s)=>{for(let n=0;n<200;n++){const plan=rushPlan(stage,seeded(s*999+n+1)),items=plan.items;
    assert.equal(items.length,stage.count);
    for(let k=0;k<stage.bins;k++)assert.ok(items.some(it=>it.kind===k),'bin '+k+' gets something');
    items.forEach((it,i)=>{assert.ok(it.kind>=0&&it.kind<stage.bins);if(i)assert.ok(it.at>items[i-1].at);
      if(i>1)assert.ok(!(it.kind===items[i-1].kind&&it.kind===items[i-2].kind),'three in a row at '+i);});}});});
test('items ride the belt in order and the round lasts about 20 seconds',()=>{
  RUSH_STAGES.forEach((stage,s)=>{const plan=rushPlan(stage,seeded(s+5)),end=rushLength(plan);
    assert.ok(end>16&&end<28,'stage '+s+' lasts '+end.toFixed(1));
    assert.equal(itemAt(plan,0,0),-1,'not on yet');assert.ok(Math.abs(itemAt(plan,0,plan.items[0].at))<1e-9);
    for(let t=0;t<=end;t+=.25){let prev=Infinity;plan.items.forEach((it,i)=>{const p=itemAt(plan,i,t);if(p<0)return;assert.ok(p<prev,'no overtaking');prev=p;});assert.ok(beltRun(plan,t+.25)>beltRun(plan,t));}
    assert.ok(itemAt(plan,stage.count-1,end)>=1-1e-9,'the last item is off by the end');
    // The front item always gets at least 0.6 s as the only thing to decide before the next one is level with it.
    const cross=1/stage.speed[1];assert.ok(cross>2.4,'an item is on the belt at least 2.4 s: '+cross.toFixed(2));});});
test('rush stars come from misses',()=>{
  assert.deepEqual([0,1,2,4,5,30].map(rushStars),[3,3,2,2,1,1]);
  assert.deepEqual(rushBars(0),[1,1,1]);assert.deepEqual(rushBars(1),[1,1,.5]);assert.deepEqual(rushBars(2),[1,1,0]);assert.deepEqual(rushBars(5),[1,0,0]);
  assert.deepEqual([0,1,2,3,7,99].map(rushStageIndex),[0,1,1,2,3,3]);});
test('every pack deal covers the rack with trays of one to four cubbies that fit at home',()=>{
  PACK_STAGES.forEach((stage,s)=>{for(let n=0;n<300;n++){const deal=packDeal(stage,seeded(s*777+n+1)),board=emptyBoard(deal);
    assert.equal(deal.pieces.length,stage.pieces);assert.equal(deal.pieces.reduce((t,p)=>t+p.cells.length,0),stage.cols*stage.rows);
    assert.ok(deal.pieces.filter(p=>p.cells.length===1).length<=1,'at most one single');
    deal.pieces.forEach(p=>{assert.ok(p.cells.length>=1&&p.cells.length<=4&&p.w<=3&&p.h<=3);
      assert.ok(p.cells.some(c=>c[0]===0)&&p.cells.some(c=>c[1]===0),'measured from its own corner');
      // Every cubby of a tray touches another of its own.
      if(p.cells.length>1)p.cells.forEach(([x,y])=>assert.ok(p.cells.some(([a,b])=>Math.abs(a-x)+Math.abs(b-y)===1)));
      assert.equal(place(deal,board,p,p.home[0],p.home[1]),true);});
    assert.equal(packed(board),true);}});});
test('a tray only goes where it fits, and can be lifted again',()=>{
  const deal={cols:3,rows:2,pieces:[{id:0,cells:[[0,0],[1,0],[0,1]],w:2,h:2,home:[0,0]},{id:1,cells:[[1,0],[0,1],[1,1]],w:2,h:2,home:[1,0]}]},board=emptyBoard(deal);
  assert.equal(fits(deal,board,deal.pieces[0],2,0),false,'off the side');assert.equal(fits(deal,board,deal.pieces[0],0,1),false,'off the bottom');
  assert.equal(place(deal,board,deal.pieces[0],1,0),true);assert.equal(fits(deal,board,deal.pieces[1],1,0),false,'overlaps');
  assert.equal(place(deal,board,deal.pieces[0],0,0),true,'moves over its own cubbies');assert.equal(board.filter(v=>v===0).length,3);
  assert.equal(place(deal,board,deal.pieces[1],1,0),true);assert.equal(packed(board),true);lift(board,1);assert.equal(packed(board),false);});
test('pack stars fall with the clock but never under one',()=>{
  assert.deepEqual(packTimes(6),{three:27,two:54,total:81});assert.deepEqual([0,27,27.1,54,54.1,900].map(e=>packStars(e,6)),[3,3,2,2,1,1]);
  assert.deepEqual([0,1,2,3,7,99].map(packStageIndex),[0,1,1,2,3,3]);});
import {SHELF_STAGES,shelfDeal,shelfStart,shelfPour,shelfBack,shelfDone,shelfSize,shelfHolds,shelfStars,shelfTimes} from '../src/restock-shelf.js';
test('a shelf delivery fits the rack exactly the way it was dealt',()=>{
  SHELF_STAGES.forEach((stage,s)=>{for(let n=0;n<200;n++){const deal=shelfDeal(stage,seeded(s*777+n+1)),state=shelfStart(deal);
    assert.equal(deal.baskets.length,stage.kinds);assert.equal(new Set(deal.baskets.map(b=>b.kind)).size,stage.kinds);
    assert.equal(deal.baskets.filter(b=>shelfSize(b.kind)===2).length,stage.bulky);
    deal.trays.forEach((t,i)=>{assert.ok(t.home>=0);if(shelfSize(t.home)===2)assert.equal(t.cols%2,0,'bulky rows sit flush');
      assert.equal(shelfPour(deal,state,deal.baskets.findIndex(b=>b.kind===t.home),i),shelfHolds(t,t.home));});
    assert.ok(shelfDone(deal,state));}});});
test('a bin holds one product, takes what fits, and can be sent back',()=>{
  const deal=shelfDeal(SHELF_STAGES[2],seeded(3)),state=shelfStart(deal),total=deal.baskets[0].count;
  const moved=shelfPour(deal,state,0,0);assert.ok(moved>0&&moved<=shelfHolds(deal.trays[0],deal.baskets[0].kind));assert.equal(state.left[0],total-moved);
  assert.equal(shelfPour(deal,state,1,0),-1);assert.equal(state.left[1],deal.baskets[1].count);
  assert.equal(shelfBack(deal,state,0),moved);assert.equal(state.left[0],total);assert.equal(state.kind[0],-1);assert.ok(!shelfDone(deal,state));
  const t=shelfTimes(5);assert.deepEqual([0,t.three,t.three+.1,t.two,t.two+.1,999].map(e=>shelfStars(e,5)),[3,3,2,2,1,1]);});
import {BELT_STAGES,BELT_PLACES,beltPlan,beltStart,beltFits,beltPlace,beltStars} from '../src/restock-belt.js';
test('belt stars: any miss costs a star',()=>{assert.deepEqual([0,1,2,3,9].map(beltStars),[3,2,2,1,1]);});
test('a belt delivery fits the rack: every product has a bin and no bin overflows',()=>{
  BELT_STAGES.forEach((stage,s)=>{assert.ok(stage.kinds===stage.bins&&stage.bins%2===0);for(let n=0;n<200;n++){const plan=beltPlan(stage,seeded(s*555+n+1)),state=beltStart(plan),end=rushLength(plan);
    assert.equal(new Set(plan.items.map(it=>it.kind)).size,stage.kinds);assert.ok(end>14&&end<36,'stage '+s+' lasts '+end.toFixed(1));
    plan.items.forEach((it,i)=>{if(i)assert.ok(it.at>plan.items[i-1].at);const own=state.kind.indexOf(it.kind),bin=own>=0?own:state.kind.indexOf(-1);assert.ok(beltPlace(plan,state,i,bin));});
    assert.ok(state.fill.every(f=>f===BELT_PLACES||f===BELT_PLACES/2),'every shelf ends with a full row or two');assert.equal(state.fill.filter(f=>f===BELT_PLACES).length,stage.doubles);}});});
test('on the belt rack a product keeps to its own bin',()=>{
  const plan=beltPlan(BELT_STAGES[1],seeded(9)),state=beltStart(plan),a=plan.items[0].kind,other=plan.items.findIndex(it=>it.kind!==a),same=plan.items.findIndex((it,i)=>i>0&&it.kind===a);
  assert.ok(beltPlace(plan,state,0,2));assert.ok(!beltFits(plan,state,other,2),'taken');assert.ok(!beltFits(plan,state,same,0),'it already has a bin');assert.ok(beltFits(plan,state,same,2));assert.ok(beltFits(plan,state,other,0));
  assert.ok(!beltPlace(plan,state,other,2));assert.deepEqual(state.fill,[0,0,1,0]);});
