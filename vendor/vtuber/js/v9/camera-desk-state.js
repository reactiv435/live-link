'use strict';
// Runs in the local server. Remembers how the host framed each camera (by its name, in the record on this PC) and
// whether the desk has a camera of this PC open right now. No picture and no device id is ever stored.
const Frame=require('./camera-frame.js');
const FRESH=3000;
function createDeskCamera({record,save=()=>{},now=Date.now}){
  let name='',at=-Infinity;
  const clean=n=>{const s=typeof n==='string'&&n.length<=200?Frame.label(n):'';return s&&s!=='__proto__'?s:'';};
  return {
    /** the desk says once a second which camera it holds ('' = none). An unplugged one keeps its place while it comes back. */
    beat(n){
      if(n===''){name='';at=-Infinity;return true;}
      const s=clean(n);if(!s)return false;
      name=s;at=now();
      if(record.deskCamera!==s){record.deskCamera=s;save();}
      return true;
    },
    frame(n,f){
      const s=clean(n);if(!s||!f||typeof f!=='object'||Array.isArray(f))return false;
      record.cameraFrames=Frame.keep(record.cameraFrames,s,f);save();return true;
    },
    live:()=>!!name&&now()-at<=FRESH,
    /** chosen and only just silent: a busy PC, not a camera he let go of */
    near:()=>!!name&&now()-at<=FRESH*5,
    state(){return {last:clean(record.deskCamera),frames:record.cameraFrames&&typeof record.cameraFrames==='object'?record.cameraFrames:{}};},
  };
}
module.exports={createDeskCamera};
