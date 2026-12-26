// Only these public style identifiers travel to the avatar. Storage and
// account selection belong to the private board. No window or device reads.
(function(root){
  'use strict';
  const palettes={
    crimson:['Crimson',    '#ff636b','#ffb757','#ffe1c6','#160e11','#2b191c','#723c41','#882637','#240812'],
    blue:   ['Blue hour',  '#50baff','#72ecff','#ceefff','#08111e','#102540','#315777','#104e87','#05182d'],
    pink:   ['Hot pink',   '#ff70c4','#ffc0da','#ffe1fc','#1c0d19','#35172e','#78405c','#8c205f','#24071b'],
    violet: ['Ultraviolet','#b392ff','#77c1ff','#f0e6ff','#110d20','#261d40','#574483','#593995','#1b0827'],
    mint:   ['Lagoon',     '#4eebc9','#a0e8ff','#ccfff9','#061617','#0c2b30','#266468','#13585f','#061c21'],
    gold:   ['Amber',      '#ffc455','#ff9068','#fff2c5','#17110c','#302216','#735430','#794113','#241608'],
    granite:['Graphite',   '#d1d9e5','#99b3d5','#f0f5ff','#101217','#212631','#4d586c','#3e506a','#0b121d'],
    aurora: ['Aurora',     '#67e3fa','#df83ff','#e3f3ff','#0d1120','#1f2445','#4e5288','#4b3f89','#08142b'],
    ember:     ["Raven","#ff5b60","#c697ff","#ffe1d8","#160c16","#311328","#79435d","#8f2442","#1e0712"],
    orchid:    ["Orchid","#d29aff","#efb569","#f2e3ff","#130d1b","#281835","#644479","#67338d","#190721"],
    pine:      ["Pine","#92c39b","#dbbb77","#f4ebc8","#0a1512","#152d26","#436357","#275244","#0b1c11"],
    lime:      ["Frequency","#a4ff49","#d785ff","#edffcc","#0a0d11","#19272a","#446363","#35582e","#0a1a10"],
    copper:    ["Copper","#ff9655","#edbd7a","#ffe1bb","#150f0e","#31201b","#764231","#7c361d","#1c0d07"],
    broadcast: ["On Air","#ff4959","#ffe8c2","#fff4e0","#100c0e","#24151b","#80323a","#8f1724","#1d0607"],
    crown:     ["Crown","#ffca4e","#cd76ff","#fff2cf","#140b20","#291343","#745487","#633174","#150a22"],
    field:     ["Recon","#b5da5e","#d0d8d6","#ecf4d8","#10140f","#222a21","#556049","#445632","#101710"],
    sunset: ["Sunset","#ff8b60","#ff65b4","#ffebdd","#1a0d1a","#361a32","#884561","#892449","#240d20"],
    frost: ["Frost","#bef5ff","#839dff","#f4feff","#091624","#132f44","#3a647c","#225370","#071323"],
    voltage: ["Voltage","#4cff95","#ffdd66","#deffe7","#07150f","#132d23","#286849","#12613b","#05150d"],
    sepia:     ["Sepia","#e1ca9e","#aba699","#f5ebd8","#14120f","#26231f","#655b4d","#59482e","#14120f"]
  };
  const cloth={
    crimson:['Crimson red','#c3112c','#ff9548',[1,.105,.032]],
    blue:['Electric blue','#114aff','#67dcff',[.04,.37,1]],
    pink:['Hot pink','#ed006d','#ff8be3',[1,.04,.46]],
    gradient:['Gradient','#0d50ff','#f11b41',[.044,.39,1]],
    granite:['Silver','#30394b','#f5fbff',[.6,.71,.91]],
    mint:['Mint','#028775','#54ffde',[.06,1,.66]],
    violet:['Violet','#5510d3','#cd88ff',[.54,.11,1]],
    gold:['Gold','#cf6418','#fff5a4',[1,.58,.055]],
    aurora:['Aurora','#00b698','#9e45ff',[.035,.89,.66]],
    lime:['Lime','#44a900','#d2ff61',[.45,1,.044]],
    copper:['Copper','#bd4013','#ffac5d',[1,.24,.046]],
    ivory:['Ivory','#987549','#fffbd5',[.95,.83,.65]]
  };
  // These are optional studio pairings. A saved look never contains a host name.
  const matches={
    crimson:["crimson"],
    blue:["blue"],
    pink:["gradient"],
    violet:["violet"],
    mint:["mint"],
    gold:["gold"],
    granite:["granite"],
    aurora:["aurora","pink"],
    ember:["crimson","violet"],
    orchid:["violet","gold"],
    pine:["mint","gold"],
    lime:["lime","violet"],
    copper:["copper","gold"],
    broadcast:["crimson","ivory"],
    crown:["gold","violet"],
    field:["lime","granite"],
    sunset:["copper","pink"],
    frost:["ivory","blue"],
    voltage:["mint","gold"],
    sepia:["ivory","granite"]
  };
  function match(id){
    const [left,right=left]=matches[theme(id)];
    return {left,right,split:left!==right};
  }
  const fields=['accent','edge','bright','surface','raised','line','selected','ink'];
  const own=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
  const theme=id=>own(palettes,id)?id:'crimson';
  const shade=id=>own(cloth,id)?id:'crimson';
  function pair(value){
    const left=shade(typeof value==='string'?value:value?.left);
    const right=own(cloth,value?.right)?value.right:left;
    return {left,right};
  }
  function ramp(k){
    const [_,a,b]=cloth[shade(k)];
    if(k==='gradient')return 'linear-gradient(107deg,#1165ff,#ac39ff 37%,#ff1798 64%,#db182a)';
    if(k==='aurora')return 'linear-gradient(107deg,#0ff8b7,#1779ff 53%,#bd6cff)';
    return 'linear-gradient(116deg,'+a+' 6%,'+b+' 41%,#fff 48%,'+b+' 53%,'+a+' 88%)';
  }
  function style(element,id){
    const key=theme(id),p=palettes[key];
    for(let i=0;i<fields.length;i++)element.style.setProperty('--rv-'+fields[i],p[i+1]);
    if(key==='crimson')delete element.dataset.rvUi;
    else element.dataset.rvUi=key;
  }
  let ribbon=pair(null),surface='crimson';
  function stage(m){
    const next=pair(m?.ribbon);
    if(next.left!==ribbon.left||next.right!==ribbon.right)ribbon=next;
    surface=theme(m?.panelTheme);
  }
  function lamp(side){return cloth[side==='R'||side==='right'?ribbon.right:ribbon.left][3]}
  root.RVColours=Object.freeze({palettes,cloth,theme,shade,pair,ramp,style,stage,lamp,match,
    ribbons:()=>ribbon,panels:()=>surface,paint:id=>palettes[theme(id)]});
})(globalThis);
