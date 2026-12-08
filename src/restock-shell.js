// The card both back room puzzles play in (restock-rush-ui.js, restock-pack-ui.js): the store's forest-glass dialog
// with a title, the three-star meter, one optional line of help, a warm stockroom stage for the puzzle itself, and one
// footer that is the Start button, then what the job pays right now, then the cream Collect button.
// The puzzle draws inside `stage` and tells the shell its stars; the shell owns opening, closing and paying.
import {manageDialog} from './dialog-focus.js';
import {tieLast} from './no-lone-words.js';
import {restockPay} from './restock.js';

const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2l3 6.2 6.8 1-4.9 4.8 1.2 6.8L12 17.8 5.9 21l1.2-6.8L2.2 9.4l6.8-1z"/></svg>';
// Where the product pictures live (Kevin's own renders, trimmed by the art step into public/icons/restock).
export const PRODUCTS=['jar','prerolls','edibles','tee','box','tote','cap','carton','bag'];
export const PRODUCT_NAMES=['Flower','Pre-rolls','Edibles','Merch','Boxes','Totes','Caps','Cartons','Bags'];

export function createShell({id,title,income,format,pay,onClose=()=>{},coinArt='icons/3d/goal-coin.png',closeLabel='Close',collectLabel=''}){
  const wrap=document.createElement('div');wrap.className='restock-wrap';wrap.id=id;wrap.hidden=true;
  wrap.innerHTML='<div class="restock" role="dialog" aria-modal="true" aria-labelledby="'+id+'Title">'+
    '<div class="restock-head"><h2 id="'+id+'Title">'+title+'</h2><button type="button" class="restock-close" aria-label="'+closeLabel+'">×</button></div>'+
    '<div class="restock-meter" role="img">'+[0,1,2].map(k=>'<span class="restock-star" data-star="'+(k+1)+'">'+STAR+'<i><b></b></i></span>').join('')+'</div>'+
    '<p class="restock-hint" hidden></p>'+
    '<div class="restock-stage"></div>'+
    '<div class="restock-foot"><p class="restock-pay" role="status" aria-live="polite"><img src="'+coinArt+'" alt="" draggable="false"><b></b></p>'+
    '<button type="button" class="restock-collect restock-start" hidden>Start</button><button type="button" class="restock-collect restock-done" hidden></button></div>'+
  '</div>';
  document.body.append(wrap);
  const $=sel=>wrap.querySelector(sel),stage=$('.restock-stage'),meterEl=$('.restock-meter'),hint=$('.restock-hint'),payEl=$('.restock-pay'),start=$('.restock-start'),done=$('.restock-done');
  let stars=3,closing=()=>{},starting=()=>{};
  const still=()=>!!(window.__canopySnap||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  function close(){if(wrap.hidden)return;wrap.hidden=true;closing();onClose();}
  $('.restock-close').onclick=close;wrap.addEventListener('click',e=>{if(e.target===wrap)close();});manageDialog(wrap,close);
  start.onclick=()=>starting();
  done.onclick=()=>{if(done.hidden)return;const amount=restockPay(income(),stars),got=stars;wrap.hidden=true;closing();pay(amount,got);onClose();};
  return {wrap,stage,still,close,
    get isOpen(){return !wrap.hidden;},
    // `leaving` runs whenever the card closes (to stop the puzzle's clock); `go` when Start is pressed.
    open({leaving=()=>{},go=()=>{}}={}){closing=leaving;starting=go;wrap.hidden=false;$('.restock-close').focus({preventScroll:true});},
    // The meter: how many stars are held, and how full each star's bar is (0 to 1, star one first).
    meter(held,shares){stars=held;meterEl.querySelectorAll('.restock-star').forEach((el,k)=>{el.classList.toggle('is-lost',k+1>held);el.querySelector('b').style.transform='scaleX('+Math.max(0,Math.min(1,shares[k])).toFixed(3)+')';});
      meterEl.setAttribute('aria-label',held+' of 3 stars');
      const amount=format(restockPay(income(),held)),b=payEl.querySelector('b');if(b.textContent!==amount)b.textContent=amount;
      if(!done.hidden){const label=collectLabel||'Collect '+amount;if(done.textContent!==label)done.textContent=label;}},
    hint(text){hint.hidden=!text;if(text)hint.textContent=tieLast(text);},
    // The footer's three faces: 'start' (the cream Start button), 'pay' (what it pays right now), 'collect'.
    foot(mode){start.hidden=mode!=='start';payEl.hidden=mode!=='pay';done.hidden=mode!=='collect';
      if(mode==='collect'){done.textContent=collectLabel||'Collect '+format(restockPay(income(),stars));done.focus({preventScroll:true});}}};
}
