import {migrateOperations,staffLevel} from './operations.js';
import {batchSize,stationTier} from './economy.js';
const BIG=1e300; // finite guard for idle totals (same as save-guards.js)
// Persistent empire systems. Rewards never count as earned revenue.
// Counts and money alike are abbreviated past a thousand — 15.1K, 2.4M — everywhere the app shows a number.
// One number style app-wide: capital suffixes, at most three significant figures, no trailing zeros (8K, 1.5K, 40K, 4.23K).
// Past a trillion: quadrillion Qa, quintillion Qi, sextillion Sx, then Sp, Oc, No and Dc (reopened runs pass 1e15).
export const SUFFIXES=[['Dc',1e33],['No',1e30],['Oc',1e27],['Sp',1e24],['Sx',1e21],['Qi',1e18],['Qa',1e15],['T',1e12],['B',1e9],['M',1e6],['K',1e3]];
export const SUFFIX_VALUE=Object.fromEntries([['',1]].concat(SUFFIXES));
// Reads a figure written by abbr back to a number: 1.5K, 300Qa, 2,400.
export function unabbr(text){const m=/([\d.,]+)(Dc|No|Oc|Sp|Sx|Qi|Qa|[KMBT])?/.exec(text||'');return m?parseFloat(m[1].replace(/,/g,''))*SUFFIX_VALUE[m[2]||'']:0;}
export function trimZeros(text){return text.replace(/\.0+$/,'').replace(/(\.\d*[1-9])0+$/,'$1');}
export function abbr(n){
  n=Math.max(0,Number.isFinite(n)?n:0);if(n<1000)return String(Math.floor(n));
  for(const [suffix,size] of SUFFIXES)if(n>=size){const v=n/size;return trimZeros(v.toFixed(v>=100?0:v>=10?1:2))+suffix;}
  return String(Math.floor(n));
}
// The short form for tight cells such as the inventory strip: whole numbers, one decimal only under ten (1.4, 198, 4.8K, 38K).
export function abbrShort(n){
  n=Math.max(0,Number.isFinite(n)?n:0);if(n<10)return trimZeros(n.toFixed(1));if(n<1000)return String(Math.round(n));
  for(const [suffix,size] of SUFFIXES)if(n>=size){const v=n/size;return (v>=10?String(Math.round(v)):trimZeros(v.toFixed(1)))+suffix;}
  return String(Math.round(n));
}
// Whole counts with a thousands comma (22,360) and multipliers without trailing zeros (1.5×, 12.4×, 1,119×).
export function count(n){return Math.round(Number.isFinite(n)?n:0).toLocaleString('en-US');}
export function times(x){x=Number.isFinite(x)?x:0;return (x>=100?count(x):trimZeros(x.toFixed(x>=10?1:2)))+'\u00d7';}
export const DAY = 86400000;
export const HOUR = 3600000;
// Daily rewards in quarter-seconds of income (rewardScale is income over four): Day N pays about N x 6 minutes of
// income, so a week is worth coming back for (2026-11-07 review: the old week was 25 minutes in all, one goal a day).
// Day 7 also banks a 2x contract boost (DAILY_BOOST_DAY).
export const DAILY = [1500, 3000, 4500, 6000, 7500, 9000, 10500];
export const DAILY_BOOST_DAY = 7;
export const STORES = [
  {name:'Riverside', price:5000, goal:5000, rate:2, share:.05, detail:'A neighborhood shop with a steady local following.'},
  {name:'Old Town', price:150000, goal:200000, rate:9, share:.08, detail:'A boutique destination for the historic district.'},
  {name:'City Center', price:1500000, goal:2000000, rate:35, share:.13, detail:'Your flagship in the heart of the city.'},
  {name:'Desert Oasis', price:5000000, goal:8000000, rate:120, share:.2, detail:'A destination courtyard shop on the desert highway.'},
  {name:'Alpine', price:25000000, goal:40000000, rate:400, share:.32, detail:'A mountain lodge retreat among the pines.'}
];
// Optional investments keep branch levels and special projects independent.
export const STORE_PROJECTS = [
  ['Riverwalk showcases', 'Cedar checkout', 'Pollinator planters'],
  ['Brass vitrines', 'Boutique checkout', 'Heritage flower boxes'],
  ['Flagship showcases', 'Concierge checkout', 'Atrium planting'],
  ['Courtyard showcases', 'Adobe checkout', 'Cactus garden'],
  ['Timber showcases', 'Lodge checkout', 'Waterfall garden']
];
export const PROJECT_LEVELS = [2,4,7];
export const PROJECT_BONUSES = [.2,.3,.5];
export function projectCost(i,j) {return Math.round(STORES[i].price*[1.5,4,12][j]);}
export function projectBonus(p,i) {return (p.stores[i].projects||[]).reduce((sum,owned,j)=>sum+(owned?PROJECT_BONUSES[j]:0),0);}
export function buyProject(state,i,j) {
  if(!STORES[i]||!Number.isInteger(j)||j<0||j>2)return false;
  const store=state.empire.stores[i],cost=projectCost(i,j);
  if(store.level<PROJECT_LEVELS[j]||store.projects[j]||state.money<cost)return false;
  const before=storeRate(state.empire,i);state.money-=cost;store.projects[j]=true;state.empire.network.stores[i].construction=6;state.empire.network.stores[i].incomeGain=storeRate(state.empire,i)-before;recordGoal(state.empire,'invest',1);return true;
}
// Branch stars: three goals per branch. Earned stars are kept for good (they survive reopening, like badges). Any two
// open the next branch; all three add a permanent sales bonus everywhere. Targets live in this table so they are easy to
// retune: a branch serves one customer every 12 s, so each serve target is a fixed wait (150 = 30 min).
export const STAR_GOALS=[
  {kind:'served',target:[150,175,200,225,250]},
  {kind:'level',target:[10,10,10,10,10]},
  // The third star was a regular's story; with the store page down to stations and upgrades (Kevin, 2026-11-03) it asks
  // for the whole line instead: every one of the branch's six stations at its first tier, Lv 10.
  {kind:'line',target:[10,10,10,10,10]}
];
export const STAR_BONUS=.1;
// Rings after a reopen (2026-11-07 review): bronze stars above are kept for good, so from the second run on every
// tile read Done and branches opened on cash alone. Each run after the first gets a fresh ring on the same three goals,
// silver on rank 1 and gold from rank 2, with targets that keep rising with rank. The ring is what the store pages show
// and what opens the next branch; it starts empty every run. A full ring adds RING_BONUS sales for the rest of that run.
export const RING_BONUS=.05;
export const RING_NAMES=['bronze','silver','gold'];
const LINE_RINGS=[10,30,50,75];
export const ringRank=p=>Math.max(0,Math.floor(p?.prestige||0));
export const ringTier=p=>Math.min(2,ringRank(p));
export function ringTarget(kind,i,rank){
  const r=Math.max(0,Math.floor(rank||0)),base=STAR_GOALS.find(g=>g.kind===kind).target[i];
  if(kind==='served')return Math.round(base*(1+.5*Math.min(r,4)));
  if(kind==='line')return LINE_RINGS[Math.min(r,LINE_RINGS.length-1)];
  return base;
}
function starValue(p,i,kind){
  if(kind==='served')return p.stores[i].served;
  if(kind==='level')return p.stores[i].level;
  const lines=p.stores[i].lines;return p.stores[i].level&&Array.isArray(lines)&&lines.length?Math.min(...lines):0;
}
const bits=v=>[0,1,2].filter(k=>(v||0)&1<<k).length;
// The bits the store page shows: bronze stars on the first run, this run's ring after that.
const ringBits=(p,i)=>ringRank(p)?(p.runStars?.[i]||0):(p.stars?.[i]||0);
// Stars on the ring in play (what opens the next branch and what the pages show).
export const starCount=(p,i)=>bits(ringBits(p,i));
// Bronze stars, kept for good.
export const bronzeCount=(p,i)=>bits(p.stars?.[i]);
export const branchFinished=(p,i)=>bronzeCount(p,i)===3;
export const finishedBranches=p=>STORES.filter((_,i)=>branchFinished(p,i)).length;
export const ringsFinished=p=>ringRank(p)?STORES.filter((_,i)=>bits(p.runStars?.[i])===3).length:0;
export function starMultiplier(p){return 1+finishedBranches(p)*STAR_BONUS+ringsFinished(p)*RING_BONUS;}
// What a full ring on the board in play adds.
export const ringBonus=p=>ringRank(p)?RING_BONUS:STAR_BONUS;
// A branch opens once the one before it has STARS_TO_OPEN stars on the ring in play. A branch already open stays open (older saves keep their stores).
export const STARS_TO_OPEN=2;
export function branchOpenable(p,i){return i===0||p.stores[i].level>0||starCount(p,i-1)>=STARS_TO_OPEN;}
export function starStatus(p,i){
  const rank=ringRank(p),tier=ringTier(p),held=ringBits(p,i);
  return STAR_GOALS.map((g,k)=>{const target=ringTarget(g.kind,i,rank),earned=!!(held&1<<k),value=Math.min(target,starValue(p,i,g.kind));
    const title=g.kind==='served'?'Serve '+abbr(target)+' customers':g.kind==='level'?'Reach level '+target:'Every station Lv '+target;
    return {kind:g.kind,target,progress:earned?target:value,earned,title,tier:RING_NAMES[tier]};});
}
// Latches every goal met right now; returns [{store,goal}] for stars on the ring in play earned by this call so the UI
// can celebrate them (a bronze star latched quietly behind a later run's ring is not listed).
export function settleStars(p){
  const earned=[],rank=ringRank(p);
  if(!Array.isArray(p.runStars))p.runStars=STORES.map(()=>0);
  STORES.forEach((_,i)=>{if(!p.stores[i].level&&!p.stars[i])return;STAR_GOALS.forEach((g,k)=>{
    if(!(p.stars[i]&1<<k)&&starValue(p,i,g.kind)>=g.target[i]){p.stars[i]|=1<<k;if(!rank)earned.push({store:i,goal:k});}
    if(rank&&p.stores[i].level&&!(p.runStars[i]&1<<k)&&starValue(p,i,g.kind)>=ringTarget(g.kind,i,rank)){p.runStars[i]|=1<<k;earned.push({store:i,goal:k});}
  });});
  return earned;
}
// Branches serve one customer every 12 s while the game is closed too (the Customers star used to count only in the
// foreground). Adds the customers for `seconds` away to every open branch and returns how many were served in all.
export function creditOfflineServed(p,seconds){
  const away=Math.max(0,Number.isFinite(seconds)?seconds:0);let total=0;
  p.stores.forEach(s=>{if(!s.level)return;const clock=(s.serviceClock||0)+away,n=Math.floor(clock/12);s.serviceClock=clock-n*12;s.served=Math.min(Number.MAX_SAFE_INTEGER,(s.served||0)+n);total+=n;});
  return total;
}
export function nextStoreRate(p,i) {
  if(p.stores[i].level>=10)return storeRate(p,i);
  const copy={...p,stores:p.stores.map((s,j)=>j===i?{...s,level:s.level+1}:s)};
  return storeRate(copy,i);
}
export const CAREER = [
  {name:'Local favorite', goal:1000, reward:300},
  {name:'Growing roots', goal:10000, reward:1500},
  {name:'Neighborhood name', goal:50000, reward:5000},
  {name:'Across the city', goal:250000, reward:20000},
  {name:'Regional favorite', goal:1000000, reward:75000},
  {name:'Bud empire', goal:5000000, reward:300000}
];
const num = (v, fallback=0, max=Number.MAX_SAFE_INTEGER) => Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : fallback;
export function migrateProgression(raw, now=Date.now()) {
  const r=raw && typeof raw==='object' ? raw : {};
  const clock=num(r.clock, now);
  const p={network:migrateOperations(r.network),version:4, retailBoost:Math.max(1,num(r.retailBoost,1,64)), flagship:Number.isFinite(r.flagship)&&r.flagship>0?Math.min(r.flagship,BIG):0, prestige:num(r.prestige,0,999), franchise:num(r.franchise,0,6), ...prestigeShares(r), clock, activeStore:num(r.activeStore,0,STORES.length), career:num(r.career,0,CAREER.length), daily:{
    day:num(r.daily?.day,0), streak:num(r.daily?.streak,0,7)
  }, stores:STORES.map((_,i)=>({level:num(r.stores?.[i]?.level,0,10),projects:[0,1,2].map(j=>r.stores?.[i]?.projects?.[j]===true), manager:MANAGERS.some(m=>m.id===r.stores?.[i]?.manager)&&!(Array.isArray(r.stores)?r.stores:[]).slice(0,i).some(s=>s?.manager===r.stores?.[i]?.manager)?r.stores[i].manager:'none', featured:PRODUCTS.includes(r.stores?.[i]?.featured)?r.stores[i].featured:'everyday', loyalty:num(r.stores?.[i]?.loyalty,0,1000), served:num(r.stores?.[i]?.served), serviceClock:num(r.stores?.[i]?.serviceClock,0,11), lines:migrateBranchLine(r.stores?.[i]?.lines,num(r.stores?.[i]?.level,0,10))})),
  contracts:migrateContracts(r.contracts,clock), season:migrateSeason(r.season), badges:(Array.isArray(r.badges)?r.badges:[]).filter(b=>typeof b==='string'&&BADGE_ID.test(b)).filter((b,i,a)=>a.indexOf(b)===i).slice(0,200),
  trophies:num(r.trophies), rewards:[0,1,2].map(i=>r.rewards?.[i]===true), reputation:num(r.reputation,0,1000), counters:Object.fromEntries(GOAL_KINDS.map(k=>[k,num(r.counters?.[k])])), goals:[0,1,2].map(i=>({round:num(r.goals?.[i]?.round),start:num(r.goals?.[i]?.start),kind:GOAL_KINDS.includes(r.goals?.[i]?.kind)?r.goals[i].kind:legacyGoalKind(i,num(r.goals?.[i]?.round))})), goalsCompleted:num(r.goalsCompleted), returnReport:r.returnReport&&Array.isArray(r.returnReport.earnings)?{seconds:num(r.returnReport.seconds),earnings:[...Array(STORES.length+1)].map((_,i)=>num(r.returnReport.earnings[i])),goals:num(r.returnReport.goals,0,3),served:num(r.returnReport.served),doubled:r.returnReport.doubled===true,news:(Array.isArray(r.returnReport.news)?r.returnReport.news:[]).filter(n=>n&&typeof n.kind==='string').slice(0,3).map(n=>({kind:n.kind,who:num(n.who),pay:num(n.pay)}))}:null,
  stars:STORES.map((_,i)=>{const v=r.stars?.[i];return Number.isInteger(v)&&v>=0&&v<=7?v:0;}),
  runStars:STORES.map((_,i)=>{const v=r.runStars?.[i];return Number.isInteger(v)&&v>=0&&v<=7?v:0;})};
  // Saves from before stars are credited with every goal they already meet.
  settleStars(p);return p;
}
export function selectedStore(p) {const i=p.activeStore;return Number.isInteger(i)&&i>0&&i<=STORES.length&&p.stores[i-1].level>0?i:0;}
export function selectStore(p,i) {if(!Number.isInteger(i)||i<0||i>STORES.length||(i>0&&!p.stores[i-1].level))return false;p.activeStore=i;return true;}
export function time(p, now=Date.now()) {p.clock=Math.max(p.clock,now);return p.clock;}
// Fixed rewards scale with current income (scale >= 1) so they stay meaningful after the first hour.
export function scaledReward(base,scale=1){return Math.round(base*Math.max(1,Number.isFinite(scale)?scale:1));}
export function dailyStatus(p, now=Date.now(), scale=1) {
  const today=Math.floor(time(p,now)/DAY), available=today>p.daily.day;
  // A missed day keeps the player's place on the track instead of sending them back to Day 1.
  const next=p.daily.streak%7+1;
  const day=available?next:Math.max(1,p.daily.streak);
  return {available,day,reward:scaledReward(DAILY[day-1],scale),remaining:(today+1)*DAY-p.clock};
}
export function claimDaily(state, now=Date.now(), scale=1) {
  const p=state.empire, d=dailyStatus(p,now,scale);if(!d.available)return 0;
  p.daily={day:Math.floor(p.clock/DAY),streak:d.day};state.money+=d.reward;
  if(d.day===DAILY_BOOST_DAY)p.contracts.bank=Math.min(CONTRACT_BANK_MAX,p.contracts.bank+1);return d.reward;
}
// p.stake is the Founder's stake perk level, mirrored from state.perks by main.js (+10% sales a level).
// popupBonus: the weekend markets' trophies (popup-event.js popupSalesBonus), set by main.js.
// Franchise tiers (franchise.js) multiply everything else, FRANCHISE_GAIN each.
export const FRANCHISE_GAIN=5;
export function saleMultiplier(p) {return (1+p.career*.05)*(1+(p.shares||0)*SHARE_BONUS)*starMultiplier(p)*(1+.1*(p.stake||0))*FRANCHISE_GAIN**(p.franchise||0)*(1+(p.popupBonus||0));}
// Reopening pays in shares: each is worth +5% base sales, and the all-time total grows with the cube root of
// all-time revenue, so a longer run earns more of them. (Square root until 2026-11-08: a 6-hour first run paid ~4,800
// shares, a 240x sales bonus that also bought the whole founder perk shop at once; the cube root pays ~600.) Saves from the flat +20%-per-rank system convert at four
// shares per rank (the same bonus) and are credited with the revenue those ranks required.
export const SHARE_BONUS=.05, SHARE_BASE=10000000;
export function sharesFor(revenue){return revenue>=SHARE_BASE?Math.floor(10*Math.cbrt(revenue/SHARE_BASE)+1e-9):0;}
function prestigeShares(r){
  const rank=num(r.prestige,0,999);
  if(Number.isFinite(r.shares))return {shares:num(r.shares,0,BIG),lifetimeAll:num(r.lifetimeAll,0,BIG)};
  let past=0;for(let k=0;k<Math.min(rank,19);k++)past+=SHARE_BASE*3**k;
  return {shares:Math.min(rank,19)*4,lifetimeAll:past};
}
export function claimCareer(state) {
  const m=CAREER[state.empire.career];if(!m || state.lifetime<m.goal)return 0;
  state.empire.career++;state.money+=m.reward;return m.reward;
}
export const STORE_GROWTH=1.5;
export function storeCost(p,i) {return Math.round(STORES[i].price*Math.pow(STORE_GROWTH,p.stores[i].level));}
// A branch earns a share of the flagship's sales (p.flagship, a smoothed walk-in sales rate that main.js keeps), so every
// branch stays a real part of income however big the main shop grows: at level 10 Riverside adds 15% of the flagship and
// Alpine matches it. Level 1 starts at 4/13 of that. The flagship's rate already carries the sales multiplier. Before the
// flagship has a rate (a new shop, or tests) the branch falls back to its fixed base rate, scaled by the retail tier.
export function storeRate(p,i) {
  const l=p.stores[i].level;if(!l)return 0;
  const legacy=STORES[i].rate*l*(1+(l-1)*.15)*saleMultiplier(p)*Math.max(1,p.retailBoost||1);
  const share=STORES[i].share*(l+3)/13*Math.max(0,p.flagship||0);
  return Math.max(legacy,share)*(1+projectBonus(p,i))*managementMultiplier(p,i)*branchLineFactor(p.stores[i].lines);
}
// Every branch runs the flagship's own station line (Kevin, 2026-11-02: "the same stations and upgrade systems as the
// first building"): Seeds, Grow, Harvest, Pack, the Order desk and Pickup, each levelled on its own with the same cost
// curve, tiers (a doubling at Lv 10, 20, 30...) and looks (Lv 10/30/50/75) as the flagship's. A branch opens with all
// six at Lv 1, which is the income it always had; raising them multiplies it. Like the flagship the line sells at the
// pace of its slowest station, so the slowest counts most, but every level counts some, so no buy is wasted.
export const BRANCH_LINE=['Seeds','Grow','Harvest','Pack','Order desk','Pickup'];
export const BRANCH_LINE_MAX=100;
const BRANCH_LINE_BASE=[1,1.3,1.6,1.9,2.2,2.5];
export function migrateBranchLine(raw,level){
  return BRANCH_LINE.map((_,j)=>{const v=Array.isArray(raw)?raw[j]:undefined;return level>0?Math.max(1,Math.min(BRANCH_LINE_MAX,Number.isFinite(v)?Math.floor(v):1)):0;});
}
// What the line does to the branch's income: 1 with every station at Lv 1, BRANCH_LINE_GAIN with all six at Lv 100.
// Each station counts its plain batch size (the flagship's per-level gain, without its tier doublings: a branch is fed
// by the flagship, so its own tiers would stack on top of the flagship's and run away). The line runs at a blend of its
// slowest (60%) and average (40%), and the square root and the fixed top keep a whole branch from outgrowing the
// flagship that feeds it. Before 2026-11-07 the doublings were in and a full line paid 51x; branches took 90% of income
// from the first hour and nothing else was worth buying.
export const BRANCH_LINE_GAIN=2.2;
const plainBatch=l=>1+(Math.max(1,l)-1)*.4;
const LINE_TOP=Math.sqrt(plainBatch(BRANCH_LINE_MAX))-1;
export function branchLineFactor(lines){
  if(!Array.isArray(lines)||!lines.length||!lines[0])return 1;
  const out=lines.map(plainBatch),min=Math.min(...out),avg=out.reduce((a,b)=>a+b,0)/out.length;
  return 1+(Math.sqrt(.6*min+.4*avg)-1)*(BRANCH_LINE_GAIN-1)/LINE_TOP;
}
// The price of a branch station's next level is set by what it earns: a share of one level across the whole line,
// times a payback time that starts at BRANCH_PAYBACK seconds at Lv 1 and grows 3% a level (about 1.5 hours at Lv 100).
// A branch's income follows the flagship, so its prices do too, and a station level is never a free lunch however far
// the flagship has run ahead. The old fixed price (2% of the branch's opening price, 16% more a level) is the floor.
export const BRANCH_PAYBACK=600,BRANCH_PAYBACK_GROWTH=1.03;
const BASE_MEAN=BRANCH_LINE_BASE.reduce((a,b)=>a+b,0)/BRANCH_LINE_BASE.length;
const evenLine=l=>branchLineFactor(BRANCH_LINE.map(()=>l));
export function branchStationCost(p,i,j,level){
  const l=Math.max(1,level|0),floor=Math.floor(STORES[i].price*.02*BRANCH_LINE_BASE[j]*Math.pow(1.16,l-1));
  const s=p?.stores?.[i];if(!s?.level)return floor;
  const plain=storeRate(p,i)/branchLineFactor(s.lines),step=(evenLine(l+1)-evenLine(l))/BRANCH_LINE.length;
  const earn=plain*step*BRANCH_LINE_BASE[j]/BASE_MEAN*BRANCH_PAYBACK*Math.pow(BRANCH_PAYBACK_GROWTH,l-1);
  return Math.max(floor,Number.isFinite(earn)?Math.floor(earn):0);
}
// The station that gains the branch the most per dollar: the line's best buy, which wears the brass on the map.
export function branchBestStation(p,i){
  const s=p.stores[i];if(!s.level)return -1;let best=-1,score=-1;
  s.lines.forEach((l,j)=>{if(l>=BRANCH_LINE_MAX)return;const next=s.lines.slice();next[j]++;const gain=(branchLineFactor(next)-branchLineFactor(s.lines))/branchStationCost(p,i,j,l);if(gain>score){score=gain;best=j;}});
  return best;
}
export function branchStationTier(level){return stationTier(level);}
export function buyBranchStation(state,i,j){
  const s=state.empire.stores[i];if(!s?.level||!BRANCH_LINE[j]||s.lines[j]>=BRANCH_LINE_MAX)return false;
  const cost=branchStationCost(state.empire,i,j,s.lines[j]);if(state.money<cost)return false;
  const before=storeRate(state.empire,i);state.money-=cost;s.lines[j]++;state.empire.network.stores[i].incomeGain=storeRate(state.empire,i)-before;recordGoal(state.empire,'upgrade',cost);return true;
}
// As many levels of one station as the cash buys (the flagship's Max).
export function branchStationMax(state,i,j){
  const s=state.empire.stores[i];if(!s?.level)return {levels:0,cost:0};let levels=0,total=0;
  while(s.lines[j]+levels<BRANCH_LINE_MAX){const c=branchStationCost(state.empire,i,j,s.lines[j]+levels);if(total+c>state.money)break;total+=c;levels++;}
  return {levels,cost:total};
}
export function branchRate(p) {return STORES.reduce((sum,_,i)=>sum+storeRate(p,i),0);}
export function buyStore(state,i) {
  if(!STORES[i])return false;
  const p=state.empire, cost=storeCost(p,i);
  if(p.stores[i].level>=10 || state.lifetime<STORES[i].goal || !branchOpenable(p,i) || state.money<cost)return false;
  const before=storeRate(p,i);state.money-=cost;p.stores[i].level++;if(!p.stores[i].lines||!p.stores[i].lines[0])p.stores[i].lines=BRANCH_LINE.map(()=>1);p.network.stores[i].construction=6;p.network.stores[i].incomeGain=storeRate(p,i)-before;recordGoal(p,'invest',1);return true;
}
// Opening a branch takes building time (Kevin, 2026-11-05): payStore takes the opening price and main.js starts the
// branch's build (builds.js branch0..4); openStore opens it when the build is done. buyStore still opens at once.
export function payStore(state,i){
  if(!STORES[i])return false;
  const p=state.empire,cost=storeCost(p,i);
  if(p.stores[i].level>0 || state.lifetime<STORES[i].goal || !branchOpenable(p,i) || state.money<cost)return false;
  state.money-=cost;recordGoal(p,'invest',1);return true;
}
export function openStore(state,i){
  const p=state.empire;if(!STORES[i]||p.stores[i].level>0)return false;
  const before=storeRate(p,i);p.stores[i].level=1;if(!p.stores[i].lines||!p.stores[i].lines[0])p.stores[i].lines=BRANCH_LINE.map(()=>1);p.network.stores[i].incomeGain=storeRate(p,i)-before;return true;
}
// Contracts replace the old hourly events: a 30 to 60 minute goal with a twist rule that changes how the shop plays while
// it runs (faster walk-ins, a door full of VIPs, half the line asking for edibles). The player starts one when they
// like; the clock is shop time (game seconds, so 2x speed runs it faster and it stops while paused or away), and
// offline earnings never count. Finishing
// banks a boost (2x sales for 10 minutes) that the player fires whenever they want, plus a trophy; the first three also
// leave a keepsake on every branch. Running out of time costs nothing and the next offer comes up.
export const CONTRACTS=[
  {id:'night-market',name:'Night market',kind:'pickup',base:60,cap:12,minutes:30,twist:'traffic',twistCopy:'Walk-ins arrive 50% faster',goalCopy:n=>'Serve '+abbr(n)+' customers',keepsake:0},
  {id:'delivery-blitz',name:'Delivery blitz',kind:'online',base:8,cap:8,minutes:45,twist:'online',twistCopy:'Deliveries pay double, walk-ins come 30% slower',goalCopy:n=>'Send '+abbr(n)+' deliveries',keepsake:1,needs:'online'},
  {id:'edibles-weekend',name:'Edibles weekend',kind:'edible',base:60,cap:10,minutes:60,twist:'edibles',twistCopy:'Half the door wants edibles',goalCopy:n=>'Sell '+abbr(n)+' edibles',keepsake:2,needs:'edibles'},
  {id:'vip-night',name:'VIP night',kind:'vip',base:10,cap:6,minutes:45,twist:'vip',twistCopy:'Every third guest is a VIP',goalCopy:n=>'Serve '+abbr(n)+' VIPs within 15 s'},
  {id:'high-rollers',name:'High rollers',kind:'spender',base:5,cap:1,minutes:30,twist:'spender',twistCopy:'A big spender walks in every minute',goalCopy:n=>'Welcome '+n+' big spenders'},
  {id:'preroll-happy-hour',name:'Pre-roll happy hour',kind:'preroll',base:80,cap:10,minutes:30,twist:'prerolls',twistCopy:'Half the door wants pre-rolls, at 20% off',goalCopy:n=>'Sell '+abbr(n)+' pre-rolls',needs:'prerolls'}
];
export const CONTRACT_BOOST_SECONDS=600, CONTRACT_BANK_MAX=9;
const CONTRACT_ID=new Map(CONTRACTS.map((c,i)=>[c.id,i]));
function migrateContracts(r,clock){
  const c=r&&typeof r==='object'?r:{},a=c.active&&typeof c.active==='object'&&CONTRACT_ID.has(c.active.id)?c.active:null;
  return {round:num(c.round),done:num(c.done),bank:num(c.bank,0,CONTRACT_BANK_MAX),boost:Math.min(CONTRACT_BOOST_SECONDS*CONTRACT_BANK_MAX,Math.max(0,Number.isFinite(c.boost)?c.boost:0)),
    active:a?{id:a.id,left:contractLeft(a,clock),target:Math.max(1,num(a.target,1)),progress:num(a.progress)}:null};
}
// Seconds of shop time left. Saves from before 2026-11-07 stored a wall-clock end; they keep what was left of it then.
function contractLeft(a,clock){
  const max=CONTRACTS[CONTRACT_ID.get(a.id)].minutes*60;
  if(Number.isFinite(a.left))return Math.max(0,Math.min(max,a.left));
  return Number.isFinite(a.end)?Math.max(0,Math.min(max,(a.end-(Number.isFinite(clock)?clock:Date.now()))/1000)):0;
}
// A strain on the menu sells as this type (types are stocked per strain).
function sellsOnMenu(state,type){const rows=state.productMenu?.byStrain;if(!Array.isArray(rows))return false;const menu=Array.isArray(state.menuStrains)&&state.menuStrains.length?state.menuStrains:rows.map((_,i)=>i);return menu.some(i=>rows[i]?.[type]===true);}
// What the shop can work on: deliveries need the drone or Old Town's bulk desk, the type contracts need that type stocked.
function contractReady(def,state){
  if(def.needs==='online')return !!(state.pickupWindow?.owned||state.autoDrone?.owned||state.empire.stores[2].level>=2);
  if(def.needs==='edibles')return sellsOnMenu(state,2);
  if(def.needs==='prerolls')return sellsOnMenu(state,1);
  return true;
}
// With the shop's current pace for the contract's kind (per minute, from main.js, on the fitted income model), the target
// is 80% of what that pace makes in the time, so the twist has to be played into: measured 2026-11-07, a shop left alone
// for the whole contract lands at about 110-120%, at any game speed, and one that keeps growing finishes early; without one (deliveries, big spenders) it grows with the log of
// income as shift goals do, capped. Never below the base.
export const CONTRACT_PACE_SHARE=.8;
export function contractTarget(def,scale=1,pace=0){
  if(Number.isFinite(pace)&&pace>0)return Math.max(def.base,Math.round(pace*def.minutes*CONTRACT_PACE_SHARE));
  const growth=1+Math.log2(Math.max(1,Number.isFinite(scale)?scale:1));return Math.max(1,Math.round(def.base*Math.min(def.cap,growth)));
}
export function contractOffer(state,scale=1,pace){
  const round=state.empire.contracts.round;
  for(let k=0;k<CONTRACTS.length;k++){const i=(round+k)%CONTRACTS.length,def=CONTRACTS[i];if(contractReady(def,state)){const target=contractTarget(def,scale,pace?pace(def):0);return {...def,index:i,target,goal:def.goalCopy(target)};}}
  return null;
}
export function activeContract(p,now=Date.now()){
  const a=p.contracts.active;if(!a)return null;const i=CONTRACT_ID.get(a.id),def=CONTRACTS[i];
  return {...def,index:i,target:a.target,progress:Math.min(a.target,a.progress),goal:def.goalCopy(a.target),remaining:Math.max(0,a.left)*1000,open:a.left>0};
}
// The rule in force right now, for main.js to bend the shop with ('traffic', 'vip', 'edibles', ...), or ''.
export function contractTwist(p,now=Date.now()){const c=activeContract(p,now);return c&&c.open?c.twist:'';}
export function contractFactor(p,kind,now=Date.now()){
  const t=contractTwist(p,now);
  if(kind==='traffic')return t==='traffic'?1.5:t==='online'?.7:1;
  if(kind==='online')return t==='online'?2:1;
  return 1;
}
export function startContract(state,now=Date.now(),scale=1,pace){
  const p=state.empire;if(activeContract(p,now))return null;const o=contractOffer(state,scale,pace);if(!o)return null;
  p.contracts.active={id:o.id,left:o.minutes*60,target:o.target,progress:0};return activeContract(p,now);
}
// Passes on the offered contract for the next one, only while none is running.
export function skipContract(state,now=Date.now(),scale=1){
  const p=state.empire;if(activeContract(p,now))return false;const o=contractOffer(state,scale);if(!o)return false;
  p.contracts.round=o.index+1;return true;
}
// Finishes or expires the running contract. Returns {done:contract} or {expired:contract}, or null when nothing changed.
export function settleContract(p,now=Date.now()){
  const c=activeContract(p,now);if(!c)return null;
  if(c.progress>=c.target){const k=p.contracts;k.active=null;k.done++;k.round=c.index+1;k.bank=Math.min(CONTRACT_BANK_MAX,k.bank+1);p.trophies++;if(c.keepsake!==undefined)p.rewards[c.keepsake]=true;return {done:c};}
  if(!c.open){p.contracts.active=null;p.contracts.round=c.index+1;return {expired:c};}
  return null;
}
export function useContractBoost(p){const k=p.contracts;if(k.bank<1)return false;k.bank--;k.boost+=CONTRACT_BOOST_SECONDS;return true;}
export function tickContractBoost(p,seconds){if(p.contracts.boost>0)p.contracts.boost=Math.max(0,p.contracts.boost-Math.max(0,seconds||0));}
// The running contract's clock, in shop seconds (main.js calls it from simulate with the game step).
export function tickContract(p,seconds){const a=p.contracts.active;if(a&&a.left>0)a.left=Math.max(0,a.left-Math.max(0,Number.isFinite(seconds)?seconds:0));}
export function contractBoostFactor(p){return p.contracts.boost>0?2:1;}
// Every counted action goes through here: shift goals count it, and the running contract counts it while its clock runs.
export function recordEvent(p,kind,count,now=Date.now()){
  recordGoal(p,kind,count);
  const c=activeContract(p,now);
  if(c&&c.open&&c.kind===kind&&Number.isFinite(count)&&count>0)p.contracts.active.progress=Math.min(c.target,p.contracts.active.progress+count);
}


