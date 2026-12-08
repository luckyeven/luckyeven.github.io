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
    <header><div><strong>本页留言</strong><p>留言位置随阅读进度保存。</p></div><button class="danmaku-close" type="button" aria-label="关闭共创面板">×</button></header>
    <label class="danmaku-switch"><input type="checkbox" checked><span>阅读时显示弹幕</span></label>
    <div class="danmaku-status" role="status" aria-live="polite"></div>
    <form class="danmaku-form">
      <label class="danmaku-nickname-label">昵称（选填）<input class="danmaku-nickname" maxlength="16" autocomplete="nickname" placeholder="访客"></label>
      <label class="danmaku-message-label" for="danmaku-message">留言</label>
      <textarea id="danmaku-message" maxlength="100" rows="3" required></textarea>
      <div class="danmaku-form-footer"><small class="danmaku-char-count">0 / 100</small><button class="danmaku-submit" type="submit">发送留言</button></div>
    </form>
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

let requestNumber = 0;
async function refresh() {
  const revision = ++requestNumber;
  try {
    const response = await fetch(`${apiEndpoint}?page=${encodeURIComponent(pageKey)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "连接失败");
    if (revision !== requestNumber) return;
    mergeComments(result.items || []);
    status.textContent = "";
  } catch (error) {
    if (revision !== requestNumber) return;
    status.textContent = error.message === "Failed to fetch" ? "本页留言暂时离线，稍后会自动重连" : error.message;
  }
}

launch.addEventListener("click", () => {
  const open = panel.hidden;
  panel.hidden = !open;
  launch.setAttribute("aria-expanded", String(open));
  if (open) {
    stage.replaceChildren();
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
  const submit = $(".danmaku-submit", root);
  submit.disabled = true;
  status.textContent = "正在发送…";
  try {
    const response = await fetch(apiEndpoint, {
      method: "POST",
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
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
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
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 60000);
