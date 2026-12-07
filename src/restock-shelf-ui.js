// Stock the shelves on the card (rules in restock-shelf.js, the card in restock-shell.js). The stage is a back room
// steel rack: wooden shelves between two punched uprights, each holding empty bins, and under it the floor with the
// delivery's baskets. Drag a basket's product onto a bin (or tap the basket, then the bin) and it pours in. Tap a
// stocked bin to send it back.
import {createShell,PRODUCTS,PRODUCT_NAMES} from './restock-shell.js';
import {SHELF_STAGES,SHELF_DEPTH,shelfStageIndex,shelfDeal,shelfStart,shelfPour,shelfBack,shelfDone,shelfSize,shelfHolds,shelfTimes,shelfStars} from './restock-shelf.js';

const HINT='Drag each basket onto a bin. Fit the whole delivery.',HINT_DONE='Delivery shelved. Faster keeps more stars.';

export function mountShelf({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',coinArt,random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const shell=createShell({id:'shelfModal',title:'Stock the shelves',income,format,pay,onClose,coinArt,closeLabel:'Close stock the shelves'}),stage=shell.stage;
  stage.classList.add('shelf');
  stage.innerHTML='<div class="shelf-unit"></div><div class="shelf-floor"></div><span class="shelf-carry" hidden></span>';
  const unit=stage.querySelector('.shelf-unit'),floor=stage.querySelector('.shelf-floor'),carry=stage.querySelector('.shelf-carry');
  let game=null,frame=0,dragged=false;
  const pic=kind=>'<img src="'+art(PRODUCTS[kind])+'" alt="" draggable="false">';
  const trayEl=i=>unit.querySelector('[data-tray="'+i+'"]');
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(SHELF_STAGES.length-1,options.stage)):shelfStageIndex(done()),deal=shelfDeal(SHELF_STAGES[index],random);
    game={deal,state:shelfStart(deal),picked:-1,start:0,elapsed:0,finished:false,first:done()<1||!!options.hint,drag:null};
    stage.classList.remove('is-done');carry.hidden=true;
    unit.innerHTML=deal.stage.shelves.map((row,s)=>'<div class="shelf-row" style="grid-template-columns:'+row.map(c=>c+'fr').join(' ')+'">'+
      deal.trays.map((t,i)=>t.shelf!==s?'':'<button type="button" class="shelf-tray" data-tray="'+i+'" style="--cols:'+t.cols+'"><span class="shelf-slots"></span></button>').join('')+'</div>').join('');
    floor.style.setProperty('--baskets',deal.baskets.length);
    floor.innerHTML=deal.baskets.map((b,k)=>'<button type="button" class="shelf-basket" data-basket="'+k+'"><span class="shelf-pile">'+pic(b.kind)+pic(b.kind)+pic(b.kind)+'</span><b></b></button>').join('');
    deal.trays.forEach((t,i)=>tray(i,0));deal.baskets.forEach((b,k)=>basket(k));
    shell.hint(game.first?HINT:'');shell.foot('pay');
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;}});paint();}
  // Draws bin `i`: its product standing in rows, the ones from place `from` on popping in; or its bare places.
  function tray(i,from){const el=trayEl(i),t=game.deal.trays[i],kind=game.state.kind[i],n=game.state.fill[i],slots=el.querySelector('.shelf-slots');
    el.classList.toggle('is-stocked',kind>=0);el.setAttribute('aria-label',kind<0?'Empty bin':PRODUCT_NAMES[kind]+' bin, '+n);
    if(kind<0){slots.innerHTML='<i></i>'.repeat(t.cols*SHELF_DEPTH);return;}
    const wide=shelfSize(kind)===2;
    slots.innerHTML=Array.from({length:shelfHolds(t,kind)},(v,k)=>k>=n?'<i'+(wide?' class="is-wide"':'')+'></i>':'<i class="is-in'+(wide?' is-wide':'')+(k>=from&&!shell.still()?'" style="animation-delay:'+((k-from)*40)+'ms"':' is-set"')+'>'+pic(kind)+'</i>').join('');}
  function basket(k){const el=floor.children[k],left=game.state.left[k];el.classList.toggle('is-empty',left===0);el.disabled=left===0;el.querySelector('b').textContent=left;
    el.setAttribute('aria-label',PRODUCT_NAMES[game.deal.baskets[k].kind]+' basket, '+left+' left');if(left===0&&game.picked===k)pick(-1);}
  function pick(k){game.picked=k;[...floor.children].forEach((el,n)=>el.classList.toggle('is-picked',n===k));}
  function paint(){if(!game)return;const n=game.deal.trays.length,t=shelfTimes(n),e=game.elapsed,stars=shelfStars(e,n);
    shell.meter(stars,[2,1,0].map(k=>Math.max(0,Math.min(1,1-(e-k*t.three)/t.three))));}
  function tick(){if(!game||game.finished||!game.start)return;game.elapsed=(clock()-game.start)/1000;paint();frame=requestAnimationFrame(tick);}
  function startClock(){if(game.start||game.finished)return;game.start=clock();if(!shell.still())frame=requestAnimationFrame(tick);}
  function nudge(el,name){el.classList.remove(name);void el.offsetWidth;el.classList.add(name);setTimeout(()=>el.classList.remove(name),420);}
  function finish(){if(!game||game.finished)return;game.finished=true;pick(-1);if(game.start)game.elapsed=(clock()-game.start)/1000;cancelAnimationFrame(frame);paint();stage.classList.add('is-done');
    if(game.first)shell.hint(HINT_DONE);shell.foot('collect');sound('coin');haptic('firm');}
  // Basket `k` into bin `i`: pours what fits, or shakes the bin when it holds something else.
  function pour(k,i){const before=game.state.fill[i],moved=shelfPour(game.deal,game.state,k,i);
    if(moved<0){nudge(trayEl(i),'is-wrong');sound('miss');haptic('firm');return;}
    if(!moved)return;
    startClock();tray(i,before);basket(k);nudge(floor.children[k],'is-hop');sound('tap');haptic('light');
    if(shelfDone(game.deal,game.state))setTimeout(finish,shell.still()?0:Math.min(600,moved*40+260));}
  function back(i){const kind=game.state.kind[i];if(kind<0)return;const k=game.deal.baskets.findIndex(b=>b.kind===kind);
    shelfBack(game.deal,game.state,i);tray(i,0);basket(k);nudge(floor.children[k],'is-hop');sound('tap');haptic('select');}

  floor.addEventListener('click',e=>{const el=e.target.closest('.shelf-basket');if(dragged){dragged=false;return;}if(!el||!game||game.finished||el.disabled)return;const k=Number(el.dataset.basket);
    pick(game.picked===k?-1:k);sound('tap');haptic('select');});
  unit.addEventListener('click',e=>{const el=e.target.closest('.shelf-tray');if(!el||!game||game.finished)return;const i=Number(el.dataset.tray),held=game.state.kind[i],k=game.picked;
    // A basket in hand goes in (an empty bin, or more of the same); otherwise a stocked bin goes back to its basket.
    if(k>=0&&(held<0||held===game.deal.baskets[k].kind)){pour(k,i);return;}
    if(held>=0){back(i);return;}
    [...floor.children].forEach(b=>{if(!b.disabled)nudge(b,'is-hop');});});
  // Dragging from a basket: one of its product follows the finger, the bin under it lights, letting go pours.
  const binAt=(x,y)=>{const el=document.elementFromPoint(x,y),t=el&&el.closest?el.closest('.shelf-tray'):null;return t&&unit.contains(t)?Number(t.dataset.tray):-1;};
  floor.addEventListener('pointerdown',e=>{const el=e.target.closest('.shelf-basket');if(!el||!game||game.finished||el.disabled||game.drag)return;
    dragged=false;game.drag={id:e.pointerId,k:Number(el.dataset.basket),x:e.clientX,y:e.clientY,moving:false};try{floor.setPointerCapture(e.pointerId);}catch(err){}});
  floor.addEventListener('pointermove',e=>{const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;
    if(!d.moving){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.moving=true;dragged=true;pick(d.k);carry.innerHTML=pic(game.deal.baskets[d.k].kind);carry.hidden=false;}
    const s=stage.getBoundingClientRect();carry.style.transform='translate('+(e.clientX-s.left-28)+'px,'+(e.clientY-s.top-50)+'px)';
    const over=binAt(e.clientX,e.clientY-22);unit.querySelectorAll('.shelf-tray').forEach(t=>t.classList.toggle('is-over',Number(t.dataset.tray)===over));});
  function release(e){const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;game.drag=null;carry.hidden=true;unit.querySelectorAll('.shelf-tray').forEach(t=>t.classList.remove('is-over'));
    if(!d.moving)return;const over=e.type==='pointerup'?binAt(e.clientX,e.clientY-22):-1;
    if(over>=0){pour(d.k,over);if(game&&game.picked===d.k)pick(-1);}}
  floor.addEventListener('pointerup',release);floor.addEventListener('pointercancel',release);

  // For screenshots and tests: stock the first `filled` bins the way the deal was made (or `all`), set the clock to
  // `elapsed` seconds, and pick up basket `pick`.
  function debug({filled=0,all=false,elapsed,pick:hold}={}){if(!game)return null;
    const count=all?game.deal.trays.length:filled;
    for(let i=0,n=0;i<game.deal.trays.length&&n<count;i++){if(game.state.kind[i]>=0)continue;const k=game.deal.baskets.findIndex(b=>b.kind===game.deal.trays[i].home);shelfPour(game.deal,game.state,k,i);tray(i,0);basket(k);n++;}
    if(elapsed!==undefined){game.elapsed=elapsed;game.start=clock()-elapsed*1000;}
    if(hold!==undefined&&!game.finished)pick(hold);
    paint();if(shelfDone(game.deal,game.state)&&!game.finished){const e=game.elapsed;finish();if(elapsed!==undefined){game.elapsed=e;paint();}}
    return {stocked:game.state.kind.filter(k=>k>=0).length,trays:game.deal.trays.length,left:game.state.left.reduce((a,b)=>a+b,0),finished:game.finished};}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
