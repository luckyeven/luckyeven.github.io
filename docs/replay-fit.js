// A local supervised learning exercise. There is no reward or world-model
// training here. Physics-level error is measured separately by runPolicy.
import {templatePolicy} from './replay-engine.js?v=1';

const D=31,rad=Math.PI/180,period=.020;
export function trainSmall(clip,joints,options={}){
  const epochs=options.epochs??20;
  if(epochs!==20&&epochs!==80)throw Error('请选择 20 或 80 轮');
  const {frames,fps}=clip;
  if(!Array.isArray(frames)||frames.length<20||frames.length>10000||!(fps>=1&&fps<=240)||
    frames.some(f=>f.length!==37||!f.every(Number.isFinite))||joints.length!==D)
    throw Error('训练需要完整的 B93 动作帧');
  const n=frames.length,split=Math.floor(.8*n),lookahead=period*fps;
  const train=[],test=[];
  let seed=93;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return 3*rad*(2*seed/4294967296-1);
  }
  // Do not let a velocity stencil or a future target cross the train/test split.
  // x1 = ref_q(t) - disturbed_q(t), x2 = central difference of reference.
  // A target angle minus ref_q(t) is a residual, in radians.
  function samples(start,end,rows){
    for(let i=start+1;i+Math.ceil(lookahead)<end;i++){
      const future=i+lookahead,lo=Math.floor(future),hi=Math.ceil(future),u=future-lo;
      const x=new Float64Array(2*D),y=new Float64Array(D);
      for(let j=0;j<D;j++){
        x[j]=-noise();
        x[j+D]=.5*fps*rad*(frames[i+1][j]-frames[i-1][j]);
        const next=(1-u)*frames[lo][j]+u*frames[hi][j];
        y[j]=rad*(next-frames[i][j])+.1*x[j];
      }
      rows.push({x,y});
    }
  }
  samples(0,split,train);
  samples(split,n,test);
  if(!train.length||!test.length)throw Error('此片段太短，无法划分训练与测试样本');

  // Standardize only with the training prefix. No hidden offset at rest.
  const std=Array.from({length:2*D},(_,k)=>
    Math.max(k<D ? .001 : .01,Math.sqrt(train.reduce((s,r)=>s+r.x[k]**2,0)/train.length)));
  for(const rows of [train,test])for(const {x} of rows)for(let j=0;j<x.length;j++)
    x[j]=Math.max(-100,Math.min(100,x[j]/std[j]));

  // Two learned coefficients per joint. Block-diagonal structure does not
  // prevent exporting the result as an ordinary dense [31,62] linear layer.
  const w=new Float64Array(2*D),g=new Float64Array(2*D);
  function rmseDeg(){
    let sum=0;
    for(const {x,y} of test)for(let j=0;j<D;j++)
      sum+=(w[j]*x[j]+w[j+D]*x[j+D]-y[j])**2;
    return Math.sqrt(sum/(test.length*D))/rad;
  }
  const rmseBefore=rmseDeg();
  for(let e=0;e<epochs;e++){
    g.fill(0);
    for(const {x,y} of train)for(let j=0;j<D;j++){
      const a=x[j],b=x[j+D],delta=w[j]*a+w[j+D]*b-y[j];
      g[j]+=delta*a;
      g[j+D]+=delta*b;
    }
    for(let j=0;j<w.length;j++)w[j]-=.08*g[j]/train.length;
  }
  const policy=templatePolicy(joints);
  Object.assign(policy,{
    name:'线性跟踪练习 · '+epochs+' 轮', observations:['q_error','ref_dq'],
    std, residual:true,
  });
  policy.layers[0].weight=Array.from({length:D},(_,j)=>
    Array.from(w,(v,k)=>k===j||k===j+D?v:0));
  return {policy,rmseBefore,rmseAfter:rmseDeg(),trainCount:train.length,testCount:test.length,epochs};
}
