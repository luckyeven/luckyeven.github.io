// An experiment always starts with the same zero residual controller.
// The caller creates fresh MuJoCo state for every rollout, sharing only the engine.
import {templatePolicy} from './replay-engine.js?v=3';
import {trainSmall} from './replay-fit.js?v=3';
import {imagine} from './replay-imagine.js?v=3';

export function experiment(clip,joints,{method,limits},rollout){
 if(method!=='supervised'&&method!=='imagine')throw Error('请选择训练方法');
 const pd=templatePolicy(joints);
 const log=rollout(pd,0);
 const runs=[];
 function collect(policy,result,epochs,score){
  // Transitions are needed only for fitting the dynamics model inside this worker.
  const {frames,rmseDeg,rootRmseM,saturation}=result;
  if(![rmseDeg,rootRmseM,saturation,score].every(Number.isFinite))throw Error('仿真误差无效，请换一个动作重试。');
  runs.push({frames,rmseDeg,rootRmseM,saturation,policy,epochs,score});
 }
 let details;
 for(const epochs of [20,80]){
  let policy,score;
  if(method==='supervised'){
   const fit=trainSmall(clip,joints,{epochs});
   if(!runs.length)collect(pd,log,0,fit.rmseBefore);
   details={train:fit.trainCount,test:fit.testCount};
   policy=fit.policy;score=fit.rmseAfter;
  }else{
   const fit=imagine(clip,log,limits,epochs);
   if(!runs.length)collect(pd,log,0,fit.initial);
   details={oneStep:fit.oneStep};
   policy=fit.policy;score=fit.final;
  }
  collect(policy,rollout(policy,runs.length),epochs,score);
 }
 return {method,runs,details};
}
