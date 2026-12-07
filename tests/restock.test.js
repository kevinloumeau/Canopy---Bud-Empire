import test from 'node:test';import assert from 'node:assert/strict';
import {STAGES,stageIndex,stageFor,solvedLayout,cloneLayout,settled,left,solved,shelfDone,canMove,move,solve,deal,starTimes,starsAt,PAY_SECONDS,restockPay} from '../src/restock.js';
// A small seeded generator, so a failing deal can be found again.
const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
test('tidy shelves are solved, and one jar on the cart is one move from it',()=>{
  const l=solvedLayout(STAGES[0]);assert.equal(solved(l),true);assert.equal(left(l),0);
  assert.equal(move(l,0,3),true);assert.equal(left(l),1);assert.equal(shelfDone(l,0),false);assert.equal(shelfDone(l,1),true);
  assert.deepEqual(solve(l),[[3,0]]);});
test('a jar only moves from a bay that has one to another with room',()=>{
  const l=solvedLayout(STAGES[0]);assert.equal(canMove(l,0,1),false,'shelf 1 is full');assert.equal(canMove(l,3,0),false,'the cart is empty');assert.equal(canMove(l,0,0),false);
  move(l,0,3);move(l,1,3);assert.equal(canMove(l,2,3),false,'the cart holds two');assert.equal(move(l,2,3),false);assert.equal(canMove(l,3,0),true);});
test('settled counts home jars from the bottom up to the first stranger',()=>{
  const l={kinds:3,caps:[3,3,3,2],bays:[[0,0,1],[1,0],[2,2,2],[1]]};
  assert.equal(settled(l,0),2);assert.equal(settled(l,1),1);assert.equal(settled(l,2),3);assert.equal(settled(l,3),0);assert.equal(left(l),3);});
test('every deal is messy enough, has no finished shelf, and can be put right in par moves',()=>{
  STAGES.forEach((stage,s)=>{for(let n=0;n<150;n++){const {layout,par}=deal(stage,seeded(s*1000+n+1));
    assert.ok(left(layout)>=stage.mess,'mess');assert.ok(!layout.bays.some((b,i)=>shelfDone(layout,i)),'no shelf done at the start');
    layout.bays.forEach((b,i)=>assert.ok(b.length<=layout.caps[i]));
    assert.equal(layout.bays.flat().length,stage.kinds*stage.cap);
    const path=solve(layout),l=cloneLayout(layout);assert.ok(path,'solvable');assert.equal(path.length,par);
    path.forEach(([a,b])=>assert.equal(move(l,a,b),true));assert.equal(solved(l),true);
    assert.ok(par>=stage.mess&&par<=stage.mess*3,'par '+par+' for mess '+stage.mess);}});});
test('the puzzle grows with restocks done',()=>{
  assert.deepEqual([0,1,2,3,6,7,50].map(stageIndex),[0,1,1,2,2,3,3]);assert.equal(stageFor(-3),STAGES[0]);assert.equal(stageFor('x'),STAGES[0]);});
test('stars fall with the clock but never under one',()=>{
  const t=starTimes(10);assert.equal(t.three,19);assert.equal(t.two,38);assert.equal(t.total,57);
  assert.deepEqual([0,19,19.1,38,38.1,500].map(e=>starsAt(e,10)),[3,3,2,2,1,1]);});
test('pay is seconds of income by stars, with a floor',()=>{
  assert.deepEqual([1,2,3].map(s=>restockPay(1000,s)),PAY_SECONDS.map(s=>s*1000));
  assert.equal(restockPay(0,3),100);assert.equal(restockPay(NaN,1),100);assert.equal(restockPay(1000,9),90000);});
