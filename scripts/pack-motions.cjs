// Import the animator's solved clips and Foley. No training logs or CAD sources.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {gzipSync,gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const source=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'../../B93-motion-studio/data'));
const root=path.resolve(__dirname,'../docs'),folder=path.join(root,'motions');
const read=name=>fs.readFileSync(path.join(source,name));
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,12);
const check=process.argv.includes('--check');
function save(name,b){
  const file=path.join(folder,name);
  if(check){
    const current=typeof b==='string'?Buffer.from(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')):fs.readFileSync(file);
    assert(current.equals(Buffer.from(b)),name+' needs a rebuild');
  }
  else fs.writeFileSync(file,b);
}
function pack(name,data){
  const b=gzipSync(JSON.stringify(data),{level:9});
  save('data/'+name+'.bin',b);
  return hash(b);
}
// The studio and simulation use the same FK, with different joint limits
// and pelvis geometry. pack-rises.py checks FK and computes the site hulls.
const modelHash=readFile=>['xuandun_b93.urdf',...Array.from({length:7},(_,i)=>'preview-'+i+'.bin')]
  .map(name=>hash(name.endsWith('.urdf')?readFile(name).toString().replace(/\r\n/g,'\n'):readFile(name))).join('');
const models={studio:modelHash(read),site:modelHash(name=>fs.readFileSync(path.join(root,'model',name)))};
const {clips,joints,base}=JSON.parse(gunzipSync(read('scene.gz')));
// The get-ups come from a separate 50 Hz source. A normal studio rebuild
// should keep the most recent import even when the reference data is absent.
const riseIds=clips.filter(c=>c.group==='rise').map(c=>c.id);
const imported=process.argv.includes('--rise-stdin')?JSON.parse(fs.readFileSync(0,'utf8')):
  riseIds.reduce((all,id)=>{
    const file=path.join(folder,'data',id+'.bin');
    assert(fs.existsSync(file),'Run pack-rises.py to import the 50 Hz get-ups');
    const part=JSON.parse(gunzipSync(fs.readFileSync(file)));
    all.clips.push(...part.clips);
    Object.assign(all.sfx,part.sfx);
    return all;
  },{clips:[],sfx:{}});
let {hulls}=imported;
if(!hulls){
  const index=JSON.parse(gunzipSync(fs.readFileSync(path.join(folder,'data/index.bin'))));
  assert.deepEqual(index.models,models,'Model changed. Run pack-rises.py first');
  hulls=index.hulls;
}
assert.equal(hulls.length,joints.length+1);
const rises=new Map(imported.clips.filter(c=>c.group==='rise'&&c.sourceSha256).map(c=>[c.id,c]));
assert.deepEqual([...rises.keys()].sort(),riseIds.slice().sort());
for(const id of riseIds)assert(imported.sfx[id],id+' audio missing');
// Each imported action is independent of the 60 Hz choreography source.
// Rebuilding the studio clips or the rises must never drop the approved set.
const groups={D:'dance',L:'locomotion',T:'traffic',G:'reception',P:'coordination',W:'work'};
const ids=Object.entries({D:6,L:12,T:8,G:5,P:5,W:4}).flatMap(([g,n])=>
  Array.from({length:n},(_,i)=>g+String(i+1).padStart(2,'0')));
const reviewed=process.argv.includes('--approved-stdin')?JSON.parse(fs.readFileSync(0,'utf8')):
  ids.reduce((all,id)=>{
    const file=path.join(folder,'data',id+'.bin');
    assert(fs.existsSync(file),'Run pack-approved.py to import the approved B93-02 library');
    const next=JSON.parse(gunzipSync(fs.readFileSync(file)));
    all.clips.push(...next.clips);
    all.sfx[id]=next.sfx[id];
    return all;
  },{clips:[],sfx:{}});
assert.deepEqual(reviewed.clips.map(c=>c.id),ids,'Incomplete approved set');
if(reviewed.joints){
  assert.deepEqual(reviewed.joints,joints);
  assert.deepEqual(reviewed.base,base);
}
for(const c of reviewed.clips){
  assert(c.batch==='B93-02' && groups[c.id[0]]===c.group && c.fps===50);
  assert(/^[a-f0-9]{64}$/.test(c.sourceSha256) && reviewed.sfx[c.id]);
  assert(c.frames.length===c.look.length && c.frames.every(row=>row.length===37&&row.every(Number.isFinite)));
}
const catalog=[],files={},meta=[],packets=new Map();
for(const original of [...clips,...reviewed.clips]){
  const c=rises.get(original.id)??original;
  const {id,title,group,fps,period,glyph}=c,series=c.fx?'fight':group;
  assert(/^[a-z0-9-]+$/.test(id)||ids.includes(id));
  catalog.push({id,title,group,series});
  // A direct get-up link should not download the other five ground sequences.
  const packet=id;
  meta.push({id,fps,period,glyph,packet,seconds:c.fx?(c.fx.clock.length-1)/fps:period});
  if(!packets.has(packet))packets.set(packet,{clips:[],sfx:{}});
  const bundle=packets.get(packet);
  bundle.clips.push(c);
  for(const key of c.fx?[id,id+'-fx']:[id])bundle.sfx[key]=reviewed.sfx[key]??(rises.has(key)?imported.sfx[key]:read('sfx/'+key+'.aac').toString('base64'));
}
assert.equal(new Set(catalog.map(c=>c.id)).size,clips.length+ids.length);
if(!check)fs.mkdirSync(path.join(folder,'data'),{recursive:true});
for(const [key,data] of packets)files[key]=pack(key,data);
const revision=pack('index',{base,hulls,joints,meta,files,models});
save('catalog.js','// Generated by scripts/pack-motions.cjs\nexport const clips=[\n  '+catalog.map(c=>JSON.stringify(c)).join(',\n  ')+'\n];\nexport const revision='+JSON.stringify(revision)+';\n');
console.log(catalog.length,'clips,',packets.size,'on-demand packs, revision',revision);
