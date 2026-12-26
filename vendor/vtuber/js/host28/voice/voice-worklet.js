import {ShapeReader} from './shape-reader.js';
class LocalMouth extends AudioWorkletProcessor{
  constructor(options){
    super();
    this.reader=new ShapeReader(sampleRate,options.processorOptions.model,packet=>this.port.postMessage(packet));
    this.port.onmessage=e=>{if(e.data==='stop')this.reader=null;};
  }
  process(inputs){
    const mono=inputs[0]?.[0];
    if(!this.reader)return false;
    if(mono?.length)this.reader.process(mono);
    return true;
  }
}
registerProcessor('rv-mouth-assist',LocalMouth);

