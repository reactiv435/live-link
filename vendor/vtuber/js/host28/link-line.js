// One honest line beside Audience cards: what is missing before the website's cards can play, or that they can.
// It reads what this PC already knows. Nothing is asked from the website here and nothing is sent anywhere.
(function(root){
'use strict';
const SAY=Object.freeze({
  practice:'Practice: the website is off',
  pair:'This PC is not linked to your channel',
  off:'Audience cards are off',
  closed:'Open the picture first',
  tiktok:'Waiting for TikTok LIVE',
  test:'Test mode: no website cards',
  'site-off':'Go live on the website too',
  down:'The website is not answering. Trying again',
  ready:'Ready'});
const CARD={arrive:'submission',boost:'boost',award:'grade',badge:'badge',pass:'pass',gold:'Golden Buzzer',placed:'AI Radio',film:'AIflix'};
const FRESH=15000;                    // an older word from this PC is not repeated
let link=null,heard=-Infinity;
const ago=ms=>{const m=Math.floor(ms/60000);return m<1?'just now':m<60?m+' min ago':Math.floor(m/60)+' hr ago'};
/** Which of the nine it is. The first one that is missing wins. */
function why(){
  const v=root.__vt,now=performance.now(),said=v?.st?.srv?.siteLink;
  if(said){link=said;heard=now}       // an answer to a key press comes without it: keep the last one for a moment
  if(!link||now-heard>FRESH||!SAY[link.why])return '';
  if(link.why==='practice'||link.why==='pair')return link.why;
  if(root.RVCardDesk?.view?.().state.enabled===false)return 'off';
  if(v.live?.on!==true)return 'closed';
  return link.why;
}
function words(){
  const w=why(),card=w==='ready'&&link.at>0&&CARD[link.kind],ms=card?Date.now()-link.at:0;
  return !w?'':card&&ms>-5000?SAY.ready+'. Last: '+card+', '+ago(Math.max(0,ms)):SAY[w];
}
/** One or two words for the closed key. */
function short(){const w=why();return !w?'':w==='ready'?'Ready':w==='practice'?'Practice':w==='off'?'Off':'Not ready'}
// The colour of the line and the whole sentence under the mouse, so the host sees it without opening the panel.
const CSS='#showRun #cardState{color:#ffcf7a;min-width:0;flex:1 1 170px}#showRun #cardState[data-link=ready]{color:#8ff0c9}'+
  '#showRun #cardState[data-link=off]{color:#b9b8c5}#openCards[data-link=wait] b{color:#ffcf7a}#openCards[data-link=off] b{color:#c6bac4}';
function paint(){
  const desk=document.getElementById('rvBoard3')?.shadowRoot,key=desk?.getElementById('openCards'),line=desk?.getElementById('cardState');
  if(!key||!line)return;
  const w=why(),tone=!w?'':w==='ready'?'ready':w==='off'||w==='practice'?'off':'wait',full=words();
  if(w&&!desk.getElementById('linkLineStyle')){
    const s=document.createElement('style');s.id='linkLineStyle';s.textContent=CSS;line.after(s);
  }
  for(const el of [key,line])if((el.dataset.link||'')!==tone)el.dataset.link=tone;
  if(key.title!==full)key.title=full;
}
setInterval(()=>{try{paint()}catch{/* the desk is still opening */}},1000);
root.RVLinkLine=Object.freeze({words,short,say:SAY});
})(window);
