import {courses,topics,experiments,tools,normalize,indexRows,lookup} from './engineering.js?v=atlas1';
import {reviewStatus} from './status-label.js';
import {isRead} from './study-state.js?v=eng1';
const $ = id => document.getElementById(id);
let lessonIndex = {papers:{},repos:{}};
const DAY = 86400000;
const REFRESH = 30 * 60000;
const MAX_METRIC_AGE = 60 * 60000;
const API = 'https://api.github.com';
const formatter = new Intl.NumberFormat('zh-CN');
const stamp = new Intl.DateTimeFormat('zh-CN', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'});
const state = {view:'repos', repos:[], papers:[], communities:[], category:'', remote:[], page:12, metrics:new Map(), status:'等待加载', failures:0, refreshing:false, busy:false, remoteError:'', remoteSource:'papers', discovered:false};
const defaults = {papers:'humanoid robot locomotion',repos:'humanoid robot'};
const sorts = {repos:[['category','按方向分组'],['stars','Stars'],['push','最近推送'],['forks','Forks'],['name','仓库名称']],papers:[['category','按方向分组'],['date','最新发布'],['oldest','最早发布'],['name','论文标题']],communities:[['category','按方向分组'],['name','按名称排序']]};
const categories = ['硬件与开源本体','强化学习基础','仿真训练','行走与控制','动作重定向','实机部署','全身操作与遥操作','感知与导航','人机交互','基准与数据','其他人形研究'];
const placeholders = {papers:'搜索论文标题、关键词或作者',repos:'搜索仓库、框架或机器人',communities:'搜索论坛、社区或项目'};
const timedFetch = (url, options = {}) => fetch(url, {signal:AbortSignal.timeout(12000), ...options});

function node(tag, value, cls) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (cls) item.className = cls;
  return item;
}
function link(value, href) {
  const item = node('a', value);
  try {
    const url = new URL(href);
    if (url.protocol === 'https:') item.href = url.href;
  } catch {}
  item.target = '_blank';
  item.rel = 'noopener noreferrer';
  return item;
}
function cacheRead() {
  try {return JSON.parse(localStorage.getItem('humanoid-radar-metrics-v1')) || {};} catch {return {};}
}
function cacheWrite() {
  try {localStorage.setItem('humanoid-radar-metrics-v1', JSON.stringify(Object.fromEntries(state.metrics)));} catch {}
}
const fresh=record=>Date.now()-(Date.parse(record?.captured)||0)<MAX_METRIC_AGE;
function coverage(){
  const values=state.repos.map(r=>state.metrics.get(r.repo));
  const current=values.filter(fresh).length,missing=values.filter(x=>!x?.captured).length;
  return '近 1 小时已更新 '+current+' / '+values.length+(missing?' · 暂无数据 '+missing:'');
}
function metricsHeader() {
  const values = state.repos.map(row=>state.metrics.get(row.repo)).filter(fresh);
  const threshold = Date.now() - 30 * DAY;
  $('activeCount').textContent = values.length ? values.filter(record=>!record.data.archived && Date.parse(record.data.pushed_at) >= threshold).length + ' / ' + values.length : '—';
  $('metricState').textContent = state.status;
  $('metricTime').textContent=coverage();
  $('refresh').textContent=state.refreshing?'正在刷新':'刷新 20 个以内的仓库';
  $('refresh').disabled = state.refreshing;
}
function lessonAction(row, type) {
  const key = type==='paper' ? row.id : row.repo;
  const entry = lessonIndex[type==='paper' ? 'papers' : 'repos'][key];
  if (!entry) return node('div');
  const box = node('div',undefined,'lesson-action');
  const a = node('a',type==='paper' ? '中文笔记' : '源码笔记','lesson-link');
  a.href='read.html?'+type+'='+encodeURIComponent(key);
  let read=false;try{read=isRead(JSON.parse(localStorage.getItem('humanoid-radar-read-v1') || '{}'),type,key);}catch{}
  box.append(a);
  if(key==='2612.03747'||key==='asimovinc/cyclotron'){
    const tutorial=node('a','Sim2Real 动画','lesson-link');
    tutorial.href='#sim2real';
    box.append(tutorial);
  }
  if(key==='2508.08241'||key==='HybridRobotics/whole_body_tracking'){
    const pd=node('a','Kp、Kd 推导与动画','lesson-link');
    pd.href='read.html?course=beyondmimic-pd';
    box.append(pd);
  }
  if (read) box.append(node('span','已读','lesson-status lesson-read'));
  if(type==='paper'){
    const [short,level,record]=reviewStatus(key,entry.level);
    const badge=node('span',short,'source-badge');
    badge.dataset.level=level;
    badge.title=record?.label||'阅读状态与原文核验范围分开记录';
    box.append(badge);
  }else if (entry.level==='abstract') box.append(node('span','摘要导读','lesson-status'));
  else if (entry.level==='unavailable') box.append(node('span','来源待核验','lesson-status'));
  return box;
}
function repoCard(row, detail = state.metrics.get(row.repo)) {
  const card = node('article', undefined, 'card');
  const snapshot = detail?.data;
  const heading = node('h3');
  heading.append(link(snapshot?.full_name || row.repo, snapshot?.html_url || 'https://github.com/' + row.repo));
  card.append(node('div', row.category, 'tag'), heading, node('p', row.description || 'GitHub 未提供简介。'));
  if (!snapshot) {
    card.append(node('small', '指标暂不可用', 'meta'),lessonAction(row,'repo'));
    return card;
  }
  const stats = node('div', undefined, 'stats');
  for (const [title, count] of [['Stars',snapshot.stargazers_count],['Forks',snapshot.forks_count],['开放事项',snapshot.open_issues_count]]) {
    const field = node('span', title+' ');
    field.append(node('b', Number.isFinite(count) ? formatter.format(count) : '—'));
    stats.append(field);
  }
  const pushed = snapshot.pushed_at?.slice(0,10) || '无日期';
  card.append(stats, node('small', ['推送 '+pushed, snapshot.license?.spdx_id && snapshot.license.spdx_id !== 'NOASSERTION' ? snapshot.license.spdx_id : '许可证未识别', snapshot.archived ? '已归档' : null].filter(Boolean).join(' · '), 'meta'));
  if (detail.captured) card.append(node('small', (fresh(detail)?'采集 ':'历史快照 ')+stamp.format(Date.parse(detail.captured)), 'meta'));
  card.append(lessonAction(row,'repo'));
  return card;
}
function paperCard(row,grouped) {
  const card = node('article', undefined, 'card');
  const zh=lessonIndex.papers[row.id]?.titleZh;
  const heading=node('h3');
  heading.append(link(zh||row.title,row.url));
  heading.querySelector('a').title='打开原文';
  const tag=node('div',[grouped?'':row.category,row.source,row.date].filter(Boolean).join(' · '),'tag');
  const source=link('原文 ↗',row.url);
  source.className='paper-source';
  source.setAttribute('aria-label','打开原文 '+row.title);
  tag.append(' · ',source);
  card.append(tag,heading);
  if(row.summary)card.append(node('p',row.summary));
  const original=zh&&zh!==row.title?row.title:'';
  if(original||row.authors){
    const more=node('details',undefined,'meta author-list');
    const label=original?(row.authors?'原标题与作者':'原标题'):'作者';
    more.append(node('summary',label));
    if(original)more.append(node('p',original));
    if(row.authors)more.append(node('p',row.authors));
    card.append(more);
  }
  if(row.repo)card.append(link('配套代码 ↗','https://github.com/'+row.repo));
  if(Number.isFinite(row.citations))card.append(node('small','Crossref 引用 '+formatter.format(row.citations),'meta'));
  card.append(lessonAction(row,'paper'));
  return card;
}
function rankChart(rows) {
  const rank = node('div',undefined,'rank');
  rank.append(node('h3','Stars 排名 · 仅含近 1 小时数据'));
  const top = [...rows].filter(row=>fresh(state.metrics.get(row.repo))).sort((a,b)=>star(b)-star(a)).slice(0,5);
  for (const row of top) {
    const item = link(row.repo.split('/').pop(), 'https://github.com/'+row.repo);
    const bar = node('span', undefined, 'track');
    bar.setAttribute('aria-hidden','true');
    const fill = node('i');
    fill.style.width = (100*star(row)/Math.max(1,star(top[0])))+'%';
    bar.append(fill);
    item.append(node('b',formatter.format(star(row))+' Stars'),bar);
    rank.append(item);
  }
  return rank;
}
const star = row => state.metrics.get(row.repo)?.data.stargazers_count ?? -1;
function communityCard(row) {
  const card = node('article', undefined, 'card');
  const heading = node('h3');
  heading.append(link(row.title, row.url));
  card.append(node('div',[row.category,row.kind].join(' · '),'tag'), heading, node('p',row.description), node('small',row.source,'meta'));
  return card;
}
// Index only local catalog records. The external search form keeps its own
// query and never sends a catalog term to a provider without a submission.
const localViews=['papers','repos','communities'];
const direction=node('select');
direction.id='catalogDirection';
direction.setAttribute('aria-label','筛选研究方向');
const directionLabel=node('label',undefined,'library-direction');
directionLabel.append(direction);
$('filterFields').prepend(directionLabel);
const toggle=$('filterToggle');
function filtersOpen(open){
 $('filterFields').hidden=!open;
 toggle.setAttribute('aria-expanded',String(open));
}
toggle.onclick=()=>filtersOpen($('filterFields').hidden);
direction.onchange=()=>selectCategory(direction.value);
const statusLine=node('div',undefined,'library-summary');
const clearFilters=node('button','清空筛选','library-clear');
clearFilters.type='button';
$('status').before(statusLine);
statusLine.append($('status'),$('allSearch'),clearFilters);
clearFilters.onclick=()=>{
  $('query').value='';
  $('reviewFilter').value='';
  $('kind').value='';
  $('sort').value='category';
  selectCategory('');
  $('query').focus({preventScroll:true});
};
const viewCounts={};
for(const key of localViews){
  const counter=document.querySelector('#library [data-view="'+key+'"] .library-count');
  viewCounts[key]=counter;
}

