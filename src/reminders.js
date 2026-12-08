import {nativePlugin} from './native-plugins.js';
// Return reminders for the iOS app: local notifications scheduled on the device when the game goes to the background
// and cleared when it comes back. No server and no account. They need Capacitor's LocalNotifications plugin; in a
// browser (or before the plugin is installed) every call is a quiet no-op and Settings hides the option.
// 103 was the strain-cross reminder; crosses now run on game time, but the id stays so clearing removes old ones.
// 104: the next build (lounge, drone port, HQ stage, branch, city building) to finish while the app is closed.
// 105, 106: shop news while away (shop-news.js), the first two of a time away.
const IDS={safe:101,daily:102,cross:103,build:104,news1:105,news2:106};
const NEWS_CLEAR=30*60000;
const MINUTE=60000,DAY=86400000;
// What to remind about, from plain numbers so it can be tested: when the offline safe fills, when tomorrow's daily
// reward unlocks (only if today's is collected), and when the next build finishes ({name, at} each). Anything under a
// minute away is skipped.
export function planReminders({now,offlineCapMs,dailyAvailable,dailyClock,builds,news}){
  const list=[];
  const next=(Array.isArray(builds)?builds:[]).filter(b=>b&&Number.isFinite(b.at)&&b.at>now+MINUTE).sort((a,b)=>a.at-b.at)[0];
  if(next)list.push({id:IDS.build,at:next.at,title:next.name+' is ready',body:'Construction is done. Come and see it.'});
  if(offlineCapMs>0)list.push({id:IDS.safe,at:now+offlineCapMs,title:'Your back-room safe is full',body:'The shop banked '+Math.round(offlineCapMs/3600000)+' hours of sales. Come collect them.'});
  if(!dailyAvailable&&Number.isFinite(dailyClock))list.push({id:IDS.daily,at:(Math.floor(dailyClock/DAY)+1)*DAY,title:'Daily reward ready',body:'A new day on the reward track is waiting.'});
  // Shop news ({at,title,body} each, at most two): one that would land within half an hour of another reminder is
  // left out, so the phone never buzzes twice in a row.
  (Array.isArray(news)?news:[]).slice(0,2).forEach((n,i)=>{if(n&&Number.isFinite(n.at)&&!list.some(r=>Math.abs(r.at-n.at)<NEWS_CLEAR))list.push({id:i?IDS.news2:IDS.news1,at:n.at,title:n.title,body:n.body});});
  return list.filter(r=>r.at>now+MINUTE).sort((a,b)=>a.at-b.at);
}
function globalWindow(){return typeof window!=='undefined'?window:null;}
export function createReminders(win=typeof window!=='undefined'?window:null){
  // Tests pass a fake window with the plugin on it; the app asks core for the native plugin (src/native-plugins.js).
  const plugin=(win&&win.Capacitor&&win.Capacitor.Plugins&&win.Capacitor.Plugins.LocalNotifications)||(win===globalWindow()?nativePlugin('LocalNotifications'):null);
  const cancelAll=()=>plugin?plugin.cancel({notifications:Object.values(IDS).map(id=>({id}))}).catch(()=>{}):Promise.resolve();
  return {
    available:!!plugin,
    // Asks iOS for permission; resolves true only when the player allowed notifications.
    async enable(){if(!plugin)return false;try{const r=await plugin.requestPermissions();return r&&r.display==='granted';}catch(e){return false;}},
    async schedule(list){if(!plugin)return;await cancelAll();if(!list.length)return;try{await plugin.schedule({notifications:list.map(r=>({id:r.id,title:r.title,body:r.body,schedule:{at:new Date(r.at)}}))});}catch(e){}},
    clear:cancelAll
  };
}
