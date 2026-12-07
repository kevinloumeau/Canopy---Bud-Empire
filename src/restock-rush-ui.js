// Stock rush on the card (rules in restock-rush.js, the card in restock-shell.js). The stage is the back room wall: a
// belt along the top with the delivery chute at its left (showing how many are still to come), and a row of crates
// along the floor, each labelled with a picture of what it takes. The front item wears a marker; tapping a crate sends
// it there. Any item can also be dragged to a crate.
import {createShell,PRODUCTS,PRODUCT_NAMES} from './restock-shell.js';
import {RUSH_STAGES,rushStageIndex,rushPlan,beltRun,itemAt,rushStars,rushBars} from './restock-rush.js';

const HINT='Tap the crate each item belongs in.',HINT_DONE='Delivery sorted. Fewer misses keep more stars.';
const TICK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',CROSS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';

export function mountRush({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',coinArt,random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const shell=createShell({id:'rushModal',title:'Stock rush',income,format,pay,onClose,coinArt,closeLabel:'Close stock rush'}),stage=shell.stage;
  stage.classList.add('rush');
  stage.innerHTML='<div class="rush-belt"><div class="rush-track"><i></i></div><span class="rush-chute"><b></b></span></div>'+
    '<p class="rush-tally" aria-live="polite"><span class="is-good">'+TICK+'<b>0</b></span><span class="is-miss">'+CROSS+'<b>0</b></span></p>'+
    '<div class="rush-bins"></div><div class="rush-items" aria-hidden="true"></div>';
  const $=sel=>stage.querySelector(sel),track=$('.rush-track'),tread=$('.rush-track i'),chute=$('.rush-chute b'),binsEl=$('.rush-bins'),itemsEl=$('.rush-items'),good=$('.rush-tally .is-good b'),bad=$('.rush-tally .is-miss b');
  let game=null,frame=0;
  // The belt's run in stage pixels: an item comes out from under the chute and is off at the track's right end.
  function span(){const s=stage.getBoundingClientRect(),t=track.getBoundingClientRect(),c=stage.querySelector('.rush-chute').getBoundingClientRect();
    return {x0:c.left-s.left+c.width*.5,x1:t.right-s.left-6,y:t.top-s.top};}
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(RUSH_STAGES.length-1,options.stage)):rushStageIndex(done()),plan=rushPlan(RUSH_STAGES[index],random);
    game={plan,started:false,finished:false,t0:0,t:0,sorted:0,misses:0,first:done()<1||!!options.hint,drag:null,items:[]};
    stage.style.setProperty('--bins',plan.stage.bins);stage.classList.remove('is-done');
    binsEl.innerHTML=Array.from({length:plan.stage.bins},(v,k)=>'<button type="button" class="rush-bin" data-bin="'+k+'" aria-label="'+PRODUCT_NAMES[k]+' crate"><span class="rush-label"><img src="'+art(PRODUCTS[k])+'" alt="" draggable="false"></span></button>').join('');
    itemsEl.innerHTML='';
    game.items=plan.items.map((it,i)=>{const el=document.createElement('span');el.className='rush-item';el.dataset.item=i;el.hidden=true;el.innerHTML='<img src="'+art(PRODUCTS[it.kind])+'" alt="" draggable="false">';itemsEl.append(el);return {el,state:'wait'};});
    shell.hint(game.first?HINT:'');shell.foot('start');shell.meter(3,[1,1,1]);
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;},go:start});draw();}
  function start(){if(!game||game.started)return;game.started=true;game.t0=clock();shell.foot('pay');sound('start');haptic('select');if(!shell.still())frame=requestAnimationFrame(tick);}
  const lead=()=>game.items.findIndex(it=>it.state==='belt');
  // One frame: every item to its place on the belt, the front one marked, the chute's count, the tread's slide.
  function draw(){if(!game)return;const g=span(),t=game.t,run=beltRun(game.plan,t),front=lead();let waiting=0;
    game.items.forEach((it,i)=>{if(it.state==='done'||it.state==='held')return;const p=itemAt(game.plan,i,t);
      if(p<0){waiting++;return;}
      if(p>=1&&game.started&&!game.finished){settle(i,-1);return;}
      if(it.state==='wait'){it.state='belt';it.el.hidden=false;}
      const size=it.el.offsetWidth;it.el.style.transform='translate('+(g.x0+(g.x1-g.x0)*p-size/2).toFixed(1)+'px,'+(g.y-size+7).toFixed(1)+'px)';
      it.el.classList.toggle('is-lead',i===front);});
    tread.style.transform='translateX('+((run*(g.x1-g.x0))%28).toFixed(1)+'px)';
    const count=String(waiting);if(chute.textContent!==count)chute.textContent=count;
    if(good.textContent!==String(game.sorted))good.textContent=game.sorted;if(bad.textContent!==String(game.misses))bad.textContent=game.misses;
    shell.meter(rushStars(game.misses),rushBars(game.misses));}
  function tick(){if(!game||game.finished||!game.started)return;game.t=(clock()-game.t0)/1000;draw();
    if(game&&!game.finished)frame=requestAnimationFrame(tick);}
  // An item leaves the belt: into crate `bin`, or off the end (-1). Right crate: sorted. Anything else: a miss.
  function settle(i,bin){const it=game.items[i],kind=game.plan.items[i].kind,el=it.el,ok=bin===kind;if(it.state==='done')return;it.state='done';el.classList.remove('is-lead','is-held');
    if(ok)game.sorted++;else game.misses++;
    const s=stage.getBoundingClientRect(),size=el.offsetWidth;
    if(bin>=0){const b=binsEl.children[bin],q=b.getBoundingClientRect();el.classList.add(ok?'is-in':'is-out');
      el.style.transform='translate('+(q.left-s.left+q.width/2-size/2).toFixed(1)+'px,'+(q.top-s.top-size*.28).toFixed(1)+'px) scale('+(ok?.5:.7)+')';
      b.classList.remove('is-hit','is-wrong');void b.offsetWidth;b.classList.add(ok?'is-hit':'is-wrong');setTimeout(()=>b.classList.remove('is-hit','is-wrong'),520);}
    else el.classList.add('is-off');
    if(ok){sound('tap');haptic('light');}else{sound('miss');haptic('firm');}
    if(game.items.every(o=>o.state==='done'))setTimeout(finish,shell.still()?0:420);}
  function finish(){if(!game||game.finished)return;game.finished=true;cancelAnimationFrame(frame);draw();stage.classList.add('is-done');
    if(game.first)shell.hint(HINT_DONE);shell.foot('collect');sound('coin');haptic('firm');}

  // A tap on a crate sends the front item there.
  binsEl.addEventListener('click',e=>{const b=e.target.closest('.rush-bin');if(!b||!game||!game.started||game.finished)return;const i=lead();if(i<0)return;settle(i,Number(b.dataset.bin));if(shell.still())draw();});
  // Dragging an item: it follows the finger and goes in the crate it is let go over; let go anywhere else and it is
  // back on the belt where it would have been.
  const binAt=(x,y)=>{let found=-1;[...binsEl.children].forEach((b,k)=>{const q=b.getBoundingClientRect();if(x>=q.left-4&&x<=q.right+4&&y>=q.top-30&&y<=q.bottom+12)found=k;});return found;};
  itemsEl.addEventListener('pointerdown',e=>{const el=e.target.closest('.rush-item');if(!el||!game||!game.started||game.finished||game.drag)return;const i=Number(el.dataset.item),it=game.items[i];if(it.state!=='belt')return;
    e.preventDefault();game.drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,moving:false};try{itemsEl.setPointerCapture(e.pointerId);}catch(err){}});
  itemsEl.addEventListener('pointermove',e=>{const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;const it=game.items[d.i];if(it.state==='done'){game.drag=null;return;}
    if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.moving=true;it.state='held';it.el.classList.add('is-held');it.el.classList.remove('is-lead');
    const s=stage.getBoundingClientRect(),size=it.el.offsetWidth;it.el.style.transform='translate('+(e.clientX-s.left-size/2)+'px,'+(e.clientY-s.top-size*.75)+'px) scale(1.1)';
    const over=binAt(e.clientX,e.clientY);[...binsEl.children].forEach((b,k)=>b.classList.toggle('is-over',k===over));});
  function release(e){const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;game.drag=null;[...binsEl.children].forEach(b=>b.classList.remove('is-over'));
    const it=game.items[d.i];if(!d.moving||it.state!=='held')return;const over=e.type==='pointerup'?binAt(e.clientX,e.clientY):-1;
    if(over>=0)settle(d.i,over);else{it.state='belt';it.el.classList.remove('is-held');}}
  itemsEl.addEventListener('pointerup',release);itemsEl.addEventListener('pointercancel',release);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(game&&shell.isOpen)draw();}).observe(stage);

  // For screenshots and tests: start, jump the clock to `time` seconds sorting everything due before it (missing the
  // first `miss` of them), or play the whole delivery with `all`.
  function debug({time,miss=0,all=false}={}){if(!game)return null;
    if(time!==undefined||all){if(!game.started){game.started=true;game.t0=clock();shell.foot('pay');}
      const upto=all?Infinity:time;let missed=0;
      game.plan.items.forEach((it,i)=>{if(game.items[i].state==='done')return;const gone=all||itemAt(game.plan,i,upto)>=.62;if(!gone)return;
        game.t=Math.max(game.t,it.at+.1);game.items[i].state='belt';game.items[i].el.hidden=false;settle(i,missed<miss?(missed++,(it.kind+1)%game.plan.stage.bins):it.kind);});
      if(!all&&game){game.t=upto;game.t0=clock()-upto*1000;draw();}}
    return game?{sorted:game.sorted,misses:game.misses,finished:game.finished,count:game.plan.items.length}:null;}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
