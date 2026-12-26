'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');

// Exact hashes of VTBoardLogic.SOUNDS. Never require script code from the
// VTuber tree in the trusted process, accept a path, or play arbitrary files.
const approved = Object.freeze({
  "applause": "tDzve4NCWE1hjH3UKTfiazVyjc1DCJ5mw88xvVRn1FU=",
  "cheer": "a2QOvY/VTneXr9NxcqGPSo3IVfhwt5aAitBWjdd/3MI=",
  "laugh": "C1LhvMfcf5ZGh4gub6b58DQtE2BaC7fymYb+4Jh11GI=",
  "ooh": "MqUY9TPSGIh3ucJs1YWdoSzswqjGMeqF0hwjFNu3TBk=",
  "gasp": "SQYxidnmhzT8IHaqMZcI+UMKvtOuZPSZbgKAYN1phJk=",
  "aww": "H+T+qB8ibkUHYxOiRE19as468jbUdF2sd7cUM8kOmew=",
  "boo": "1uJfwBJzDtLNCWv/twk1Tb6z6Blt8sJ3lMKEGBnRw7s=",
  "airhorn": "0cx+iu/4wFicWa2lvNoAV3wixym5aIIVtGUQprAQyDw=",
  "rimshot": "7lOhdfavOJ48qhjNUMEfrL+93j6kVrZV+qIm3w3sJto=",
  "scratch": "Po0p6b0QRM+Ll2BVJZWcX++I3pFyQ//nGVA9dqQIhkc=",
  "drumroll": "b1YIyf296r6Z6K6DsdK2Gyy70j1BPggVkxMixGAQRU8=",
  "ding": "DxMww+1xlnXQf/leKLuhmL2xoxsQtEmJVHxYEtWWrVw=",
  "buzzer": "HxgBvA2kDkSx6LzB+SR2//cAxO8AXAkpsNxBj0XkvvM=",
  "trombone": "yXANhQxP2KOm2Hibyeh2fS/sGrZAEekCuQF+syKU9UI=",
  "crickets": "QEfcJ4Vg3ZI9KuE8hj8EAZsQS6WOeMfiCDK6EIORzuY=",
  "kaching": "KtiApnEyWMrHLiZhLTqGpYXTit3Y7mZneBEhaqVviLk=",
  "whoosh": "sWnhY4YrzbKjXGr4rIbz7kIPZe0uzAIqagX/LJXiYWk=",
  "explosion": "XK7sXafkQtIBSg6d66y4kXgzE23u4csT5pQfq6s3EyA=",
  "fart1": "iPwKSXtbECK29oey786is6U9CVm4Le9kCTnmJFmCysM=",
  "fart2": "pxFGSY5Uj5TqULIZDt/s4OSdqFM6gAQ+/jLwrtae9sU=",
  "fart3": "+pSzOyWETD2kQZI4iufJDopcI/yrcgbd/Htx5xIDdEQ=",
  "scream": "2TcK2DMlo5ue3JV5LsoMbYVMam0RFMwDGcuuSOeQWK8=",
  "goat": "7xVdziM2zl1QlnaJLENblpoEMj9PKoCXsF1n5xYyYSA=",
  "slide": "24I6qABOATXcVfHnz+893VmDnpZFrsSCL2jkqF8pZsA=",
  "boing": "gREtH5to51tvRffVS6lKrZdETvnTNlPr+Zrjt8xnkCA=",
  "fall": "MefgapxXDjYCRZC5xelHDd3zOyq0ttoT91OxGCNb7+I=",
  "squeak": "+aWKkJfDy9lHh9j+wo5YpQ9ZO+jTS0rp37lldaN7aC4=",
  "impact": "me3bShDa6cvApeFwjDCJ4oQlUfWYQ414X4q9KY+QNtQ=",
  "revcym": "IKsnQZ7KsngF3dXrGqZ+CRHf5CkVGqluymQrWnu9Gl0=",
  "bassdrop": "J+IsMzdFhBHPSmKyGQemfdirLlIqG7wPSDSkQ0KAFBs=",
  "doorbell": "seTL5YbKVdJazx1n8oDgXJSsK+wYlIAUStLRY6AtiJE=",
  "island": "L1LRutAAEZDj7THTyN0zPX6LlubNRVa9qgaQZZtSySU=",
  "sunbeam": "kVlc2heG7eFB+4/y8xaKjQ6D6tCzsWuhS6ffJNDn1as=",
  "woodwave": "2Ca7/um+ApFIA2YKjAdNtyyhpWzMoYLE1QheogUiqRU=",
  "porchjam": "qwvqWccm30R4LTv/tXI9vA5PaNd6BrtbI263cmJOkfk=",
  "glimmer": "oVwJfaiiEXuWhs+oOZtPlKcRJmdOkNlV5q4hMxXX+UM=",
  "doubletap": "HYTXOHm5OCDtFTTNfBNaL41EHbcLmc5ekPXRpf69YaE=",
  "ponder": "tKqOq4GylHNfUeIoyqsKzsoxh1TfCQIkMY0Bix5w/K4=",
  "headnod": "J2ELaOpTpqebNpUj+kCo4owkGd2982DhAAGL2/JmAog=",
  "waitup": "1SS2jaZBGXIMut/+ilCl/A52BjYH/1dPiszFnYqfMlg=",
  "rewind": "cIQ6+KbqYKuhlD8gLdLFVJR3nbpQucbdyFpMH+QSCck=",
  "fives": "iIWQykFfXcJ689pHrBRdn+ZIRi8TB3rVfksv1+sjG58=",
  "beatcut": "UlzPr7rtXqsONgLuz/XVzAC4loe5o66KtjbTyK5QbAs=",
  "tapebrake": "VQt9N3Qgmz8GYDzIoL3gkLCEfpVG+Q9vW7z1bnZPJQk=",
  "bluehour": "Xwhp37S+KkbSkctZDTCqYKfvFBVqLqPGD9eZ6jvz+QY=",
  "jumpcut": "nUbg6KrtgpNHXfk4tgcNrI3ZqSsME25jJcbdoL0Zu2o=",
  "neonlift": "v47f0DY3DzaYZDj/8rqDx5RTj0B2nShRR9j9FxvG5NQ=",
  "drumbreak": "xEyXfsJ+KDAO0Gde9wvZZgcDdaf4tqWRHwTFcBM5aQA="
});
const controllerURL = pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href;
const validGain = gain=>Number.isFinite(gain) && gain>=0 && gain<=1;
const good = ()=>({ok:true});
const bad = (note='Sound unavailable. Reopen the private controls.')=>({ok:false,note});
async function clip(directory,id) {
  if (!directory || typeof id!=='string' || !Object.hasOwn(approved,id)) return null;
  const file = path.join(directory,'assets','sfx',id+'.mp3');
  if (path.relative(file,await fs.realpath(file))!=='' || !(await fs.lstat(file)).isFile()) return null;
  const handle=await fs.open(file,'r');
  try {
    const stat=await handle.stat();
    if (!stat.isFile() || stat.size<256 || stat.size>128*1024) return null;
    const bytes=Buffer.alloc(stat.size);
    const read=await handle.read(bytes,0,stat.size,0);
    if (read.bytesRead!==stat.size || createHash('sha256').update(bytes).digest('base64')!==approved[id]) return null;
    return bytes.buffer;
  } finally { await handle.close(); }
}

