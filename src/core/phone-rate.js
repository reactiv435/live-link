// Why the phone's tracking is slow, in plain words. Pure numbers in, one
// reason out. LIVE Link (src/core/phone-rate.js) and the show desk
// (js/host28/phone-rate.js) carry the same file, byte for byte.
//
// This computer never asks the phone for 15 a second. The phone decides it:
// RV Tracker reads every second picture when its OWN Battery saver switch is
// on (that is not the battery mode in the phone's settings, which RV Tracker
// never reads), or after Android reports real heat until the app restarts.
(function(root,make){
  const api=make();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVPhoneRate=api;
})(typeof window==='object'?window:globalThis,function(){
  'use strict';
  const FULL=30,LOW=24;
  const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  // A webcam, a capture card or an OBS camera. This computer reads the hands,
  // so nothing here speaks of a phone. A film camera runs at 24 on purpose.
  function computer(s){
    const hands=num(s.hands)||0,rate=hands>0?hands:num(s.face)||0,cam=num(s.camera),low=LOW-2,n=Math.round(rate);
    if(rate<=0||rate>=low)return null;
    const what=(hands>0?'Hand':'Face')+' tracking',dim=cam!==null&&cam>0&&cam<low;
    const why=dim?'The camera itself only sends '+Math.round(cam)+'.':'This computer needs too long for each picture.';
    const fix=dim?'Add light, or set the camera to 30 a second.':'Close other programs on this computer.';
    return {code:dim?'pc-camera':'pc-busy',rate:n,why,fix,
      short:dim?'Camera is slow: '+Math.round(cam)+' a second. '+fix:what+' is slow: '+n+' a second. '+fix,
      text:what+' is at '+n+' a second, not '+FULL+'. '+why+' '+fix};
  }
  // face / hands: what arrives here a second. The rest is the phone's own report.
  function reason(s){
    if(!s)return null;
    if(s.computer===true)return computer(s);
    const face=num(s.face)||0,hands=num(s.hands)||0,rate=hands>0?hands:face;
    if(rate<=0||rate>=LOW)return null;
    // text is the whole story for LIVE Link and the log. short is for the show desk.
    const say=(code,why,fix,brief,act=fix)=>({code,rate:Math.round(rate),why,fix,short:brief+': '+Math.round(rate)+' a second. '+act,
      text:(hands>0?'Hand':'Face')+' tracking is at '+Math.round(rate)+' a second, not '+FULL+'. '+why+' '+fix});
    const heat=s.heatLevel===1||s.heatLevel===2?s.heatLevel:0,hot=num(s.thermal)>=2;
    if(!s.stale){
      if(heat&&hot)return say('hot','The phone is hot and slowed itself down.','Cool it, then close and reopen RV Tracker.','Phone is too hot','Cool it, then reopen RV Tracker.');
      if(heat)return say('was-hot','The phone got hot earlier and is still slowed down.','Close and reopen RV Tracker on the phone.','Phone slowed by heat','Close and reopen RV Tracker.');
      const own=num(hands>0?s.ownHands:s.ownFace);
      // Only the switch itself, reported on. A slow rate alone never means battery saver.
      if(s.saver===true&&!(own!==null&&own>=LOW))return say('saver','Battery saver is on in the RV Tracker app.','Tap Battery saver in RV Tracker to turn it off.','Saver is on in RV Tracker','Tap Battery saver there.');
      if(own!==null&&own>=LOW&&rate<own*.75)
        return say('link','The phone sends '+Math.round(own)+' but they are not all arriving.','Try another USB cable or port.','Phone link is weak');
      const cam=num(s.camFps);
      if(cam!==null&&cam>0&&cam<LOW)return say('camera','The phone camera itself only runs at '+Math.round(cam)+'.','Add light on your face.','Phone camera is slow');
      const ms=num(hands>0?s.handMs:s.faceMs);
      if(ms!==null&&ms>1000/LOW)return say('busy','The phone needs '+Math.round(ms)+' ms to read each picture.','Close other apps on the phone.','Phone is overloaded');
      if(s.workLevel>0)return say('slowed','The phone slowed itself down.','Close and reopen RV Tracker on the phone.','Phone slowed itself down','Close and reopen RV Tracker.');
    }
    return say('unknown','Your phone is sending fewer pictures than usual.','Good light and a cooler phone help.','Fewer pictures from your phone','Add light and let it cool.');
  }
  // One slow second is normal. Speak after four, and go quiet after three good ones.
  function watch(slow=4000,good=3000){
    let shown=null,badAt=null,goodAt=null;
    return function(now,s){
      const r=reason(s);
      if(r){goodAt=null;if(badAt===null||now<badAt)badAt=now;if(now-badAt>=slow)shown=r;}
      else{badAt=null;if(!s||!shown){shown=null;goodAt=null;}
        else{if(goodAt===null||now<goodAt)goodAt=now;if(now-goodAt>=good)shown=null;}}
      return shown;
    };
  }
  return Object.freeze({reason,watch,FULL,LOW});
});
