// node --test tests/sm-course.mjs
// For source checks, set B93_PROJECT_DIR to the published checkout of luckyeven/supermimic.
// Add B93_VERIFY_CPU=1 with requirements-play.txt installed to reproduce the measurements.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lessons as course,mountLesson,motionExample} from '../docs/sm-course.js';
import {samples, fps, fpsType, jointNames} from '../docs/sm-motion-data.js';
import {seriesNames} from '../docs/motions/series.js';
import {trainingCommand} from '../docs/sm-evaluation.js';
import {mountVisual} from '../docs/sm-visual.js';
import {study} from '../docs/sm-lab-data.js';
import {clips,release} from '../docs/motions/verified-index.js';
import {decodePlay} from '../docs/motions/policy-data.js';

import {route,groups,lessonAt} from '../docs/sm-route.js';
import {advantages,density,surrogate,feedback,networks,sizes} from '../docs/sm-experiments.js';
import {ampStep,ppoStep,wmStep,updateAt} from '../docs/sm-weight-labs.js';
import {ampPoint} from '../docs/sm-amp.js';
// Existing measurements reference immutable lesson IDs, not positions in the syllabus.
const lessons=Array.from({length:8},(_,i)=>course[lessonAt('#sm-'+(i+1))]);
const project=process.env.B93_PROJECT_DIR;
const git='https://github.com/luckyeven/supermimic';
const rev='23875f311aa9ce45a14c4616f986a43e614c99d6';
const html=course.map(l=>l.html).join('\n');
const links=[...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
const sourceLinks=links.filter(x=>x.startsWith(git+'/'));
const text=path=>readFileSync(new URL('../docs/'+path,import.meta.url),'utf8');
const examples=lesson=>[...lesson.html.matchAll(/<pre data-lang="([^"]+)"><code>([\s\S]*?)<\/code><\/pre>/g)]
 .map(([,language,code])=>({language,code:code.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')}));

test('twelve map lessons each have one answer and a worked explanation',()=>{
 assert.equal(course.length,12);
 assert.equal(new Set(course.map(l=>l.title)).size,12);
 assert.equal(new Set(route.map(r=>r.key)).size,12);
 assert.deepEqual(groups.flat(),route.map(r=>r.position));
 assert.deepEqual(course.map(l=>l.title),route.map(r=>r.title));
 for(const l of course){
  for(const k of ['title','summary','html','question','why'])assert.ok(l[k].trim());
  assert.equal(l.options.length,3);
  assert.equal(new Set(l.options).size,l.options.length);
  assert.ok(Number.isInteger(l.correct)&&l.options[l.correct]);
  assert.match(l.html,/^\s*<h3>/);
  const headings=[...l.html.matchAll(/<h3>([^<]+)<\/h3>/g)].map(m=>m[1]);
  assert.ok(headings.length>=5&&new Set(headings).size===headings.length,l.title);
  assert.equal(examples(l).length,l.html.match(/<pre\b/g).length,l.title);
  assert.equal((l.html.match(/data-sm-calc=/g)||[]).length,lessons.includes(l)?1:0,l.title);
  assert.match(l.html,/<details><summary>.+?<\/summary>/);
  assert.doesNotMatch(l.html,/<\/p>\s*<\/p>/);
  assert.doesNotMatch(l.html,/\$\{|undefined|NaN rad|<script/i);
 }
 assert.doesNotMatch(text('sm-course.js'),/data-sm-npz|toNpz|canExportReference|referenceArrays|\.download\b|createObjectURL|HybridRobotics|b93-mlp-v1|G1\b/);
});

test('course routes use the V5 folder, project code and two distinct playback modes',()=>{
 assert.ok(links.includes(git));
 for(const [kind,path] of [['tree','data/b93_all_v5/'],['blob','scripts/b93.sh'],['blob','scripts/b93_play_policy.py'],['blob','scripts/b93_play.py'],['blob','checkpoints/latest/config.json']]){
   assert.ok(links.includes([git,kind,rev,path].join('/')),path);
 }
 for(const link of sourceLinks)assert.ok(['blob','tree'].some(k=>link.startsWith([git,k,rev,''].join('/'))),link);
 for(const link of links.filter(x=>!x.startsWith('https://'))){
  if(link.startsWith('#')){assert.ok(lessonAt(link)>=0,link);continue}
  assert.ok(existsSync(new URL('../docs/'+link.split(/[?#]/)[0],import.meta.url)),link);
  assert.doesNotMatch(link,/\.(csv|npz|mp4|pt)(?:[?#]|$)/);
 }
 assert.ok(links.includes('replay.html?clip=L01&mode=lab'));
 assert.ok(lessons[0].html.includes('href="replay.html?clip=L01"'));
 assert.ok(lessons[7].html.includes('href="replay.html?clip=L01"'));
 assert.match(lessons[7].html,/latest\.pt/);
 assert.match(lessons[7].html,/fingerprint/);
});

test('the picker uses real frames including the L01 teaching sample and the selected joint in Python',()=>{
 assert.deepEqual(Object.keys(samples).sort(),clips.map(c=>c.id).sort());
 assert.deepEqual(jointNames, release.joints);
 assert.equal(fps,release.fps);
 for(const clip of clips){
  const {id,count,series}=clip;
  assert.ok(seriesNames[series]);
  assert.match(fpsType[id],/^int(32|64)$/);
  const indices=[0,Math.floor((count-1)/2),count-1];
  if(id==='L01'){
   indices.splice(1,0,95);
   assert.equal(samples[id][1].joint_pos[3],.6518116);
   assert.ok(motionExample().includes('i = 95'));
  }
  assert.deepEqual(samples[id].map(x=>x.frame),indices);
  for(const row of samples[id]){
   for(const [key,size] of Object.entries({
    root_pos_w:3,root_quat_w:4,root_lin_vel_w:3,root_ang_vel_w:3,joint_pos:31,joint_vel:31
   })){
    assert.equal(row[key].length,size);
    assert.ok(row[key].every(Number.isFinite));
   }
   assert.ok(Math.abs(Math.hypot(...row.root_quat_w)-1)<1e-5);
   const joint=jointNames.at(-1);
   const code=motionExample({id,frame:row.frame,joint});
   assert.ok(code.includes('/'+id+'.npz"')&&code.includes('i = '+row.frame+'\n')&&code.includes('"'+joint+'"'));
  }
 }
 assert.ok(lessons[0].html.includes(motionExample()));
 assert.ok(links.includes('examples/retarget_teaching.py')&&links.includes('examples/gmr_to_motion.py'));
});

test('web lessons use the measured L01 knee trajectory and one playback label',async()=>{
 const web=[lessons[0],lessons[7]].map(l=>l.html).join('\n');
 assert.doesNotMatch(web,/Windows|482,?900|复算作者|复算公开|与公开权重完全相同/);
 const prose=web.replace(/<pre[\s\S]*?<\/pre>|<[^>]+>/g,'');
 assert.doesNotMatch(prose,/实验机|作者|d7666ed|4[89]2,?900/);
 assert.ok(prose.includes('教学机器人'));
 assert.ok(prose.includes('策略回放'));
 assert.ok(!prose.includes(release.checkpoint));
 const walk=clips.find(c=>c.id==='L01');
 const packed=readFileSync(new URL('../docs/motions/'+release.step+'/L01.bin',import.meta.url));
 const {frames}=await decodePlay(walk,packed);
 assert.equal(study.knee.length,frames.length);
 frames.forEach((row,i)=>assert.equal(study.knee[i][1],Math.round(row[3]*Math.PI/180*1e6),'frame '+i));
 assert.ok(lessons[0].html.includes(frames[95][3].toFixed(2)+'°'));
 assert.ok(lessons[7].html.includes(walk.jointRMSE.toFixed(2)+'°'));
 assert.ok(lessons[7].html.includes((walk.rootRMSE*100).toFixed(2)+' cm'));
});

test('the course score grid opens on L01, including when no clip triggers a warning',t=>{
 const grid={children:[],append(el){this.children.push(el)}},link={},caption={};
 const select={options:[],add(el){this.options.push(el)}};
 const host={querySelector:q=>({'.score-grid':grid,select,a:link,p:caption})[q]};
 const names=['document','Option'];
 t.after(()=>names.forEach(k=>delete globalThis[k]));
 globalThis.document={createElement:()=>({classList:{toggle(){}}})};
 globalThis.Option=class {constructor(title,id){this.value=id}};
 mountVisual({lastElementChild:host},7);
 assert.equal(grid.children.length,clips.length);
 assert.match(host.innerHTML,/策略回放/);
 assert.ok(!host.innerHTML.includes(release.step+' 步'));
 assert.ok(host.innerHTML.includes(clips.filter(c=>c.stop!=null).length+' 段触发预警'));
 assert.equal(link.href,'replay.html?clip=L01');
 for(const [i,c] of clips.entries()){
  grid.children[i].onclick();
  assert.equal(link.href,'replay.html?clip='+c.id);
  if(c.id==='F07'){
   assert.equal(c.stop,212);
   assert.ok(caption.textContent.includes(c.reason));
   assert.doesNotMatch(caption.textContent,/未转满一周超限/);
  }
  assert.equal(select.options[select.selectedIndex].value,c.id);
  assert.ok(caption.textContent.includes(c.jointRMSE.toFixed(2)+'°'));
  assert.ok(caption.textContent.includes((c.rootRMSE*100).toFixed(2)+' cm'));
 }
});

test('training walkthrough includes the smoke test, state fields and separate run pointers',()=>{
 const commands=examples(lessons[6]).filter(e=>e.language.includes('Bash')).map(e=>e.code);
 assert.ok(commands.includes('bash scripts/b93.sh resume --iterations 32 --envs 256'));
 for(const key of ['B93-current.txt','B93-checkpoint.txt','status.json','samples_this_run','weight_max_delta','wm_frames','policy_starts','STOP']){
  assert.ok(commands.some(c=>c.includes(key)),key);
 }
 assert.match(lessons[6].html,/256 × 32 = 8192/);
 assert.doesNotMatch(lessons[6].html,/type="file"|data-run-check|history\.jsonl/);
 if(process.platform==='linux'){
  for(const cmd of commands)execFileSync('bash',['-n'],{input:cmd+'\n'});
 }
});

test('actor, critic, dynamics and time windows match the B93 interfaces',()=>{
 const state=1+3+3+3+31+31,actor=state+31,goal=10*(31+31+3+6),ctx=1+3+31;
 for(const s of [goal+' → 512 → 256 → 128 → 32',(32+actor)+' → 512 → 256 → 128 → 31',(state+goal+ctx)+' → 256 → 128 → 1'])assert.ok(lessons[3].html.includes(s),s);
 assert.ok(lessons[4].html.includes((state+31+ctx)+' → 512 → 512 → 256 → 37'));
 assert.match(lessons[4].html,/7 次转移，覆盖 0\.14 秒/);
 assert.match(lessons[5].html,/16.*0\.32 秒/);
 for(const mode of ['resume','start'])assert.ok(lessons[6].html.includes('bash scripts/b93.sh '+mode+' --iterations 32 --envs 256'));
});

function slider(lesson,kind){
 const [tag]=lesson.html.match(/<input[^>]+>/g);
 assert.equal(lesson.html.match(/data-sm-calc="(\w+)"/)[1],kind);
 const input=Object.fromEntries([...tag.matchAll(/(\w+)="([^"]+)"/g)].map(m=>m.slice(1)));
 const output={};
 const box={dataset:{smCalc:kind},querySelector:s=>({input,output})[s]};
 mountLesson({querySelectorAll:s=>s==='[data-sm-calc]'?[box]:[]});
 assert.ok(output.textContent);
 return (v=input.value)=>{
  assert.ok(+input.min<=v&&v<=+input.max);
  input.value=String(v);
  input.oninput();
  assert.doesNotMatch(output.textContent,/NaN|Infinity|undefined/);
  return output.textContent;
 };
}

test('eight live experiments match the examples, clip limits and boundary cases',()=>{
 assert.equal((html.match(/data-sm-calc=/g)||[]).length,8);
 mountLesson({querySelectorAll:()=>[]});
 const clock=slider(lessons[0],'clock');
 assert.match(clock(),/8\.66 s.*1\.900 s.*0\.43696 rad/);
 assert.match(clock(60),/7\.22 s.*1\.583 s.*0\.52436 rad/);
 const [pd,reward,ppo,wm,bptt,budget,rmse]=['pd','reward','ppo','wm','bptt','samples','rmse'].map((kind,i)=>slider(lessons[i+1],kind));
 assert.match(pd(),/0\.64913 rad.*-41\.42 N·m/);
 assert.match(pd(0),/-300\.00 N·m.*限幅/);
 assert.match(pd(2),/300\.00 N·m.*限幅/);
 assert.match(reward(),/0\.9172/);
 assert.match(reward(0),/1\.0000/);
 assert.match(reward(.1),/0\.3679/);
 assert.match(ppo(),/2\.40.*-2\.80/);
 assert.match(ppo(.4),/0\.80.*-1\.60/);
 assert.match(wm(),/0\.07 rad.*0\.49/);
 assert.match(wm(1),/0\.01 rad.*0\.01/);
 assert.match(bptt(),/-0\.512000.*-0\.512000/);
 assert.match(bptt(1),/-0\.125000.*-0\.125000/);
 assert.match(budget(),/256 个环境.*8192 条转移.*0\.64 秒/);
 assert.match(budget(64),/2048 条转移/);
 assert.match(budget(2048),/65536 条转移/);
 assert.match(rmse(),/0\.06063 rad.*3\.47°/);
 assert.match(rmse(-.05644),/0\.06063 rad/);
});

test('B93 network animation includes the affine LayerNorm parameters only in the hidden layers',()=>{
 assert.deepEqual(networks.map(n=>sizes(n.widths).reduce((a,b)=>a+b,0)),[534176,239647,243201,477221]);
});

test('source excerpts match the labeled lines of the B93 checkout',{skip:!project},()=>{
 let n=0;
 for(const {language,code} of course.flatMap(examples)){
  const label=language.match(/^Python · (\w+\.py) L(\d+)–(\d+)$/);
  if(!label)continue;
  const [,file,first,last]=label;
  const dir=file.endsWith('_runner.py')?'runners':file.endsWith('_learner.py')?'learners':'';
  const lines=readFileSync(join(project,'src/supermimic',dir,file),'utf8').split(/\r?\n/).slice(first-1,+last);
  const indent=lines[0].match(/^ */)[0];
  assert.equal(lines.map(l=>l.slice(indent.length)).join('\n'),code,language);
  n++;
 }
 assert.equal(n,5);
});

test('bundled checkpoint digest matches the training profile',{skip:!project},()=>{
 const cfg=JSON.parse(readFileSync(join(project,'checkpoints/latest/config.json')));
 const bytes=readFileSync(join(project,'checkpoints/latest/latest.pt'));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),cfg.checkpoint_sha256);
});

test('pinned repository links, all 71 original motions and bundled training profile',{skip:!project},()=>{
 const read=path=>readFileSync(join(project,path));
 const hash=path=>createHash('sha256').update(read(path)).digest('hex');
 for(const link of sourceLinks){
  const rel=link.split('/'+rev+'/')[1].split('#')[0];
  assert.ok(existsSync(join(project,rel)),rel);
 }
 const cfg=JSON.parse(read('checkpoints/latest/config.json'));
 const data='data/b93_all_v5/';
 const m=JSON.parse(read(data+'manifest.json'));
 assert.equal(cfg.step,674200);
 assert.equal(cfg.step,release.step);
 assert.equal(cfg.checkpoint_sha256,release.checkpoint);
 assert.equal(hash("checkpoints/latest/latest.pt"),release.checkpoint);
 assert.equal(cfg.updates,360742);
 assert.equal(cfg.dt,1/50);
 assert.equal(cfg.source.control.version,'peak-bm10-z2-free-hip-match-v2');
 assert.equal(cfg.runner_cfg.wm.horizon,8);
 assert.equal(cfg.flips,true);
 assert.equal(cfg.runner_cfg.policy.horizon,32);
 assert.equal(cfg.runner_cfg.policy.batch_size,768);
 assert.equal(cfg.runner_cfg.wm.batch_size,1024);
 assert.equal(cfg.focus.actor_lr,5e-5);
 assert.match(lessons[5].html,/32 步，即 0\.64 秒/);
 assert.equal(m.fps,50);
 assert.equal(m.joint_names[3],'left_knee_pitch');
 assert.deepEqual(m.joint_names,cfg.joints);
 assert.equal(new Set(m.clips.map(c=>c.id)).size,71);
 assert.equal(new Set(m.clips.map(c=>c.group)).size,13);
 assert.equal(m.clips.reduce((n,c)=>n+c.frames,0),24700);
 for(const c of m.clips){
  assert.equal(hash(data+c.file),c.sha256,c.file);
  assert.equal(cfg.source.clips[c.id],c.sha256);
 }
});

// Contact-rich motions are sensitive to the numerical kernel. Use the
// reproducible Linux profile for both the threshold and the full table.
const playEnv={...process.env,PYTHONDONTWRITEBYTECODE:'1'};
if(process.platform==='linux')playEnv.MKL_CBWR='COMPATIBLE';
test('original CPU player reproduces the L01 lesson, spin drift and successful rise',{skip:!process.env.B93_VERIFY_CPU},()=>{
 assert.ok(project,'B93_PROJECT_DIR is required');
 const example=examples(lessons[0])[0].code;
 execFileSync(process.env.PYTHON||'python3',['-c',example+String.raw`
from pathlib import Path
from scripts.b93_play_policy import Simulator
assert len(q)==434 and j==3 and fps==50
assert np.isclose((q[96]-q[94])*fps/2,.43696314)
with np.load("data/b93_all_v5/L01.npz",allow_pickle=False) as m:
    v=m["joint_vel"][:,3]
    assert np.isclose(v[95],.43696314)
    assert np.isclose(q[95]+.02*(v[95]+(v[96]-v[95])*9/16),.659456)
sim=Simulator(Path("checkpoints/latest"))
for key in ("L01","show-spin","rise-front"):
    sim.reset(key)
    ref=sim.seq["ref"]
    if key=="L01":
        assert np.isclose(sim.action()[3],.503364,atol=1e-5)
    rows=[sim.d.qpos.copy()]
    for i in range(len(ref)-1):
        if i==95 and key=="L01":
            assert np.allclose([sim.d.qpos[10],sim.d.qvel[9],sim.prev[3],sim.action()[3]],[.712559,.269671,.835929,.826497],atol=1e-5)
        rows.append(sim.tick())
        if key=="L01" and i in (0,95):
            assert np.allclose([sim.d.qpos[10],sim.d.qvel[9]],
                [.487627,-.571768] if i==0 else [.716026,.141906],atol=1e-5)
    x=np.array(rows)
    err=x-ref
    dist=np.linalg.norm(err[:,:3],axis=1)
    tilt=abs(2*((x[:,4:6]**2).sum(axis=1)-(ref[:,4:6]**2).sum(axis=1)))
    bad=np.flatnonzero((abs(err[:,2])>.25)|(tilt>.8))
    assert len(bad)==0
    assert round(float(np.sqrt(np.mean(dist**2))*100),2)=={"L01":2.52,"show-spin":50.02,"rise-front":5.66}[key]
    if key=="L01":
        assert np.allclose(err[94:97,10],[.06444,.06075,.05644],atol=5e-6)
        assert round(float(np.rad2deg(np.sqrt(np.mean(err[:,7:]**2)))),2)==2.26
`],{cwd:project,env:playEnv,timeout:120000});
});

test('the lesson builds public CLI commands and compares local checkpoint directories without uploads',()=>{
 const content=lessons[6].html;
 const commands=examples(lessons[6]).map(x=>x.code);
 for(const platform of ['windows','linux']){
  for(const task of ['start','resume','status']){
   assert.ok(commands.includes(trainingCommand(platform, task)),platform+' '+task);
  }
 }
 assert.ok(commands.includes(trainingCommand('windows','play')));
 for(const {id} of clips){
  assert.equal(trainingCommand('windows','play',32,256,id),String.raw`.\B93-play.cmd checkpoints/latest --motion ${id} --loop`);
  const command=trainingCommand('linux','play',32,256,id);
  assert.ok(command.includes("s.reset('"+id+"')"));
  assert.equal(command.includes('TurnJudge(s)'),id==='F07');
 }
 assert.throws(()=>trainingCommand('linux','play',32,256,'unknown'));
 assert.match(trainingCommand('windows','resume',2000,256,'F04',true),/ -Flips$/);
 assert.match(trainingCommand('linux','resume',2000,256,'F04',true),/ --flips$/);
 assert.match(content,/第 212 帧（4\.24 s）.*3\.73°/);
 assert.doesNotMatch(content,/--four/);
 assert.equal(trainingCommand('windows','resume',2000,128),String.raw`.\B93.ps1 resume -Iterations 2000 -Envs 128`);
 assert.equal(trainingCommand('linux','start',20000,1096),'bash scripts/b93.sh start --iterations 20000 --envs 1096');
 assert.ok(content.includes('start --resume "logs/$name/latest.pt"'));
 assert.match(content,/B93-checkpoint\.txt/);
 assert.match(content,/B93-play\.cmd "\$folder" --motion F04 --loop/);
 assert.doesNotMatch(content+text('sm-evaluation.js'),/type=["']?file|FileReader|FormData|上传|data-upload|\.csv\b/);
 const [ps,sh]=commands.filter(x=>x.includes('from scripts.b93_play_policy'));
 assert.equal(ps.split('\n').slice(1,-1).join('\n'),sh.split('\n').slice(1,-1).join('\n'));
 assert.match(sh,/default_run\(\)/);
});

test('the copied review code reproduces every row with the bundled CPU policy',{skip:!process.env.B93_VERIFY_CPU},()=>{
 const python=examples(lessons[6]).find(x=>x.code.startsWith("@'")).code.split('\n').slice(1,-1).join('\n');
 const output=execFileSync(process.env.PYTHON||'python',['-B','-c',python.replace('default_run()]',"Path('checkpoints/latest')]")],{cwd:project,env:playEnv,timeout:120000,encoding:'utf8'});
 const tables=[...lessons[6].html.matchAll(/<table class="run-results"[^>]*>[\s\S]*?<\/table>/g)];
 assert.equal(tables.length,1);
 const [table]=tables;
 const rows=[...table[0].matchAll(/<tr><th scope="row">([\w-]+)<\/th><td>([\d.]+)<\/td><td>([\d.]+)<\/td><td>([\d.]+|—)<\/td><\/tr>/g)];
 assert.equal(rows.length,5);
 for(const [,key,cm,deg,first] of rows){
  assert.ok(output.split(/\r?\n/).includes([key,cm,deg,first==='—'?'-':first].join(' ')),key);
 }
});


test('reinforcement learning demos reproduce the examples and corner cases',()=>{
 const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
 const {a,d}=advantages(.9,.8);
 [0.38416,.228,.4].forEach((x,i)=>eq(a[i],x));
 eq(advantages(.9,0).a[1],d[1]);
 eq(advantages(.9,1).a[0],1.49-1);
 eq(density(.3,.2,.1),2.419707245);
 eq(density(.3,.3,.1)/density(.3,.2,.1),Math.exp(.5));
 for(const [r,x,y] of [[1.3,.48,-.52],[.7,.28,-.32],[1,.4,-.4]]){
  eq(surrogate(r,.4,.2),x);eq(surrogate(r,-.4,.2),y);
 }
 const sample=ampPoint(-.5,10);
 eq(sample.next,-.18);eq(sample.best,.5);eq(sample.style,.4375);eq(sample.total,.61875);
 eq(ampPoint(0,30).best,0);
 eq(feedback(.4).grad,-.512);eq(feedback(.4,true).grad,-.256);
 eq(feedback(.4,true).loss,feedback(.4).loss);
 for(const k of [.1,.4,.5,.8,1.2,1.5]){
  const h=.00001;
  eq((feedback(k+h).loss-feedback(k-h).loss)/(2*h),feedback(k).grad);
 }
});


test('weight experiments match hand calculations, zero gradients and changes of direction',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
 const check=(result,pairs)=>result.rows.forEach((r,i)=>{
  near(r.gradient,pairs[i][0]);near(r.after,pairs[i][1]);
  assert.ok(r.step>r.back&&r.step<result.text.length);
 });
 check(ppoStep(1),[[-4,.42],[-1.2,Math.log(.1)+.006],[-.2,1.22]]);
 check(ampStep(.8),[[-.9,.19],[.2,.03],[-.075,.7075],[-.75,.2075]]);
 check(wmStep(.01),[[.000021718146718146717,.3998000920465066]]);
 for(const r of [...ppoStep(.6).rows,...ampStep(.65).rows.slice(2),...wmStep(0).rows]){
  near(r.gradient,0);near(r.before,r.after);
 }
 assert.ok(ppoStep(.1).rows[0].after<.4);
 assert.ok(ampStep(.4).rows[3].after<.2);
 near(ampStep(.4).rows[0].after,.19);
 assert.ok(wmStep(-.01).rows[0].after>.4);
 for(let i=0;i<=23;i++){
  const {wm,actor,critic}=updateAt(i);
  assert.equal(wm+actor+critic,i);
  assert.equal(critic,Math.max(0,i-3));
  assert.equal(actor,Number(i>=3));
 }
 for(const [n,id] of [[6,'ppo'],[7,'amp'],[9,'wm'],[10,'cycle']]){
  assert.ok(course[n-1].html.includes('data-weight-lab="'+id+'"'));
 }
});
