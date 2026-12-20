const $ = (selector, root = document) => root.querySelector(selector);
const params = new URLSearchParams(location.search);
const entry = ["paper", "repo", "course"].find(name => params.has(name));
const pageKey = entry ? `${entry}:${params.get(entry)}` : "home";
const storageKey = "embodied-notes-danmaku-v1";
const apiBase = document.documentElement.dataset.danmakuApi || location.origin;
const apiEndpoint = new URL("/api/danmaku", apiBase).href;
const excerpts = {
  home: {
    id: "thoreau-walking",
    anchor: "#gait-stage",
    body: "若只在花园或林荫道里散步，我们会变成什么样？",
    nickname: "梭罗",
    source: "《散步》节译",
    url: "https://www.gutenberg.org/files/1022/1022-h/1022-h.htm",
  },
  "course:ppo-amp": {
    id: "aristotle-practice",
    anchor: "#method",
    body: "凡是须先学会才能做的事，我们都是在做的过程中学会的。",
    nickname: "亚里士多德",
    source: "《尼各马可伦理学》卷二，第 1 节，节译",
    url: "https://classics.mit.edu/Aristotle/nicomachaen.2.ii.html",
  },
};
const excerpt = excerpts[pageKey];

const root = document.createElement("div");
root.className = "danmaku-root";
root.innerHTML = `
  <div class="danmaku-stage" aria-live="off" aria-label="阅读位置弹幕"></div>
  <button class="danmaku-launch" type="button" aria-expanded="false" aria-controls="danmaku-panel">
    <span>弹幕</span><b class="danmaku-count" hidden>0</b>
  </button>
  <section class="danmaku-panel glass" id="danmaku-panel" aria-label="本页留言" hidden>
    <header><div><strong>本页留言</strong><p>留言会标记当前阅读位置。</p></div><button class="danmaku-close" type="button" aria-label="关闭留言面板">×</button></header>
    <label class="danmaku-switch"><input type="checkbox" checked><span>阅读时显示弹幕</span></label>
    <div class="danmaku-status" role="status" aria-live="polite"></div>
    <button class="dm-connect" type="button" hidden>重试连接</button>
    <form class="danmaku-form">
      <label class="danmaku-nickname-label">昵称（选填）<input class="danmaku-nickname" maxlength="16" autocomplete="nickname" placeholder="访客"></label>
      <label class="danmaku-message-label" for="danmaku-message">留言</label>
      <textarea id="danmaku-message" maxlength="100" rows="3" required></textarea>
      <div class="danmaku-form-footer"><small class="danmaku-char-count">0 / 100</small><button class="danmaku-submit" type="submit">发送留言</button></div>
    </form>
    <div class="dm-local"><button type="button" class="dm-save">存为本机笔记</button>
      <small>仅保存在此浏览器，不会公开发送。</small>
      <details hidden><summary>本页笔记</summary><ol></ol></details>
    </div>
    <details class="danmaku-history" hidden><summary>查看留言</summary><ul></ul></details>
    <details class="danmaku-easter-eggs" hidden><summary>本页摘录</summary><ul></ul></details>
  </section>`;
document.body.append(root);

