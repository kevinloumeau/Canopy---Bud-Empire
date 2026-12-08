import test from 'node:test';import assert from 'node:assert/strict';
import {BELT_STAGES,BELT_PLACES,beltStageIndex,beltPlan,beltStart,beltFits,beltPlace,beltStars,beltRun,itemAt,beltLength,PAY_SECONDS,restockPay,DELIVERY_FIRST,DELIVERY_EVERY,DELIVERY_WAITS,migrateRestock,tickDelivery,deliveryDone} from '../src/restock-belt.js';
// A small seeded generator, so a failing delivery can be found again.
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
test('any miss costs a star, and the rack grows with deliveries done',()=>{assert.deepEqual([0,1,2,3,9].map(beltStars),[3,2,2,1,1]);assert.deepEqual([0,1,2,3,7,99].map(beltStageIndex),[0,1,1,2,3,3]);});
test('a delivery fits the rack: every product has a shelf and every shelf ends full',()=>{
  BELT_STAGES.forEach((stage,s)=>{assert.ok(stage.kinds===stage.bins&&stage.bins%2===0);for(let n=0;n<200;n++){const plan=beltPlan(stage,seeded(s*555+n+1),15),state=beltStart(plan),end=beltLength(plan);
    assert.equal(new Set(plan.items.map(it=>it.kind)).size,stage.kinds);assert.ok(plan.items.every(it=>it.kind>=0&&it.kind<15));assert.ok(end>14&&end<36,'stage '+s+' lasts '+end.toFixed(1));
    plan.items.forEach((it,i)=>{if(i)assert.ok(it.at>plan.items[i-1].at);const own=state.kind.indexOf(it.kind),bin=own>=0?own:state.kind.indexOf(-1);assert.ok(beltPlace(plan,state,i,bin));});
    assert.ok(state.fill.every(f=>f===BELT_PLACES),'every shelf ends full');}});});
test('a product keeps to its own shelf',()=>{
  const plan=beltPlan(BELT_STAGES[1],seeded(9)),state=beltStart(plan),a=plan.items[0].kind,other=plan.items.findIndex(it=>it.kind!==a),same=plan.items.findIndex((it,i)=>i>0&&it.kind===a);
  assert.ok(beltPlace(plan,state,0,2));assert.ok(!beltFits(plan,state,other,2),'taken');assert.ok(!beltFits(plan,state,same,0),'it already has a shelf');assert.ok(beltFits(plan,state,same,2));assert.ok(beltFits(plan,state,other,0));
  assert.ok(!beltPlace(plan,state,other,2));assert.deepEqual(state.fill,[0,0,1,0]);assert.equal(BELT_PLACES,3);});
test('items ride the belt in order and never pass each other',()=>{
  BELT_STAGES.forEach((stage,s)=>{const plan=beltPlan(stage,seeded(s+5)),end=beltLength(plan);
    assert.equal(itemAt(plan,0,0),-1);assert.ok(itemAt(plan,plan.items.length-1,end)>=1-1e-9);
    for(let t=0;t<end;t+=.5){assert.ok(beltRun(plan,t+.5)>beltRun(plan,t));for(let i=1;i<plan.items.length;i++)if(itemAt(plan,i,t)>=0)assert.ok(itemAt(plan,i-1,t)>itemAt(plan,i,t));}});});
test('pay is seconds of income by stars, never under $100',()=>{
  assert.deepEqual([1,2,3].map(s=>restockPay(1000,s)),PAY_SECONDS.map(s=>s*1000));
  assert.equal(restockPay(0,3),100);assert.equal(restockPay(NaN,1),100);assert.equal(restockPay(1000,9),90000);});
test('the delivery clock: first after four played minutes, a chip that waits two, then one every ten',()=>{
  const r=migrateRestock(null);assert.deepEqual(r,{done:0,next:DELIVERY_FIRST,left:0,told:false});
  assert.equal(tickDelivery(r,DELIVERY_FIRST-1),'');assert.equal(tickDelivery(r,0),'');assert.equal(tickDelivery(r,5),'here');assert.equal(r.left,DELIVERY_WAITS);
  assert.equal(tickDelivery(r,60,true),'','held while its card is open');assert.equal(r.left,DELIVERY_WAITS);
  assert.equal(tickDelivery(r,DELIVERY_WAITS-1),'');assert.equal(tickDelivery(r,5),'gone');assert.deepEqual(r,{done:0,next:DELIVERY_EVERY,left:0,told:false});
  tickDelivery(r,DELIVERY_EVERY);assert.equal(r.left,DELIVERY_WAITS);deliveryDone(r);assert.deepEqual(r,{done:1,next:DELIVERY_EVERY,left:0,told:false});
  assert.deepEqual(migrateRestock({done:'x',next:-5,left:1e9}),{done:0,next:0,left:DELIVERY_WAITS,told:false});assert.deepEqual(migrateRestock({done:3.7,next:99,left:0,told:true}),{done:3,next:99,left:0,told:true});});
