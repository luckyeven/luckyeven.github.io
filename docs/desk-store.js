// Explicit allowlist. No log data, inputs, paths, graph snapshots or account data.
import {activity,activityKey,answersFor,quizKey,readKey,stages,lessons,stageQuestions} from './study-path.js?v=guide3';
export const notesKey='notes-margin-v1';
const format='humanoid-study/1',limit=4*1024*1024;
const lessonSet=new Set(lessons.map(l=>l.id)),stageSet=new Set(stages.map(s=>s.id));
const choices=new Map(stages.flatMap(stageQuestions).map(q=>[q.id,q.options.length]));
const fields={id:80,page:260,section:110,title:180,heading:180,quote:1800,body:2400};
const allowedPage=/^(?:derive\.html|read\.html\?(?:course|paper|repo)=[a-zA-Z0-9_.%~-]+)$/;
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function check(x){if(!x)throw Error('不是本站的有效学习备份，或包含超出范围的字段。')}
function cleanNote(n){
 check(object(n)&&Object.keys(fields).every(k=>typeof n[k]==='string'&&n[k].length<=fields[k]));
 check(/^[a-zA-Z0-9-]+$/.test(n.id)&&allowedPage.test(n.page)&&/^[\w.:-]+$/.test(n.section));
 check(['section','passage','formula'].includes(n.kind)&&Number.isSafeInteger(n.time)&&n.time>0&&n.time<8640000000000000);
 check(Number.isInteger(n.pos)&&n.pos>=0&&n.pos<100000);
 return {...Object.fromEntries(Object.keys(fields).map(k=>[k,n[k]])),kind:n.kind,pos:n.pos,time:n.time};
}
export function notes(storage){
 try{const raw=JSON.parse(storage.getItem(notesKey)||'[]');return raw.map(cleanNote)}catch{return []}
}
export function saveNotes(storage,list){
 const data=JSON.stringify(list.map(cleanNote));
 if(new TextEncoder().encode(data).length>limit-300000)throw Error('批注容量已满，请先备份再整理。');
 storage.setItem(notesKey,data);
}
function validRead([id,date]){
 return /^(course|paper|repo):[\w./-]{1,200}$/.test(id)&&typeof date==='string'&&date.length<=32&&Number.isFinite(Date.parse(date));
}
export function snapshot(storage){
 let read={};
 try{read=Object.fromEntries(Object.entries(JSON.parse(storage.getItem(readKey)||'{}')).filter(validRead))}catch{}
 const {marked,stageChecks}=activity(storage);
 return {format,read,lessons:[...marked],checks:stageChecks,quiz:answersFor(storage),notes:notes(storage)};
}
export function decode(raw){
 check(typeof raw==='string'&&new TextEncoder().encode(raw).length<=limit);
 const d=JSON.parse(raw);
 check(d?.format===format&&object(d.read)&&object(d.quiz)&&object(d.checks));
 check(Array.isArray(d.lessons)&&Array.isArray(d.notes));
 // Older backups can include completion of the retired case library.
 d.lessons=d.lessons.filter(id=>id!=='faults');
 check(d.lessons.every(id=>lessonSet.has(id)));
 check(Object.entries(d.read).every(validRead)&&Object.entries(d.checks).every(([k,v])=>stageSet.has(k)&&typeof v==='boolean'));
 check(Object.entries(d.quiz).every(([k,v])=>choices.has(k)&&Number.isInteger(v)&&v>=0&&v<choices.get(k)));
 const safe=d.notes.map(cleanNote);
 check(new Set(safe.map(n=>n.id)).size===safe.length);
 return {...d,notes:safe};
}
export function merge(storage,incoming){
 const old=snapshot(storage),d=decode(JSON.stringify(incoming));
 const updated=new Map(d.notes.map(n=>[n.id,n]));
 for(const n of old.notes)if((updated.get(n.id)?.time||0)<=n.time)updated.set(n.id,n);
 const checks=Object.fromEntries(stages.map(({id})=>[id,old.checks[id]||!!d.checks[id]]));
 const lessons=[...new Set([...old.lessons,...d.lessons])];
 const keys=[notesKey,activityKey,quizKey,readKey],prior=keys.map(k=>storage.getItem(k));
 try{
   saveNotes(storage,[...updated.values()]);
   storage.setItem(activityKey,JSON.stringify({checks,lessons}));
   storage.setItem(quizKey,JSON.stringify({...d.quiz,...old.quiz}));
   storage.setItem(readKey,JSON.stringify({...d.read,...old.read}));
 }catch(err){
   keys.forEach((k,i)=>{if(prior[i]===null)storage.removeItem(k);else storage.setItem(k,prior[i])});
   throw err;
 }
}
