// Stock the shelves on the card (rules in restock-belt.js, the card in restock-shell.js), built from Kevin's own art sheets (2026-12-07, public/icons/restock/kit): the lit oak shelving
// unit, the green conveyor machine, the reel counter, the stars, the coin stack, the brass lamp, the green wall
// panelling and oak floor, and fifteen products. Products come out of the machine's tunnel and ride the belt; tapping
// a shelf sends the front one there (any item can also be dragged to a shelf).
import {createShell} from './restock-shell.js';
import {tieLast} from './no-lone-words.js';
import {BELT_STAGES,BELT_PLACES,beltStageIndex,beltPlan,beltStart,beltPlace,beltStars,beltRun,itemAt,restockPay} from './restock-belt.js';

// The products on the first sheet, in its reading order (kit/p0.webp on).
const NAMES=['Green flower','Purple flower','Orange flower','Gummies','Pre-rolls','Green tincture','Amber tincture','Cream','Candle','Balm','Bag','Flower pouch','Gummy pouch','Gift box','Kraft box'];
// Where the cubbies are in each shelving picture, in percent of it: left and right edges of the two columns, and
// each row's top and the line its floor is on (what stands in a cubby stands on that line).
const RACK={4:{art:'shelf4',ratio:524/379,cols:[[4.2,48.1],[52.5,95.4]],rows:[[10,46.4],[52.8,91.8]]},
  6:{art:'shelf6',ratio:543/459,cols:[[4.1,48.3],[51.9,95.8]],rows:[[7.8,31.8],[37.5,60.8],[66.4,91.9]]}};
// On the conveyor picture: where a product leaves the tunnel, where the belt ends, the height it rides at, and the
// tunnel mouth: the arch's outer right edge and the underside of its roof (nothing shows left of one above the other).
const BELT={from:.25,to:.952,ride:.56,arch:.289,roof:.2};
// The spark and confetti colours (the shop's cream, gold and lime), and what a run of right answers is called.
const SPARK=['#f3d98f','#b8e05a','#fffaf0','#e7b94a','#8fd16a','#f6ecd2'],CALLS={3:'Nice!',5:'On a roll!',8:'Unstoppable!',12:'Perfect run!'};
// The quick how-to shown over the stage until Start.
const HOW=[['Watch','Items roll in.'],['Tap','Pick a shelf for it.'],['Match','Same product, same shelf.']];

