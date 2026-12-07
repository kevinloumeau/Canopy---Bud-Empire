// The restock card (rules in restock.js): one forest-glass dialog like the lucky spin's. A star meter on top (three
// stars, each with a bar that drains), the rack of strain shelves with the delivery cart beside them, and one footer
// that shows what the job pays right now and turns into the cream Collect button when the shelves are right.
//
// Jars are their own layer over the rack, each placed by a transform on its slot, so a move is one CSS transition and
// input never waits on it. Tap a shelf to lift its top jar and tap another to set it down, or drag it across.
import {manageDialog} from './dialog-focus.js';
import {tieLast} from './no-lone-words.js';
import {deal,stageFor,STAGES,canMove,move,settled,solved,shelfDone,solve,starTimes,starsAt,restockPay} from './restock.js';

const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l3 6.2 6.8 1-4.9 4.8 1.2 6.8L12 17.8 5.9 21l1.2-6.8L2.2 9.4l6.8-1z"/></svg>';
const CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
// Shelf colours, matched to the stand under each strain's bud in Kevin's renders (strain-N.png), so a jar and its
// shelf share a colour. The last is lifted from the render's navy so it shows on forest glass.
const TINT=['#cfe6c8','#e9a544','#c9aef0','#7d74e0'];
// The first restock's one line of help, and what takes its place when the shelves are right (so the card keeps its
// height and the star rule is said once, when it has just mattered). Later restocks show neither.
const HINT='Put each strain on its own shelf.',HINT_DONE='Shelves stocked. Faster keeps more stars.';

