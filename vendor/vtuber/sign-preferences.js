'use strict';
// Only the authenticated control board supplies a choice. Scope is taken
// from the desktop process, never from a URL or a displayed host name.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const VS=require('./js/v9-sign.js');
const valid=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
function scopedSigns(home,legacy,current){
  let busy=false;
  const dir=id=>valid(id)&&id===current()?path.join(home,'signs-'+id):null;
  function folder(d){
    if(!d)return false;
    try{return fs.lstatSync(d).isDirectory()&&path.relative(d,fs.realpathSync.native(d))==='';}
    catch{return false;}
  }
  function local(d,name){
    if(!VS.isSignName(name)||!folder(d))return null;
    try{
      const f=path.join(d,name),st=fs.lstatSync(f);
      return st.isFile()&&st.size>0&&st.size<=VS.SIGN_MAX_BYTES?{f,size:st.size}:null;
    }catch{return null;}
  }
  const files=d=>folder(d)?fs.readdirSync(d).filter(name=>local(d,name)).slice(0,VS.SIGN_KEEP):[];
  function saved(d){
    const file=path.join(d,'.selected.json');
    if(!folder(d)||!fs.existsSync(file))return null;
    const st=fs.lstatSync(file);
    if(!st.isFile()||st.size>2048)throw Error('invalid sign preference');
    return VS.cleanSignSettings(JSON.parse(fs.readFileSync(file,'utf8')));
  }
  function persist(d,sign){
    const file=path.join(d,'.selected.json'),tmp=file+'.'+crypto.randomBytes(8).toString('hex');
    fs.writeFileSync(tmp,JSON.stringify(sign),{flag:'wx'});
    try{fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
  }
  function directory(req){
    const id=current(),d=dir(id);
    if(!d||fs.existsSync(d)&&!folder(d))return null;
    if((['DELETE','PUT'].includes(req.method)||/^\/api\/signs\/?(?:\?|$)/.test(req.url))&&req.headers['x-vtuber-profile']!==id)return null;
    // Static file delivery must not follow a symlink into another profile.
    if(['GET','HEAD'].includes(req.method)&&req.url.split('?')[0].length>11){
      let name;try{name=decodeURIComponent(req.url.split('?')[0].slice('/api/signs/'.length));}catch{return null;}
      if(!local(d,name))return null;
    }
    return d;
  }
  async function digest(file){
    const hash=crypto.createHash('sha256');
    for await(const chunk of fs.createReadStream(file))hash.update(chunk);
    return hash.digest('hex');
  }
  async function update(body){
    const id=body?.lookScope,d=dir(id);
    if(!d)return {error:'inactive'};
    if(body.op==='read'){
      const selected=saved(d);
      return {selected,missing:!!selected?.file&&!local(d,selected.file),legacy:files(legacy)};
    }
    if(!['adopt','save'].includes(body.op)||!body.sign||typeof body.sign.file!=='string'||
       (body.sign.file!==''&&!VS.isSignName(body.sign.file)))return {error:'choice'};
    if(busy)return {error:'busy'};
    busy=true;
    try{
      fs.mkdirSync(d,{recursive:true});if(!folder(d))return {error:'inactive'};
      const sign=VS.cleanSignSettings(body.sign),name=sign.file;
      if(body.op==='adopt'){
        const old=local(legacy,name),existing=local(d,name);
        if(!old||!files(legacy).includes(name))return {error:'missing'};
        if(existing){
          if(existing.size!==old.size||await digest(existing.f)!==await digest(old.f))return {error:'conflict'};
        }else{
          if(files(d).length>=VS.SIGN_KEEP)return {error:'full'};
          const disk=fs.statfsSync(d);
          if(disk.bavail*disk.bsize<old.size+128*1024*1024)return {error:'space'};
          // A fixed local file only. Never touch the legacy source or replace
          // a different file, even if a simultaneous save won the name.
          await fs.promises.copyFile(old.f,path.join(d,name),fs.constants.COPYFILE_EXCL);
        }
      }
      if(id!==current())return {error:'inactive'};
      if(name&&!local(d,name))return {error:'missing'};
      persist(d,sign);return {ok:true};
    }finally{busy=false;}
  }
  return {directory,update};
}
module.exports={scopedSigns};

