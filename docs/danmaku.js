const $ = (selector, root = document) => root.querySelector(selector);
const params = new URLSearchParams(location.search);
const entry = ["paper", "repo", "course"].find(name => params.has(name));
const pageKey = entry ? `${entry}:${params.get(entry)}` : "home";
const storageKey = "embodied-notes-danmaku-v1";
const apiBase = document.documentElement.dataset.danmakuApi || location.origin;
const apiEndpoint = new URL("/api/danmaku", apiBase).href;
const quotes = [
  { id: "quote:analects-wei-ling", text: "工欲善其事，必先利其器。", source: "孔子《论语·卫灵公》", ratio: 0.36, page: "home" },
  { id: "quote:analects-wei-zheng", text: "学而不思则罔，思而不学则殆。", source: "孔子《论语·为政》", ratio: 0.24, page: "paper" },
  { id: "quote:analects-yongye", text: "知之者不如好之者，好之者不如乐之者。", source: "孔子《论语·雍也》", ratio: 0.2, page: "course" },
  { id: "quote:dao-de-jing", text: "千里之行，始于足下。", source: "老子《道德经·第六十四章》", ratio: 0.78, page: "home" },
  { id: "quote:analects-yongye-2", text: "己欲立而立人，己欲达而达人。", source: "孔子《论语·雍也》", ratio: 0.67, page: "home" },
  { id: "quote:analects-gongye", text: "知之为知之，不知为不知，是知也。", source: "孔子《论语·为政》", ratio: 0.78, page: "repo" },
];

const root = document.createElement("div");
root.className = "danmaku-root";
root.innerHTML = `
  <div class="danmaku-stage" aria-live="off" aria-label="阅读位置弹幕"></div>
  <button class="danmaku-launch" type="button" aria-expanded="false" aria-controls="danmaku-panel">
    <span aria-hidden="true">✦</span><span>共创弹幕</span><b class="danmaku-count">0</b>
  </button>
  <section class="danmaku-panel glass" id="danmaku-panel" aria-label="共创留言" hidden>
    <header><div><strong>共创留言</strong><p>留言会固定在当前阅读进度，其他读者读到这里时也会看到。</p></div><button class="danmaku-close" type="button" aria-label="关闭共创面板">×</button></header>
    <label class="danmaku-switch"><input type="checkbox" checked><span>播放当前位置的留言</span></label>
    <div class="danmaku-status" role="status" aria-live="polite">正在连接共创区…</div>
    <form class="danmaku-form">
      <label class="danmaku-nickname-label">昵称（选填）<input class="danmaku-nickname" maxlength="16" autocomplete="nickname" placeholder="访客"></label>
      <label class="danmaku-message-label" for="danmaku-message">在当前进度留一句话</label>
      <textarea id="danmaku-message" maxlength="100" rows="3" required placeholder="分享一个问题、想法或实践经验"></textarea>
      <div class="danmaku-form-footer"><small class="danmaku-char-count">0 / 100</small><button class="danmaku-submit" type="submit">发送留言</button></div>
    </form>
    <details class="danmaku-easter-eggs"><summary>预置名言彩蛋</summary><ul></ul></details>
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
let activeBubbles = 0;
let lastPlayback = 0;
const playedAt = new Map();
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

function pageQuotes() {
  const type = entry || "home";
  return quotes.filter(quote => quote.page === type).map(quote => ({ ...quote, page_key: pageKey, anchor_ratio: quote.ratio, body: quote.text, nickname: quote.source, seeded: true }));
}

function progress() {
  const range = document.documentElement.scrollHeight - innerHeight;
  return range > 0 ? Math.max(0, Math.min(1, scrollY / range)) : 0;
}

function showBubble(item) {
  const bubble = document.createElement("div");
  bubble.className = `danmaku-bubble${item.seeded ? " is-quote" : ""}`;
  bubble.style.setProperty("--danmaku-lane", String((activeBubbles * 2 + Math.abs(Number(item.id) || item.id.length)) % 6));
  const text = document.createElement("span");
  text.textContent = item.body;
  const author = document.createElement("small");
  author.textContent = item.seeded ? item.nickname : item.nickname || "访客";
  bubble.append(text, author);
  stage.append(bubble);
  activeBubbles += 1;
  bubble.addEventListener("animationend", () => {
    bubble.remove();
    activeBubbles = Math.max(0, activeBubbles - 1);
  }, { once: true });
  if (prefersReducedMotion.matches) setTimeout(() => bubble.remove(), 6500);
}

function playAtCurrentPosition() {
  const now = performance.now();
  if (!switcher.checked || now - lastPlayback < 450) return;
  const at = progress();
  const threshold = Math.max(0.006, Math.min(0.026, innerHeight / Math.max(document.documentElement.scrollHeight, 1) * 0.5));
  const ready = comments.filter(item => Math.abs(Number(item.anchor_ratio) - at) <= threshold && now - (playedAt.get(String(item.id)) || 0) > 7000);
  if (!ready.length) return;
  lastPlayback = now;
  for (const item of ready.slice(0, 2)) {
    playedAt.set(String(item.id), now);
    showBubble(item);
  }
  if (ready.length > 2) setTimeout(playAtCurrentPosition, 500);
}

function mergeComments(serverItems) {
  const byId = new Map([...pageQuotes(), ...serverItems].map(item => [String(item.id), item]));
  comments = [...byId.values()].sort((a, b) => Number(a.anchor_ratio) - Number(b.anchor_ratio));
  count.textContent = String(serverItems.length + pageQuotes().length);
  const eggList = $(".danmaku-easter-eggs ul", root);
  eggList.replaceChildren();
  for (const quote of pageQuotes()) {
    const item = document.createElement("li");
    item.textContent = `${quote.body} ${quote.source}`;
    eggList.append(item);
  }
  playAtCurrentPosition();
}

async function refresh() {
  try {
    const response = await fetch(`${apiEndpoint}?page=${encodeURIComponent(pageKey)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "连接失败");
    mergeComments(result.items || []);
    status.textContent = `本页 ${result.items.length} 条共创留言 · 约每 30 秒更新`;
  } catch (error) {
    status.textContent = error.message === "Failed to fetch" ? "共创留言暂时离线，稍后会自动重连" : error.message;
  }
}

launch.addEventListener("click", () => {
  const open = panel.hidden;
  panel.hidden = !open;
  launch.setAttribute("aria-expanded", String(open));
  if (open) message.focus();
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
    status.textContent = "留言已加入共创区，其他读者读到这里时会看到。";
    await refresh();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

let scrollFrame = 0;
addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    playAtCurrentPosition();
  });
}, { passive: true });
addEventListener("resize", playAtCurrentPosition, { passive: true });
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 30000);
