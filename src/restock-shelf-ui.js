// Stock the shelves on the card (rules in restock-shelf.js, the card in restock-shell.js). The stage is a back room
// shelving unit: wooden shelves between two uprights, each holding open bins with a picture label on the shelf edge under each, and under it the floor with three delivery baskets. Tap a basket to pick it up, tap a tray to fill it.
import {createShell,PRODUCTS,PRODUCT_NAMES} from './restock-shell.js';
import {SHELF_STAGES,SHELF_FLOOR,SHELF_DEPTH,SHELF_MISS,shelfStageIndex,shelfDeal,shelfStart,shelfPour,shelfDone,shelfTimes,shelfStars} from './restock-shelf.js';

const HINT='Tap a basket, then the bin with its label.',HINT_DONE='Shelves stocked. Faster keeps more stars.';

export function mountShelf({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',coinArt,random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const shell=createShell({id:'shelfModal',title:'Stock the shelves',income,format,pay,onClose,coinArt,closeLabel:'Close stock the shelves'}),stage=shell.stage;
  stage.classList.add('shelf');
  stage.innerHTML='<div class="shelf-unit"></div><div class="shelf-floor"></div>';
  const unit=stage.querySelector('.shelf-unit'),floor=stage.querySelector('.shelf-floor');
  let game=null,frame=0;
  const pic=kind=>'<img src="'+art(PRODUCTS[kind])+'" alt="" draggable="false">';
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(SHELF_STAGES.length-1,options.stage)):shelfStageIndex(done()),deal=shelfDeal(SHELF_STAGES[index],random,PRODUCTS.length);
    game={deal,state:shelfStart(deal),picked:-1,start:0,elapsed:0,finished:false,first:done()<1||!!options.hint};
    stage.classList.remove('is-done');
    unit.innerHTML=deal.stage.shelves.map((row,s)=>'<div class="shelf-row" style="grid-template-columns:'+row.map(c=>c+'fr').join(' ')+'">'+
      deal.trays.map((t,i)=>t.shelf!==s?'':'<button type="button" class="shelf-tray" data-tray="'+i+'" style="--cols:'+t.cols+'" aria-label="'+PRODUCT_NAMES[t.kind]+' tray, empty"><span class="shelf-slots">'+Array.from({length:t.cap},()=>'<i>'+pic(t.kind)+'</i>').join('')+'</span><span class="shelf-tag">'+pic(t.kind)+'</span></button>').join('')+'</div>').join('');
    floor.innerHTML=Array.from({length:SHELF_FLOOR},(v,k)=>'<button type="button" class="shelf-basket" data-slot="'+k+'"></button>').join('');
    for(let k=0;k<SHELF_FLOOR;k++)basket(k,false);
    shell.hint(game.first?HINT:'');shell.foot('pay');
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;}});paint();}
  // Draws the basket standing in floor place `slot` (or the gap left once the line has run out).
  function basket(slot,arrive){const el=floor.children[slot],b=game.state.floor[slot];el.classList.remove('is-picked','is-new');el.classList.toggle('is-gone',b<0);el.disabled=b<0;
    if(b<0){el.innerHTML='';el.removeAttribute('aria-label');return;}
    const kind=game.deal.baskets[b].kind,left=game.state.left[b];
    el.innerHTML='<span class="shelf-pile">'+pic(kind)+pic(kind)+pic(kind)+'</span><b>'+left+'</b>';el.setAttribute('aria-label',PRODUCT_NAMES[kind]+' basket, '+left+' left');
    if(arrive&&!shell.still()){void el.offsetWidth;el.classList.add('is-new');}}
  function pick(slot){game.picked=slot;[...floor.children].forEach((el,k)=>el.classList.toggle('is-picked',k===slot));
    // The trays the picked basket fills step forward, so the eye goes straight to them.
    const b=slot<0?-1:game.state.floor[slot],kind=b<0?-1:game.deal.baskets[b].kind;
    unit.querySelectorAll('.shelf-tray').forEach(el=>{const i=Number(el.dataset.tray),t=game.deal.trays[i];el.classList.toggle('is-open',t.kind===kind&&game.state.fill[i]<t.cap);});}
  function paint(){if(!game)return;const n=game.deal.trays.length,t=shelfTimes(n),e=game.elapsed+game.state.misses*SHELF_MISS,stars=shelfStars(e,n);
    shell.meter(stars,[2,1,0].map(k=>Math.max(0,Math.min(1,1-(e-k*t.three)/t.three))));}
  function tick(){if(!game||game.finished||!game.start)return;game.elapsed=(clock()-game.start)/1000;paint();frame=requestAnimationFrame(tick);}
  function startClock(){if(game.start||game.finished)return;game.start=clock();if(!shell.still())frame=requestAnimationFrame(tick);}
  function nudge(el,name){el.classList.remove(name);void el.offsetWidth;el.classList.add(name);setTimeout(()=>el.classList.remove(name),420);}
  function fill(i,from){const el=unit.querySelector('[data-tray="'+i+'"]'),t=game.deal.trays[i],n=game.state.fill[i];
    [...el.querySelectorAll('.shelf-slots i')].forEach((slot,k)=>{if(k<n&&!slot.classList.contains('is-in')){slot.style.animationDelay=shell.still()?'0s':((k-from)*45)+'ms';slot.classList.add('is-in');}});
    el.classList.toggle('is-full',n===t.cap);el.setAttribute('aria-label',PRODUCT_NAMES[t.kind]+' tray, '+(n===t.cap?'full':'empty'));}
  function finish(){if(!game||game.finished)return;game.finished=true;pick(-1);if(game.start)game.elapsed=(clock()-game.start)/1000;cancelAnimationFrame(frame);paint();stage.classList.add('is-done');
    if(game.first)shell.hint(HINT_DONE);shell.foot('collect');sound('coin');haptic('firm');}

  floor.addEventListener('click',e=>{const el=e.target.closest('.shelf-basket');if(!el||!game||game.finished||el.disabled)return;const slot=Number(el.dataset.slot);
    startClock();pick(game.picked===slot?-1:slot);sound('tap');haptic('select');});
  unit.addEventListener('click',e=>{const el=e.target.closest('.shelf-tray');if(!el||!game||game.finished)return;
    // No basket in hand: the baskets hop, to show where to start.
    if(game.picked<0){[...floor.children].forEach(b=>{if(!b.disabled)nudge(b,'is-hop');});return;}
    const i=Number(el.dataset.tray),slot=game.picked,before=game.state.fill[i],moved=shelfPour(game.deal,game.state,slot,i);
    if(moved<0){nudge(el,'is-wrong');sound('miss');haptic('firm');paint();return;}
    if(!moved)return;
    fill(i,before);sound('tap');haptic('light');
    const emptied=game.state.floor[slot]<0||game.deal.baskets[game.state.floor[slot]].count===game.state.left[game.state.floor[slot]];
    if(emptied){basket(slot,true);pick(-1);}else{floor.children[slot].querySelector('b').textContent=game.state.left[game.state.floor[slot]];nudge(floor.children[slot],'is-hop');pick(slot);}
    if(shelfDone(game.deal,game.state))setTimeout(finish,shell.still()?0:Math.min(600,moved*45+260));});

  // For screenshots and tests: pick the basket in floor place `pick`, fill the first `filled` trays in arrival order
  // (or `all`), and set the clock to `elapsed` seconds.
  function debug({filled=0,all=false,elapsed,pick:hold}={}){if(!game)return null;
    const count=all?game.deal.trays.length:filled;
    for(let n=0;n<count&&game&&!shelfDone(game.deal,game.state);n++){const slot=game.state.floor.findIndex(b=>b>=0),kind=game.deal.baskets[game.state.floor[slot]].kind,i=game.deal.trays.findIndex((t,k)=>t.kind===kind&&game.state.fill[k]<t.cap),before=game.state.fill[i];
      shelfPour(game.deal,game.state,slot,i);fill(i,before);for(let k=0;k<SHELF_FLOOR;k++)basket(k,false);}
    if(elapsed!==undefined){game.elapsed=elapsed;game.start=clock()-elapsed*1000;}
    if(hold!==undefined&&!game.finished)pick(hold);
    paint();if(shelfDone(game.deal,game.state)&&!game.finished){const e=game.elapsed;finish();if(elapsed!==undefined){game.elapsed=e;paint();}}
    return {full:game.state.fill.filter((n,i)=>n===game.deal.trays[i].cap).length,trays:game.deal.trays.length,misses:game.state.misses,finished:game.finished};}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