const stage = $(".danmaku-stage", root);
const panel = $(".danmaku-panel", root);
const launch = $(".danmaku-launch", root);
const form = $(".danmaku-form", root);
const message = $("#danmaku-message", root);
const status = $(".danmaku-status", root);
const reconnect = $(".dm-connect", root);
const submit = $(".danmaku-submit", root);
const noteKey = storageKey + ":note:" + pageKey;
const localList = $(".dm-local details",root);
function getNotes(){
  try {
    const list=JSON.parse(localStorage.getItem(noteKey)||"[]");
    if(Array.isArray(list))return list.filter(item=>typeof item==="string");
  } catch {}
  return [];
}
function displayNotes(){
  const notes=getNotes();
  localList.hidden=!notes.length;
  $("ol",localList).replaceChildren(...notes.map((body,index)=>{
    const li=document.createElement("li"),remove=document.createElement("button");
    li.textContent=body+" ";
    remove.type="button";remove.textContent="删除";remove.setAttribute("aria-label","删除笔记 "+(index+1));
    remove.onclick=()=>{
      const next=getNotes();
      if(next[index]!==body){displayNotes();return;}
      next.splice(index,1);
      try { localStorage.setItem(noteKey,JSON.stringify(next));displayNotes(); }
      catch { status.textContent="无法更新本机笔记。"; }
    };
    li.append(remove);return li;
  }));
}
$(".dm-save",root).onclick=()=>{
  const body=message.value.trim();
  if(!body){message.focus();return;}
  try {
    localStorage.setItem(noteKey,JSON.stringify([body,...getNotes()]));
    message.value="";
    $(".danmaku-char-count",root).textContent="0 / 100";
    displayNotes();localList.open=true;
    status.textContent="笔记已保存到此浏览器，未公开发送。";
  } catch { status.textContent="浏览器未允许保存，请复制留存。"; }
};
displayNotes();
const count = $(".danmaku-count", root);
const switcher = $(".danmaku-switch input", root);
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let comments = [];
const playbackKey = "embodied-notes:playback-v2";
const minGapMs = 60000;
function loadPlayback() {
  try {
    return JSON.parse(sessionStorage.getItem(playbackKey));
  } catch { return null; }
}
let playback = loadPlayback() || { last: 0, seen: [] };
let clientId;
try {
  clientId = localStorage.getItem(storageKey);
  if (!clientId) {
    clientId = crypto.randomUUID();
    localStorage.setItem(storageKey, clientId);
  }
  switcher.checked = localStorage.getItem(`${storageKey}:enabled`) !== "false";
} catch {
  clientId = crypto.randomUUID();
}

if (excerpt) {
  const details = $(".danmaku-easter-eggs", root);
  const row = document.createElement("li");
  const source = document.createElement("a");
  source.href = excerpt.url;
  source.textContent = excerpt.nickname + excerpt.source;
  row.append(excerpt.body + " ", source);
  $("ul", details).append(row);
  details.hidden = false;
}

function progress() {
  const range = document.documentElement.scrollHeight - innerHeight;
  return range > 0 ? Math.max(0, Math.min(1, scrollY / range)) : 0;
}

function showBubble(item) {
  const bubble = document.createElement("div");
  bubble.className = "danmaku-bubble" + (item === excerpt ? " is-quote" : "");
  bubble.style.setProperty("--danmaku-lane", "1");
  const text = document.createElement("span");
  text.textContent = item.body;
  const author = document.createElement("small");
  author.textContent = item.nickname || "访客";
  bubble.append(text, author);
  stage.append(bubble);
  bubble.addEventListener("animationend", () => bubble.remove(), { once: true });
  setTimeout(() => bubble.remove(), prefersReducedMotion.matches ? 6500 : 10000);
}

function playAtCurrentPosition() {
  if (!switcher.checked || document.hidden || !panel.hidden || stage.childElementCount) return;
  playback = loadPlayback() || playback;
  const now = Date.now();
  if (now - playback.last < minGapMs) return;
  const at = progress();
  const range = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const tolerance = Math.min(0.025, innerHeight * 0.35 / range);
  const unread = item => !playback.seen.includes(pageKey + "/" + item.id);
  let item = comments.filter(unread)
    .filter(comment => Math.abs(comment.anchor_ratio - at) <= tolerance)
    .sort((a, b) => Math.abs(a.anchor_ratio - at) - Math.abs(b.anchor_ratio - at))[0];
  if (!item && excerpt && unread(excerpt)) {
    const rect = document.querySelector(excerpt.anchor)?.getBoundingClientRect();
    if (rect && rect.height > 0 && rect.top < innerHeight * 0.75 && rect.bottom > innerHeight * 0.25) item = excerpt;
  }
  if (!item) return;
  playback.seen.push(pageKey + "/" + item.id);
  playback.last = now;
  try { sessionStorage.setItem(playbackKey, JSON.stringify(playback)); } catch {}
  showBubble(item);
}