// Branch roles and customer needs share one economy with the original shop.
export const PRODUCTS = ['everyday','exclusive','boutique','express'];
export const MANAGERS = [
  {id:'none',name:'Local team',detail:'No specialist assigned'},
  {id:'grower',name:'Rowan · grower',detail:'+30% income when featuring exclusive strains'},
  {id:'host',name:'Jules · host',detail:'Double loyalty from satisfied customers'},
  {id:'dispatcher',name:'Alex · dispatcher',detail:'Hurried shoppers served sooner; +25% bulk reward'}
];
export const SPECIALTIES = [
  'River Mist exclusive strain · level 2 supplies every branch',
  'Boutique products · +40% branch income when featured from level 2',
  'Bulk delivery desk · dispatch 30 packed jars from level 2',
  'Rooftop lounge · desert visitors travel for the view',
  'Fireside terrace · lodge guests linger through the snow'
];
export function exclusiveAvailable(p){return p.stores[0].level>=2;}
export function featureAvailable(p,product){return PRODUCTS.includes(product)&&(product!=='exclusive'||exclusiveAvailable(p));}
export function setFeatured(p,i,product){if(!p.stores[i]?.level||!featureAvailable(p,product))return false;p.stores[i].featured=product;return true;}
export function assignManager(p,i,id){
  if(!p.stores[i]?.level||!MANAGERS.some(m=>m.id===id))return false;
  if(id!=='none')p.stores.forEach(s=>{if(s.manager===id)s.manager='none';});
  p.stores[i].manager=id;return true;
}
export function managementMultiplier(p,i){
  const s=p.stores[i],f=s.featured;
  return (1+(i===1&&s.level>=2&&f==='boutique'?.4:0)+(f==='exclusive'&&exclusiveAvailable(p)?.15:0)+(s.manager==='grower'&&f==='exclusive'&&exclusiveAvailable(p)?.3:0))*(1+Math.min(100,s.loyalty||0)*.002)*(1+(p.network?staffLevel(p.network,s.manager):0)*.02);
}
export function customerType(reputation,sequence){return reputation>=60&&sequence%7===6?'vip':sequence%2?'hurried':'regular';}
export function customerNeed(type){return type==='vip'?'Service within 15 seconds':type==='hurried'?'Service within 20 seconds':'Everyday product';}
// patienceScale stretches the 15s/20s speed thresholds (the main shop passes its Queue comfort bonus).
export function satisfyCustomer(p,i,type,product,seconds,patienceScale=1){
  const store=i>=0?p.stores[i]:null;
  const satisfied=type==='regular'?product==='everyday':seconds<=(type==='vip'?15:20)*Math.max(1,patienceScale);
  const key=store?'loyalty':'reputation',owner=store||p;
  owner[key]=Math.max(0,Math.min(1000,(owner[key]||0)+(satisfied?(store?.manager==='host'?2:1):-1)));
  return satisfied&&type==='vip'?2:satisfied?(1.15+(owner[key]>=60?.2:0)):1;
}
export function tickBranches(p,seconds){
  p.stores.forEach((s,i)=>{if(!s.level)return;s.serviceClock+=seconds;
    while(s.serviceClock>=12){s.serviceClock-=12;const type=contractTwist(p)==='vip'&&s.served%3===2?'vip':customerType(s.loyalty,s.served);s.served++;satisfyCustomer(p,i,type,s.featured,Math.max(8,30-s.level*2-(s.manager==='dispatcher'?10:0)-(s.featured==='express'?8:0)));}
  });
}
export function bulkReward(p){return Math.round(30*32*(1+p.stores[2].level*.1)*(p.stores[2].manager==='dispatcher'?1.25:1));}
export function dispatchBulk(state,now=Date.now()){
  if(state.empire.stores[2].level<2||state.stock[3]<30)return 0;
  const reward=bulkReward(state.empire);state.stock[3]-=30;state.money+=reward;state.lifetime+=reward;state.onlineCompleted++;
  recordEvent(state.empire,'online',1,now);recordGoal(state.empire,'revenue',reward);return reward;
}
export function recordGoal(p,kind,count){if(Object.prototype.hasOwnProperty.call(p.counters,kind)&&Number.isFinite(count)&&count>0)p.counters[kind]=Math.min(Number.MAX_SAFE_INTEGER,p.counters[kind]+count);}
// Shift goals: three slots, one per kind of work. The floor (customers and big spenders), the shop's growth (upgrades,
// then deliveries and branches once they exist) and the till. A goal's kind is fixed when its round starts, chosen from
// what the shop can do right now, so a new shop never waits on a delivery pad it has not built. Every three goals
// collected close a shift and pay a shift bonus on top.
export const GOAL_KINDS=['pickup','spender','upgrade','online','invest','revenue'];
// Rewards in quarter-seconds of income: a goal pays about 15-22 s of income and the shift bonus 50 s, so goals sit
// near a quarter of sales instead of matching them (2026-11-07 review).
const GOAL_REWARDS={pickup:60,spender:70,upgrade:70,online:80,invest:90,revenue:70};
export const SHIFT_BONUS=200;
export const SHIFT_LENGTH=3;
// Older saves stored no kind; their slots ran pickup, deliveries, then revenue alternating with branch work.
function legacyGoalKind(i,round){return i===0?'pickup':i===1?'online':round%2===0?'revenue':'invest';}
function goalOptions(state,i){
  const p=state.empire;
  if(i===0)return ['pickup','pickup','spender'];
  if(i===2)return ['revenue'];
  const options=['upgrade'];
  if(state.pickupWindow?.owned||state.autoDrone?.owned||p.stores[2].level>=2)options.push('online');
  if(p.stores.some(s=>s.level)&&!p.stores.every(s=>s.level===10&&s.projects.every(Boolean)))options.push('invest');
  return options;
}
function startGoal(state,i){const p=state.empire,g=p.goals[i],options=goalOptions(state,i);g.kind=options[g.round%options.length];g.start=p.counters[g.kind];}
// A goal the shop cannot work on (an old save's delivery goal before the pad is built) is swapped while it has no progress.
export function settleGoals(state){
  let changed=false;
  [0,1,2].forEach(i=>{const p=state.empire,g=p.goals[i];if(!goalOptions(state,i).includes(g.kind)&&p.counters[g.kind]<=g.start){startGoal(state,i);changed=true;}});
  return changed;
}
export function goalStatus(p,i,scale=1){
  const g=p.goals[i],kind=g.kind||legacyGoalKind(i,g.round);
  // Targets cycle for variety but grow with income (scale) so goals keep demanding more as the empire grows, not just
  // cycling forever at starter size. Counts grow with the log of income; the revenue target grows with income itself
  // (scale is income per second over four, so the target is 2–4 minutes of takings) and pays back a fraction of it,
  // otherwise a late-game shop earns the target in seconds and collects more than it earned. The upgrade goal counts cash
  // spent on upgrades, 1-2 minutes of income, so a $20 crew tap no longer counts as much as a new station look. Big
  // spenders arrive at their own pace, so that count stays small.
  const linear=Math.max(1,Number.isFinite(scale)?scale:1),growth=1+Math.log2(linear);
  const base={pickup:10+(g.round%3)*5,spender:1+g.round%2,upgrade:240+(g.round%3)*120,online:2,invest:1,revenue:500+(g.round%3)*250}[kind];
  const target=Math.max(1,Math.round(kind==='revenue'||kind==='upgrade'?base*linear:kind==='spender'?base:base*growth));
  const title={pickup:'Serve '+abbr(target)+' customers',spender:target>1?'Tap '+target+' shop events':'Tap a shop event',upgrade:'Spend $'+abbr(target)+' on upgrades',
    online:'Complete '+abbr(target)+' deliveries',invest:target>1?'Improve '+target+' branches or projects':'Improve a branch or build a project',revenue:'Earn $'+abbr(target)}[kind];
  return {kind,target,reward:scaledReward(GOAL_REWARDS[kind],scale),progress:Math.min(target,Math.max(0,p.counters[kind]-g.start)),title,hint:kind==='spender'?'Tap the gold tag when one shows up':''};
}
export function shiftStatus(p,scale=1){return {number:Math.floor(p.goalsCompleted/SHIFT_LENGTH)+1,done:p.goalsCompleted%SHIFT_LENGTH,bonus:scaledReward(SHIFT_BONUS,scale)};}
// Pays the goal and, when it is the shift's last, the shift bonus; returns everything paid.
export function claimGoal(state,i,scale=1){
  if(!Number.isInteger(i)||i<0||i>2)return 0;
  const p=state.empire,g=goalStatus(p,i,scale);if(g.progress<g.target)return 0;
  const bonus=p.goalsCompleted%SHIFT_LENGTH===SHIFT_LENGTH-1?shiftStatus(p,scale).bonus:0;
  state.money+=g.reward+bonus;p.goalsCompleted++;p.goals[i].round++;startGoal(state,i);return g.reward+bonus;
}
export function affordableImprovement(state,additional=[]){
  const p=state.empire,options=additional.filter(o=>Number.isFinite(o.cost)&&o.cost>=0);
  STORES.forEach((s,i)=>{
    if(p.stores[i].level<10&&state.lifetime>=s.goal&&branchOpenable(p,i))options.push({name:s.name+' '+(p.stores[i].level?'level '+(p.stores[i].level+1):'opening'),cost:storeCost(p,i)});
    PROJECT_LEVELS.forEach((level,j)=>{if(p.stores[i].level>=level&&!p.stores[i].projects[j])options.push({name:STORE_PROJECTS[i][j],cost:projectCost(i,j)});});
  });
  options.sort((a,b)=>a.cost-b.cost);return options.find(o=>o.cost<=state.money)||options[0]||null;
}

