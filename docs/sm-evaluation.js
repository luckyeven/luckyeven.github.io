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
