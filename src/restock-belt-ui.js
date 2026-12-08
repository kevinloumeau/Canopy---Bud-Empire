// Stock the shelves, belt version, on the card (rules in restock-belt.js, belt motion in restock-rush.js, the card in
// restock-shell.js). The stage is the back room: the shop's oak shelving unit of empty cubbies on top, and under it the belt with the
// delivery chute at its left (showing how many are still to come). The front item stands a little taller; tapping a shelf sends
// it there. Any item can also be dragged to a bin.
import {createShell,PRODUCTS,PRODUCT_NAMES} from './restock-shell.js';
import {tieLast} from './no-lone-words.js';
import {beltRun,itemAt} from './restock-rush.js';
import {restockPay} from './restock.js';
import {BELT_STAGES,BELT_PLACES,beltStageIndex,beltPlan,beltStart,beltPlace,beltStars} from './restock-belt.js';

// The quick how-to shown over the stage until Start (Kevin: "add quick instructions too").
// The spark and confetti colours (the shop's cream, gold and lime), and what a run of right answers is called.
const CRATE=['#f3d98f','#b8e05a','#fffaf0','#e7b94a','#8fd16a','#f6ecd2'],CALLS={3:'Nice!',5:'On a roll!',8:'Unstoppable!',12:'Perfect run!'};
const HOW=[['Watch','Items roll in.'],['Tap','Pick a shelf for it.'],['Match','Same product, same shelf.']];