// Multi-day events. Calendar seasons (4/20 week, Harvest, Spooky, Holiday, Solstice) take over their dates. Each has a
// three-step ladder with income-scaled rewards and a trophy per step; the last step adds the event's badge to a
// collection that survives reopening. Progress counts from the moment the player first opens the game during the event,
// so it never starts half-missed. Between seasons there is no ladder; the weekly special below runs every week.
const BADGE_ID=/^[a-z0-9-]{1,24}$/;
export const SEASONS=[
  {id:'420',name:'4/20 Week',kind:'pickup',from:[4,17],to:[4,23],copy:'The biggest week of the year. Serve walk-in customers to climb the ladder.'},
  {id:'solstice',name:'Summer Solstice',kind:'revenue',from:[6,18],to:[6,24],copy:'Long days, long lines. Earn revenue to climb the ladder.'},
  {id:'harvest',name:'Harvest Season',kind:'revenue',from:[10,1],to:[10,24],copy:'The outdoor harvest is in. Earn revenue to climb the ladder.'},
  {id:'spooky',name:'Spooky Season',kind:'pickup',from:[10,25],to:[10,31],copy:'Costumed customers all week. Serve walk-ins to climb the ladder.'},
  {id:'holiday',name:'Holiday Rush',kind:'online',from:[12,15],to:[12,31],copy:'Gift orders pile up. Send online orders to climb the ladder.'}
];
// Weekly ladder themes from before the iOS weekly special; kept so badges earned from them still show their names.
export const RETIRED_WEEKLY=[
  {id:'neighbors',name:'Neighborhood Week',kind:'pickup',copy:'Regulars bring friends. Serve walk-in customers to climb the ladder.'},
  {id:'delivery',name:'Delivery Week',kind:'online',copy:'The web shop is busy. Send online orders to climb the ladder.'},
  {id:'bigsales',name:'Big Sales Week',kind:'revenue',copy:'Everyone is shopping. Earn revenue to climb the ladder.'}
];
export const SEASON_REWARDS=[1000,4000,12000];
const FIXED_TARGETS={pickup:[300,1200,4000],online:[15,60,200]};
const REVENUE_HOURS=[.5,2,6];
function migrateSeason(r){
  if(!r||typeof r!=='object'||typeof r.id!=='string'||!BADGE_ID.test(r.id))return null;
  const kind=['pickup','online','revenue'].includes(r.kind)?r.kind:'pickup',targets=[0,1,2].map(i=>Math.max(1,num(r.targets?.[i],1)));
  return {id:r.id,kind,start:num(r.start,0),carried:num(r.carried,0),targets,claimed:num(r.claimed,0,3)};
}
// A reopen zeroes the goal counters, so the season ladder carries the progress it had made (and its claims) instead of
// rebuilding at zero and paying the same rungs again.
export function carrySeason(season,counters){const s=migrateSeason(season);if(!s)return null;
  return {...s,start:0,carried:Math.max(0,num(counters?.[s.kind])-s.start)+s.carried};}
