import test from 'node:test';import assert from 'node:assert/strict';
import {RATING_MOMENTS,RATING_GAP,RATING_MAX,freshRating,migrateRating,canAsk,markAsked,createRating} from '../src/rating.js';
import {freshStore,migrateStore} from '../src/store.js';
const T=1.8e12;
test('each high point asks once, and asks keep their distance',()=>{const r=freshRating();
  assert.equal(canAsk(r,'first-shift',T),true);markAsked(r,'first-shift',T);
  assert.equal(canAsk(r,'first-shift',T+RATING_GAP*2),false,'never the same moment twice');
  assert.equal(canAsk(r,'branch',T+RATING_GAP-1),false,'too soon after the last ask');assert.equal(canAsk(r,'branch',T+RATING_GAP),true);
  assert.equal(canAsk(r,'nonsense',T+RATING_GAP),false);});
test('asking stops for good after the last moment',()=>{const r=freshRating();
  RATING_MOMENTS.forEach((m,i)=>{assert.equal(canAsk(r,m,T+i*RATING_GAP),true,m);markAsked(r,m,T+i*RATING_GAP);});
  assert.ok(r.asked.length<=RATING_MAX);RATING_MOMENTS.forEach(m=>assert.equal(canAsk(r,m,T+99*RATING_GAP),false));});
test('rating state lives in the store, so Start over and a reopen keep it, and bad data is cleaned',()=>{
  assert.deepEqual(freshStore().rating,freshRating());
  const m=migrateStore({rating:{asked:['branch','x','branch'],last:'soon'}}).rating;assert.deepEqual(m,{asked:['branch'],last:0});
  assert.deepEqual(migrateRating(null),freshRating());});
test('without the plugin nothing is asked; with it iOS gets one request',async()=>{
  assert.equal(createRating({}).available,false);assert.equal(await createRating({}).ask(),false);
  let calls=0;const win={Capacitor:{Plugins:{InAppReview:{requestReview:async()=>{calls++;}}}}},rating=createRating(win);
  assert.equal(rating.available,true);assert.equal(await rating.ask(),true);assert.equal(calls,1);
  const broken=createRating({Capacitor:{Plugins:{InAppReview:{requestReview:async()=>{throw new Error('no scene');}}}}});assert.equal(await broken.ask(),false);});