function createStageAudio({context,output,directory,MessageChannelMain}) {
  let active = null;
  function boardFor(event) {
    const board=context();
    if (!board?.owner || !board.session || !board.url || board.window?.isDestroyed()!==false) return null;
    const page=board.window.webContents, frame=event.senderFrame;
    if (!page || page.isDestroyed() || page!==event.sender || page.session!==board.session ||
        !frame || frame!==page.mainFrame || frame.url.split('#')[0]!==board.url ||
        page.getURL().split('#')[0]!==board.url) return null;
    return board;
  }
  function speaker() {
    const win=output();
    if (!win || win.isDestroyed()) return null;
    const page=win.webContents;
    if (!page || page.isDestroyed() || page.getURL().split('#')[0]!==controllerURL ||
        page.mainFrame.url.split('#')[0]!==controllerURL) return null;
    return page;
  }
  function end(state,notify=true,note='Sound stopped.') {
    if (!state || state!==active) return;
    active=null;
    clearTimeout(state.timer);
    state.ack?.(bad(note));
    if (state.port) {
      try {state.port.postMessage({op:'stop'});} catch {}
      try {state.port.close();} catch {}
    }
    if (state.started && notify) {
      try {
        const b=boardFor(state.event);
        if (b?.owner===state.owner && b.window===state.window) state.event.sender.send('private-stage-ended',state.id);
      } catch {}
    }
  }
  function reset(window) {
    if (active && (!window || window===active.window)) end(active,false);
  }
  function selected(state) {
    if (state!==active) return false;
    try {
      const b=boardFor(state.event);
      return b?.owner===state.owner && b.window===state.window && speaker()===state.output;
    } catch {return false;}
  }
  async function request(event,op,id,gain) {
    let state;
    try {
      const board=boardFor(event);
      if (!board) return bad();
      if (active && (active.window!==board.window || active.owner!==board.owner)) reset();
      if (op==='stop') {end(active);return good();}
      if (!validGain(gain)) return bad('Choose a volume from 0 to 100%.');
      if (op==='level') {
        if (active) {
          active.gain=gain;
          active.port?.postMessage({op:'level',gain});
        }
        return good();
      }
      if (op!=='play' || typeof id!=='string' || !Object.hasOwn(approved,id)) return bad('Choose a sound pad.');
      const page=speaker();
      if (!page || !board.window.isVisible() || board.window.isMinimized() || !board.window.isFocused()) return bad('Open the controls and press the pad again.');
      end(active);
      state=active={id,gain,owner:board.owner,window:board.window,event,output:page};
      const buffer=await clip(directory,id);
      if (!buffer || !selected(state)) {end(state);return bad('Sound file unavailable.');}
      const {port1,port2} = new MessageChannelMain();
      state.port=port1;
      const ready = new Promise(resolve=>{state.ack=resolve;});
      state.timer=setTimeout(()=>end(state,true,'Sound output timed out.'),4000);
      port1.on('close',()=>end(state));
      port1.on('message',ev=>{
        if (!selected(state)) return end(state,false);
        if (ev.data==='started' && !state.started) {
          state.started=true;
          clearTimeout(state.timer);
          state.timer=setTimeout(()=>end(state),7500);
          state.ack(good());
          state.ack=null;
        } else if (ev.data==='ended' || ev.data==='error') {
          end(state,true,'The sound could not start. Check your audio output.');
        }
      });
      port1.start();
      page.postMessage('private-stage-output',{id,buffer,gain:state.gain},[port2]);
      return await ready;
    } catch {end(state);return bad();}
  }
  return {request,reset};
}

module.exports = {createStageAudio,clip,approved};
