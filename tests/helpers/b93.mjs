// Dependency-free fixture for Node tests. Read the checked-in B93 file rather
// than duplicating its constants. Only the structure of this URDF is expected.
import {readFileSync} from 'node:fs';

const xml=readFileSync(new URL('../../docs/model/xuandun_b93.urdf',import.meta.url),'utf8');
const attr=(s,k)=>s.match(new RegExp('\\b'+k+'="([^"]+)"'))[1];
const vector=(s,k)=>attr(s,k).split(/\s+/).map(Number);
const tag=(s,k)=>s.match(new RegExp('<'+k+'\\s[^>]*>'))[0];
const placement=s=>({xyz:vector(tag(s,'origin'),'xyz'),rpy:vector(tag(s,'origin'),'rpy')});
const numeric=(s,keys)=>Object.fromEntries(keys.map(key=>[key,+attr(s,key)]));
const links=Array.from(xml.matchAll(/<link name="([^"]+)">([\s\S]*?)<\/link>/g),([,name,s])=>{
  const inertial=s.match(/<inertial>([\s\S]*?)<\/inertial>/)[1];
  const {xyz:com,rpy:inertialRPY}=placement(inertial);
  return {name,com,inertialRPY,mass:+attr(tag(inertial,'mass'),'value'),
    inertia:numeric(tag(inertial,'inertia'),['ixx','ixy','ixz','iyy','iyz','izz']),
    boxes:Array.from(s.matchAll(/<collision [\s\S]*?<\/collision>/g),([c])=>({
      ...placement(c),size:vector(tag(c,'box'),'size')
    }))};
});
const joints=Array.from(xml.matchAll(/<joint name="([^"]+)"[\s\S]*?<\/joint>/g),([s,name])=>({
  name,...placement(s),parent:attr(tag(s,'parent'),'link'),child:attr(tag(s,'child'),'link'),
  axis:vector(tag(s,'axis'),'xyz'),...numeric(tag(s,'limit'),['lower','upper','effort','velocity'])
}));
export const model={links,joints,mass:links.reduce((m,l)=>m+l.mass,0)};