function mergeComments(items) {
  comments = items;
  count.textContent = String(items.length);
  count.hidden = items.length === 0;
  const history = $(".danmaku-history", root);
  history.hidden = !items.length;
  const rows = [...items].sort((a,b) => a.anchor_ratio - b.anchor_ratio).map(item => {
    const row = document.createElement("li");
    row.textContent = Math.round(item.anchor_ratio * 100) + "% · " + (item.nickname || "访客") + "：" + item.body;
    return row;
  });
  $("ul", history).replaceChildren(...rows);
}

let requestNumber = 0, offline=false, sending=false;
const pauseKey=storageKey+":retry";
function availability(ok){
  offline=!ok;
  reconnect.hidden=ok;submit.disabled=!ok||sending;
  try {
    if(ok)sessionStorage.removeItem(pauseKey);
    else if(!(Number(sessionStorage.getItem(pauseKey))>Date.now()))sessionStorage.setItem(pauseKey,String(Date.now()+300000));
  } catch {}
  if(!ok)status.textContent="公开留言暂不可用。输入内容已保留，可另存为本机笔记。";
}
reconnect.onclick=()=>refresh();

async function refresh() {
  if(sending||reconnect.disabled)return;
  reconnect.disabled=true;
  const revision = ++requestNumber;
  try {
    const response = await fetch(`${apiEndpoint}?page=${encodeURIComponent(pageKey)}`, { cache: "no-store", signal:AbortSignal.timeout(12000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "连接失败");
    if (revision !== requestNumber) return;
    availability(true);
    mergeComments(result.items || []);
    status.textContent = "";
  } catch (error) {
    if (revision !== requestNumber) return;
    availability(false);
  } finally {
    reconnect.disabled=false;
  }
}

launch.addEventListener("click", () => {
  const open = panel.hidden;
  panel.hidden = !open;
  launch.setAttribute("aria-expanded", String(open));
  if (open) {
    stage.replaceChildren();
    displayNotes();
    if(!switcher.checked && !offline)refresh();
    message.focus();
  }
});
$(".danmaku-close", root).addEventListener("click", () => {
  panel.hidden = true;
  launch.setAttribute("aria-expanded", "false");
  launch.focus();
});
switcher.addEventListener("change", () => {
  try { localStorage.setItem(`${storageKey}:enabled`, String(switcher.checked)); } catch {}
  if (!switcher.checked) stage.replaceChildren();
});
message.addEventListener("input", () => {
  $(".danmaku-char-count", root).textContent = `${[...message.value].length} / 100`;
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  const body = message.value.trim();
  if (!body) return;
  if(offline||sending)return;
  sending=true;++requestNumber;
  message.readOnly=true;$(".dm-save",root).disabled=true;submit.disabled=true;
  status.textContent = "正在发送…";
  try {
    const response = await fetch(apiEndpoint, {
      method: "POST", signal:AbortSignal.timeout(15000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pageKey, body, nickname: $(".danmaku-nickname", root).value, anchorRatio: progress(), clientId }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "留言没有发送成功");
    message.value = "";
    $(".danmaku-char-count", root).textContent = "0 / 100";
    ++requestNumber;
    if (result.item) mergeComments([...comments.filter(item => item.id !== result.item.id), result.item]);
    status.textContent = "已发送";
  } catch (error) {
    if(error instanceof TypeError||error instanceof SyntaxError||error.name==="TimeoutError"){
      availability(false);status.textContent="未能确认发送结果，输入已保留。请重连后先查看留言。";
    } else status.textContent = error.message;
  } finally {
    sending=false;message.readOnly=false;$(".dm-save",root).disabled=false;
    submit.disabled=offline;
  }
});

let scrollFrame = 0;
let lastScrollY = scrollY;
addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    if (Math.abs(scrollY - lastScrollY) < 12) return;
    lastScrollY = scrollY;
    playAtCurrentPosition();
  });
}, { passive: true });
addEventListener("pageshow", () => { lastScrollY = scrollY; });
function update(){
  if(!document.hidden && !offline && (switcher.checked||!panel.hidden))refresh();
}
try{if(Number(sessionStorage.getItem(pauseKey))>Date.now())availability(false);}catch{}
switcher.addEventListener("change",update);
document.addEventListener("visibilitychange",update);
window.addEventListener("online",()=>{if(offline)refresh();});
update();
setInterval(update,60000);
