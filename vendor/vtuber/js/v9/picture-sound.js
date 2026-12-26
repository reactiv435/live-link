// The picture's sounds, heard (Dec 25). LIVE Link keeps the picture window muted, so everything this page plays is silent
// there. Each place that starts a show sound also names it here, and LIVE Link's main window plays it, through the
// desk's Sound on key and Sounds fader. Without LIVE Link's door (the older OBS source) nothing here runs and the page is
// its own speaker, as before. What this page plays itself stays: its clocks tell the music ears "this is ours".
//   RVPictureSound.play(name, { gain, rate, len })   one sound, now
//   RVPictureSound.stop(name)                        'gold' stops the whole Golden Buzzer
//   RVPictureSound.win()                             a fight was won: the song that plays makes a little room
//   RVPictureSound.music(on)                         the boss music; say it again while it plays
(function(root){
'use strict';
const send=m=>{const f=root.RVPictureCue;if(typeof f!=='function')return false;try{f({...m,at:Date.now()});return true}catch{return false}};
const num=(v,d,a,b)=>{v=Number(v);return Number.isFinite(v)?Math.max(a,Math.min(b,v)):d};
let on=false,told=-1e9;
const api={
  play(name,{gain=1,rate=1,len=0}={}){const g=num(gain,1,0,1.5);return g>0&&send({op:'play',name,gain:g,rate:num(rate,1,.5,2),len:num(len,0,0,4)})},
  stop:name=>send({op:'stop',name}),
  win:()=>send({op:'win'}),
  boost:(on,from=0)=>send({op:'boost',on:!!on,from:num(from,0,0,61)}),        // the sound of the host's own boost video
  music(want){
    want=!!want;const t=root.performance.now();
    if(want===on&&(!want||t-told<900))return;
    on=want;told=t;send({op:'music',on})
  }
};
root.RVPictureSound=Object.freeze(api);
// Gifts and fights make their sounds with VTMaskSfx (mask/mask-sfx.js), from three places. One door covers them all.
const own=root.VTMaskSfx?.schedule;
if(typeof own==='function')root.VTMaskSfx={...root.VTMaskSfx,schedule(ctx,out,cues,t0,o={}){
  const volume=o.volume??1,made=own.call(this,ctx,out,cues,t0,o);
  try{
    const wait=t0-ctx.currentTime,gain=num(volume*(out?.gain?.value??1),1,0,1);
    // a warm-up is silent, and an offline drawing of a sound is not a sound
    if(gain>0&&typeof ctx.resume==='function'&&typeof ctx.startRendering!=='function'&&cues.length)
      send({op:'fx',gain,cues:cues.slice(0,24).map(c=>({t:num(c.t+wait,0,0,2),kind:c.kind,size:num(c.size,1,0,4),...(c.dur>0?{dur:num(c.dur,1,0,4)}:{}),...(c.pitch>0?{pitch:num(c.pitch,1,.25,4)}:{})}))});
  }catch{/* the effect goes on silently */}
  return made
}};
})(typeof window!=='undefined'?window:globalThis);
