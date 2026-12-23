// Framework IDs are public links. Keep each loader explicit; never import a query string.
// A new adapter supplies its own clip list, description and player entry point.
import {clips,release} from './motions/verified-index.js?v=674200';

export const frameworks=[{
 id:'supermimic',
 name:'SuperMimic',
 description:'逐帧对照参考动作与策略回放，查看关节角度和位置误差。',
 robot:'教学机器人',
 joints:release.joints.length,
 format:'.pt',
 image:'trailbot.webp',
 clips,
 load:()=>import('./replay.js?v=clips1')
}];

export function replayRoute(url){
 const query=url.searchParams;
 const id=query.get('framework')?.trim().toLowerCase();
 // The training exercise uses its own JSON policies, not a checkpoint adapter.
 if(query.get('mode')==='lab')return {kind:'lab'};
 const framework=frameworks.find(item=>item.id===id);
 return framework?{kind:'player',framework}:{kind:'picker',unknown:Boolean(id)};
}

export function selectionURL(current,framework){
 const url=new URL(current);
 for(const key of ['framework','compare','mode'])url.searchParams.delete(key);
 if(framework)url.searchParams.set('framework',framework.id);
 return url;
}
