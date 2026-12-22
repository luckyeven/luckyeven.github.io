// Offline signal-to-pose integration with the same jsdom setup as site-dom.cjs.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const {window:w}=new JSDOM('',{url:'https://example.invalid/read.html',pretendToBeVisual:true});
w.HTMLCanvasElement.prototype.getContext=()=>null;
w.IntersectionObserver=class{
  constructor(fn){this.call=fn;}
  observe(){queueMicrotask(()=>this.call([{isIntersecting:true}]));}
};
Object.assign(globalThis,{
  window:w,document:w.document,DOMParser:w.DOMParser,Option:w.Option,
  IntersectionObserver:w.IntersectionObserver,ResizeObserver:class{observe(){}},
  requestAnimationFrame:w.requestAnimationFrame.bind(w),cancelAnimationFrame:w.cancelAnimationFrame.bind(w)
});
function mount(create){
  const root=document.createElement('section');
  document.body.append(root);create(root);
  const link=root.querySelector('.b93-open');
  return {
    set(label,value){
      const x=root.querySelector('input[aria-label="'+label+'"]');
      x.value=value;x.dispatchEvent(new w.Event('input',{bubbles:true}));
    },
    click(label){[...root.querySelectorAll('button')].find(b=>b.textContent===label).click();},
    async frame(){
      // The observer resolves the cached URDF before posting the first draw.
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      link.dispatchEvent(new w.Event('focus'));
      const row=new URLSearchParams(link.hash.slice(1)).get('frame').split(',').map(Number);
      assert.equal(row.length,37);assert.ok(row.every(Number.isFinite));
      return row;
    }
  };
}
async function main(){
  const [imu,response,ankle,{lessonModel}]=await Promise.all([
    import('../docs/imu-labs.js'),import('../docs/response-labs.js'),
    import('../docs/ankle-labs.js'),import('../docs/b93-lesson.js')
  ]);
  const {joints}=await lessonModel(),rad=Math.PI/180;
  const axis=name=>joints.findIndex(j=>j.name===name);
  const left=axis('left_knee_pitch'),right=axis('right_knee_pitch');
  const roll=axis('left_ankle_roll'),pitch=axis('left_ankle_pitch');
  const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);
  const step=mount(response.stepLab);
  let row=await step.frame();
  near(row[left],.2+.1*(1-Math.exp(-1)));near(row[right],.3);
  step.set('游标时间',3);near((await step.frame())[left],.2);
  const bode=mount(response.bodeLab);
  row=await bode.frame();near(row[right],.4);near(row[left],.3+.1*Math.sin(27*rad)/Math.SQRT2);
  bode.set('波形游标',.75);bode.set('纯延迟',0);
  row=await bode.frame();near(row[right],.2);near(row[left],.25);
  const foot=mount(ankle.mechanismLab);
  row=await foot.frame();near(row[roll],joints[roll].upper);near(row[pitch],-20*rad);
  foot.set('横滚 r',5);near((await foot.frame())[roll],5*rad);
  foot.click('止挡切角');near((await foot.frame())[pitch],joints[pitch].upper);
  foot.click('电机越界');row=await foot.frame();near(row[pitch],0);near(row[roll],0);
  const body=mount(imu.attitudeLab);
  row=await body.frame();near(row[35],30*rad);
  body.click('切换 q / −q');assert.deepEqual(await body.frame(),row);
  body.click('偏航 90°');near((await body.frame())[36],Math.PI/2);
  const interp=mount(imu.interpLab);
  near(Math.abs((await interp.frame())[36]),Math.PI);
  interp.click('同姿态反号');near((await interp.frame())[36],40*rad);
  console.log('PASS · 实验机姿态、插值、双膝阶跃、扫频及并联踝对照');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w.close());