export function mountBelt({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',coinArt,random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const shell=createShell({id:'beltModal',title:'Stock the shelves',income,format,pay,onClose,coinArt,closeLabel:'Close stock the shelves'}),stage=shell.stage;
  stage.classList.add('shelf','belt');
  stage.innerHTML='<div class="shelf-unit"></div><div class="rush-belt"><div class="rush-track"><i></i></div><span class="rush-chute"><small>Remaining</small><b></b></span><p class="belt-sum" hidden></p></div><div class="rush-items" aria-hidden="true"></div><div class="belt-fx" aria-hidden="true"></div><ol class="belt-how"></ol>';
  const $=sel=>stage.querySelector(sel),unit=$('.shelf-unit'),track=$('.rush-track'),tread=$('.rush-track i'),chute=$('.rush-chute b'),itemsEl=$('.rush-items'),how=$('.belt-how'),fx=$('.belt-fx'),sum=$('.belt-sum'),titleEl=shell.wrap.querySelector('h2');
  shell.wrap.insertAdjacentHTML('afterbegin','<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="beltGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".45" stop-color="#f2cd62"/><stop offset="1" stop-color="#d9a032"/></linearGradient></defs></svg>');
  let game=null,frame=0;
  const pic=kind=>'<img src="'+art(PRODUCTS[kind])+'" alt="" draggable="false">';
  const bins=()=>[...unit.querySelectorAll('.shelf-tray')];
  // The belt's run in stage pixels: an item comes out from under the chute and is off at the track's right end.
  function span(){const s=stage.getBoundingClientRect(),t=track.getBoundingClientRect(),c=stage.querySelector('.rush-chute').getBoundingClientRect();
    return {x0:c.left-s.left+c.width*.5,x1:t.right-s.left-6,y:t.top-s.top};}
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(BELT_STAGES.length-1,options.stage)):beltStageIndex(done()),plan=beltPlan(BELT_STAGES[index],random,PRODUCTS.length);
    game={plan,state:beltStart(plan),started:false,finished:false,t0:0,t:0,sorted:0,misses:0,streak:0,first:done()<1||!!options.hint,drag:null,items:[]};
    stage.classList.remove('is-done');
    unit.innerHTML=Array.from({length:plan.stage.bins/2},(v,s)=>'<div class="shelf-row" style="grid-template-columns:1fr 1fr">'+[0,1].map(n=>'<button type="button" class="shelf-tray" data-bin="'+(s*2+n)+'" style="--cols:3;--c:'+CRATE[(s*2+n)%CRATE.length]+'"><span class="shelf-slots"></span></button>').join('')+'</div>').join('');
    bins().forEach((el,b)=>bin(b,false));
    itemsEl.innerHTML='';
    game.items=plan.items.map((it,i)=>{const el=document.createElement('span');el.className='rush-item';el.dataset.item=i;el.hidden=true;el.innerHTML=pic(it.kind);itemsEl.append(el);return {el,state:'wait'};});
    {const k=plan.items[0].kind,p='<img src="'+art(PRODUCTS[k])+'" alt="">',pics=['<span class="how-pic how-roll">'+p+'</span>','<span class="how-pic how-tap"><span class="how-crate" style="--c:'+CRATE[1]+'"></span></span>','<span class="how-pic how-same"><span class="how-crate" style="--c:'+CRATE[0]+'">'+p+p+'</span></span>'];
      how.innerHTML=HOW.map((line,n)=>'<li><b>'+(n+1)+'</b>'+pics[n]+'<span><strong>'+line[0]+'</strong>'+tieLast(line[1])+'</span></li>').join('');how.hidden=false;}
    fx.innerHTML='';shell.wrap.classList.remove('is-won');shell.wrap.classList.add('is-intro');titleEl.textContent='Stock the shelves';sum.hidden=true;
    game.total={};plan.items.forEach(it=>{game.total[it.kind]=(game.total[it.kind]||0)+1;});
    shell.hint('');shell.foot('start');shell.meter(3,[1,1,1]);
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;},go:start});draw();}
  // Draws bin `b`: its product in rows (the newest popping in), then its bare places.
  function bin(b,pop){const el=bins()[b],kind=game.state.kind[b],n=game.state.fill[b];
    el.setAttribute('aria-label',kind<0?'Empty shelf':PRODUCT_NAMES[kind]+' shelf, '+n);el.classList.toggle('is-full',kind>=0&&n===game.total[kind]);
    // Places fill from the front row (along the crate's lip), left to right, then the row behind it.
    el.querySelector('.shelf-slots').innerHTML=Array.from({length:BELT_PLACES},(v,k)=>{const back=k>=BELT_PLACES/2,at=' style="grid-area:'+(back?1:2)+'/'+(k%(BELT_PLACES/2)+1)+'"';
      return k>=n?'<i class="c'+(k%(BELT_PLACES/2))+(back?' is-back':'')+'"'+at+'></i>':'<i class="is-in c'+(k%(BELT_PLACES/2))+(back?' is-back':'')+(pop&&k===n-1&&!shell.still()?'':' is-set')+'"'+at+'>'+pic(kind)+'</i>';}).join('');}
  function start(){if(!game||game.started)return;how.hidden=true;shell.wrap.classList.remove('is-intro');game.started=true;game.t0=clock();shell.foot('pay');sound('start');haptic('select');if(!shell.still())frame=requestAnimationFrame(tick);}
  const lead=()=>game.items.findIndex(it=>it.state==='belt');
  // One frame: every item to its place on the belt, the front one marked, the chute's count, the tread's slide.
  function draw(){if(!game)return;const g=span(),t=game.t,run=beltRun(game.plan,t),front=lead();let waiting=0;
    game.items.forEach((it,i)=>{if(it.state==='done'||it.state==='held')return;const p=itemAt(game.plan,i,t);
      if(p<0){waiting++;return;}
      if(p>=1&&game.started&&!game.finished){settle(i,-1);return;}
      if(it.state==='wait'){it.state='belt';it.el.hidden=false;if(!shell.still())it.el.classList.add('is-new');}
      const size=it.el.offsetWidth;it.el.style.transform='translate('+(g.x0+(g.x1-g.x0)*p-size/2).toFixed(1)+'px,'+(g.y-size+7).toFixed(1)+'px)';
      it.el.classList.toggle('is-lead',i===front);});
    unit.classList.toggle('is-ready',front>=0&&game.started&&!game.finished);
    tread.style.transform='translateX('+((run*(g.x1-g.x0))%28).toFixed(1)+'px)';
    const count=String(game.plan.items.length-game.sorted-game.misses);if(chute.textContent!==count)chute.textContent=count;
    shell.meter(beltStars(game.misses),[1,1,1]);}
  function tick(){if(!game||game.finished||!game.started)return;game.t=(clock()-game.t0)/1000;draw();
    if(game&&!game.finished)frame=requestAnimationFrame(tick);}
  // An item leaves the belt: to bin `b`, or off the end (-1). It goes in when the rules let it; anything else is a miss.
  function settle(i,b){const it=game.items[i],el=it.el;if(it.state==='done')return;it.state='done';el.classList.remove('is-lead','is-held');
    const ok=b>=0&&beltPlace(game.plan,game.state,i,b);if(ok)game.sorted++;else{game.misses++;game.streak=0;}
    const s=stage.getBoundingClientRect(),size=el.offsetWidth;
    if(b>=0){const target=bins()[b],q=target.getBoundingClientRect();el.classList.add(ok?'is-in':'is-out');
      el.style.transform='translate('+(q.left-s.left+q.width/2-size/2).toFixed(1)+'px,'+(q.top-s.top+q.height/2-size/2).toFixed(1)+'px) scale('+(ok?.6:.8)+')';
      if(ok){game.streak++;setTimeout(()=>{if(game){bin(b,true);cheer(target,game.streak);}},shell.still()?0:200);}
      else{target.classList.remove('is-wrong');void target.offsetWidth;target.classList.add('is-wrong');setTimeout(()=>target.classList.remove('is-wrong'),520);}}
    else el.classList.add('is-off');
    if(shell.still()&&ok)bin(b,false);
    if(ok){sound('tap');haptic('light');}else{sound('miss');haptic('firm');}
    if(game.items.every(o=>o.state==='done'))setTimeout(finish,shell.still()?0:520);}
  // A right answer: the crate squashes, sparks fly in its colour, and a run of them gets called out.
  function cheer(target,streak){if(shell.still())return;const s=stage.getBoundingClientRect(),q=target.getBoundingClientRect(),x=q.left-s.left+q.width/2,y=q.top-s.top+q.height/2,c=target.style.getPropertyValue('--c');
    target.classList.remove('is-hit');void target.offsetWidth;target.classList.add('is-hit');
    const bits=[];for(let n=0;n<8;n++){const a=n/8*Math.PI*2+.3,el=document.createElement('i');el.className='belt-spark';el.style.cssText='left:'+x+'px;top:'+y+'px;--c:'+c+';--x:'+(Math.cos(a)*38).toFixed(0)+'px;--y:'+(Math.sin(a)*30).toFixed(0)+'px';fx.append(el);bits.push(el);}
    if(CALLS[streak]){const el=document.createElement('span');el.className='belt-call';el.textContent=CALLS[streak];el.style.left=Math.max(64,Math.min(s.width-64,x))+'px';el.style.top=y+'px';fx.append(el);bits.push(el);}
    setTimeout(()=>bits.forEach(el=>el.remove()),950);}
  function confetti(){if(shell.still())return;const w=stage.clientWidth,h=stage.clientHeight;for(let n=0;n<28;n++){const el=document.createElement('i');el.className='belt-bit';
    el.style.cssText='left:'+(Math.random()*w).toFixed(0)+'px;--c:'+CRATE[n%CRATE.length]+';--x:'+((Math.random()-.5)*80).toFixed(0)+'px;--y:'+(h*(.6+Math.random()*.4)).toFixed(0)+'px;--r:'+((Math.random()-.5)*900).toFixed(0)+'deg;--d:'+(1.1+Math.random()*.7).toFixed(2)+'s;--w:'+(Math.random()*.3).toFixed(2)+'s';fx.append(el);}
    setTimeout(()=>{fx.innerHTML='';},2400);}
  function finish(){if(!game||game.finished)return;game.finished=true;cancelAnimationFrame(frame);draw();stage.classList.add('is-done');shell.wrap.classList.add('is-won');confetti();titleEl.textContent='Shelves stocked!';
    sum.innerHTML='<b>'+game.sorted+'</b> shelved'+(game.misses?' <i>·</i> <b>'+game.misses+'</b> missed':' <i>·</i> no misses');sum.hidden=false;
    shell.foot('collect');sound('coin');haptic('firm');
    // The stars land one by one, then the reward counts up on the Collect button.
    if(!shell.still()){const btn=shell.wrap.querySelector('.restock-done'),amount=restockPay(income(),beltStars(game.misses)),t0=performance.now()+420,run=()=>{if(!game||!game.finished||btn.hidden)return;const u=Math.max(0,Math.min(1,(performance.now()-t0)/750));
      btn.textContent='Collect '+format(amount*(1-Math.pow(1-u,3)));if(u<1)requestAnimationFrame(run);};btn.textContent='Collect '+format(0);requestAnimationFrame(run);}}

  // A tap on a bin sends the front item there.
  unit.addEventListener('click',e=>{const el=e.target.closest('.shelf-tray');if(!el||!game||!game.started||game.finished)return;const i=lead();if(i<0)return;settle(i,Number(el.dataset.bin));if(shell.still())draw();});
  // Dragging an item: it follows the finger and goes to the bin it is let go over; let go anywhere else and it is
  // back on the belt where it would have been.
  const binAt=(x,y)=>bins().findIndex(el=>{const q=el.getBoundingClientRect();return x>=q.left-3&&x<=q.right+3&&y>=q.top-6&&y<=q.bottom+10;});
  itemsEl.addEventListener('pointerdown',e=>{const el=e.target.closest('.rush-item');if(!el||!game||!game.started||game.finished||game.drag)return;const i=Number(el.dataset.item),it=game.items[i];if(it.state!=='belt')return;
    e.preventDefault();game.drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,moving:false};try{itemsEl.setPointerCapture(e.pointerId);}catch(err){}});
  itemsEl.addEventListener('pointermove',e=>{const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;const it=game.items[d.i];if(it.state==='done'){game.drag=null;return;}
    if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.moving=true;it.state='held';it.el.classList.add('is-held');it.el.classList.remove('is-lead');
    const s=stage.getBoundingClientRect(),size=it.el.offsetWidth;it.el.style.transform='translate('+(e.clientX-s.left-size/2)+'px,'+(e.clientY-s.top-size*.75)+'px) scale(1.1)';
    const over=binAt(e.clientX,e.clientY-20);bins().forEach((b,k)=>b.classList.toggle('is-over',k===over));});
  function release(e){const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;game.drag=null;bins().forEach(b=>b.classList.remove('is-over'));
    const it=game.items[d.i];
    // A plain tap on an item does nothing to it: the shelves hop, to show where the tap belongs.
    if(!d.moving){unit.classList.remove('is-nudge');void unit.offsetWidth;unit.classList.add('is-nudge');setTimeout(()=>unit.classList.remove('is-nudge'),340);return;}
    if(it.state!=='held')return;const over=e.type==='pointerup'?binAt(e.clientX,e.clientY-20):-1;
    if(over>=0)settle(d.i,over);else{it.state='belt';it.el.classList.remove('is-held');}}
  itemsEl.addEventListener('pointerup',release);itemsEl.addEventListener('pointercancel',release);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(game&&shell.isOpen)draw();}).observe(stage);

  // For screenshots and tests: start, jump the clock to `time` seconds shelving everything due before it (sending the
  // first `miss` of them to a wrong bin), or play the whole delivery with `all`.
  function debug({time,miss=0,all=false}={}){if(!game)return null;
    if(time!==undefined||all){if(!game.started){how.hidden=true;shell.wrap.classList.remove('is-intro');game.started=true;game.t0=clock();shell.foot('pay');}
      const upto=all?Infinity:time;let missed=0;
      game.plan.items.forEach((it,i)=>{if(!game||game.items[i].state==='done')return;const gone=all||itemAt(game.plan,i,upto)>=.62;if(!gone)return;
        game.t=Math.max(game.t,it.at+.1);game.items[i].state='belt';game.items[i].el.hidden=false;
        const own=game.state.kind.indexOf(it.kind),right=own>=0?own:game.state.kind.indexOf(-1),b=missed<miss&&game.state.kind.some(k=>k>=0&&k!==it.kind)?(missed++,game.state.kind.findIndex(k=>k>=0&&k!==it.kind)):right;
        settle(i,b);if(game&&b===right)bin(b,false);});
      if(!all&&game){game.t=upto;game.t0=clock()-upto*1000;draw();}}
    return game?{sorted:game.sorted,misses:game.misses,finished:game.finished,count:game.plan.items.length}:null;}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
