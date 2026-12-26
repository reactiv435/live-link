import {Processor} from './processor.js';
import * as P from './parameters.js';

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
function prototypes(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==39*P.RECORD_OFFSET)throw Error('Voice model is incomplete.');
  const src=new DataView(buffer),records=[];
  for(let i=0;i<buffer.byteLength;i+=P.RECORD_OFFSET){
    const group=src.getUint8(i+5),viseme=src.getUint8(i+7);
    const mu=new Float32Array(buffer,i+P.RECORD_MU_OFFSET,P.RECORD_MU_LEN);
    const sigmaInvLower=new Float32Array(buffer,i+P.RECORD_SIGMAINVLOWER_OFFSET,P.RECORD_SIGMAINVLOWER_LEN);
    if(viseme>14||!mu.every(Number.isFinite)||!sigmaInvLower.every(Number.isFinite))throw Error('Voice model not recognized.');
    records.push({group,viseme,mu,sigmaInvLower});
  }
  return records;
}
// The processor runs on the local audio thread. Keep spectra and feature
// vectors on this side of the worklet port. Only a finite vocabulary of mouth
// shapes, two quantized amounts and a meter ever leave the audio thread.
class ShapeReader {
  constructor(rate,model,emit){
    if(!(rate>=16000&&rate<=192000))throw Error('Unsupported audio sample rate.');
    this.rate=rate;this.emit=emit;
    this.floor=-62;this.peak=-26;this.last=14;this.since=0;this.detected=14;
    this.confidence=0;this.min=-54;
    this.engine=new Processor({sampleRate:rate,processorOptions:{visemeEventsEnabled:true},parameterData:{vadMode:0,silMode:0}},{
      port:{postMessage:data=>this.onEvent(data)}
    });
    this.entries=prototypes(model);
    this.engine.classifier.import({reset:true,model:this.entries});
    this.squares=0;this.count=0;this.frames=0;
    this.vote=new Uint8Array(15);
  }
  onEvent(d){
    if(d.event==='ended'||d.event==='end'){this.last=14;this.detected=14;this.since=0;this.confidence=0;return;}
    if(d.event!=='viseme'||d.viseme==null)return;
    const id=d.viseme;
    this.since=this.last===id?Math.min(9,this.since+1):1;
    this.last=id;
    let best=Infinity,second=Infinity;
    for(let i=0;i<d.distances.length;i++){
      const s=d.distances[i];
      if(this.entries[i].viseme===id)best=Math.min(best,s);
      else second=Math.min(second,s);
    }
    const margin=clamp((second-best)/Math.max(.1,second)*3.5);
    // A label carried over from the prior syllable isn't a new shape.
    this.confidence=clamp(.21+.13*Math.min(4,this.since)+.38*margin-(best>second*1.17?.34:0));
    this.detected=id;
  }
  process(pcm){
    this.engine.process(pcm);
    for(let i=0;i<pcm.length;i++)this.squares+=pcm[i]*pcm[i];
    this.count+=pcm.length;
    if(this.count<this.rate*.016)return;
    const db=clamp(10*Math.log10(this.squares/this.count+1e-10),-96,0);
    this.squares=0;this.count=0;this.frames++;
    this.floor+=((db<this.floor?.16:.0025)*(db-this.floor));
    this.floor=clamp(this.floor,-77,-32);
    const gate=Math.max(this.min,this.floor+8);
    this.peak=Math.max(-42,db,this.peak-.032);
    const amount=clamp((db-gate)/Math.max(14,this.peak-gate));
    const voice=this.frames>2&&db>=gate&&this.detected<14&&this.confidence>.08;
    this.emit({shape:voice?this.detected:14,power:voice?Math.round(255*amount):0,
      weight:voice?Math.round(255*this.confidence):0,meter:Math.round(db)});
  }
}

export {ShapeReader};

