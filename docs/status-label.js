// Source coverage and the editorial check are independent of reading progress.
import {reviewFor} from './evidence.js';
export function reviewStatus(id,scope){
 const record=reviewFor(id);
 if(scope==='abstract')return ['摘要导读','abstract',null];
 if(scope==='unavailable')return ['来源待核验','pending',null];
 if(record?.level==='checked')return ['原文已核验','checked',record];
 if(record?.level==='partial')return ['部分核验','partial',record];
 return ['待逐项核验','pending',null];
}
export function placeReview(id,scope){
 const [title,level,record]=reviewStatus(id,scope);
 const node=(tag,str)=>{const el=document.createElement(tag);if(str)el.textContent=str;return el};
 const fold=node('details'),summary=node('summary');
 fold.className='proof-source';fold.dataset.level=level;
 summary.append(node('b',title),node('span',record?.label||'查看资料说明'));
 fold.append(summary);
 if(record){
   for(const source of record.sources){
     const row=node('p'),a=node('a',source.title+' ↗');
     a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';
     row.append(a,document.createTextNode(source.note));fold.append(row);
   }
   if(level==='partial')fold.append(node('small','本次核对仅覆盖以上内容。其余译文与教学算例仍需分别复核。'));
 }else fold.append(node('p',level==='abstract'?'本篇依据摘要整理，实验细节请查原文。':'这篇中文笔记还没有逐项对照记录。引用数字前请从「来源」核对原始图表、工况和版本。'));
 const src=document.getElementById('sources');
 if(src){const a=node('a','查看本篇来源 ↓');a.href='#sources';fold.append(a)}
 document.querySelector('.reading-hero').append(fold);
}
