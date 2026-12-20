// Local-only frame export. Each take uses exactly the same camera, clock,
// meshes and Foley as playback. No DOM or microphone capture.
import {Muxer,ArrayBufferTarget} from '../vendor/mp4-muxer/index.mjs';
import {lookup} from './impact.js';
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
const delay=()=>new Promise(resolve=>setTimeout(resolve,0));
async function codec(){
  if(!window.VideoEncoder||!window.VideoFrame)throw Error('请在本机新版 Edge 或 Chrome 中打开');
  for(const [width,height,codec,bitrate] of [[1920,1080,'avc1.64002a',12500000],[1280,720,'avc1.420020',6500000]]){
    const cfg={width,height,codec,bitrate,framerate:60,latencyMode:'realtime',avc:{format:'avc'}};
    if((await VideoEncoder.isConfigSupported(cfg)).supported)return cfg;
  }
  throw Error('当前浏览器无法编码 H.264，请换用新版 Edge 或 Chrome');
}
function backdrop(ctx,w,h,dark){
  const bg=ctx.createRadialGradient(w*.48,h*.38,30,w*.5,h*.41,.59*w);
  for(const [offset,col] of dark?[[0,'#405f79'],[.41,'#243a50'],[.82,'#0e1b2b'],[1,'#081221']]:
    [[0,'#ffffff'],[.50,'#f1f6fc'],[1,'#dce6f3']])bg.addColorStop(offset,col);
  const lower=ctx.createLinearGradient(0,h*.56,0,h);
  lower.addColorStop(0,'#08142400');lower.addColorStop(1,'#050913f8');
  return ()=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    if(dark){ctx.fillStyle=lower;ctx.fillRect(0,0,w,h)}
  };
}
export async function makeMovie(engine,clip,map,bank,signal,progress){
  const cfg=await codec();
  const {width,height}=cfg,n=(map||clip.frames).length;
  const target=new ArrayBufferTarget();
  const mux=new Muxer({target,audio,video:{codec:'avc',width,height,frameRate:clip.fps},
    fastStart:'in-memory',firstTimestampBehavior:'offset'});
  const frameCanvas=document.createElement('canvas');
  frameCanvas.width=width;frameCanvas.height=height;
  const ctx=frameCanvas.getContext('2d',{alpha:false});
  const clear=backdrop(ctx,width,height,!!map);
  let failure,count=0;
  const encoder=new VideoEncoder({
    output:(chunk,meta)=>{try{mux.addVideoChunk(chunk,meta);count++}catch(e){failure=e}},
    error:e=>{failure=e}
  });
  try{
    encoder.configure(cfg);
    feed(mux,getAudio(bank,clip,!!map),n/clip.fps);
    engine.capture(width,height);
    const time=i=>Math.round(i*1e6/clip.fps);
    for(let i=0;i<n;i++){
      while(encoder.encodeQueueSize>5&&!failure&&!signal.aborted)await delay();
      signal.throwIfAborted();
      if(failure)throw failure;
      engine.pose(clip,lookup(map,i),map?i:null);engine.draw();
      clear();ctx.drawImage(engine.canvas,0,0,width,height);
      const v=new VideoFrame(frameCanvas,{timestamp:time(i),duration:time(i+1)-time(i)});
      try{encoder.encode(v,{keyFrame:i%60===0})}finally{v.close()}
      if(i%3===0){progress(i,n);await delay()}
    }
    await encoder.flush();
    signal.throwIfAborted();
    if(failure)throw failure;
    if(count!==n)throw Error('编码帧数不完整');
    mux.finalize();
    return new Blob([target.buffer],{type:'video/mp4'});
  }finally{
    if(encoder.state!=='closed')encoder.close();
    engine.capture(0,0);
  }
}