const indexed=new WeakMap();
function matched(view,tokens){
  if(!tokens.length)return state[view].slice();
  return state[view].filter(row=>{
    if(!indexed.has(row)){
      const lesson=lessonIndex[view]?.[row.id||row.repo];
      const fields=[row.id,row.repo,row.title,row.description,row.summary,row.category,
        row.authors,row.kind,row.date,row.source,lesson?.titleZh];
      indexed.set(row,fields.map(normalize).join('|'));
    }
    const text=indexed.get(row);
    return tokens.every(word=>text.includes(word));
  });
}
function selectCategory(category) {
  state.category=category;
  state.page=12;
  render();
  remember();
}
function catalogRows(tokens){
  // Tab counts describe each tab after switching. The year and direction
  // selectors count the result of choosing that option with the other intact.
  const tabs={};
  for(const view of localViews){
    tabs[view]=matched(view,tokens);
    const n=viewCounts[view];

    n.textContent=String(tabs[view].length);
  }
  let rows=tabs[state.view];
  if(state.view==='papers'){
    const f=$('reviewFilter'),level=r=>reviewStatus(r.id,lessonIndex.papers[r.id]?.level)[1];
    const reviewed=r=>['checked','partial'].includes(level(r));
    const n=rows.filter(reviewed).length;
    f.options[1].textContent='有核验记录 · '+n;
    f.options[2].textContent='待核验 · '+(rows.length-n);
    const recent=r=>reviewStatus(r.id,lessonIndex.papers[r.id]?.level)[2]?.batch==='r3';
    f.options[3].textContent='12 月 22 日校订 · '+rows.filter(recent).length;
    if(f.value==='r3')rows=rows.filter(recent);
    else if(f.value)rows=rows.filter(r=>reviewed(r)===(f.value==='reviewed'));
  }
  const kind=$('kind');
  const facet=row=>state.view==='papers'?row.date.slice(0,4):row.kind;
  const selected=state.category;
  const scoped=selected?rows.filter(row=>row.category===selected):rows;
  const filtered=kind.value?rows.filter(row=>facet(row)===kind.value):rows;
  for(const option of kind.options){
    const count=option.value?scoped.filter(r=>facet(r)===option.value).length:scoped.length;
    option.textContent=option.dataset.label+' · '+count;
    option.disabled=!!option.value&&!count&&!option.selected;
  }
  for(const [i,button] of [...$('topics').children].entries()){
    const category=button.dataset.direction;
    const count=category?filtered.filter(r=>r.category===category).length:filtered.length;
    const option=direction.options[i];
    button.querySelector('small').textContent=String(count);
    option.textContent=(category||'全部方向')+' · '+count;
    button.disabled=option.disabled=!!category&&!count&&category!==selected;
    button.setAttribute('aria-pressed',String(category===selected));
  }
  direction.value=selected;
  return selected?filtered.filter(row=>row.category===selected):filtered;
}
for(const category of ['',...categories]){
  const button=node('button',category||'全部方向');
  button.type='button';
  button.dataset.direction=category;
  button.append(node('small'));
  button.onclick=()=>selectCategory(category);
  $('topics').append(button);
  direction.add(new Option(category||'全部方向',category));
}
function render() {
  metricsHeader();
  const isRemote=state.view==='discover';
  const q=$('query').value.trim();
  const query=q.split(/\s+/).map(normalize).filter(Boolean);
  const category=state.category;
  const sort=$('sort').value;
  const main=$('results');
  main.replaceChildren();
  const globalHref=(q?'?'+new URLSearchParams({q}):'')+'#search';
  $('allSearch').hidden=!q||isRemote;
  $('allSearch').href=globalHref;
  $('allSearch').classList.add('library-global');
  clearFilters.hidden=isRemote||!(q||category||$('reviewFilter').value||$('kind').value||sort!=='category');
  if(!ready&&!isRemote){
    statusLine.hidden=false;
    $('status').textContent='正在加载目录…';
    return;
  }
  const rows=isRemote?state.remote:catalogRows(query);
  const choices=[$('kind').value,$('reviewFilter').value&&$('reviewFilter').selectedOptions[0].textContent.split(' · ')[0],
    sort&&sort!=='category'&&$('sort').selectedOptions[0].textContent].filter(Boolean);
  toggle.classList.toggle('active',Boolean(category||choices.length));
  if (!isRemote) {
    rows.sort((a,b) => {
      const compareName = () => (a.title || a.repo).localeCompare(b.title || b.repo,'zh-CN');
      if (sort === 'name') return compareName();
      if (sort === 'category') {
        const direction = categories.indexOf(a.category)-categories.indexOf(b.category);
        if (direction) return direction;
        if (state.view==='papers' && a.category!=='强化学习基础') return b.date.localeCompare(a.date) || compareName();
        if (state.view==='papers') return a.date.localeCompare(b.date) || compareName();
        return compareName();
      }
      if (sort === 'date') return b.date.localeCompare(a.date);
      if (sort === 'oldest') return a.date.localeCompare(b.date);
      const field = {stars:'stargazers_count',forks:'forks_count',push:'pushed_at'}[sort];
      const value = row => state.metrics.get(row.repo)?.data[field];
      return sort === 'push' ? (Date.parse(value(b)) || 0) - (Date.parse(value(a)) || 0) : (value(b) ?? -1)-(value(a) ?? -1);
    });
    if (state.view === 'repos' && !query.length && !category && sort==='stars' && [...state.metrics.values()].some(fresh)) main.append(rankChart(rows));
  }
  const type = isRemote ? state.remoteSource : state.view;
  function cardGrid(items) {
    const grid = node('div', undefined, 'grid '+type);
    for (const row of items) {
      if (type==='papers') grid.append(paperCard(row,grouped));
      else if (type==='communities') grid.append(communityCard(row));
      else grid.append(repoCard(row,isRemote ? {data:row.snapshot,captured:row.captured} : undefined));
      grid.lastElementChild.dataset.result=row.id || row.repo || row.url;
      grid.lastElementChild.tabIndex=-1;
    }
    return grid;
  }
  const suggestions=$('courseMatches');suggestions.hidden=true;

  if(!isRemote&&q){
    const seen=new Set();
    const hits=lookup(guideIndex(),q).filter(hit=>{
      const course=hit.href.split('#')[0];
      if(seen.has(course))return false;
      seen.add(course);
      return true;
    });
    if(hits.length){
      suggestions.hidden=false;
      $('allSearch').hidden=true;
      const see=node('a','搜全站 →','library-global');see.href=globalHref;
      suggestions.replaceChildren(node('strong','站内教学 · '+hits.length),...hits.slice(0,4).map(r=>{
        const a=node('a',r.title);a.href=r.href;return a;
      }),see);
    }
  }
  const grouped = !isRemote && sort==='category' && !category;
  let abbreviated=false;
  if (grouped) {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.category)) groups.set(row.category,[]);
      groups.get(row.category).push(row);
    }
    for (const [groupName, items] of groups) {
      const group = node('section',undefined,'catalog-group');
      const header = node('header');
      header.append(node('h3',groupName+' · '+items.length));
      if (items.length>2) {
        abbreviated=true;
        const open = node('button','查看全部');
        open.setAttribute('aria-label','查看全部'+groupName);
        open.addEventListener('click',()=>{
          selectCategory(groupName);
          $('index').scrollIntoView({block:'start'});
          const active=$('topics').offsetWidth?$('topics').querySelector('[aria-pressed="true"]'):toggle;
          active?.focus({preventScroll:true});
        });
        header.append(open);
      }
      group.append(header,cardGrid(items.slice(0,2)));
      main.append(group);
    }
  } else if (rows.length) main.append(cardGrid(rows.slice(0,state.page)));
  if(!rows.length&&!isRemote){
    const empty=node('p',suggestions.hidden?'当前筛选下没有结果。':'当前筛选下没有结果，可查看上方课程。','card library-empty');
    if(q&&suggestions.hidden){
      $('allSearch').hidden=true;
      const all=node('a','在全站搜索“'+q+'”','library-global');
      all.href=globalHref;
      empty.append(all);
    }
    main.append(empty);
  }
  $('more').hidden = grouped || rows.length <= state.page;
  $('status').textContent = isRemote
    ? (state.busy ? '正在检索…' : state.remoteError || (state.discovered ? '站外搜索 · '+rows.length+' 条结果' : '使用英文关键词搜索论文或仓库。'))
    : [category,...choices,(q||category||choices.length)?rows.length+' 条结果':'',abbreviated?'每个方向显示前 2 条':''].filter(Boolean).join(' · ');
  statusLine.hidden=!$('status').textContent&&clearFilters.hidden&&$('allSearch').hidden;
}
function switchView(view) {
  if(state.view!==view)filtersOpen(false);
  state.view = view;
  $('reviewFilter').value='';
  $('reviewScope').hidden=view!=='papers';
  state.category = '';
  state.page = 12;
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view===view));
  for (const anchor of document.querySelectorAll('nav [data-nav]')) anchor.setAttribute('aria-current',String(anchor.dataset.nav===view));
  $('toolbar').hidden = view==='discover';
  $('discovery').hidden = view!=='discover';
  $('githubPanel').hidden = view!=='repos';
  $('library').classList.toggle('library-remote',view==='discover');
  $('library').dataset.catalog=view;
  $('query').placeholder = placeholders[view] || '';
  $('sort').replaceChildren();
  $('kind').replaceChildren();
  $('kind').parentElement.hidden = $('kind').hidden = view==='repos' || view==='discover';
  if (view==='papers' || view==='communities') {
    const isPapers = view==='papers';
    const facets = [...new Set(state[view].map(row=>isPapers ? row.date.slice(0,4) : row.kind))].sort();
    if (isPapers) facets.reverse();
    $('kind').append(new Option(isPapers?'全部年份':'全部类型',''));
    for (const facet of facets) $('kind').append(new Option(facet,facet));
    for (const option of $('kind').options)option.dataset.label=option.textContent;
  }
  for (const [key,label] of sorts[view] || []) $('sort').append(new Option(label,key));
}
function compactRepo(data) {
  const fields = ['full_name','html_url','stargazers_count','forks_count','open_issues_count','pushed_at','archived','license'];
  return Object.fromEntries(fields.map(field=>[field,data[field]]));
}
async function refresh(force = false) {
  if (state.refreshing || !state.repos.length) return;
  const captureTime = row=>Date.parse(state.metrics.get(row.repo)?.captured) || 0;
  const missing = state.repos.filter(row=>force || Date.now()-captureTime(row)>=MAX_METRIC_AGE).sort((a,b)=>captureTime(a)-captureTime(b)).slice(0,20);
  if (!missing.length) return;
  state.refreshing = true;
  state.status = '正在更新';
  metricsHeader();
  let failures = 0;
  let limited = false;
  let cursor = 0;
  async function worker() {
    while (cursor < missing.length && !limited) {
      const row = missing[cursor++];
      try {
        const res = await timedFetch(API+'/repos/'+row.repo);
        if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) limited = true;
        if (!res.ok) throw Error(String(res.status));
        state.metrics.set(row.repo,{data:compactRepo(await res.json()),captured:new Date().toISOString()});
      } catch {failures++;}
    }
  }
  await Promise.all(Array.from({length:Math.min(5,missing.length)},worker));
  state.failures = failures+missing.length-cursor;
  state.status = (limited?'GitHub 限流 · ':'')+'本批已更新 '+(missing.length-state.failures)+' / '+missing.length;
  state.refreshing = false;
  cacheWrite();
  if(state.view==='repos'){
    const focused=$('results').contains(document.activeElement)?document.activeElement.closest('[data-result]')?.dataset.result:null;
    render();
    if(focused)focusCard(focused,false);
  }else metricsHeader();
}
$('discovery').addEventListener('submit',async event=>{
  event.preventDefault();
  if (state.busy) return;
  const provider = $('provider').value;
  const query = $('remoteQuery').value.trim() || defaults[provider];
  state.remoteSource=provider;
  state.busy=true;
  state.remoteError='';
  state.remote=[];
  state.page=12;
  render();
  try {
    let url;
    if (provider==='papers') {
      url = new URL('https://api.crossref.org/works');
      url.search = new URLSearchParams({'query.bibliographic':query,rows:'24',select:'DOI,URL,title,author,published,container-title,is-referenced-by-count'});
    } else {
      url = new URL(API+'/search/repositories');
      url.search = new URLSearchParams({q:query,sort:'stars',per_page:'24'});
    }
    const res = await timedFetch(url);
    if (!res.ok) throw Error(String(res.status));
    const data = await res.json();
    if (provider==='papers') {
      state.remote = data.message.items.filter(row=>row.title?.[0] && row.URL).map(row=>({
        title:row.title[0],url:'https://doi.org/'+row.DOI,source:row['container-title']?.[0] || 'Crossref',category:'Crossref',
        date:(row.published?.['date-parts']?.[0] || []).map((n,i)=>String(n).padStart(i ? 2 : 4,'0')).join('-'),
        authors:(row.author || []).map(a=>[a.given,a.family].filter(Boolean).join(' ')).filter(Boolean).join(', '),
        citations:row['is-referenced-by-count']
      }));
    } else {
      state.remote = data.items.map(row=>({repo:row.full_name,category:'GitHub',description:row.description,snapshot:compactRepo(row),captured:new Date().toISOString()}));
    }
  } catch (err) {
    state.remoteError = ['403','429'].includes(err.message) ? '数据源限制了请求，请稍后重试。' : '在线数据源暂时无法访问，请稍后重试。';
  } finally {
    state.busy=false;
    state.discovered=true;
    render();
  }
});
let localGuides;
function guideIndex(){
  return localGuides??=indexRows([...experiments,...tools,...topics,
    ...courses.map(c=>({href:c.href,title:c.titleZh,desc:c.intro,tags:c.keywords})),
    ...Array.from(document.querySelectorAll('#training-chain h4 a')).map(a=>({title:a.textContent,desc:a.closest('article').querySelector('p')?.textContent,href:a.getAttribute('href')}))
  ]);
}

