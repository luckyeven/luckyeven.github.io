// One-step, read-only comparison. Only the returned 31 scalars and identity
// flags survive inference. All checkpoint handling uses the replay reader.
import {B93_PT_LIMIT,inspectLocalB93} from './b93-weights.js?v=674200';
import {compileB93} from './b93-policy.js?v=674200';
import {cycle} from './sm-cycle.js?v=674200';

export async function compareL01(file){
 if(file.size>B93_PT_LIMIT)throw Error('单个权重文件不能超过 48 MiB。');
 const {hash,weights,step,sourceMatch,exact}=await inspectLocalB93(await file.arrayBuffer());
 if(!sourceMatch)throw Error('权重的训练来源与玄盾配置不同。请在策略对比页核对训练目录中的 config.json。');
 const {v,frames,goal}=cycle.inputs;
 // compileB93 accesses t+1+5j. Restore those exact indices, including 46.
 const seq={};
 for(const [name,values] of Object.entries(goal)){
  const rows=[];
  frames.forEach((t,j)=>{rows[t]=values[j]});
  seq[name]=rows;
 }
 const out=compileB93(weights)(cycle.play.states[0],v,seq,0,new Float32Array(31));
 const maxDiff=Math.max(...out.map((value,i)=>Math.abs(value-cycle.play.action[i])));
 return {step,out,maxDiff,course:hash===cycle.sha256,recording:exact};
}
