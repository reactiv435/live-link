// The nine made-up songs of practice mode, for the picture and the engine. The desk's own list is SAMPLE_SONGS in
// js/host28/review-board.js; tests/swarm-review-verdict.test.cjs keeps the two the same. A practice message carries only
// a song's number, so no other title or name can reach the picture by this road.
(function(root){
  'use strict';
  const SONGS=Object.freeze([
    ['s0','Silk Wave','Nova June'],
    ['s1','Glass Radio (The Long Way Round, Midnight Train Extended Director\'s Mix)','Rook Atlas'],
    ['s2','Static Hearts','June & Fox'],['s3','Porchlight','River West'],['s4','Violet Hour','Kira Moon'],
    ['s5','Long Way Home','Luna Miles'],['s6','Call It Magic','Fox Hollow'],['s7','Night Drive','Mars Den'],['s8','Over Again','Ella Kite'],
  ].map(([id,title,artist])=>Object.freeze({id,title,artist})));
  const api=Object.freeze({SONGS,find:id=>SONGS.find(s=>s.id===id)||null});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RVPracticeSongs=api;
})(typeof globalThis!=='undefined'?globalThis:this);
