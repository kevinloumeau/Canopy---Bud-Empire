// Pack the stockroom on the card (rules in restock-pack.js, the card in restock-shell.js). The stage is the back room
// wall: a wooden rack of cubbies, and under it the delivery cart holding the trays at a smaller size. Each tray is one
// product on a coloured base. Drag a tray up and it grows to the rack's size, floats above the finger, and snaps to
// the cubbies it is let go over. A tray let go anywhere else rolls back to the cart.
import {createShell,PRODUCTS} from './restock-shell.js';
import {PACK_STAGES,packStageIndex,packDeal,emptyBoard,fits,place,lift,packed,packTimes,packStars} from './restock-pack.js';

const HINT='Drag every tray into the rack.',HINT_DONE='All packed. Faster keeps more stars.';
// Tray colours, one per product, picked to stand apart on the cream rack.
const BASE=['#bfe3b3','#4d9a6a','#f4c7a1','#f1dc9a','#d7b182','#b9a7e8','#8cc7c2','#f0a77f','#e6e0cc'];

export function mountPack({income,format,pay,done=()=>0,haptic=()=>{},sound=()=>{},art=k=>'icons/restock/'+k+'.webp',coinArt,random=Math.random,clock=()=>performance.now(),onClose=()=>{}}){
  const shell=createShell({id:'packModal',title:'Pack the stockroom',income,format,pay,onClose,coinArt,closeLabel:'Close the stockroom'}),stage=shell.stage;
  stage.classList.add('pack');
  stage.innerHTML='<div class="pack-rack"><div class="pack-grid"></div></div><div class="pack-cart"></div><div class="pack-pieces"></div>';
  const $=sel=>stage.querySelector(sel),rack=$('.pack-rack'),grid=$('.pack-grid'),cart=$('.pack-cart'),layer=$('.pack-pieces');
  let game=null,frame=0;
  function open(options={}){
    const index=options.stage!==undefined?Math.max(0,Math.min(PACK_STAGES.length-1,options.stage)):packStageIndex(done()),deal=packDeal(PACK_STAGES[index],random);
    game={deal,board:emptyBoard(deal),at:deal.pieces.map(()=>null),els:[],start:0,elapsed:0,finished:false,first:done()<1||!!options.hint,drag:null,cell:0,slots:[]};
    stage.classList.remove('is-done');shell.hint(game.first?HINT:'');shell.foot('pay');
    shell.open({leaving:()=>{cancelAnimationFrame(frame);game=null;}});
    build();paint();}
  // Sizes the rack to the card, lays the trays out on the cart, and draws every tray.
  function build(){const {cols,rows,pieces}=game.deal,wide=stage.clientWidth-24-16,tall=Math.max(170,Math.min(320,window.innerHeight-452));
    const cell=game.cell=Math.floor(Math.min(64,wide/cols,tall/rows));
    stage.style.setProperty('--cell',cell+'px');stage.style.setProperty('--cols',cols);stage.style.setProperty('--rows',rows);
    grid.innerHTML=Array(cols*rows).fill('<i></i>').join('');
    // The cart: the largest tray size (14 to 26 px a cubby) that fits every tray in two rows.
    const room=stage.clientWidth-24-20;let t=26,lines;
    for(;t>=14;t--){lines=[[]];let x=0;pieces.forEach(p=>{const w=p.w*t;if(x&&x+w>room){lines.push([]);x=0;}lines[lines.length-1].push(p);x+=w+10;});if(lines.length<=2)break;}
    const heights=lines.map(line=>Math.max(...line.map(p=>p.h))*t);cart.style.height=heights.reduce((a,b)=>a+b,0)+(lines.length-1)*8+20+'px';
    game.t=t;game.lines=lines;game.heights=heights;
    layer.innerHTML='';
    game.els=pieces.map((p,n)=>{const el=document.createElement('div');el.className='pack-piece';el.dataset.piece=p.id;el.style.width=p.w*cell+'px';el.style.height=p.h*cell+'px';el.style.setProperty('--base',BASE[n%BASE.length]);
      const has=(x,y)=>p.cells.some(c=>c[0]===x&&c[1]===y);
      el.innerHTML=p.cells.map(([x,y])=>{const L=has(x-1,y),R=has(x+1,y),U=has(x,y-1),D=has(x,y+1),g=2,r=Math.round(cell*.2),
        radius=[!L&&!U,!R&&!U,!R&&!D,!L&&!D].map(round=>round?r+'px':'0').join(' ');
        return '<span class="pack-tile" style="left:'+(x*cell+(L?0:g))+'px;top:'+(y*cell+(U?0:g))+'px;width:'+(cell-(L?0:g)-(R?0:g))+'px;height:'+(cell-(U?0:g)-(D?0:g))+'px;border-radius:'+radius+'"><img src="'+art(PRODUCTS[n%PRODUCTS.length])+'" alt="" draggable="false"></span>';}).join('');
      layer.append(el);return el;});
    slots();game.deal.pieces.forEach(p=>settle(p.id,true));}
  // Where each tray rests on the cart (measured against the stage), and the rack's top left cubby.
  function slots(){const s=stage.getBoundingClientRect(),c=cart.getBoundingClientRect(),g=grid.getBoundingClientRect(),t=game.t;let y=c.top-s.top+10;
    game.origin={x:g.left-s.left,y:g.top-s.top};game.slots=[];
    game.lines.forEach((line,k)=>{const width=line.reduce((a,p)=>a+p.w*t,0)+(line.length-1)*10;let x=c.left-s.left+(c.width-width)/2;
      line.forEach(p=>{game.slots[p.id]={x,y:y+(game.heights[k]-p.h*t)/2};x+=p.w*t+10;});y+=game.heights[k]+8;});}
  function move(el,x,y,scale,instant){if(instant||shell.still()){el.style.transition='none';el.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';void el.offsetWidth;el.style.transition='';}
    else el.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';}
  // Puts tray `id` where it belongs: on its cubbies, or back on the cart.
  function settle(id,instant){const at=game.at[id],el=game.els[id],cell=game.cell;el.classList.toggle('is-placed',!!at);el.classList.remove('is-held');
    if(at)move(el,game.origin.x+at[0]*cell,game.origin.y+at[1]*cell,1,instant);else move(el,game.slots[id].x,game.slots[id].y,game.t/cell,instant);}
  function paint(){if(!game)return;const n=game.deal.pieces.length,t=packTimes(n),e=game.elapsed,stars=packStars(e,n);
    shell.meter(stars,[2,1,0].map(k=>Math.max(0,Math.min(1,1-(e-k*t.three)/t.three))));}
  function tick(){if(!game||game.finished||!game.start)return;game.elapsed=(clock()-game.start)/1000;paint();frame=requestAnimationFrame(tick);}
  function startClock(){if(game.start||game.finished)return;game.start=clock();if(!shell.still())frame=requestAnimationFrame(tick);}
  function ghost(piece,x,y){[...grid.children].forEach(c=>c.classList.remove('is-ghost'));if(!piece)return;piece.cells.forEach(([cx,cy])=>grid.children[(y+cy)*game.deal.cols+x+cx].classList.add('is-ghost'));}
  function finish(){game.finished=true;if(game.start)game.elapsed=(clock()-game.start)/1000;cancelAnimationFrame(frame);paint();stage.classList.add('is-done');
    if(game.first)shell.hint(HINT_DONE);shell.foot('collect');sound('coin');haptic('firm');}

  // The tray under the finger: at the rack's size, centred on the finger and floating above it. `drop` is the cubby its
  // top left would snap to.
  function carry(d,e){const p=game.deal.pieces[d.id],cell=game.cell,s=stage.getBoundingClientRect(),x=e.clientX-s.left-p.w*cell/2,y=e.clientY-s.top-p.h*cell-22;
    game.els[d.id].style.transform='translate('+x+'px,'+y+'px) scale(1)';
    const gx=Math.round((x-game.origin.x)/cell),gy=Math.round((y-game.origin.y)/cell);d.drop=fits(game.deal,game.board,p,gx,gy)?[gx,gy]:null;ghost(d.drop?p:null,gx,gy);}
  layer.addEventListener('pointerdown',e=>{const tile=e.target.closest('.pack-tile');if(!tile||!game||game.finished||game.drag)return;e.preventDefault();
    const id=Number(tile.parentNode.dataset.piece),el=game.els[id];lift(game.board,id);game.at[id]=null;startClock();
    game.drag={pointer:e.pointerId,id,drop:null};el.classList.add('is-held');el.classList.remove('is-placed');el.style.transition='transform .12s ease-out';carry(game.drag,e);
    setTimeout(()=>{if(game&&game.drag&&game.drag.id===id)el.style.transition='none';},130);
    sound('tap');haptic('light');try{layer.setPointerCapture(e.pointerId);}catch(err){}});
  layer.addEventListener('pointermove',e=>{const d=game&&game.drag;if(d&&d.pointer===e.pointerId)carry(d,e);});
  function release(e){const d=game&&game.drag;if(!d||d.pointer!==e.pointerId)return;game.drag=null;ghost(null);const el=game.els[d.id];el.style.transition='';
    if(e.type==='pointerup'&&d.drop&&place(game.deal,game.board,game.deal.pieces[d.id],d.drop[0],d.drop[1])){game.at[d.id]=d.drop;settle(d.id);sound('tap');haptic('select');if(packed(game.board))finish();}
    else{settle(d.id);haptic('light');}}
  layer.addEventListener('pointerup',release);layer.addEventListener('pointercancel',release);
  if(window.ResizeObserver)new ResizeObserver(()=>{if(game&&shell.isOpen&&!game.drag){slots();game.deal.pieces.forEach(p=>settle(p.id,true));}}).observe(stage);

  // For screenshots and tests: put the first `placed` trays home (or `all`), set the clock to `elapsed` seconds.
  function debug({placed=0,all=false,elapsed}={}){if(!game)return null;
    game.deal.pieces.slice(0,all?undefined:placed).forEach(p=>{if(game.at[p.id])return;place(game.deal,game.board,p,p.home[0],p.home[1]);game.at[p.id]=p.home;settle(p.id,true);});
    if(elapsed!==undefined){game.elapsed=elapsed;game.start=clock()-elapsed*1000;paint();}
    if(!game.finished&&packed(game.board)){const keep=game.elapsed;finish();if(elapsed!==undefined){game.elapsed=keep;paint();shell.foot('collect');}}
    return {placed:game.at.filter(Boolean).length,pieces:game.deal.pieces.length,finished:game.finished,cell:game.cell};}
  return {open,close:shell.close,debug,get isOpen(){return shell.isOpen;}};
}
