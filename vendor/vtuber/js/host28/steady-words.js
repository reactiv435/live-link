// STEADY WORDS (Dec 31). The desk, the old Show tab, the deck and the small cards repaint two to four times a second and mostly
// write the words that are already there. The browser takes the old text out and puts the same text back in, and on this page
// one such swap makes it work out the styles again, 30 ms or more on a busy PC. So on this page: the same words change nothing,
// and new words go into the text that is there. Everything else about textContent is the browser's own.
(function(root){
  'use strict';
  const KEEP=/^(style|script|textarea|title|option)$/;      // text the browser reads for more than showing it
  function install(win){
    const own=win&&win.Node&&win.Element&&Object.getOwnPropertyDescriptor(win.Node.prototype,'textContent');
    if(!own||!own.set||Object.getOwnPropertyDescriptor(win.Element.prototype,'textContent'))return false;
    Object.defineProperty(win.Element.prototype,'textContent',{configurable:true,enumerable:own.enumerable,get:own.get,set(value){
      const first=this.firstChild,words=value==null?'':String(value);
      if(!first){if(!words)return;}
      else if(words&&first.nodeType===3&&first===this.lastChild&&!KEEP.test(this.localName)){if(first.data!==words)first.data=words;return;}
      own.set.call(this,value);
    }});
    return true;
  }
  if(typeof module==='object'&&module.exports){module.exports={install};return;}
  install(root);
})(typeof window!=='undefined'?window:globalThis);