export function mountBelt({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const kit=k=>art('kit/'+k),coinArt=kit('coins');
  const shell=createShell({id:'beltModal',title:'Stock the shelves',income,format,pay,onClose,coinArt,closeLabel:'Close stock the shelves',collectLabel:'Collect Reward'}),stage=shell.stage;
  stage.classList.add('kit');
  // The pictures the stylesheet draws with: whole addresses, because a url in a custom property is read from wherever
  // the rule that uses it lives.
  ['star','star-empty','conveyor','wall','floor','shelf4','shelf6'].forEach(k=>shell.wrap.style.setProperty('--kit-'+k,'url("'+new URL(kit(k),document.baseURI).href+'")'));
  stage.innerHTML='<span class="kit-lamp"><img src="'+kit('lamp')+'" alt="" draggable="false"></span><div class="kit-room"><div class="kit-unit"></div></div>'+
    '<div class="kit-floor"><div class="kit-belt"><img class="kit-conv" src="'+kit('conveyor')+'" alt="" draggable="false"><img class="kit-conv-front" src="'+kit('conveyor-front')+'" alt="" draggable="false">'+
    '<i class="kit-tread"></i><span class="kit-counter" role="img"><b></b><b></b><b></b></span></div><p class="belt-sum" hidden></p></div>'+
    '<div class="rush-items" aria-hidden="true"></div><div class="belt-fx" aria-hidden="true"></div><ol class="belt-how"></ol>';
  const $=sel=>stage.querySelector(sel),unit=$('.kit-unit'),conv=$('.kit-conv'),counter=$('.kit-counter'),reels=[...counter.children],tread=$('.kit-tread'),itemsEl=$('.rush-items'),how=$('.belt-how'),fx=$('.belt-fx'),sum=$('.belt-sum'),titleEl=shell.wrap.querySelector('h2');
  let game=null,frame=0;
  const pic=kind=>'<img src="'+kit('p'+kind)+'" alt="" draggable="false">';
  const bins=()=>[...unit.children];
  // The belt's run in stage pixels: out of the tunnel, along the belt, off its far end.
  function span(){const s=stage.getBoundingClientRect(),c=conv.getBoundingClientRect();
    return {x0:c.left-s.left+c.width*BELT.from,x1:c.left-s.left+c.width*BELT.to,y:c.top-s.top+c.height*BELT.ride,ax:c.left-s.left+c.width*BELT.arch,ay:c.top-s.top+c.height*BELT.roof};}
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(BELT_STAGES.length-1,options.stage)):beltStageIndex(done()),plan=beltPlan(BELT_STAGES[index],random,NAMES.length),rack=RACK[plan.stage.bins];
    game={plan,state:beltStart(plan),shown:Array.from({length:plan.stage.bins},()=>0),started:false,finished:false,t0:0,t:0,sorted:0,misses:0,streak:0,drag:null,items:[]};
    stage.classList.remove('is-done');unit.dataset.bins=plan.stage.bins;unit.style.setProperty('--ratio',rack.ratio);unit.style.backgroundImage='var(--kit-'+rack.art+')';
    unit.innerHTML=Array.from({length:plan.stage.bins},(v,b)=>{const [x0,x1]=rack.cols[b%2],[y0,y1]=rack.rows[Math.floor(b/2)];
      return '<button type="button" class="kit-bin" data-bin="'+b+'" style="left:'+x0+'%;top:'+y0+'%;width:'+(x1-x0).toFixed(2)+'%;height:'+(y1-y0).toFixed(2)+'%"><span class="kit-slots"></span></button>';}).join('');
    bins().forEach((el,b)=>bin(b,false));
    itemsEl.innerHTML='';
    game.items=plan.items.map((it,i)=>{const el=document.createElement('span');el.className='rush-item';el.dataset.item=i;el.hidden=true;el.innerHTML=pic(it.kind);itemsEl.append(el);return {el,state:'wait'};});
    {const k=plan.items[0].kind,pics=['<span class="how-pic how-roll">'+pic(k)+'</span>','<span class="how-pic how-tap"><span class="how-crate"></span></span>','<span class="how-pic how-same"><span class="how-crate">'+pic(k)+pic(k)+'</span></span>'];
      how.innerHTML=HOW.map((line,n)=>'<li><b>'+(n+1)+'</b>'+pics[n]+'<span><strong>'+line[0]+'</strong>'+tieLast(line[1])+'</span></li>').join('');how.hidden=false;}
    fx.innerHTML='';shell.wrap.classList.remove('is-won');shell.wrap.classList.add('is-intro');titleEl.textContent='Stock the shelves';sum.hidden=true;
    shell.hint('');shell.foot('start');shell.meter(3,[1,1,1]);
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;},go:start});draw();}
  // Draws shelf `b`: the products that have landed on it standing in a row (the newest settling), then its free places.
  function bin(b,pop){const el=bins()[b],kind=game.state.kind[b],n=game.shown[b];
    el.setAttribute('aria-label',kind<0?'Empty shelf':NAMES[kind]+' shelf, '+n);el.classList.toggle('is-full',n===BELT_PLACES);
    el.querySelector('.kit-slots').innerHTML=Array.from({length:BELT_PLACES},(v,k)=>k>=n?'<i></i>':'<i class="is-in'+(pop&&k===n-1&&!shell.still()?'':' is-set')+'">'+pic(kind)+'</i>').join('');}
  function begin(){how.hidden=true;shell.wrap.classList.remove('is-intro');game.started=true;game.t0=clock();shell.foot('pay');}
  function start(){if(!game||game.started)return;begin();sound('start');haptic('select');if(!shell.still())frame=requestAnimationFrame(tick);}
  const lead=()=>game.items.findIndex(it=>it.state==='belt');
  // One frame: every item to its place on the belt (it comes out of the tunnel's dark small enough to fit its mouth
  // and is full size and fully lit only once it is clear of the arch), the shelves' invitation, the counter.
  function draw(){if(!game)return;const g=span(),t=game.t,front=lead();
    game.items.forEach((it,i)=>{if(it.state==='done'||it.state==='held')return;const p=itemAt(game.plan,i,t);
      if(p<0)return;
      if(p>=1&&game.started&&!game.finished){settle(i,-1);return;}
      if(it.state==='wait'){it.state='belt';it.el.hidden=false;}
      const size=it.el.offsetWidth,out=Math.min(1,p*(g.x1-g.x0)/(g.ax+size/2+10-g.x0)),k=.42+.58*out*out*out,tx=g.x0+(g.x1-g.x0)*p-size/2,ty=g.y-size;
      it.el.style.transform='translate('+tx.toFixed(1)+'px,'+ty.toFixed(1)+'px)'+(k<1?' scale('+k.toFixed(3)+')':'');
      // Coming out of the tunnel, an item shows only through its mouth: nothing above the roof left of the arch.
      const lx=size/2+(g.ax-tx-size/2)/k,ly=size+(g.ay-ty-size)/k,clip=lx>-6?'polygon('+lx.toFixed(1)+'px -20px,200% -20px,200% 200%,-100% 200%,-100% '+ly.toFixed(1)+'px,'+lx.toFixed(1)+'px '+ly.toFixed(1)+'px)':'';
      if(it.clip!==clip){it.clip=clip;it.el.style.clipPath=clip;}
      const dim=out<1?'brightness('+(.3+.7*out*out).toFixed(2)+')':'';if(it.dim!==dim){it.dim=dim;it.el.style.filter=dim;}
      it.el.classList.toggle('is-lead',i===front);});
    unit.classList.toggle('is-ready',front>=0&&game.started&&!game.finished);
    const count=String(game.plan.items.length-game.sorted-game.misses).padStart(3,'0');reels.forEach((el,k)=>{if(el.textContent!==count[k]){el.textContent=count[k];if(game.started&&!shell.still()){el.classList.remove('is-tick');void el.offsetWidth;el.classList.add('is-tick');}}});
    tread.style.backgroundPositionX=(beltRun(game.plan,t)*(g.x1-g.x0)).toFixed(1)+'px';counter.setAttribute('aria-label',Number(count)+' left');
    shell.meter(beltStars(game.misses),[1,1,1]);}
  function tick(){if(!game||game.finished||!game.started)return;game.t=(clock()-game.t0)/1000;draw();
    if(game&&!game.finished)frame=requestAnimationFrame(tick);}
  // An item leaves the belt: to shelf `b`, or off the end (-1). It goes in when the rules let it; anything else is a miss.
  // A right one flies in one move from where it is to its own place on the shelf and lands there at the size it will
  // stand at; a wrong one goes to the shelf, is turned away and drops.
  function settle(i,b){const it=game.items[i],el=it.el;if(it.state==='done')return;it.state='done';el.style.clipPath='';el.style.filter='';el.classList.remove('is-lead','is-held');
    const ok=b>=0&&beltPlace(game.plan,game.state,i,b);if(ok)game.sorted++;else{game.misses++;game.streak=0;}
    const s=stage.getBoundingClientRect(),size=el.offsetWidth,quiet=shell.still(),from=el.style.transform,at=/translate\(([-\d.]+)px, ?([-\d.]+)px\)/.exec(from)||[0,0,0],x0=Number(at[1]),y0=Number(at[2]);
    const fly=(frames,ms,after)=>{if(quiet||!el.animate){el.hidden=true;after();return;}const run=game;el.style.transformOrigin='50% 100%';
      el.animate(frames,{duration:ms,easing:'cubic-bezier(.3,.1,.25,1)',fill:'forwards'});setTimeout(()=>{el.hidden=true;if(game===run)after();},ms);};
    if(ok){const target=bins()[b],place=target.querySelectorAll('.kit-slots i')[game.state.fill[b]-1].getBoundingClientRect(),k=place.width*1.08/size,
        x1=place.left+place.width/2-s.left-size/2,y1=place.bottom-place.height*.05-s.top-size,ms=Math.round(Math.max(210,Math.min(330,180+Math.hypot(x1-x0,y1-y0)*.5)));
      game.streak++;const streak=game.streak;el.classList.add('is-fly');
      fly([{transform:from},{transform:'translate('+((x0+x1)/2).toFixed(1)+'px,'+((y0+y1)/2-16).toFixed(1)+'px) scale('+((1+k)/2+.14).toFixed(3)+')',offset:.5},{transform:'translate('+x1.toFixed(1)+'px,'+y1.toFixed(1)+'px) scale('+k.toFixed(3)+')'}],ms,
        ()=>{game.shown[b]=Math.min(game.state.fill[b],game.shown[b]+1);bin(b,true);cheer(target,streak,target.querySelectorAll('.kit-slots i')[game.shown[b]-1]);});}
    else if(b>=0){const target=bins()[b],q=target.getBoundingClientRect(),x1=q.left+q.width/2-s.left-size/2,y1=q.bottom-s.top-size;el.classList.add('is-bad');
      target.classList.remove('is-wrong');void target.offsetWidth;target.classList.add('is-wrong');setTimeout(()=>target.classList.remove('is-wrong'),520);
      fly([{transform:from,opacity:1},{transform:'translate('+x1.toFixed(1)+'px,'+y1.toFixed(1)+'px) scale(.8)',opacity:1,offset:.4},{transform:'translate('+x1.toFixed(1)+'px,'+(y1-8).toFixed(1)+'px) scale(.8) rotate(-8deg)',opacity:1,offset:.6},{transform:'translate('+(x1+10).toFixed(1)+'px,'+(y1+46).toFixed(1)+'px) scale(.7) rotate(24deg)',opacity:0}],520,()=>0);}
    else el.classList.add('is-off');
    if(ok){sound('tap');haptic('light');}else{sound('miss');haptic('firm');}
    if(game.items.every(o=>o.state==='done'))setTimeout(finish,quiet?0:560);}
  // A right answer: the shelf squashes, sparks fly from where the item landed, and a run of them gets called out.
  function cheer(target,streak,spot=target){if(shell.still())return;const s=stage.getBoundingClientRect(),q=spot.getBoundingClientRect(),x=q.left-s.left+q.width/2,y=q.top-s.top+q.height/2;
    target.classList.remove('is-hit');void target.offsetWidth;target.classList.add('is-hit');
    const bits=[];for(let n=0;n<8;n++){const a=n/8*Math.PI*2+.3,el=document.createElement('i');el.className='belt-spark';el.style.cssText='left:'+x+'px;top:'+y+'px;--c:'+SPARK[n%SPARK.length]+';--x:'+(Math.cos(a)*30).toFixed(0)+'px;--y:'+(Math.sin(a)*24).toFixed(0)+'px';fx.append(el);bits.push(el);}
    if(CALLS[streak]){const el=document.createElement('span');el.className='belt-call';el.textContent=CALLS[streak];el.style.left=Math.max(64,Math.min(s.width-64,x))+'px';el.style.top=(unit.getBoundingClientRect().top-s.top)+'px';fx.append(el);bits.push(el);}
    setTimeout(()=>bits.forEach(el=>el.remove()),950);}
  function confetti(){if(shell.still())return;const w=stage.clientWidth,h=stage.clientHeight;for(let n=0;n<28;n++){const el=document.createElement('i');el.className='belt-bit';
    el.style.cssText='left:'+(Math.random()*w).toFixed(0)+'px;--c:'+SPARK[n%SPARK.length]+';--x:'+((Math.random()-.5)*80).toFixed(0)+'px;--y:'+(h*(.6+Math.random()*.4)).toFixed(0)+'px;--r:'+((Math.random()-.5)*900).toFixed(0)+'deg;--d:'+(1.1+Math.random()*.7).toFixed(2)+'s;--w:'+(Math.random()*.3).toFixed(2)+'s';fx.append(el);}
    setTimeout(()=>{fx.innerHTML='';},2400);}
  function finish(){if(!game||game.finished)return;game.finished=true;cancelAnimationFrame(frame);draw();stage.classList.add('is-done');shell.wrap.classList.add('is-won');confetti();titleEl.textContent='Shelves stocked!';
    sum.innerHTML='<span class="belt-tally"><b>'+game.sorted+'</b> shelved <i>·</i> '+(game.misses?'<b>'+game.misses+'</b> missed':'no misses')+'</span>'+
      '<span class="belt-earned"><img src="'+coinArt+'" alt="" draggable="false"><span><small>You earned</small><b>'+format(restockPay(income(),beltStars(game.misses)))+'</b></span></span>';sum.hidden=false;
    shell.foot('collect');sound('coin');haptic('firm');}

  // A tap on a shelf sends the front item there.
  // It answers on touch-down, and a touch on the frame between shelves counts for the nearest one.
  const nearest=(x,y)=>{let best=-1,far=1e9;bins().forEach((el,k)=>{const q=el.getBoundingClientRect(),d=Math.hypot(Math.max(q.left-x,0,x-q.right),Math.max(q.top-y,0,y-q.bottom));if(d<far){far=d;best=k;}});return best;};
  const shelve=b=>{if(b<0||!game||!game.started||game.finished)return;const i=lead();if(i<0)return;settle(i,b);draw();};
  unit.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();shelve(nearest(e.clientX,e.clientY));});
  unit.addEventListener('click',e=>{const el=e.target.closest('.kit-bin');if(el&&e.detail===0)shelve(Number(el.dataset.bin));});
  // Dragging an item: it follows the finger and goes to the shelf it is let go over; let go anywhere else and it is
  // back on the belt where it would have been. A plain tap on an item does nothing to it: the shelves hop instead.
  const binAt=(x,y)=>bins().findIndex(el=>{const q=el.getBoundingClientRect();return x>=q.left-3&&x<=q.right+3&&y>=q.top-6&&y<=q.bottom+10;});
  itemsEl.addEventListener('pointerdown',e=>{const el=e.target.closest('.rush-item');if(!el||!game||!game.started||game.finished||game.drag)return;const i=Number(el.dataset.item),it=game.items[i];if(it.state!=='belt')return;
    e.preventDefault();game.drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,moving:false};try{itemsEl.setPointerCapture(e.pointerId);}catch(err){}});
  itemsEl.addEventListener('pointermove',e=>{const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;const it=game.items[d.i];if(it.state==='done'){game.drag=null;return;}
    if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.moving=true;it.state='held';it.clip='';it.el.style.clipPath='';it.dim='';it.el.style.filter='';it.el.classList.add('is-held');it.el.classList.remove('is-lead');
    const s=stage.getBoundingClientRect(),size=it.el.offsetWidth;it.el.style.transform='translate('+(e.clientX-s.left-size/2)+'px,'+(e.clientY-s.top-size*.75)+'px) scale(1.1)';
    const over=binAt(e.clientX,e.clientY-20);bins().forEach((b,k)=>b.classList.toggle('is-over',k===over));});
  function release(e){const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;game.drag=null;bins().forEach(b=>b.classList.remove('is-over'));
    const it=game.items[d.i];
    if(!d.moving){unit.classList.remove('is-nudge');void unit.offsetWidth;unit.classList.add('is-nudge');setTimeout(()=>unit.classList.remove('is-nudge'),340);return;}
    if(it.state!=='held')return;const over=e.type==='pointerup'?binAt(e.clientX,e.clientY-20):-1;
    if(over>=0)settle(d.i,over);else{it.state='belt';it.el.classList.remove('is-held');}}
  itemsEl.addEventListener('pointerup',release);itemsEl.addEventListener('pointercancel',release);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(game&&shell.isOpen)draw();}).observe(stage);

  // For screenshots and tests: start, jump the clock to `time` seconds shelving everything due before it (sending the
  // first `miss` of them to a wrong shelf), or play the whole delivery with `all`.
  function debug({time,miss=0,all=false}={}){if(!game)return null;
    if(time!==undefined||all){if(!game.started)begin();
      const upto=all?Infinity:time;let missed=0;
      game.plan.items.forEach((it,i)=>{if(!game||game.items[i].state==='done')return;const gone=all||itemAt(game.plan,i,upto)>=.62;if(!gone)return;
        game.t=Math.max(game.t,it.at+.1);game.items[i].state='belt';game.items[i].el.hidden=false;
        const own=game.state.kind.indexOf(it.kind),right=own>=0?own:game.state.kind.indexOf(-1),b=missed<miss&&game.state.kind.some(k=>k>=0&&k!==it.kind)?(missed++,game.state.kind.findIndex(k=>k>=0&&k!==it.kind)):right;
        settle(i,b);if(game&&b===right){game.shown[b]=game.state.fill[b];bin(b,false);}});
      if(!all&&game){game.t=upto;game.t0=clock()-upto*1000;draw();}}
    return game?{sorted:game.sorted,misses:game.misses,finished:game.finished,count:game.plan.items.length}:null;}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
