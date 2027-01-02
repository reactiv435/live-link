// WHO IS HOSTING: one saved face scan per person on a shared computer.
// Two files. mask-rest.json keeps its 3.1.2 shape: the newest scan, where an older LIVE Link looks for it. The older app
// writes that file whole and drops what it does not know, so the people live in a second file it never touches:
// mask-rest-people.json = faces {1,2,3}, each person's own scan, and shared = a scan nobody can say whose it was.
// `who` at the top says which person a version with people wrote it for. No `who`: an older LIVE Link made that scan.
((G,factory)=>{
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else G.RVHostScans=api;
})(typeof window==='undefined'?globalThis:window,()=>{
'use strict';
const who=n=>n===1||n===2||n===3;
const face=n=>!!n&&typeof n==='object'&&Array.isArray(n.lm)&&n.lm.length===1434;
const list=f=>!!f&&typeof f==='object'&&!!f.faces&&typeof f.faces==='object'&&!Array.isArray(f.faces);
// One face without what the file keeps for everybody.
function bare(n){const {nativeRest,faces,shared,who,...one}=n;return one;}
// The two files as one. The list of people counts, whatever happened to the scan at the top.
function join(top,book){
  if(!list(book))return top;
  return {...(face(top)?top:null),nativeRest:top?.nativeRest||book.nativeRest,faces:book.faces,shared:book.shared};
}
function split(file){
  const {faces,shared,...top}=file;
  return {top,book:{v:1,faces:faces||{},...(shared?{shared}:null),nativeRest:file.nativeRest}};
}
// The people in a file. `stamp` = when the file was written: a 3.1.2 scan carries no time of its own.
function people(file,stamp=0){
  const own={};let shared=null;
  if(list(file)){
    for(const n of [1,2,3])if(face(file.faces[n]))own[n]=file.faces[n];
    if(face(file.shared))shared=file.shared;
  }
  if(!face(file))return {own,shared};
  if('who' in file){
    if(!list(file)){const mine={...bare(file),at:file.at||stamp};if(who(file.who))own[file.who]=mine;else shared=mine;}
    return {own,shared};
  }
  // Made by an older LIVE Link. Was only one person ever here? Then it is probably theirs (`old`: nobody asked who it was).
  // With two, or beside scans that have a name, nobody can say whose face this is.
  const seen=new Set(Object.keys(file.nativeRest||{}).map(k=>Number(k[0])).filter(who)),old={...bare(file),at:stamp,old:true};
  if(seen.size===1&&!Object.keys(own).length)own[[...seen][0]]=old;else shared=old;
  return {own,shared};
}
function save(prior,stamp,neutral,n,at){
  const p=people(prior,stamp),mine={...bare(neutral),at};
  if(!who(n))return Object.keys(p.own).length?{...mine,who:0,faces:p.own,shared:mine}:bare(neutral);
  p.own[n]=mine;
  return {...mine,who:n,faces:p.own,...(p.shared?{shared:p.shared}:null)};
}
function pick(file,n){
  const p=people(file);
  if(!who(n))return face(file)?bare(file):Object.values(p.own).sort((a,b)=>(b.at||0)-(a.at||0))[0]||p.shared||null;
  return p.own[n]||p.shared||null;
}
// When each scan was made. No pictures, no face data.
function stamps(file,stamp=0){
  const p=people(file,stamp),at=f=>Number.isFinite(f.at)&&f.at>0?f.at:stamp||1;
  return {own:Object.fromEntries(Object.entries(p.own).map(([n,f])=>[n,at(f)])),shared:p.shared?at(p.shared):0};
}
// The people whose scan an older LIVE Link made before it asked who is hosting.
const guessed=file=>Object.entries(people(file).own).filter(([,f])=>f.old===true).map(([n])=>Number(n));
return {people,save,pick,stamps,guessed,join,split,face,list};
});