let ready=false;
function remember(push=false){
 if($('library').hidden)return;
 const p=new URLSearchParams({view:state.view});
 const term=$('query').value.trim();
 if(term)p.set('q',term);
 if(!ready&&!push){
   const original=new URLSearchParams(location.search);
   for(const field of ['filter','direction','review']){
     if(original.has(field))p.set(field,original.get(field));
   }
 }
 if($('reviewFilter').value)p.set('review',$('reviewFilter').value);
 if(state.category)p.set('direction',state.category);
 if($('kind').value)p.set('filter',$('kind').value);
 if($('sort').value)p.set('sort',$('sort').value);
 if(state.page>12)p.set('n',state.page);
 const target=location.pathname+'?'+p+'#index';
 if(push)history.pushState(null,'',target);else history.replaceState(null,'',target);
}
function focusCard(key,scroll=true){
 const card=[...$('results').querySelectorAll('[data-result]')].find(c=>c.dataset.result===key);
 if(!card)return;
 if(scroll)card.scrollIntoView({block:'center'});
 (card.querySelector('.lesson-link')||card).focus({preventScroll:true});
}
function restoreCatalog(){
 if($('library').hidden)return;
 const p=new URLSearchParams(location.search);
 const hash=location.hash.slice(1);
 const view=['papers','communities','repos'].includes(hash)?hash:p.get('view');
 const tab=['papers','communities','repos','discover'].includes(view)?view:'papers';
 $('query').value=(p.get('q')||'').slice(0,100);
 switchView(tab);
 if(!ready){
   $('status').textContent='正在加载目录…';
   return;
 }
 for(const [field,param] of [['kind','filter'],['sort','sort']]){
    if([...$(field).options].some(o=>o.value===p.get(param)))$(field).value=p.get(param);
 }
 if(tab==='papers'&&['reviewed','pending','r3'].includes(p.get('review')))$('reviewFilter').value=p.get('review');
 state.page=Math.max(12,Math.min(1000,parseInt(p.get('n'),10)||12));
 if(categories.includes(p.get('direction')))state.category=p.get('direction');
 render();
 if(p.get('focus'))requestAnimationFrame(()=>focusCard(p.get('focus')));
 if(tab==='repos'&&!p.get('focus'))refresh();
}
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click',()=>{
 if(state.view===button.dataset.view)return;
 switchView(button.dataset.view);
 render();
 remember(true);
 if(state.view==='repos')refresh();
});
for (const id of ['query','kind','sort','reviewFilter']) $(id).addEventListener(id==='query'?'input':'change',()=>{state.page=12;render();remember();});
$('more').addEventListener('click',()=>{state.page+=12;render();remember();});
$('refresh').addEventListener('click',()=>refresh(true));
$('provider').addEventListener('change',()=>{$('remoteQuery').placeholder='例如 '+defaults[$('provider').value];});
async function loadCatalog(name) {
  const res = await timedFetch(name+'.json', {cache:'no-cache'});
  if (!res.ok) throw Error('HTTP '+res.status);
  return res.json();
}
function refreshVisible(){if(!document.hidden&&!$('library').hidden&&state.view==='repos')refresh();}
async function loadCatalogs(){
  const catalogs=await Promise.allSettled([...localViews,'lessons/index'].map(loadCatalog));
  const lessons=catalogs[localViews.length];
  if(lessons.status==='fulfilled')lessonIndex=lessons.value;
  for(const [i,view] of localViews.entries()){
    if(catalogs[i].status!=='fulfilled')continue;
    state[view]=catalogs[i].value;
    viewCounts[view].textContent=state[view].length;
  }
  const cached=cacheRead();
  for(const row of state.repos){
    const candidate=cached[row.repo];
    if(candidate?.data && Date.parse(candidate.captured)>(Date.parse(row.captured)||0))state.metrics.set(row.repo,candidate);
    else if(row.snapshot)state.metrics.set(row.repo,{data:row.snapshot,captured:row.captured});
  }
  state.status=state.metrics.size?'已载入采集数据':'暂无可用指标';
  ready=true;
  metricsHeader();
  // The user may have typed or navigated while the files were arriving.
  restoreCatalog();
  document.dispatchEvent(new CustomEvent('notes-catalog',{detail:{papers:state.papers,repos:state.repos,communities:state.communities,lessons:lessonIndex}}));
  if(catalogs.some(item=>item.status==='rejected')){statusLine.hidden=false;$('status').textContent='部分目录加载失败，请重新打开页面。'}
  setInterval(refreshVisible,REFRESH);
  document.addEventListener('visibilitychange',refreshVisible);
}
let loading;
function openCatalog(){
  restoreCatalog();
  return loading??=loadCatalogs();
}
document.addEventListener('notes-library',openCatalog);
document.addEventListener('notes-search',openCatalog);
// The portal may already have routed a direct link before this module runs.
if(!$('library').hidden||!$('search').hidden)await openCatalog();

function updateReadStatus(){
  if($('library').hidden||!['papers','repos'].includes(state.view))return;
  const paper=state.view==='papers';
  for(const box of $('results').querySelectorAll('.lesson-action')){
    const id=box.closest('[data-result]')?.dataset.result;
    if(id)box.replaceWith(lessonAction(paper?{id}:{repo:id},paper?'paper':'repo'));
  }
}
addEventListener('pageshow',e=>{if(e.persisted)updateReadStatus();});
addEventListener('storage',e=>{if(!e.key||e.key==='humanoid-radar-read-v1')updateReadStatus();});
