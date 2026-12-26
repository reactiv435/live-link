'use strict';

// An explicit press enables one audio-only getUserMedia request in the
// active, paired setup window. No microphone samples, device names or ids
// ever enter this module. The website, tracker and portrait stay blocked.
const no = (note='Open the private controls to start lip sync.')=>({ok:false,note});
const yes = ()=>({ok:true});
const base = url=>typeof url==='string' ? url.split('#')[0] : '';
const sameOrigin = (url,expected)=>{
  try {return new URL(url).origin===new URL(expected).origin;}catch{return false;}
};
function createPrivateVoice({context,mediaAccess=()=>null,now=Date.now}) {
  let active=null;
  function trusted(page,frame) {
    try {
      const b=context();
      if (!b?.owner || !b.session || !b.url || b.window?.isDestroyed()!==false ||
          !page || page.isDestroyed() || page!==b.window.webContents || page.session!==b.session ||
          !frame || frame!==page.mainFrame || base(frame.url)!==b.url || base(page.getURL())!==b.url) return null;
      return b;
    }catch{return null;}
  }
  function portrait(b) {
    try {
      const p=b?.picture;
      if (!p?.url || !p.session || p.window?.isDestroyed()!==false) return null;
      const page=p.window.webContents;
      if (!page || page.isDestroyed() || page.session!==p.session ||
          page.getURL()!==p.url || page.mainFrame?.url!==p.url) return null;
      return page.mainFrame;
    }catch{return null;}
  }
  function current() {
    if (!active) return false;
    const b=trusted(active.page,active.frame);
    return b?.owner===active.owner && b.window===active.window && b.session===active.session &&
      portrait(b)===active.destination;
  }
  function denied(){
    try {return ['denied','restricted'].includes(mediaAccess());} catch {return false;}
  }
  function reset(window,reason='Lip sync stopped. Start it again in Setup.',notify=true) {
    const s=active;
    if (!s || (window && s.window!==window)) return;
    active=null;
    clearInterval(s.monitor);
    if (notify && !s.page.isDestroyed() && s.page.mainFrame===s.frame && base(s.page.getURL())===s.url) {
      try {s.page.send('private-voice-stop',reason);}catch{}
    }
  }
  function verify() {
    if (!active) return;
    if (!current()) return reset();
    if (now()>=active.until) return reset(null,'Microphone setup timed out. Press Start again.');
    if (denied()) reset(null,'Microphone permission is off. Check the computer’s privacy settings.');
  }
  function request(event,action) {
    const page=event.sender,frame=event.senderFrame;
    const b=trusted(page,frame);
    if (!b) return no();
    if (active && !current()) reset();
    if (action==='stop') {reset(b.window,undefined,false);return yes();}
    if (action==='started') {
      verify();
      if (active?.phase!=='requested') return no('Start microphone lip sync again.');
      active.phase='running';
      active.until=Infinity;
      return yes();
    }
    if (action!=='arm' || !b.window.isVisible() || b.window.isMinimized() || !b.window.isFocused()) return no();
    if (active) return no('Stop the current microphone before starting another.');
    if (denied()) return no('Microphone permission is off. Check the computer’s privacy settings.');
    // A transferred MessagePort can appear open after the receiving window
    // closes. Bind capture to the actual portrait frame for this pairing.
    const destination=portrait(b);
    if (!destination) return no('Reopen the private picture, then press Start.');
    active={page,frame,destination,window:b.window,owner:b.owner,session:b.session,url:b.url,
      phase:'armed',until:now()+5000,monitor:setInterval(verify,1000)};
    active.monitor.unref?.();
    return yes();
  }
  function install(ses,to=ses,camera='()') {
    // No permission on a subframe even if the shared tracker HTML includes
    // an allow attribute. Retain any stricter policies supplied by the server.
    ses.webRequest.onHeadersReceived((d,respond)=>{
      if (d.resourceType!=='mainFrame' && d.resourceType!=='subFrame') return respond({});
      const headers={...d.responseHeaders};
      const policy=Object.keys(headers).find(k=>k.toLowerCase()==='permissions-policy') || 'Permissions-Policy';
      const mic=d.resourceType==='mainFrame' ? '(self)' : '()';
      if (!headers[policy]) headers[policy]=['camera='+(d.resourceType==='mainFrame' ? camera : '()')+', display-capture=(), microphone='+mic];
      respond({responseHeaders:headers});
    });
    // A passive permission query never arms the input. The grant only
    // happens after checking the exact frame, owner, request and short lease.
    to.setPermissionCheckHandler((page,kind,origin,details={})=>{
      return kind==='media' && details.mediaType==='audio' && !!active && active.phase!=='armed' &&
        page===active.page && ses===active.session && sameOrigin(origin,active.url) &&
        (!details.requestingUrl || base(details.requestingUrl)===active.url) &&
        details.isMainFrame!==false && now()<active.until && current() && !denied();
    });
    to.setPermissionRequestHandler((page,kind,reply,d={})=>{
      if (kind!=='media' || !active || ses!==active.session || page!==active.page ||
          active.phase!=='armed' || d.isMainFrame!==true || base(d.requestingUrl)!==active.url ||
          (d.securityOrigin && !sameOrigin(d.securityOrigin,active.url)) ||
          !Array.isArray(d.mediaTypes) || d.mediaTypes.length!==1 || d.mediaTypes[0]!=='audio' ||
          !current() || now()>=active.until || denied()) return reply(false);
      active.phase='requested';
      // A system privacy dialog may take longer than normal device startup.
      active.until=now()+30000;
      reply(true);
    });
  }
  return {request,reset,install,verify};
}
module.exports={createPrivateVoice};