export function seasonWindow(now=Date.now()){
  const d=new Date(now),y=d.getUTCFullYear(),day=Date.UTC(y,d.getUTCMonth(),d.getUTCDate());
  for(const s of SEASONS){const from=Date.UTC(y,s.from[0]-1,s.from[1]),to=Date.UTC(y,s.to[0]-1,s.to[1])+DAY;if(day>=from&&day<to)return {...s,id:s.id+'-'+y,badge:s.id,start:from,end:to};}
  return null;
}
// The next calendar season after now, for the card shown between seasons.
export function nextSeason(now=Date.now()){
  const y=new Date(now).getUTCFullYear();
  for(const yy of [y,y+1])for(const s of SEASONS){const start=Date.UTC(yy,s.from[0]-1,s.from[1]);if(start>now)return {...s,start};}
  return null;
}
export function seasonStatus(p,now=Date.now(),scale=1){
  const w=seasonWindow(time(p,now));if(!w)return null;
  if(!p.season||p.season.id!==w.id){
    const income=Math.max(4,scale*4),targets=w.kind==='revenue'?REVENUE_HOURS.map(h=>Math.max(1000,Math.round(income*h*3600))):FIXED_TARGETS[w.kind].slice();
    p.season={id:w.id,kind:w.kind,start:p.counters[w.kind],targets,claimed:0};
  }
  const r=p.season,progress=Math.max(0,p.counters[r.kind]-r.start)+(r.carried||0),reached=r.targets.filter(t=>progress>=t).length;
  const next=r.claimed<reached?r.claimed:-1;
  return {...w,targets:r.targets,progress,claimed:r.claimed,reached,next,remaining:w.end-p.clock,
    reward:next>=0?scaledReward(SEASON_REWARDS[next],scale):scaledReward(SEASON_REWARDS[Math.min(2,r.claimed)],scale),hasBadge:p.badges.includes(w.badge)};
}
export function claimSeason(state,now=Date.now(),scale=1){
  const p=state.empire,s=seasonStatus(p,now,scale);if(!s||s.next<0)return 0;
  p.season.claimed++;p.trophies++;state.money+=s.reward;if(p.season.claimed===3&&!p.badges.includes(s.badge))p.badges.push(s.badge);return s.reward;
}

