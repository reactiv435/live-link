/* Mochi mood: how much mischief the crowd makes, who each guest is, and how a
 * song feels to that guest. Pure numbers. No picture, network, words or names
 * leave this file. The desk (vtuber.html) and the stage (avatar.html) load it.
 *   RVMochiMood.clean(v)          'calm' | 'lively' | 'wild' ('lively' for anything else)
 *   RVMochiMood.choice(win,next)  the desk's saved choice for this host
 *   RVMochiMood.person(key)       a stable temperament for one guest
 *   RVMochiMood.feeling(who,ear)  -1 (not my thing) .. 1 (this is mine)
 */
(function(root){
'use strict';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
// gap: seconds between new acts. most: acts at once. cool: seconds before the
// same kind again. A kind that is not listed never happens by itself.
const MOODS=Object.freeze({
  calm:{label:'Calm',gap:[9,17],first:[5,9],most:1,tempo:.86,size:.82,idle:.10,
    acts:{mug:4,duo:2,solo:1.4},cool:{mug:8,duo:20,solo:24}},
  lively:{label:'Lively',gap:[1.7,3.9],first:[1.1,2.4],most:2,tempo:1,size:1,idle:.34,
    acts:{mug:5,fight:3,throw:3.2,climb:2.2,bite:1.8,duo:2,solo:2},cool:{mug:2.5,fight:11,throw:8,climb:19,bite:21,duo:9,solo:9}},
  wild:{label:'Wild',gap:[.3,.95],first:[.2,.7],most:4,tempo:1.16,size:1.1,idle:.62,
    acts:{mug:2.4,fight:4,throw:4.4,climb:3.6,bite:6,tackle:1.6,spit:1.2,duo:.8,solo:.9},cool:{mug:2,fight:3.2,throw:2.6,climb:6,bite:3.4,tackle:27,spit:24,duo:9,solo:7}}
});
const clean=v=>Object.hasOwn(MOODS,v)?v:'lively';
function hash(text,salt=0){
  let h=2166136261^salt;
  for(const c of String(text)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}
  h^=h>>>13;h=Math.imul(h,1274126177);return ((h^h>>>16)>>>0)/4294967296;
}
// The same viewer is the same little person every show.
function person(key,rocker=false){
  const u=n=>hash(key,n*7919);
  return Object.freeze({spice:clamp(.15+.75*u(1)+(rocker?.15:0)),goof:u(2),step:Math.floor(u(3)*6),seed:u(4),
    likes:Object.freeze({bass:clamp(.16+.64*u(5)+(rocker?.12:0)),drive:clamp(.18+.62*u(6)+(rocker?.12:0)),pace:clamp(.1+.8*u(7))}),easy:u(8)});
}
function feeling(who,ear){
  if(!who||!ear)return 0;
  const far=.42*Math.abs(who.likes.bass-ear.bass)+.33*Math.abs(who.likes.drive-ear.drive)+.25*Math.abs(who.likes.pace-ear.pace);
  return clamp(.62+.42*who.easy-2.9*far+(ear.lift||0),-1,1);
}
// Two edges for every step so a face never flickers between two feelings.
const NAMES=['nope','meh','like','love'],UP=[-.12,.17,.50],GAP=.07;
function settle(now,before){
  let i=0;while(i<3&&now>=UP[i])i++;
  const j=NAMES.indexOf(before);
  if(j>=0&&j!==i&&Math.abs(now-UP[Math.min(i,j)])<GAP)i=j;
  return NAMES[i];
}
const picks=new WeakMap();
function choice(win,change){
  if(!win)return 'lively';
  const id=win.__vt?.st?.srv?.lookScope,scope=typeof id==='string'&&/^[0-9a-f]{32}$/.test(id)?id:'';
  const key=scope&&'rv.mochi.mood.v1.'+scope;
  let state=picks.get(win);
  if(!state||state.key!==key){
    state={key,mood:'lively'};picks.set(win,state);
    if(key)try{state.mood=clean(win.localStorage.getItem(key));}catch{}
  }
  if(Object.hasOwn(MOODS,change)){
    state.mood=change;
    if(key)try{win.localStorage.setItem(key,change);}catch{}
  }
  return state.mood;
}
const api=Object.freeze({MOODS,clean,person,feeling,settle,choice,hash});
root.RVMochiMood=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
