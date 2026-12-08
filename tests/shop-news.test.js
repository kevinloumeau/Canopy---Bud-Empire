import test from 'node:test';import assert from 'node:assert/strict';
import {NEWS_MAX,NEWS_GAP,NEWS_KINDS,NEWS_ORDER,freshNews,migrateNews,planNews,leaveNews,settleNews,newsPay,newsReminders} from '../src/shop-news.js';
const T=1.8e12,H=3600000;
test('news comes every three to four hours, three at most, the kinds taking turns',()=>{
  for(const left of [T,T+1234567,T+86400000*3]){const plan=planNews(left);assert.equal(plan.length,NEWS_MAX);let at=left;
    plan.forEach((p,i)=>{const gap=p.at-at;assert.ok(gap>=NEWS_GAP[0]&&gap<NEWS_GAP[1],'gap '+gap/H);at=p.at;assert.equal(p.kind,NEWS_ORDER[i]);assert.ok(p.who>=0&&p.who<25);});}
  assert.deepEqual(planNews(T),planNews(T),'one leaving time, one plan');assert.equal(planNews(T,1)[0].kind,NEWS_ORDER[1],'the turn carries on from the last time away');});
test('coming back pays only what has happened, and each event once',()=>{const n=freshNews(),plan=leaveNews(n,T);
  assert.deepEqual(settleNews(migrateNews(JSON.parse(JSON.stringify(n))),T,T+2.9*H),[],'nothing before three hours');
  const back=migrateNews(JSON.parse(JSON.stringify(n))),due=settleNews(back,T,plan[1].at+1);
  assert.deepEqual(due,plan.slice(0,2));assert.deepEqual(back.plan,[]);assert.equal(back.count,2);
  assert.deepEqual(settleNews(back,T,T+48*H).map(p=>p.kind),[NEWS_ORDER[2],NEWS_ORDER[0],NEWS_ORDER[1]],'a later look works a new plan out; the old one is gone');});
test('a game closed without a plan gets the plan of the time it was last seen',()=>{const n=freshNews();
  assert.deepEqual(settleNews(n,T,T+5*H),planNews(T).filter(p=>p.at<=T+5*H));
  const stale=freshNews();leaveNews(stale,T-86400000);assert.deepEqual(settleNews(stale,T,T+5*H),planNews(T).filter(p=>p.at<=T+5*H),'a plan from another day is not used');});
test('a week away still brings three tiles, not forty',()=>{const n=freshNews();leaveNews(n,T);assert.equal(settleNews(n,T,T+7*24*H).length,NEWS_MAX);});
test('each kind pays minutes of sales and never under $100',()=>{
  assert.equal(newsPay('vip',100),60000);assert.equal(newsPay('order',100),48000);assert.equal(newsPay('regulars',100),30000);
  assert.equal(newsPay('vip',0),100);assert.equal(newsPay('nope',100),0);
  assert.ok(NEWS_ORDER.reduce((t,k)=>t+NEWS_KINDS[k].seconds,0)<=1500,'a full time away adds under 25 minutes of sales');});
test('the first two news items become notifications named for their guest',()=>{const plan=planNews(T),names=['Remy','Jules','Morgan'];
  const r=newsReminders(plan,names);assert.equal(r.length,2);assert.equal(r[0].at,plan[0].at);
  assert.equal(r[0].title,names[plan[0].who%3]+' left a VIP tip');assert.match(r[1].title,/placed a big order$/);assert.ok(r.every(x=>x.body.length>10));});
test('saved news is cleaned',()=>{assert.deepEqual(migrateNews(null),freshNews());
  const m=migrateNews({left:'x',count:-3,plan:[{at:T,kind:'vip',who:3},{at:T,kind:'heist',who:1},{kind:'vip'},null]});
  assert.deepEqual(m,{left:0,count:0,plan:[{at:T,kind:'vip',who:3}]});});
