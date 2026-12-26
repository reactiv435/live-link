// Practice gifts (Dec 24 evening): a Rose, a Finger Heart or a Galaxy, handed to the picture as the very message a real gift
// is, so what Ryan sees in practice is what a viewer's gift does. The names say Test. Never while the real show feeds this
// picture; the app refuses the desk's keys outside practice as well (one-click.js, practiceCard).
//   window.RVTestGift('rose' | 'heart' | 'galaxy') -> true when it was sent
(function(root){
'use strict';
const GIFTS={rose:['Rose',1,'Test Ava'],heart:['Finger Heart',5,'Test Leo'],galaxy:['Galaxy',1000,'Test Mia']};
const cards=root.RVReviewMoments;
const real=()=>{try{return !!cards?.presenter?.().fresh}catch{return true}};
function send(kind){
  const g=Object.prototype.hasOwnProperty.call(GIFTS,kind)?GIFTS[kind]:null,boot=root.VTBoot;
  if(!g||typeof boot?.route!=='function'||real())return false;
  boot.route({t:'mask-event',e:{v:1,type:'gift',name:g[2],uid:'test-'+kind,gift:g[0],coins:g[1],count:1}});
  return true;
}
if(cards)root.RVReviewMoments=Object.freeze({...cards,command(m){
  const kind=/^gift-(rose|heart|galaxy)$/.exec(m?.kind||'')?.[1];
  if(!kind)return cards.command(m);
  if(m.practice===true&&Number.isSafeInteger(m.at)&&Math.abs(Date.now()-m.at)<=1500)send(kind);
}});
root.RVTestGift=send;
})(window);
