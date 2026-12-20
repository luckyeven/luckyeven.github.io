# 具身智能笔记

[阅读笔记](https://luckyeven.github.io/) · [学习路线](https://luckyeven.github.io/#roadmap)

本站在本仓库维护。GitHub Pages 从 `main` 分支的 `docs/` 目录发布。修改后提交到 `main` 即会更新网站。

首页和学习路线在 `docs/index.html`、`docs/roadmap.js`。论文与开源项目笔记在 `docs/lessons/`，教材和部署课程在 `docs/book-notes.json` 和 `docs/deployment-course.json`。交互实验在 `docs/labs.js`。

弹幕播放和书摘在 `docs/danmaku.js`。读者留言由两页 HTML 的 `data-danmaku-api` 指向的服务保存。

## 工程实验与维护

- [虚拟机器人](https://luckyeven.github.io/read.html?course=twin#lab)采用固定骨盆、简化惯量和手设策略。关节日志可导入[双日志对照](https://luckyeven.github.io/read.html?course=acceptance#simulation)。内置的 25 / 60 ms 左膝例子在阈值 0.0001 rad 时，首次位置差异出现在 0.03 s。所有内置故障数据均为合成数据。
- [实验室](https://luckyeven.github.io/#labs)、[工具箱](https://luckyeven.github.io/#tools)与[故障排查](https://luckyeven.github.io/#cases)的索引在 `docs/engineering.js`。入口、搜索和恢复阅读位置分别见 `portal.js`、`catalog-ui.js`、`study-state.js`。新增论文时，在 `paper-labs.js` 核对公式与动画是否匹配。无匹配演示且有符号表时，普通论文页提供符号练习。
- 电机与控制、进阶课程、虚拟机器人、工具和故障案例分别见 `docs/` 下的 `mechanics`、`advanced`、`twin`、`toolkit` 和 `diagnose` 系列模块。文件解析在浏览器本地进行。ONNX 接口检查只读模型元数据。验证输出值时需另跑 Python 脚本。
- 首页的继续学习会恢复上次阅读的章节及部分实验设置。虚拟机器人还会重算上次的回放帧。文件、模型和日志不写入学习记录。

## 本地预览与复算

在仓库根目录执行 `python3 -m http.server 8080 --directory docs`，访问 `http://localhost:8080/`。以下命令使用 Node.js 24、Python 3.12 和 NumPy。DOM 测试使用独立目录内的 jsdom，只检查页面结构、公式和交互逻辑。

```sh
node --test tests/*.mjs
python3 docs/tests/test_bode_cross.py
python3 tests/test_policy_trace.py
python3 tests/test_verify_actor.py
npm install --prefix /tmp/notes-dom jsdom@26.1.0
NODE_PATH=/tmp/notes-dom/node_modules node tests/site-dom.cjs
```

按 `docs/examples/verify_actor.py` 文件开头的说明安装 PyTorch 和 ONNX 相关依赖后，用 `VERIFY_ACTOR_EXPORT=1 python3 tests/test_verify_actor.py` 验证 64 帧合成观测的导出结果。`tests/imu-scipy.py` 需要 SciPy，`tests/test_ankle_loop.py` 与 `tests/ankle-cross.py` 需要 MuJoCo。所有测试均可离线运行，无需连接机器人。
