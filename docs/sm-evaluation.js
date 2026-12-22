// Teaching example. Counts refer to matched trials, not the replay archive.
const trials=[100,20,10];
const total=values=>values.reduce((a,b)=>a+b,0);
export const checkpoints=[
 ['前期',[89,15,6]],['中期',[94,18,9]],['后期',[99,19,6]]
].map(([name,wins])=>{
 const rates=wins.map((v,i)=>v/trials[i]);
 return {name,wins,rates,scores:[total(wins)/total(trials),total(rates)/rates.length,rates[2]]};
});

export function choose(minRate){
 const eligible=checkpoints.filter(c=>c.scores[2]*100>=minRate);
 const needed=Math.ceil(trials[2]*minRate/100);
 if(!eligible.length)return '至少成功 '+needed+' 次。三份权重都未达标，需要补训或重新评估。';
 const best=eligible.sort((a,b)=>b.scores[0]-a.scores[0])[0];
 return '至少成功 '+needed+' 次。'+eligible.length+' 份达标，按总成功率选'+best.name+'权重（'+(100*best.scores[0]).toFixed(1)+'%）。';
}

export function mountComparison(host){
 const methods=['按试次','各动作等权','只看起身'];
 host.innerHTML=`<div class="eval-switch" role="group" aria-label="成功率统计方式">
 ${methods.map(m=>'<button type="button">'+m+'</button>').join('')}</div>
 <div class="eval-chart" aria-live="polite"></div>
 <table class="eval-data"><caption>教学算例 · 成功次数 / 试验次数</caption>
 <thead><tr><th scope="col">权重</th>${['行走','转向','起身'].map(t=>'<th scope="col">'+t+'</th>').join('')}</tr></thead>
 <tbody>${checkpoints.map(c=>'<tr><th scope="row">'+c.name+'</th>'+c.wins.map((n,j)=>'<td>'+n+' / '+trials[j]+'</td>').join('')+'</tr>').join('')}</tbody></table>`;
 const buttons=host.querySelectorAll('button');
 function show(k){
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(k===j)));
  const scores=checkpoints.map(c=>c.scores[k]);
  const best=checkpoints[scores.indexOf(Math.max(...scores))];
  const [a,b,c]=best.wins;
  const note=[
   '（'+a+' + '+b+' + '+c+'）÷ 130。行走占了 100 次，足以盖过起身少成功的 3 次。',
   '（'+a+'% + '+b*5+'% + '+c*10+'%）÷ 3。每类动作各占三分之一，起身退步的影响更明显。',
   c+' 次成功，1 次失败。样本只有 10 次，单次结果就能改变 10 个百分点。'
  ][k];
  host.querySelector('.eval-chart').innerHTML=checkpoints.map((m,i)=>
   '<div class="eval-row'+(m===best?' is-best':'')+'"><span>'+m.name+'</span><i><b style="width:'+scores[i]*100+'%"></b></i><strong>'+(scores[i]*100).toFixed(1)+'%</strong></div>'
  ).join('')+'<p><b>'+best.name+'领先</b>　'+note+'</p>';
 }
 buttons.forEach((b,j)=>b.onclick=()=>show(j));
 show(0);
}

// Read only the selected local file. Never render a user-provided string as HTML.
export function summarizeLog(text){
 // status.json is pretty-printed; history.jsonl has one complete record per line.
 const data=text.trim(),split=data.indexOf('\n');
 let first,last;
 if(split===-1)first=last=JSON.parse(data);
 else{
  try{first=JSON.parse(data.slice(0,split))}
  catch{first=last=JSON.parse(data)}
  if(!last)last=JSON.parse(data.slice(data.lastIndexOf('\n')+1));
 }
 const valid=v=>Number.isSafeInteger(v)&&v>=0;
 const keys=['step','updates','samples_this_run'];
 if(![first,last].every(row=>row&&keys.every(k=>valid(row[k]))))throw Error('schema');
 const [steps,updates,count]=keys.map(k=>last[k]-first[k]);
 if(Math.min(steps,updates,count)<0)throw Error('order');
 const msg=['当前步数 '+last.step+'，累计更新 '+last.updates+' 次，本次运行已采集 '+last.samples_this_run+' 条。'];
 if(first!==last){
  msg.push('首尾两次记录之间走了 '+steps+' 步，新增 '+count+' 条样本，更新 '+updates+' 次。');
  if(steps&&count%steps===0)msg.push('每步采集 '+count/steps+' 条。');
  if(!updates&&count)msg.push('期间只有采样，检查预热和训练触发条件。');
 }else msg.push('这里只有一次记录。比较更新速度需要同一次训练的多条记录。');
 const clips=Object.values(last.per_clip||{});
 if(clips.length&&clips.every(valid))msg.push('末次记录列出的 '+clips.length+' 段动作中，'+clips.filter(v=>v===0).length+' 段采样为零。');
 return msg.join('');
}

export function mountLog(box){
 const input=box.querySelector('input'),result=box.querySelector('output');
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  if(file.size>20*1024*1024){result.textContent='文件超过 20 MB，请改用本次训练的 status.json。';return}
  try{
   const summary=summarizeLog(await file.text());
   if(input.files[0]===file)result.textContent=summary;
  }catch{
   if(input.files[0]===file)result.textContent='无法读取首尾记录。请选同一次运行的完整日志，确认包含 step、updates 和 samples_this_run。';
  }
 };
}
