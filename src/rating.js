import {nativePlugin} from './native-plugins.js';
// The rating ask (Kevin, 2026-12-08, from the Monopoly Go breakdown: "right as the script ends, they ask you for a
// rating"). Canopy asks at a high point too, with Apple's own sheet (SKStoreReviewController, through the
// @capacitor-community/in-app-review plugin): no screen of ours in front of it and no button that asks for stars.
// iOS decides whether the sheet really shows and never shows it more than three times a year.
//
// The moments, each asked at most once per install: the First shift done card closing, the first branch opening, and
// Canopy HQ opening. Asks are at least RATING_GAP apart and stop after RATING_MAX. In a browser, or in an app built
// without the plugin, nothing happens and nothing is counted.
export const RATING_MOMENTS=['first-shift','branch','hq'];
export const RATING_GAP=45*86400000,RATING_MAX=3;
export function freshRating(){return {asked:[],last:0};}
export function migrateRating(old){const r=freshRating();if(!old||typeof old!=='object')return r;
  if(Array.isArray(old.asked))r.asked=RATING_MOMENTS.filter(m=>old.asked.includes(m));
  r.last=Number.isFinite(old.last)?Math.max(0,old.last):0;return r;}
// Whether `moment` may ask now.
export function canAsk(r,moment,now){return RATING_MOMENTS.includes(moment)&&!r.asked.includes(moment)&&r.asked.length<RATING_MAX&&(!r.last||now-r.last>=RATING_GAP);}
export function markAsked(r,moment,now){if(!r.asked.includes(moment))r.asked.push(moment);r.last=now;}
function globalWindow(){return typeof window!=='undefined'?window:null;}
export function createRating(win=globalWindow()){
  // Tests pass a fake window with the plugin on it; the app asks core for the native plugin (src/native-plugins.js).
  const plugin=(win&&win.Capacitor&&win.Capacitor.Plugins&&win.Capacitor.Plugins.InAppReview)||(win===globalWindow()?nativePlugin('InAppReview'):null);
  return {available:!!plugin,
    // Asks iOS for its rating sheet. Resolves true when the request went through (iOS may still choose not to show it).
    async ask(){if(!plugin)return false;try{await plugin.requestReview();return true;}catch(e){return false;}}};
}
