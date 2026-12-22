// Studio sound effects. Mux the AAC frames for the audio element.
import {Muxer,ArrayBufferTarget} from '../vendor/mp4-muxer/index.mjs';
const audio={codec:'aac',sampleRate:48000,numberOfChannels:2};
const us=sample=>Math.round(sample*1e6/48000);
function blocks(text){
  const b=Uint8Array.from(atob(text),v=>v.charCodeAt(0)),frames=[];
  for(let i=0;i<b.length;){
    const n=((b[i+3]&3)<<11)+(b[i+4]<<3)+(b[i+5]>>5);
    if(n<8||i+n>b.length||b[i]!==255||(b[i+1]&0xf6)!==0xf0||
      (b[i+2]>>2&15)!==3||((b[i+2]&1)<<2|b[i+3]>>6)!==2)throw Error('音频数据不完整');
    frames.push(b.subarray(i+(b[i+1]&1?7:9),i+n));i+=n;
  }
  // FFmpeg's AAC-LC encoder emits a single leading 1024-sample priming frame.
  if(frames.length<2)throw Error('片段缺少音频');
  return frames.slice(1);
}
export function trackKey(clip,fx){
  return clip.recovery?clip.id:clip.id+(fx?'-fx':'');
}
function getAudio(bank,clip,fx){
  if(clip.recovery){
    const first=blocks(bank[clip.leadId]);
    return first.slice(0,Math.round(clip.joinFrame*48000/clip.fps/1024))
      .concat(blocks(bank[clip.recovery.id]));
  }
  return blocks(bank[trackKey(clip,fx)]);
}
function feed(mux,frames,seconds){
  const config={decoderConfig:{codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,
    description:new Uint8Array([0x11,0x90])}};
  const end=Math.round(seconds*48000);
  for(let i=0;i<frames.length&&i*1024<end;i++){
    const pts=us(i*1024);
    mux.addAudioChunkRaw(frames[i],'key',pts,us(Math.min(end,(i+1)*1024))-pts,i?undefined:config);
  }
}
export function audioSource(bank,clip,map){
  const target=new ArrayBufferTarget();
  const mux=new Muxer({target,audio,fastStart:'in-memory'});
  feed(mux,getAudio(bank,clip,!!map),(map||clip.frames).length/clip.fps);
  mux.finalize();
  return URL.createObjectURL(new Blob([target.buffer],{type:'audio/mp4'}));
}
