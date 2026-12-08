// The strain album's screen: one glass dialog like the store and the lucky spin. Four sets on one page, two by two,
// each in its strain's colour: the strain's bud and name, then its three cards (flower, pre-rolls, edibles). A card
// not found yet is a shadow, and a finished set wears a tick. Under them the jackpot bar fills as the
// album does and turns into the dialog's one main button (cream, like the free spin) when the album is full.
// Rules live in strain-album.js; main.js deals the cards and pays through `collect`.
import {manageDialog} from './dialog-focus.js';
import {tieLast} from './no-lone-words.js';
import {ALBUM_SETS,ALBUM_TYPES,ALBUM_CARDS,ALBUM_TOKENS,ALBUM_MINUTES,SET_MINUTES,cardId,setCount,albumFull,lookAt} from './strain-album.js';

const TICK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const hours=m=>m%60?m+' min':m/60+' h';
// "#aacb85" -> "170,203,133", so a set can tint its cards at any strength.
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',');

export function mountAlbum({getState,strains,types,collect,changed,haptic=()=>{},sound=()=>{}}){
  const album=()=>getState().store.album;
  const wrap=document.createElement('div');wrap.className='modal-wrap store-wrap album-wrap';wrap.id='albumModal';wrap.hidden=true;
  wrap.innerHTML='<div class="modal store album" role="dialog" aria-modal="true" aria-labelledby="albumTitle">'+
    '<div class="store-head"><h2 id="albumTitle">Strain album</h2><span class="album-count" id="albumCount"></span><button type="button" class="store-close" aria-label="Close the strain album">×</button></div>'+
    '<ul class="album-sets" id="albumSets"></ul>'+
    '<button type="button" class="album-jackpot" id="albumJackpot"></button>'+
    '<p class="album-note" id="albumNote"></p>'+
  '</div>';
  document.body.append(wrap);
  const $=sel=>wrap.querySelector(sel);
  // The cards that were new when the album was opened keep their mark until it closes.
  let opener=null,shown=[],signature='';
  function close(){wrap.hidden=true;shown=[];signature='';if(opener&&opener.focus)opener.focus();}
  function still(){return !!(window.__canopySnap||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches));}
  function open(){opener=document.activeElement;wrap.classList.toggle('is-still',still());const a=album();shown=a.fresh.slice();if(lookAt(a))changed();signature='';wrap.hidden=false;render();$('.store-close').focus();if(shown.length){sound('sparkle');haptic('select');}}
  $('.store-close').onclick=close;wrap.addEventListener('click',e=>{if(e.target===wrap)close();});manageDialog(wrap,close);
  $('#albumJackpot').onclick=()=>{if(!albumFull(album()))return;collect();shown=[];signature='';render();};
  function setHtml(a,s){const n=setCount(a,s),done=n===ALBUM_TYPES,strain=strains[s];
    const cards=Array.from({length:ALBUM_TYPES},(_,t)=>{const id=cardId(s,t),have=a.have.includes(id),isNew=have&&shown.includes(id);
      return '<span class="album-card'+(have?' is-have':'')+(isNew?' is-new':'')+'" role="img" style="--i:'+shown.indexOf(id)+'" aria-label="'+strain.name+' '+types[t].name.toLowerCase()+(have?(isNew?', new':''):', not found yet')+'" title="'+strain.name+' · '+types[t].name+'">'+
        '<img src="icons/3d/goods-'+t+'.png" alt="" draggable="false" decoding="async">'+(isNew?'<i>New</i>':'')+'</span>';}).join('');
    return '<li class="album-set'+(done?' is-done':'')+'" style="--tint:'+rgb(strain.color)+'" aria-label="'+strain.name+', '+n+' of '+ALBUM_TYPES+' cards'+(done?', set complete':'')+'">'+
      '<div class="album-set-head"><img src="icons/3d/strain-'+s+'.png" alt="" draggable="false" decoding="async"><b>'+strain.name+'</b>'+
      (done?'<span class="album-set-tick">'+TICK+'</span>':'')+'</div>'+
      '<div class="album-cards">'+cards+'</div></li>';}
  function render(){if(wrap.hidden)return;const a=album(),full=albumFull(a),n=a.have.length;
    const sig=a.have.join()+'|'+shown.join()+'|'+a.done;if(sig===signature)return;signature=sig;
    // Albums already finished show as a trophy count beside the title.
    $('#albumCount').hidden=!a.done;$('#albumCount').innerHTML=a.done?'<img src="icons/3d/goal-trophy.png" alt="" draggable="false"><b>'+a.done+'</b>':'';$('#albumCount').setAttribute('aria-label',a.done+' album'+(a.done===1?'':'s')+' finished');
    $('#albumSets').innerHTML=Array.from({length:ALBUM_SETS},(_,s)=>setHtml(a,s)).join('');
    const j=$('#albumJackpot'),prize=hours(ALBUM_MINUTES)+' of sales + '+ALBUM_TOKENS+' boost'+(ALBUM_TOKENS===1?'':'s');
    j.className='album-jackpot'+(full?' is-ready':'');j.disabled=!full;j.style.setProperty('--fill',(n/ALBUM_CARDS).toFixed(3));
    j.setAttribute('aria-label',full?'Collect the jackpot, '+prize:'Jackpot, '+prize+', '+n+' of '+ALBUM_CARDS+' cards');
    j.innerHTML='<img src="icons/3d/goal-trophy.png" alt="" draggable="false" decoding="async"><span class="album-jackpot-copy"><b>'+(full?'Album complete':'Jackpot')+'</b><small>'+prize+'</small></span>'+
      '<span class="album-jackpot-go">'+(full?'Collect':n+'/'+ALBUM_CARDS)+'</span>';
    $('#albumNote').textContent=tieLast('A card comes with every delivery and lucky spin. A set pays '+SET_MINUTES+' min of sales, and its last card is guaranteed.');}
  return {open,close,render,get isOpen(){return !wrap.hidden;}};
}
