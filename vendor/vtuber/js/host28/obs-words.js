// WHY OBS DOES NOT ANSWER, in the words of OBS's own menus. One place, so the first window, Check my show and the guides say the same.
// The states come from src obs-link.js: closed (not open), off (its WebSocket server is switched off), password (login refused).
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.RVObsWords=api;
})(typeof self!=='undefined'?self:globalThis,()=>{
  'use strict';
  const SAY={
    closed:'OBS is closed or does not answer. Open OBS.',
    off:'OBS keeps LIVE Link out. In OBS: Tools, WebSocket Server Settings, tick Enable WebSocket server, press OK.',
    password:'OBS refused the password. In OBS: Tools, WebSocket Server Settings, press OK. Then close OBS and open it again.',
  };
  return Object.freeze({say:state=>SAY[state]||''});
});