// Weekly special, as in the iOS app: a free bonus that rotates every week, with nothing to join or collect.
// The week index uses the app's own formula so the web game and the app always show the same special.
export const WEEKLY_SPECIALS=[
  {id:'green-thumb',name:'Green Thumb Week',detail:'Grow room output +15%',kind:'grow',factor:1.15},
  {id:'terpene-fair',name:'Terpene Fair',detail:'Boutique strains pay +15%',kind:'boutique',factor:1.15},
  {id:'street-fair',name:'Street Fair',detail:'Walk-ins arrive 12% faster',kind:'traffic',factor:1.12},
  {id:'courier-rally',name:'Courier Rally',detail:'Online orders pay +20%',kind:'online',factor:1.2},
  {id:'neighborhood-days',name:'Neighborhood Days',detail:'Branch income +15%',kind:'branch',factor:1.15},
  {id:'high-tea',name:'High Tea Week',detail:'Lounge sessions pay +25%',kind:'lounge',factor:1.25}
];
export function weeklySpecial(now=Date.now()){const week=Math.floor((now/DAY+4)/7),n=WEEKLY_SPECIALS.length;return WEEKLY_SPECIALS[((week%n)+n)%n];}
export const specialFactor=(kind,now=Date.now())=>{const s=weeklySpecial(now);return s.kind===kind?s.factor:1;};
