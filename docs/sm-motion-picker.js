import {clips,release} from './motions/verified-index.js?v=674200';
import {seriesNames} from './motions/series.js?v=674200';
import {jointLabel} from './b93-names.js';
import {fps, fpsType, jointNames, samples} from './sm-motion-data.js?v=674200';

const repo = 'https://github.com/luckyeven/supermimic/blob/'+release.revision+'/data/b93_all_v5/';
const frameNames = ['首帧', '中间帧', '末帧'];
const rootFields = [
  ['root_pos_w', '基座位置', 'x, y, z', 'm'],
  ['root_quat_w', '基座姿态', 'w, x, y, z', ''],
  ['root_lin_vel_w', '线速度', 'x, y, z', 'm/s'],
  ['root_ang_vel_w', '角速度', 'x, y, z', 'rad/s']
];

function rawValues(clip, row, col) {
  const n = clip.count, j = jointNames.length;
  return `
    <dl class="mp-root">
      <div><dt>fps <span>标量 · ${fpsType[clip.id]}</span></dt><dd>${fps} Hz</dd></div>
      ${rootFields.map(([name, label, order, unit]) => `
        <div><dt>${name} <span>(${n}, ${row[name].length})</span></dt>
        <dd>${label} (${order})<br>[${row[name].join(', ')}] ${unit}</dd></div>`).join('')}
    </dl>
    <table>
      <caption>第 ${row.frame} 帧 · 按文件中的列顺序排列</caption>
      <thead><tr><th scope="col">joint_names<br>(${j},)</th>
        <th scope="col">joint_pos<br>(${n}, ${j}) · rad</th>
        <th scope="col">joint_vel<br>(${n}, ${j}) · rad/s</th></tr></thead>
      <tbody>${jointNames.map((name, i) => `
        <tr ${col === i ? 'aria-current="true"' : ''}>
          <th scope="row">[${i}] ${name.replaceAll('_', '_<wbr>')}</th>
          <td>${row.joint_pos[i]}</td><td>${row.joint_vel[i]}</td>
        </tr>`).join('')}</tbody>
    </table>`;
}

export function mountMotionPicker(host) {
  const groups = [...new Set(clips.map(c => c.series))];
  host.innerHTML = `
    <div class="sm-motion-picker">
      <div class="viz-head"><h2>选动作</h2><span>${groups.length} 组 · ${clips.length} 个动作</span></div>
      <div class="mp-selects">
        <label>分类<select data-motion-group><option value="">全部分类</option></select></label>
        <label>参考动作<select data-motion-clip></select></label>
      </div>
      <div class="mp-links">
        <span data-motion-meta></span>
        <a data-motion-github target="_blank" rel="noopener"></a>
        <a data-motion-replay target="_blank" rel="noopener">策略对比 ↗</a>
      </div>
      <div class="mp-sample">
        <div class="mp-timeline">
          <span>采样帧 <span>· 从 0 计数</span></span>
          <div class="mp-frames" role="group" aria-label="选择采样帧">

          </div>
        </div>
        <label>关节列<select data-motion-joint></select></label>
      </div>
      <div class="mp-values" aria-live="polite" aria-atomic="true"></div>
      <details data-motion-raw>
        <summary>查看 NPZ 的 8 个字段和当前帧数据</summary>
        <div class="mp-data"></div>
      </details>
    </div>`;

  const $ = selector => host.querySelector(selector);
  const group = $('[data-motion-group]'), motion = $('[data-motion-clip]');
  const joint = $('[data-motion-joint]'), raw = $('[data-motion-raw]');
  const timeline = $('.mp-frames');
  let buttons = [], clip, sampleIndex = 1;

  for (const series of groups) group.add(new Option(seriesNames[series], series));
  jointNames.forEach((name, i) => joint.add(new Option(`[${i}] ${jointLabel(name)}`, name)));
  joint.value = 'left_knee_pitch';

  function showFields() {
    if (raw.open) $('.mp-data').innerHTML = rawValues(clip, samples[clip.id][sampleIndex], joint.selectedIndex);
  }

  function readFrame() {
    const {id} = clip, row = samples[id][sampleIndex], col = joint.selectedIndex;
    const angle = row.joint_pos[col], speed = row.joint_vel[col];
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === sampleIndex)));
    $('.mp-values').innerHTML = `
      <div class="mp-ident"><span>${(row.frame / fps).toFixed(2)} s</span>
        <span>${joint.value}</span></div>
      <div><span>关节角</span><strong>${(angle * 180 / Math.PI).toFixed(2)}°</strong>
        <span>${angle} rad</span></div>
      <div><span>角速度</span><strong>${(speed * 180 / Math.PI).toFixed(2)}°/s</strong>
        <span>${speed} rad/s</span></div>`;
    showFields();
    host.dispatchEvent(new CustomEvent('motion-sample', {
      bubbles: true, detail: {id, frame: row.frame, joint: joint.value}
    }));
  }

  function selectMotion() {
    clip = clips.find(c => c.id === motion.value);
    const id = encodeURIComponent(clip.id);
    $('[data-motion-meta]').textContent = `${clip.count} 帧 · ${fps} Hz · ${((clip.count - 1) / fps).toFixed(2)} s`;
    const file = $('[data-motion-github]');
    file.href = repo + id + '.npz';
    file.textContent = `GitHub · ${clip.id}.npz ↗`;
    $('[data-motion-replay]').href = 'replay.html?clip=' + id;
    const names = clip.id === 'L01' ? ['首帧', '算例', '中间帧', '末帧'] : frameNames;
    const previous = buttons[sampleIndex]?.dataset.label;
    sampleIndex = Math.max(0, names.indexOf(previous));
    if (!previous || !names.includes(previous)) sampleIndex = 1;
    buttons = samples[clip.id].map(({frame}, i) => {
      const b = document.createElement('button'), value = document.createElement('strong');
      b.type = 'button'; b.dataset.motionFrame = String(frame);
      b.dataset.label = names[i]; value.textContent = frame;
      b.append(names[i], value);
      b.onclick = () => { sampleIndex = i; readFrame(); };
      return b;
    });
    timeline.replaceChildren(...buttons);
    readFrame();
  }

  function selectGroup() {
    const previous = motion.value || 'L01';
    motion.replaceChildren();
    for (const series of groups) {
      if (group.value && series !== group.value) continue;
      const section = document.createElement('optgroup');
      section.label = seriesNames[series];
      for (const c of clips.filter(c => c.series === series)) {
        const title = /^[A-Z]\d{2}$/.test(c.id) ? c.title + ' · ' + c.id : c.title;
        section.append(new Option(title, c.id));
      }
      motion.append(section);
    }
    motion.value = previous;
    if (motion.selectedIndex < 0) motion.selectedIndex = 0;
    selectMotion();
  }

  group.onchange = selectGroup;
  motion.onchange = selectMotion;
  joint.onchange = readFrame;
  raw.ontoggle = showFields;
  selectGroup();
}