export function mountRestock({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},names=['Meadow Mint','Amber Bloom','Violet Haze','Midnight Orchid'],
  art=i=>'icons/3d/strain-'+i+'.png',boxArt='icons/3d/goal-box.png',coinArt='icons/3d/goal-coin.png',random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const wrap=document.createElement('div');wrap.className='restock-wrap';wrap.id='restockModal';wrap.hidden=true;
  wrap.innerHTML='<div class="restock" role="dialog" aria-modal="true" aria-labelledby="restockTitle">'+
    '<div class="restock-head"><h2 id="restockTitle">Restock</h2><button type="button" class="restock-close" aria-label="Close the restock">×</button></div>'+
    '<div class="restock-meter" role="img">'+[0,1,2].map(k=>'<span class="restock-star" data-star="'+(k+1)+'">'+STAR+'<i><b></b></i></span>').join('')+'</div>'+
    '<p class="restock-hint"></p>'+
    '<div class="restock-rack"><div class="restock-bays"></div><div class="restock-jars" aria-hidden="true"></div></div>'+
    '<div class="restock-foot"><p class="restock-pay" role="status" aria-live="polite"><img src="'+coinArt+'" alt="" draggable="false"><b></b></p>'+
    '<button type="button" class="restock-collect" hidden></button></div>'+
  '</div>';
  document.body.append(wrap);
  const $=sel=>wrap.querySelector(sel),rack=$('.restock-rack'),baysEl=$('.restock-bays'),jarsEl=$('.restock-jars'),meter=$('.restock-meter'),payEl=$('.restock-pay'),collect=$('.restock-collect'),hint=$('.restock-hint');
  const still=()=>!!(window.__canopySnap||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  // One game: the layout, its par, the jar elements by bay (same order as the layout), what is lifted, and the clock.
  let game=null,frame=0;
  function close(){if(wrap.hidden)return;wrap.hidden=true;cancelAnimationFrame(frame);game=null;onClose();}
  $('.restock-close').onclick=close;wrap.addEventListener('click',e=>{if(e.target===wrap)close();});manageDialog(wrap,close);

  function open(options={}){
    const stage=options.stage!==undefined?STAGES[Math.max(0,Math.min(STAGES.length-1,options.stage))]:stageFor(done());
    const {layout,par}=deal(stage,random);
    game={layout,par,stage,jars:[],sel:null,start:0,elapsed:0,finished:false,stars:3,first:done()<1||!!options.hint,moves:0,drag:null};
    const cols=layout.bays.length;rack.style.setProperty('--cols',cols);rack.style.setProperty('--cap',Math.max(...layout.caps));
    rack.classList.remove('is-done');collect.hidden=true;payEl.hidden=false;hint.hidden=!game.first;hint.textContent=tieLast(HINT);
    baysEl.innerHTML=layout.bays.map((b,i)=>{const home=i<layout.kinds,cap=layout.caps[i];
      return '<button type="button" class="restock-bay'+(home?'':' is-cart')+'" data-bay="'+i+'"'+(home?' style="--tint:'+TINT[i]+'"':'')+'>'+
        '<span class="restock-slots">'+Array(cap).fill('<i class="restock-slot"></i>').join('')+'</span>'+
        '<span class="restock-tag">'+(home?'<img src="'+art(i)+'" alt="" draggable="false">'+CHECK:'<img src="'+boxArt+'" alt="" draggable="false">')+'</span></button>';}).join('');
    jarsEl.innerHTML='';
    game.jars=layout.bays.map(b=>b.map(kind=>{const el=document.createElement('span');el.className='restock-jar';el.dataset.kind=kind;
      el.innerHTML='<img src="'+art(kind)+'" alt="" draggable="false">';jarsEl.append(el);return el;}));
    wrap.hidden=false;place(true);paint();$('.restock-close').focus({preventScroll:true});}

  // Where slot k (from the bottom) of bay i sits inside the rack, and the hover spot above the bay.
  const bayEl=i=>baysEl.children[i];
  function slotBox(i,k){const slots=bayEl(i).querySelectorAll('.restock-slot'),s=slots[slots.length-1-k].getBoundingClientRect(),r=rack.getBoundingClientRect();
    return {x:s.left-r.left,y:s.top-r.top,size:s.width};}
  function hoverBox(i){const top=slotBox(i,game.layout.caps[i]-1);return {x:top.x,y:top.y-top.size*.62,size:top.size};}
  function put(el,box,instant){el.style.width=el.style.height=box.size+'px';
    if(instant||still()){el.style.transition='none';el.style.transform='translate('+box.x+'px,'+box.y+'px)';void el.offsetWidth;el.style.transition='';}
    else el.style.transform='translate('+box.x+'px,'+box.y+'px)';}
  // Puts every jar on its slot (the lifted one above its bay), and marks the settled jars and finished shelves.
  function place(instant){if(!game)return;const l=game.layout;
    l.bays.forEach((b,i)=>{const home=settled(l,i);
      game.jars[i].forEach((el,k)=>{const up=game.sel===i&&k===b.length-1&&!game.finished;
        if(!(up&&game.drag&&game.drag.moving))put(el,up?hoverBox(i):slotBox(i,k),instant);
        el.classList.toggle('is-up',up);el.classList.toggle('is-home',k<home);});
      const bay=bayEl(i);bay.classList.toggle('is-done',shelfDone(l,i));bay.classList.toggle('is-picked',game.sel===i);
      bay.setAttribute('aria-label',(i<l.kinds?names[i]+' shelf':'Delivery cart')+', '+b.length+' of '+l.caps[i]+(game.sel===i?', top jar lifted':''));});}
  // The meter and the footer: stars still held, each star's bar, and what the job pays at that many stars.
  function paint(){if(!game)return;const t=starTimes(game.par),e=game.elapsed,stars=game.finished?game.stars:starsAt(e,game.par);game.stars=stars;
    meter.querySelectorAll('.restock-star').forEach((el,k)=>{const from=(2-k)*t.three,share=Math.max(0,Math.min(1,1-(e-from)/t.three));
      el.classList.toggle('is-lost',k+1>stars);el.querySelector('b').style.transform='scaleX('+(k===0&&share<=0?0:share).toFixed(3)+')';});
    meter.setAttribute('aria-label',stars+' of 3 stars');
    const amount=format(restockPay(income(),stars)),b=payEl.querySelector('b');if(b.textContent!==amount)b.textContent=amount;
    if(game.finished){const label='Collect '+amount;if(collect.textContent!==label)collect.textContent=label;}}
  function tick(){if(!game||game.finished||!game.start)return;game.elapsed=(clock()-game.start)/1000;paint();frame=requestAnimationFrame(tick);}
  function startClock(){if(game.start||game.finished)return;game.start=clock();if(!still())frame=requestAnimationFrame(tick);}

  function lift(i){game.sel=i;startClock();sound('tap');haptic('light');place();}
  function drop(){game.sel=null;place();}
  function nudge(i){const el=bayEl(i);el.classList.remove('is-full');void el.offsetWidth;el.classList.add('is-full');haptic('light');}
  function go(from,to){const l=game.layout,el=game.jars[from].pop();if(!move(l,from,to)){game.jars[from].push(el);return false;}
    game.jars[to].push(el);game.sel=null;game.moves++;startClock();
    el.classList.add('is-moving');setTimeout(()=>el.classList.remove('is-moving'),260);
    place();
    const home=to<l.kinds&&settled(l,to)===l.bays[to].length;
    if(home){el.classList.remove('is-landed');void el.offsetWidth;el.classList.add('is-landed');}
    if(solved(l))finish();else if(shelfDone(l,to)){sound('sparkle');haptic('firm');}else{sound('tap');haptic(home?'select':'light');}
    return true;}
  function finish(){game.finished=true;if(game.start)game.elapsed=(clock()-game.start)/1000;cancelAnimationFrame(frame);game.stars=starsAt(game.elapsed,game.par);
    rack.classList.add('is-done');hint.textContent=tieLast(HINT_DONE);paint();payEl.hidden=true;collect.hidden=false;sound('coin');haptic('firm');place();
    collect.focus({preventScroll:true});}
  collect.onclick=()=>{if(!game||!game.finished)return;const stars=game.stars,amount=restockPay(income(),stars);game=null;wrap.hidden=true;pay(amount,stars);onClose();};

  // Taps and drags on the rack. A press lifts the shelf's top jar when nothing is lifted; dragging carries it, and
  // letting go over another bay sets it down there. A tap with a jar already lifted sets it down on the bay tapped.
  const bayAt=(x,y)=>{const hit=document.elementFromPoint(x,y),b=hit&&hit.closest?hit.closest('.restock-bay'):null;if(b)return Number(b.dataset.bay);
    // Between or above the bays: the nearest column, when the finger is level with the rack.
    const r=rack.getBoundingClientRect();if(y<r.top-20||y>r.bottom+20)return -1;let best=-1,gap=1e9;
    [...baysEl.children].forEach((el,i)=>{const q=el.getBoundingClientRect(),d=Math.abs(x-(q.left+q.width/2));if(d<gap&&d<q.width*.75){gap=d;best=i;}});return best;};
  rack.addEventListener('pointerdown',e=>{if(!game||game.finished||game.drag)return;const i=bayAt(e.clientX,e.clientY);if(i<0)return;e.preventDefault();
    const had=game.sel;if(had===null){if(!game.layout.bays[i].length)return;lift(i);}
    game.drag={id:e.pointerId,bay:i,had,x:e.clientX,y:e.clientY,moving:false};try{rack.setPointerCapture(e.pointerId);}catch(err){}});
  rack.addEventListener('pointermove',e=>{const d=game&&game.drag;if(!d||d.id!==e.pointerId||game.sel!==d.bay)return;
    if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<9)return;d.moving=true;
    const el=game.jars[d.bay][game.jars[d.bay].length-1],r=rack.getBoundingClientRect(),size=el.offsetWidth;
    el.classList.add('is-drag');el.style.transform='translate('+(e.clientX-r.left-size/2)+'px,'+(e.clientY-r.top-size*.8)+'px)';
    const over=bayAt(e.clientX,e.clientY);[...baysEl.children].forEach((b,i)=>b.classList.toggle('is-over',i===over&&i!==d.bay&&canMove(game.layout,d.bay,i)));});
  function release(e,cancelled){const d=game&&game.drag;if(!d||d.id!==e.pointerId)return;game.drag=null;
    [...baysEl.children].forEach(b=>b.classList.remove('is-over'));jarsEl.querySelectorAll('.is-drag').forEach(el=>el.classList.remove('is-drag'));
    if(d.moving){const to=cancelled?-1:bayAt(e.clientX,e.clientY);
      if(to>=0&&to!==d.bay&&canMove(game.layout,d.bay,to))go(d.bay,to);else{if(to>=0&&to!==d.bay)nudge(to);drop();}return;}
    if(cancelled||d.had===null)return;
    if(d.had===d.bay)drop();else if(canMove(game.layout,d.had,d.bay))go(d.had,d.bay);else nudge(d.bay);}
  rack.addEventListener('pointerup',e=>release(e,false));rack.addEventListener('pointercancel',e=>release(e,true));
  // Keyboard and switch control: the bays are buttons, and Enter or Space is a tap.
  rack.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const b=e.target.closest&&e.target.closest('.restock-bay');if(!b||!game||game.finished)return;e.preventDefault();
    const i=Number(b.dataset.bay);if(game.sel===null){if(game.layout.bays[i].length)lift(i);}else if(game.sel===i)drop();else if(canMove(game.layout,game.sel,i))go(game.sel,i);else nudge(i);});
  if(window.ResizeObserver)new ResizeObserver(()=>{if(game&&!wrap.hidden)place(true);}).observe(rack);

  // For screenshots and tests: play `moves` of a solution, lift bay `lift`, set the clock to `elapsed` seconds.
  function debug({moves=0,lift:up,elapsed}={}){if(!game)return null;const path=solve(game.layout)||[];
    path.slice(0,moves==='all'?path.length:moves).forEach(([a,b])=>{if(!game.finished)go(a,b);});
    if(game&&elapsed!==undefined){game.elapsed=elapsed;if(!game.finished)game.start=clock()-elapsed*1000;else game.stars=starsAt(elapsed,game.par);paint();}
    if(game&&up!==undefined&&!game.finished){game.sel=up;place(true);}
    return game?{par:game.par,moves:game.moves,stars:game.stars,finished:game.finished,bays:game.layout.bays}:null;}
  return {open,close,debug,get isOpen(){return !wrap.hidden;}};
}
