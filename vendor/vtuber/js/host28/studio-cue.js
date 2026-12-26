// ReactivVibeAI · Stage lights. A single silent cue in the private fitting.
// No microphone, media device, scene command, tracking sample, viewer, song,
// payment or gift event. No persisted state. No command is queued on a load.
(function(root){
'use strict';
if(root.location?.host!=='127.0.0.1:18791'||root.location.pathname!=='/avatar.html'||
   !/^\?oneclick=1&run=[a-f0-9]{64}$/.test(root.location.search))return;

const HZ=24,STRIDE=14,DROP=6,LENGTH=10;
const heroKey=id=>id==='cat07'||id==='hatter15';
let playing=null,latest=0;
function valid(a,host,room){
  return a?.on&&!a.mask&&heroKey(a.character)&&host?.id===a.character&&host.presented===true&&
    !!room&&room.id===a.bg&&room.state==='ready'&&Object.hasOwn(rolls,room.id);
}
function command(msg,a,host,room){
  if(!valid(a,host,room)||msg.character!==host.id||msg.room!==room.id||
     typeof msg.on!=='boolean'||!Number.isSafeInteger(msg.at)||
     Math.abs(Date.now()-msg.at)>1800||msg.at<=latest)return;
  latest=msg.at;
  if(!msg.on){playing=null;return;}
  if(playing&&performance.now()-playing.start>=LENGTH*1000)stop();
  if(playing||room.listening)return;
  const data=root.atob(rolls[room.id]);
  if(data.length!==HZ*LENGTH*STRIDE)return;
  playing={host,room:room.id,start:performance.now(),sent:false,lastBass:0,
    data,samples:new Float32Array(91),slot:-1,age:-DROP,peak:false,
    venue:{source:'studio',music:true,bpm:120,fft:new Float32Array(32),events:[],artistCard:false}};
}
function stop(){playing=null;}
function step(ms,a,host,room){
  if(role&&(!a?.on||a.mask||role!==a.character||!host?.presented||host.id!==role))clearTiming();
  const c=playing;
  if(!c)return;
  const t=(ms-c.start)*.001;
  if(c.host!==host||c.room!==room?.id||!valid(a,host,room)||room.listening||
     !Number.isFinite(t)||t<0||t>=LENGTH){stop();return;}
  const pos=t*HZ,i=Math.floor(pos),u=pos-i,v=c.venue;
  const j=i*STRIDE,k=Math.min(j+STRIDE,c.data.length-STRIDE);
  const val=n=>(c.data.charCodeAt(j+n)*(1-u)+c.data.charCodeAt(k+n)*u)/255;
  v.t=ms*.001;v.level=val(0);v.bass=val(1);v.mids=val(2);v.highs=val(3);
  v.beat=t*2%1;v.beatN=1+Math.floor(t*2);v.kickAge=v.beat*.5;
  v.kick=Math.exp(-v.kickAge*48/6.5)*(.44+.49*v.bass/.81)*(c.room==='willow3d'? .72:1);
  v.hit=Math.max(0,v.bass-c.lastBass);c.lastBass=v.bass;
  v.phase=t>=4.25&&t<DROP?'build':'verse';
  v.riser=v.phase==='build'?Math.pow((t-4.25)/1.75,1.62):0;
  for(let a=0;a<8;a++){
    const x=val(4+a),y=val(4+Math.min(a+1,7));
    for(let h=0;h<4;h++)v.fft[a*4+h]=x+(y-x)*h*.25;
  }
  // The trace travels at the same speed at every display rate. Skip
  // expired dots after a suspended frame and never replay a stale peak.
  if(i!==c.slot){
    for(let h=0;h<c.samples.length;h++){
      const sample=i-90+h;
      c.samples[h]=sample<0?0:c.data.charCodeAt(sample*STRIDE+13)/127.5-1;
    }
    c.slot=i;
  }
  c.frac=u;c.signal=Math.min(1,val(12)*1.15+v.kick*.16);
  c.age=t-DROP;c.peak=v.drop=!c.sent&&c.age>=0&&c.age<.19;
  if(c.age>=0)c.sent=true;
}
function current(hero){
  return playing&&playing.slot>=0&&(!hero||playing.host===hero)?playing:null;
}
// Measure the actual portrait draws and distinct camera poses used on
// them. Never use the board repaint or network heartbeat as a stand-in.
// Store local draw times and just the last sample key, never coordinates.
const horizon=6000;
function stream(){
  const times=new Float64Array(2048);
  let base=0,count=0,first=null,key=-Infinity;
  function reset(){
    base=count=0;first=null;key=-Infinity;
  }
  function push(t,sample,active=true){
    if(!active){if(first!=null)reset();return;}
    if(first==null)first=t;
    if(!Number.isFinite(sample)||sample===key)return;
    // A lens change can restart a clock. Do not count an older reading
    // or two hands captured together as another update.
    if(sample<key){
      if(key-sample<620)return;
      reset();first=t;
    }
    key=sample;
    if(count===times.length){base=(base+1)%times.length;count--;}
    times[(base+count)%times.length]=t;count++;
  }
  function read(now){
    if(first==null)return null;
    const start=Math.max(first,now-horizon),span=now-start;
    while(count&&times[base]<start){base=(base+1)%times.length;count--;}
    if(span<1200)return {waiting:true};
    if(!count)return {missing:true};
    let widest=0,last=start;
    for(let i=0;i<count;i++){
      const when=times[(base+i)%times.length];
      widest=Math.max(widest,when-last);
      last=when;
    }
    // Include the open interval, so a pause shows up even before a new
    // reading arrives. These are frame gaps, not end-to-end camera lag.
    return {rate:Math.round(10000*count/span)/10, gap:Math.round(Math.max(widest,now-last))};
  }
  return {push,read,reset};
}
const picture=stream(),mouth=stream(),fingers=stream(),feet=stream();
let role=null,drawn=-Infinity,began=-Infinity;
function clearTiming(){
  role=null;drawn=began=-Infinity;
  picture.reset();mouth.reset();fingers.reset();feet.reset();
}
root.document.addEventListener('visibilitychange',clearTiming);
function drawTiming(hero,flags,dancing){
  if(!heroKey(hero?.id)||!flags?.on||flags.mask||!hero.presented||root.document.hidden){
    if(role)clearTiming();
    return;
  }
  const t=performance.now();
  if(role!==hero.id||t<drawn){clearTiming();role=hero.id;began=t;}
  drawn=t;
  const arms=hero.body?.debug?.arms;
  picture.push(t,t);
  mouth.push(t,hero.face?.pictureSample);
  fingers.push(t,Math.max(arms?.l?.handSample??-Infinity,arms?.r?.handSample??-Infinity),
    flags.guestHands===true&&!dancing);
  feet.push(t,hero.lowerBody?.pictureSample,flags.fullBody===true&&!dancing);
}
function timing(){
  const t=performance.now();
  // A visible stall is itself a useful reading. Keep the last draw in
  // the window until it ages out, then report the picture as paused.
  if(!role||t<drawn||root.document.hidden)return null;
  return {host:role, span:Math.min(horizon,Math.round(t-began)),
    picture:picture.read(t),face:mouth.read(t),hands:fingers.read(t),legs:feet.read(t)};
}
function status(){
  const pace=timing();
  return playing?{active:true,ends:Date.now()+Math.round(1000*LENGTH-(performance.now()-playing.start)),pace}:{active:false,pace};
}
// Three Rooms, original studio score. Each frame carries four level
// envelopes, eight frequency ranges and two moving-coil meter values.
// All data is amplitude only. The private portrait cannot play audio here.
const rolls={
  willow3d:
    'QwM2KwIEIkFKNDguL5BeBXllAgM/eL5/gWQykFgFY0wBAjxllXlbTDKERgVQPwABNF5vcEMyLnc/BEcrAAEyXllWMyUpbEAESyUAATBhZUUuHCZm'+
    'SwRRKQECMW1sRTUoJGhQBWB6AgNZbnp8nZIlgUoDT2oBAVZUV3SBViR9RwJTWgABRVRob2gsI3RFAlFKAAE9UGRcWhghbj4CRk4AATlNUl9TEh9w'+
    'TA9OQgYQNHFhZlMvJZ5YBWhnBAQqgZWfi0krllcCZU4CARp0gZhrJi2FVAJiOgIBGHB2j04aLXdOAlg7AgESanWGUBkrdEcCUzMBAQ5lb4Y+Eyht'+
    'SgJMKgABDlpidzgjJWxRBWiIAwQbkHu9rKklh00CUWgBARJ6UYaCayV/QQFHVwABDmZEa3U9InY8AUVFAAAJX0tfXyofbTcAPTsBAAZVP0hWIR1q'+
    'cG9ZQx9/gm9STVw7NuiCVXd+KGdykKWZlotO3GgfbWoVIU6leIGFaE2jWRRmTBAXRqBxaF5HRIZOFVlEFBU9j1poUjc9f0EMSDcNCjJvS1pHKjRy'+
    'QwxDMwsNMGxDRz8tLXFSC2VzCQsrjWaUiporgVQJV20GCi13YH6IbyuDUgdQaAcHJ2lCf4ZGKYFTBmmBBwQncGWyq1oogEkHT1sGByNcW3JyOCZ4'+
    'SwVQXgUFH2lXe4BBKKBRBVuIBQQbZEy2w0UspEwFUngFBRhXQbmdIyyWSgRNZQUDFVA9sYMgK4pHBFFnBQITXz6wbSEog0MESWgEAxFbO6RjHiaC'+
    'VxNoYQQMgXdMmVctKYReCmhgAwV7Y0SFU3krgEwFU1YCAlRdMXFRYSl4VSNfXgQMfnU/hmhRK4pjIHVCAweMZTpbTkAxfFofXTgDA2cuJUw6MDJ6'+
    'qqZpdWqinV1SWXbRVP/AtW+tkqFljp2n2Ox9/6WDfplxTZGtcqLAyIb7lYtfeIdGYIhSkJeWh+2Je1pkeyZiiFJvfnmB0IV6VVJ1Llh8VV5lXnzD'+
    'hnhTUXI2Rm9ZaWdieL6Idm2VcC9Eflydp+10yYNuXYNnJz92S5CfmHG/fWtad2geL3FLlJtabLV5ZlxjYR4xd1WIgjtnpnJjTmVeISpTSH58OWOm'+
    'fmFYal4eTolPeI5ZZ9iSXZ6tWiZw4tTW4KVt0JdakY5VHXO/p7y0mHC+iViEd1QabaCVtZdlbqp6WHNgVRljmn+cbUtpm2VHXFhIF115ZHxoOmGJ'+
    'Xw1PVhIGR1xveWxPT2mIdnabGJ14h6WzwetVvZ6OanQEol55epOWnGfGloliVgOeWG51hG9QcLWJhF5IA51Rb2uKVzBypmZIUUkDYEBYao5RJGd7'+
    'q7BnRzjKlmtqdV1Fdf/BqndkPMqIdZCfhFmQ+aCRdFE4dHtqjqVnLZLHn4pvTzNrXmuRpV4lj7qXhWtqN2RSbZSWkkSLuIZ9U1cxWUpRbmN6JYOn'+
    'hXhOTC1ZPFtqb2Yye56RdXqYKVNJka7LueR3q5Jsf3ckTEN5k7SbnnSWiGp6WCRLWGqGrHZScIVyRWxRIjQxcY2xbzNmaVgKZEIKCyhrh6ZWJVA9'+
    'gFBnTlI9XniBn2dOU6elj5OghDxl1c3K0qJt3aeKgIZ+OWS9grusjXzMmoV2ZH00UbF/nIBagbGQgWFVeTFMh3SKZ0OApX96V0RxK1l5YW5UNHuR'+
    'dkg5OEwqN0VJWENIbneNjWyPE66HhHiKreFvsJyNaIEDoXpqaZCYtHaxlYhebwKdcGBkg3+GeaZ5clpZA5FmXWF4anF0hU0WP1gEHkI4S2xkV1xK'+
    'lptnR2ign19bZVdPaNTAjpyWgHLFk7/Iw5aB2bOMmICUNZSHxtOpdIq/p3+Va3ZBnZHMxINMi6Kef4VafziEkquYcDmJl5ZzelRwJXWVnp5nLYKI'+
    'jnV3S3ohcYmcn1k+fICGbmhhbCtfgYKFWsZ2hINtZ0htJ2B+hmpNeXB3fWljM2wiXnJ9TT44bGtxY1I3ZB5ObGhaRyJmaWVlNCdnISk/QkszFGBp'+
    'gWRTUmIvRnJdeGZVZaycWae9Wx9/sOjd4bpurZtXmJtZFYm+mbzLnHGbj1eQcVkXhqyblZNfb4GFU4dWVBWJp4lzc0RrbnNHfEhREHyleWteOGRa'+
    'ZA1fRxIERYdocVtHUz6LdXecIZVQpou5rvdYnKGPc3QDiViVYo6CqGmkmYlqXgKGWY9cdW9gcZaMg2ZcA4NWh2pnbktzjG1JV0YJVjJ9XldSOGld'+
    'p7RqR03OkZVWUldUd+G/rWRFXaeeeEdXTlSR2JWIVjVXTXR4PEFAJ5Chj45KNFtIXW4yS0EcjJ2LjUEuYDtXZTU/PB2IlX1/NiJVOFJHNjcpGIGC'+
    'f3gyOU41R0EzRUk9eYWBc12SSTRBgoCLteJzk39yUHpHM0FqZoWZoW+LdW1HYUQyPWdLcoFXan5lR2NwMyolnF2Vj19hXVILWG8KCgmHWpKSYkw7'+
    'Vx9ddwgObn1Uj5heRXRiH2xrCAl0dj56hl5GZVkeZF4ICGRdMmV0ZkNXSBhLVggEQVAuXW5tPU4+EERaBwQyTC5sbXw0RTYKN14FBB9DLmJzhi1E'+
    'SjBQZgY0dV5JcnmXLlpMLD9fBCZXUEBabaQyXFgaM2UFFU42MkxzuDBgaiuTcA8q2IRTV33HNlNcDWKBAwucTzZWkOo0VTsIM3MDB04tLkqFyyxP'+
    'pKprcly9pm9jbZWST/jJqZK6mbqgi7rI9sB5/7GCe66kS2Z9v9zloIXYoHd0nZ82VGDHy8V1hb2ScGuVmSpCZrupvGR/rZFzY5CdNjpevIrAVXyq'+
    'kXFVrps3J1qOpcRQeLWJa1i3lDMtW5qjwtZzroVnVpiNNi9bloLCim+dfmNNlYsoL15shMBJapl3X0WEhCsyVGV3szRlkG5aOH99Kyo6UnCtLV+L'+
    'n16HgHcyxZRyf7ZVZ7m0Vai9bCS31uvh+71yup1SkblyI4i2sNv4l3SqjFOCo3IlX7qq0dtqcJiDUXSFcCVLoKq2t1VriHFHaoNjG0SPisWxRmN5'+
    'mUFkcCJJWmmDvJhJXYPCz4ajTNLDea6219p648GteYpTlZxgoMSylInIsKhhcVhvZFqTpI1Pj7uZj1pjTlhsXIJ9gDaLnnNWT2I5OkJPjWqBLXtx'+
    'xsVxYXPMoXJ9e31Oif/Jz4eLo7Klp3eYvHWi+7mccIKSTHSCdrChTaXNqptmeJNJUYZ7r5o9oLuhmlxumTBCc3qelDmbsJSVVGaUOzhrb4mNLpOh'+
    'kZBKYYw7NlNUiH1Ji5yTh1mOgzE8eIOfoN+FoLGFW31/Pz9+fZiZloOlsLuAZVvBsopwjYNUjad9aWpYQneTeFyGdzqCZlEsTVAmMklnW3dkK2g6'+
    'nlOaU1s5z5RyZ3FJZ4nCeKihojex29C2zKl6ua19ho2kMoewlqKyhISrnHZtdaEwVaV1opheg5iNc2VdnD5KlX98eUZ+g4FvU0uZMkB+ZmZjNHh4'+
    'fk03QGArLU88TlBQbWigqmmDWXttdpaPlN52rbCoZH9PW2Jqj62ctIKxpaBdYktUW2V8m3eLh52Ki1ZWSlBQXYN3aHODglcdQ0gbFxVCcWBUVWk0'+
    'o61sRGy4lmpiWFlNdcvJsp9/orSmntHFp4GQ0buVgGSnQXJ+mrmIWpmvppNwUaNPUnCPtWs8l5mZiWZIojZKcZGhYC6Rh46AYEWOO0B1gq1RJIh5'+
    'joJRQZg6MmJvi1g5gnyMelt6jzEzaXF2k9V8hYJ2UFiHOzJlWFpvgXd1fG9LQ38xLG1IX1g/cGh3bkQ8gCspZz1YTyNrZXRvODOAMSZFMkNFGGhl'+
    'n2+QXHU06JVccHtMcJu1Yai9cSKq0qL89MB7qqNhl7xuJ3uxg/nslXydi1x7mmkjaJdt7L9md4V/XGiEaCVcflrHnU1weW1QYX9kHVF2XcKFO2do'+
    'l0JfbSBLZntRr3M+YG7Jz42FMdK/qnmej859xMOgdXE+lpWPVZx+jY2npKRiXzCZZ4RAkWpLjJiaiGNSLXhqiEKBXzGIfnJhRlYwXUtkPnZTI3pj'+
    'v8xpVG3jk3FYemRKiO3Jz3hxoYKQdW6Pll6i5r+2XWGMYGl7WneCMKrIrqhVUY1aWG9WZWwkp6yinUtGjkBLY0ViYRygmJOVSDmCQFJeR0pQHJaF'+
    'ko5DM3pBRVNASkUvjn2Nh1SCcjxFeV+KjeSGi66HTWlwRkJuT4B+o4OTw892bYi7sXtcl4dtkbKcinFmX4eZlVKCc2WQemMuY2AkM1mNUnZvZnUz'+
    'oVmoZ2Uz17VqaYFzcILDkaiboVSoyNe+w66EuLKPhpGiQnWtkLi0sY2rqZFxd6NEX555mo+lkJ2Zjlt0oktXgF6ChrONlYSATG+TNUJ/RXN+u4WC'+
    'ilJDfV8sTVxBc5HUeHOoqX6hL6mMk2iRx/p/pbajcZ4kgXmKRojE+Yipp55goyKBYH80icH+iqaFgU2iJW9EcTZ3sv+DjEcaJ1sQGhw7IExqnGYv',
  foundry3d:
    'bV83Kw97aVExQ1RUcJCIhi4fMHZKMS85SCB6pXh1Jx1ZIDAsOzlAH3qKZ2EhH1MRIzcvNkEycXKIZSgeXy1HMCg2OzdsfaW2LBewS08vHSkuHnyt'+
    'kocuJHlGViosPjpKgIuNiCklfj5QHjc1PkV8iZubIyCQO0kaJTY3NICYiIAkH3c3RCY1MT43fH5lYx8fXjg7ISg6OjxvYEg8FxNGGCkTKi8lF1w9'+
    'g2tKLTR7jWBkV1dKYJuah2dKRX6acW6Fm092qX12NTVWH0dQPWBzO3iQaGEjLFIRJzY8Tl5BcHaIZSkjXy5KNSc6RkFsfqW2KxmwS1EoKDIxF3yu'+
    'kocvJHlGViRHPkFFgIqOiC0hfj5QG0I9OUB8hpubJh6QO0kVMzc1M4CViIAkH3c3RCQrPjk4fH1lYyEiXjg8Ji89OT5vYEk8GBdGGCgaJjMqF10+'+
    'dWo3IzB/aUw1Mz9KX5eNhywbRHpMJzIzOBpypnh1IB1WIDAdMjo3FXWMZWIbHlMRIhQ/OTkrbnOHZSUbXy5HJi8wMzJqfKW2KxKwS08sJykhEHur'+
    'koguI3lGViYyPz9Ef4qNiCklfj5RHC9CQUB8iJubJCKQO0kZMzw2Mn+XiIAjJ3c3RCcwQkw8fIBsaiIiYT4/Iiw3P0RxZlJFIxI8NjQvJiQmFWFB'+
    'jnZGLRGOhGNiUVFaZqiilmdIMY6ZeGaIl0x9s3x2MzdXH0dAR2ZyOX2PZ2EiLVIRJx9KUl01dHWIZSgjXy5KJjtASzJufaW2KxewS1EhLDgyFH2r'+
    'lIc+LHlGbTA+YlVHgYeSiD4lfj1xKTxPRkB9gZ6bNB6QO2AZODU1MoGQi4A3KHY4ZzNJUVE4fnptYz8hXzdrMTlJPjhxV1E8LxdGGE4bMEQrE184'+
    'nItPKjKtnGlDPkljarXAuzshVadpJkY4RRqL16imKx16LkEuMTY/F5a1j4siIXYYLi4xNEg2kZaigykeeC9NLyM0ODqKkbTIKhG8Sk4sIyUiEZW0'+
    'm4RLPnpIX1ulqW9lkYWehGZQfD1bYtvrhl6Iga+hZ0SWOVhy4bJ3SouRl4FUSXk3WV2r2XtFhnxuX0Y/WjdNQKC5cD12WFU8Nj5GGDc0f6piG2NA'+
    'potURTSqlm6koHF7bbzJunNUVammh6yspEyO07GlWEd5LFSOpaKNO5mym4pRRXUYMoWqtYlElZKtgV9Edi5MlaHUhUOOi7zGWju7SVKepaRuHJiv'+
    'p4NqSXlLjK6jsnZklX2ognpQejuHgq3ggF6LeLefekmVOH6YtLZ0So6Jpn9+Q3Y2eqOrmXlFimuDXm1HWTZerJCdg0R8UWc7WT9FFzmUoLNpHmk2'+
    'oYtbOjGtlJWPimBfca7Bu0EpVaZnP2RfVBqQzammMyN6LkRBX1lIF5irkIsoKXYYMjJLWFI9k42jgy4ldy9RMDpZRz+MibXHMBy8SlQ2Q0UvE5as'+
    'nIRURHpFdl2ayHJiknqahFpWfD1lj6velmCIfKqiUzyXOk+piqVzSoqKmIFbQXk3SLaLqH9Khm58ZVw8XTxMsYigbk55UGJFTjY6NkSYcp1hHWg2'+
    'sZZOPha5jIBsem12c8DJxnJMRbOqmHufnEuUz7KkXUF6K2mOjpqCO52mnYpbQXUYQZqNqn5Al4augV89di5onp2mbj6Qgb/GXS67SXmCmYdTGZqk'+
    'p4N1SXpChb24v31klnKmg3RGfDxxq7vEhl2Mb66hYjqWOmaYrKN0SY2DmIFWRHk3eIp9q31MiG50X1E+Wjd7bYKbcFN4S1s8SS5FGG1feYxSHmUq'+
    'nopOOzKrinhoc2p2bqzBvEEnVad0O0ZSUx6Nx6mmMSN6Lk07O1NIHJemkIsnJHYYMjNJTEk1koeSfywjeDFHL0BGSDeJeZeSLxq3OlolQEA1HoZ+'+
    'kZAnMK46RytETE9jhIGXdDMymzhlJ01UU15/cIqAKSurN0QzRU5GT3tweXImK5QwOjNBS0pLc2FsUSclcSo8MDhBREdoSFA8HRtfCiImND8zMVgx'+
    'oX9WPT2crWxsYW2DY6fFum9MXqWncHJ+n1mHx6umOjx6K1ZER2p/TJSvkIsmNXYYMDM+WW1YkJCSfywveDFLMDdLW1mIgJeSLie4OlorMT1JSYaF'+
    'lJA0OK45Wj1OWlx5hIOYdS48mzlROD9SaHiAeImAJTarOUIqNlFdb3t3eXIgOpQwOCdBSmd2c2tsUSQ6cSo6HVBMZX9oUk87GDVfCh8YMUZgcFg9'+
    'Pyk0OToWTzo0RGZ4TFE3HCw/Jgo6NzJTcYZDQSIEH0AFBBUwMlB1hjQoLw83RQQMVkg6U3iWLCswBSxJAgUzQyxRiJkmKh8DF0oBAxEmKVCFnB8o'+
    'MQ84TQMMWkA6XI6kHi0zBS1WAgY1Lj90k7EdMSMDGFcBAxIXNGCXvRkyNQ88XAMNXElMZ6jCGjc3BTBgAgU1PT9nrMwaOyYCGWMBAxIfNGmz0Rg8'+
    'OA8+ZwMNY0dDcrvcHWo7BTJrAgU+ODJsweQiYiwCIW0BAx8qNnPC6iFaPA9CcgMNZk9JgM72Ils+BTN7AgY3M0mD3f8jXTACIH8BAhMZQ4Tf/x9b'+
    'QQ9GgwMNalpSjN//IV5GBjeKAgY/ST6X7P8hYzwFNIwBA042RJrl/yBhTw5bVAQOilxSdJ2oIk1NB08zAgd9QD9VakQkQTQDLioBAkYjJzxbOR89'+
    'mIdVWRSiqX1fZKa7QOjJz011b6N2V4+H8M50/6+GVnNfLnNMsaPfyYfckn1Zbm0Xe1apudm3g73BoFppky6Ca7a6zpqL3cnPTFvASFBfvo24iJzz'+
    'sZpUeZFFZG2tsuOYnc2bikR2gj1bYWqx2IyRvKWjLGKZO0wsSYrOdY/LlX9Ra3c2c2CGudRziKSEVHZqTDd3ibrl1Gt5eH81emQ/F2m+r8HOVGhi'+
    's412WzqprMSrqr6HdNrJu3RhXKimlImxz2KT8a+iR1l3LFdpaqXMU5vWlo86UnoZRkdhkrxLlrikgjRKdi9TRkCFo0OOsLPELUC6SlAqPHCOIpbT'+
    'oIJeU3hGimKivp9nkpimgnpaejyAYdPGrmOJkLSfcFOVOHp9oNKgUYylpH96T3c2dJegzpVNiYWDXnFPWDZjj8jNjk17ZmU7U0VFGEhln7yFK2hO'+
    'oYpZRjGskpRtk4hxcMbCukw8VaVuXGyCcSGP46umOjh6Lk8waotyH5jDlopLP3UYajWGpnQ8lJ2pgks7dzBkQcCLc0CNmrvEXDK6SHpYuYFYIZe3'+
    'nINWO3lHglSKf2Vik4eShUI2fT1qOGZuX1yHhaOjLy6YOkgnZGZVSYmfi4IqM3o4QStVZGBHg4RrZiotXj08O0lkTjt1ZFNFJh07NjI1PEk4E2ND'+
    'r5ZMNxW5lm1vbWpncMzJxndNRbOsjpWZnkuS3LOkYj56LG+rkIaDO5yym4lXOXQXYZaImW84lpCpgkw7dy9Rco+bcDaPkrnGSTC8SVhyd4RUGZi2'+
    'nIROO3pIY3yKg2pik4KShkI4fj1iWmt+YVqIf6KjKC2YOkgoQGBHR4mZkYFGPXg7WWF+pHtPhHpyX1BIWTdWZYXTh1R1WVk8O0FGGDJnZLt5JGNB'+
    'n4tXPTKtjpB3mnJebLXBvD8rVadgSm5xWxyN1KulQC15LUtdcHlaGZevkos2KXYZQU1UbVEyko6ggDAleDNORERWQziLipirKha+QksvOkApEo2V'+
    'popNSJxIVXyVkXVfiYytmXFSqjt5m6/Qh1uLi595akmJPnCWich6TIVxmIRhT5A3aJFov39KgXh7XFdGay5Zg4OceE51VWhIS0BhDjdSqbpnH2ZF'+
    'qINYSD+ikoWnpnt/brTJwXFUTqqkhJW1qUyQ1K6lTkN7K1R8jaqKPJqwl4pIPnUYMWiPtn44lY6lgEg7eDNLaZ26bjaNiJ6rRja9QU1gla9vHY+V'+
    'q4hmRZpGYrWWt3hfi4CtmXJIqTlwqJzNgV6NhJt5YUyJP12Hrst9UYVxlIRMSpE3U1+L1IBNgXl8XFpGay1hcYvSdE90UnJIXTlhDk1vlbNiIWc9'+
    'pIRaOz2mkpFzkGdhb6vBwz0oUadkNmRlVByP0aemLSd7LUElVGtOF5iskIsnJXYYMStNXkYpk4ufgCojeDNLLT5VPiuLhZirKxy+QUsqQ0oxFI2R'+
    'pYlSPppKdW5zlmRfiYGrmnBOqjl6vZfNfl2LhJx5Y0KIPmOsnM92UYRqlIRXPJE3XH+osndNgG51YE1DcTNUWrm7cFB0UmFBRzlHJkhpcaVhMmQ4'+
    'sItaQBywqXiSfHt5b7bJyXFNQq6cjbCbnFuS0rOlWEN7LFN9tpGLVZyrnYlePXQYXISbkXtWl4Oqf1pCdzNWi4upemGPgqKqVT28QV2BmIVzaJGQ'+
    'sYSDTJNMxYLBtpJ5jHW5lYtSpDrVYcO4mIePfql2flGGPNBUlqWVmohppYF3Vo02x2CRp6GghHCKXnlgajG9ia2sqrh5U3I5aFpHF5eVooSit2k6',
  echo3d:
    'loJ4cFeZm6x1eY/Ok5HAwpGky6GthbbV3NOgxrBvjoxkfZaIu9e9sZx8nG+OgEl+lLizuaKKj2aefYZhiFWQtKaFgm2JYpp/fVaAVoqPhnp3XIVd'+
    'm4B5VoxHinqWbG2ogl2OeXZjh0aMcYtretd9V24/ZF1OJ3VnfmR8rm0uPhgtTxwIEkRGV22RUxQyFjBKHAcJRlJTan0/DTAUMUUXCglQTk9ldTIM'+
    'djZwThAlnYpQS3KLPFuDKY1yGBCKqGSCtYVJUV0gWHIPB0tsYISzdEhFSRNGZQ8ILWhecpRkPzM/DkBUDgUeVmdkeFg2JTsJPEkJBBZXYldnTi4e'+
    'i4Rod1qgh6V3gpbUQoW6vomixZmpjKPT2NRluqhyhItkgpZ/ptS0r3GCjm53ckx1i4yVpJCGcG6QgHBliVZ7j5WLiG9xdZaDa1iBXXh9kIR4WHR2'+
    'rLlyWnjjmKmFfXdrhtS8wGhcxZaMgoFsgIab0qucZk+oP3qXbGBtaZ+liHNvRoJMgKh7XWRckW5uSGhDPk1umIJVYVR8R1oyUTs0I1h5aU1YTGU1'+
    'fm1WY3luWHByg2bGYnGRmlZfmXVfY2Z6ZMtujoaTQ0qXa0xRR1FcnnSDgW9STIh8W2ppdVqDcWh+dGJLb2hwWXuFV3NtY29yRz53YVpHUlVQbWlg'+
    'mWCFUVdat6J5cm5wbY21hKCJiHHMm6XJtoR+rKKAgnF3ZqZjkbaXbYWXj3hyYHhchX6UlYRggoCKcXJNbVmGioV7aVN9bn5jbD9rUYZ4e21TSHVa'+
    'lJd1SDPOto1qXWhEdX60oHmFuXKVg5zNoi6ApLOkemumUZJZnMF7I4mZp5SQUJZ8y4mLmF8hineQaWdNUWR5cYKEZDGAY3JUcj1VYpFxfGpLInFB'+
    'k4ZtWWGml6ZyeINgdKu3uoWYvJucdsfO0mOL2apuiH9ehJ5ctciqW42RkmuDbUF5iXGzr5lGhHiReHhdflV1fK6MgzuAd5V/cliAWm2Aqn1/M355'+
    'k4NodI5Mb2+Mcp3HfYWEfmJ0jUhqb3lmqM15fGpDXGNQKmhlaFiUoWtMoadtaVzZj39ufZ6GcJXHz19sws2DQXuJnHGHwJ2MR2GReFo+TmyWc4qN'+
    'o2t/YlpitZVugJZvhZ3DpZ6Psni+nKPSwYWVxLGcg3qNdaJrlMGvbZusm5FwaZllhXSNmpdflpKLeGpaeVJ0hoOGhVeMdXplZlZuTHCCg3V5SH5f'+
    'moh4amOmp5OKjImmen+5vImXwJingKPQycuHsaVwf49mfZBoqMXBp4R+jnR3clJ+e4GOsJWIfG2Th2xjlVNygH2KhHV6d5mHbFyFXHJ4gXmBbXt2'+
    'tL5/V4DjrLuDcnKCjNDDwXVVw5mjhXdpenOhy6ydZUypPH+CYlxuYaKghXNnSoRGcZBoYGRVk2xvR2hDPkhml29OW0p9Q10yWTg0H2GAZEpPQ2Yv'+
    'fG5RXXpvPmJ1glzFYmyRmlNmmXZFc2WJdMpujoyUTFeXazxzSVV5nXWDrKZ8Xpu+o5tqd4CDfozEz1thwtB9cGiDjXSPt5+JVVGJg3BpSVh7cY59'+
    'oXCCXlh3u6l2gISIiJi5kaSMlYKg16XWvoWTrKB4i3treXvEtMOucpCJjWJ7cFRwVtKiq6BghW+EZnFcU3hGyJWKh1J7ZHVgaVZnUUu8kYF4RnJX'+
    'fitPYzEiSI9iaX3GY02ppZSbf6+0pqzhw8pvm699jYRvfY+hv9qwoHuBoHuBcHyCacmmwY2De3Wikn5fl3NKxqexeHF+e4t5eFCIUUa9nqJybHtg'+
    'q5JxgHCje6WQpabWgcbJz4ucvMCJo6jo0dCc6MOsh4CriWS0tc21qaa7mHKCcnCOWby0vJqHmnqEWndYU25Mu6ejfmyFWYx4cEl6VUmtpo1nVH1n'+
    'joRpWopUTZ2YfXK6fHR/anBgbFRPsKp2ddd1XmQjYFMsHD+bjWZxp2IsmK5xWVnNnKJteHmJaomyp3JdTu2PiHWXgHl7kYBlVk5fhF93V1d2dHZc'+
    'nnN9X19zsqx6hYuGd5yyfaCQgXiow6PvyIOFo5dwfn9agnmYosOycISJmYN7bYRqYqShyIphg4iajXlNi25StqifbVCEfYRqdkJqUE+5pJJaRX1Z'+
    'nFGEaT9QlrGXoYKlc1+4tpGget+ejrLj182ArbJ/lpNwkHyevNvApIOGq5CLdpZ2g6qnuJiGhIOkj31jlGRtsaOijHiFfJF8d1qAXlipnqB/b4Bn'+
    'pqWMVlDNoNOakHB2iLWulYlfQtiOtrOTin+UpItHflZEX2uyunmGZIZcek9zSFlOUrSqb2tZdlFwTmg5VD9CtZlgV0xrR10nVTYpJDmGfVFSRlst'+
    'knh5ZF9pmY+LlXSxX3OioG1mbsORYICQe8tykoR6U1VolmZQWVp2pXFxgnxgWIiRdlZ9iG6McW1+c1lPYZlPWXqPZ3htZniKQUKGczpGVGNeeG1y'+
    'YkhBOlQkUEg4Q1VjaXJGLUAvLRxHNzIvRVFaRjYlMDIqFDAqLSxJX0s6OSA3PhoNQ0I2OFttPzZCIEY/IQxLODYuV3w5Mz4cOUQYDTguLi1gijQ0'+
    'Qy0+VxQ9U09DTHulMkVCJDhUFChDWTo8dq0yQWoYLVkQFTg9Nzl6wDFVm6R7aiy2opROS5fLTZ2UnGp4h52eUz5MseJkn2BRN1ZZOk1NMziFkV5m'+
    'ralxembUhbOFlLDFcejJz5i9lp2smuPz/v6U/8h+k7puVHmt3+v//JzIspGJpoNkaYzK4PXdm7uhgYWjgDppi9vS98uTo5l8fJBnQ2WFxsXeuYqV'+
    'n4mDolbAiKC6v+TdhaCnt3aWnaSFfJe94buJuJNoYolsQVZ0hqbQq4KHj31kg3NzZ0mOqsWWeouZhGp9Y0taWa6ovIR8j3h4TnBXTURXenKvf3Z9'+
    'mlp+g1wykZSmoMK4dKS7hKipTVOWus/29ZmCvax3jJtIS12axevpjImomXCCiz9FTIzO4cl7hJCQcHaIRUBFfMO+xmt/ioFocHxATEOBr76zXnh5'+
    's6R8g0TeecCqvraefKvJz5GgiKagftPz4oKRy756ko9bW3Sj2ubSc5KRpIWBgWhiW4/YzblijImUeXx4aEJfmsG8qlODeZRzfnFUQlyiyLubSXxy'+
    'moaDb0K/hK+6tJSdgLGjsXRvkqOBkZulmISMxJyMaGCKUGeJjpuEcI+fjX1jWXlSX3qBn3pgiIZ6XlxTUkJVdoeKcVJ+Z103S0gyHTVqeHFkS2lE'+
    'fmpiWzpoZWmAnWegZGyWjGltV1ZZgZSdloVuioKBV2hdSFJ6anGNcHB/rbKEYUzFro1/iYRie5i8kH9sT22rp5ihkVmGkpCjZlZ/e4N8bnJ+ToWG'+
    'p1x+dFNRnaKFp5ykgqC8j6ihZ1Cew7Lq4omOuqx9i5RZVGCov+zZeJCjnn6JfGRIVpW34bJnioyVgHx6VUlQk6/AqliGh4NmdGxPR0uFra+XS3xr'+
    'qJBxYjC+l56FgIefe43Jz46ggq6roqHtzH+Px75+jI1gYn+lpebEcZCOpomEd3VfbYmn455gjYKVgXpweUJnhrW6mVCFdX1lbmleQ1Z9nrKHSXld'+
    'pJNyeHu2kayBjJ7PfcLJzJyb1YXIn6HKxtSX4rFvjoR7ZbJpmsKss5iRkWl/cllmk4OPp5qNinachXpemTyRi4aCgG+GgKKNe1uaPpCLiXh3W4aB'+
    'opJ1W6UzioWCaXaih4OZj2tUoy6Bem9dc4iFe5OFbU6YNH6IbVNsb4FvrKCbToak09B0V3BehHe0l39bjo6ziW1UiluIg5+WZFScPHtybk6CUId/'+
    'pZVtWKNjkK90UnyhjbWbVppiUzGvoWxWmoyJb3pRc2VTNZV5ZFybeHxjZT1jWEAofIFeWYVpa0lZMVlKRhJtdlpEdllcOUgmNkMuEStVQkZiT00z'+
    'fnltYTKlepGDm3igUm+YpFRadKFvb2JtgIZolnlWRE5YRlBcTEt0dWdfTEY4Rk8wN1NDQGVjWEM/NDI+PSQnVz45WldLNDgoKjcoIiA5QzRSTT4s'+
    'p4CUhHqSvbZ8g6rqVrnJz6Cw1424v8Dg7/SA87uEkKyQYKx+vdjw2I+5m2mMjFpihp/HpdCqh4iggod4lj96oruXtYmFjaWHhWSNTXqLtIuWboWH'+
    'n4t5Wp1AfHquf4dVhYOVh3FPlTqAaqloe0qCeI1/aUyPOH5rjGB3QH1xhm5oTXkteH2HW3k6dmWDbG1JfS1wkIdRdTNwX4BicEZqL2+YilFyMGtW'+
    'el5kP2wtcHaBTGcua4RzWGQ7YStte3tJYCtrb3FaYzdoJmiIcD5YKWhkdVdoN2ElZIyBOlclZVxwWWA2ZiVgeHM9UyNiWWRSUCpcJFVbXzBDHV1O'+
    'U0dAJFAgREFQLDsYVUNDODMdPxswPD8fLxNKNTApJBUvEyItLRYhDT4nHxsVCx4MFxwWDhEGMRsQDgsFEAYNEgkFCAIkEQgFBAIGAwUGAwICARkM'
};
root.RVStudioCue={command,current,step,stop,status,drawTiming};
})(globalThis);
