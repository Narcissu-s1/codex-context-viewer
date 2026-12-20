# DSH Context 功能对齐清单

对照 Codex Context viewer v1.5.1（`30a21e9`）与 [DSH Context e0ab631](https://github.com/bowenliang123/dsh-context/commit/e0ab6310b3bc118d092eb5adc8e1921daf2ecd7f)。

新增 Release **0** 个，基线后提交 **0** 个，待处理 **0** 项，过滤 **0** 条。

## 发布记录

基线 [v0.97.0](https://github.com/bowenliang123/dsh-context/releases/tag/v0.97.0) 之后没有新 Release。

## 移植判断

已核对的项目保留在下方，方便复查，不计入新增提交。

### 已对齐 · 给 Token 色带补上轮次分界

- [上游提交 d4a56cc](https://github.com/bowenliang123/dsh-context/commit/d4a56cc6661327bbafb9ec6e9cda015ef70e6667) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/stats.js)、[stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/stats.css)
- **依据**　两张统计卡按各自累计量生成轮次刻度，共用轮次与步数提示。
- **建议**　保留两条轴各自的比例。
- [x] **验收或复核**　5 轮演示显示 4 条分界，累计 200、400、600、1000 时分界为 20%、40%、60%。单轮、缺少轮次、零总量和重复位置均通过，累计量与点击跳转正常。

### 已对齐 · 改善系统提示词长段落和分块信息的可读性

- [上游提交 6cef392](https://github.com/bowenliang123/dsh-context/commit/6cef3922b63af90b56e0482b0103df96b17134d1) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/browser.css)
- **依据**　系统段落由外层统一滚动，名称可换行，步骤、Token 和增删标记分开显示。
- **建议**　保留普通工具输出的限高。
- [x] **验收或复核**　380px 和 920px 的深浅色界面均通过长段落、换行、搜索和分块/平铺、原文/Markdown 切换验证。

### 已对齐 · 调整侧栏宽度时保持总览缩放位置

- [上游提交 a404290](https://github.com/bowenliang123/dsh-context/commit/a404290973bceb3c7e1b5604fd24e22b50b67ad4) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/timeline.js)
- **依据**　时间线按上次有效图宽和滚动位置恢复可见范围，忽略布局变化期间浏览器提前截断的位置。
- **建议**　保留最右端吸附，同步底部滑块。
- [x] **验收或复核**　已在 380、920、1160、1340px 窗口间切换，验证左端、中间、接近末尾和最右端。图表从 334px 拉宽至 454px 时，左端位置由 22.52% 变为 22.55%。

### 无需移植 · 特殊程序名与工具名的计数保护

- [上游提交 712e87e](https://github.com/bowenliang123/dsh-context/commit/712e87ef9ff2ab90a11e4d6467c80f0440840094) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/activity.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/panel.js)
- **依据**　上游用普通对象累计名称时，constructor 等键可能读到继承属性并导致会话加载失败。本地 activity.js 的 programsOf 和 panel.js 的调用汇总使用 Map。
- **建议**　保留 Map。上游的缓存状态版本 52 属于 DSH 宿主，本地没有同一套持久化缓存。
- [x] **验收或复核**　用 constructor、toString、__proto__ 各重复两次，程序与工具汇总两次独立运行均返回数值 2。

### 无需移植 · 按持久化版本复用 SQLite 概览缓存

- [上游提交 512e483](https://github.com/bowenliang123/dsh-context/commit/512e48333eaa9fdbf765eccf205e7ba4af7df6a5) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/service.mjs)
- **依据**　本地从会话文件读取数据，使用进程内缓存，没有 DSH 的 SQLite 持久化层。
- **建议**　保留现有缓存方式。
- [x] **验收或复核**　已核对 service.mjs 的数据来源和缓存生命周期。

### 无需移植 · 增强 SQLite 持久化兼容性

- [上游提交 e0ab631](https://github.com/bowenliang123/dsh-context/commit/e0ab6310b3bc118d092eb5adc8e1921daf2ecd7f) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/service.mjs)
- **依据**　本地从会话文件读取数据，使用进程内缓存，没有 DSH 的 SQLite 持久化层。
- **建议**　保留现有缓存方式。
- [x] **验收或复核**　已核对 service.mjs 的数据来源和缓存生命周期。

### 无需移植 · 新增开发临时文件清理脚本

- [上游提交 759f06a](https://github.com/bowenliang123/dsh-context/commit/759f06a02faf6f95dd189668735083bdaad6825d) · [web.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/web.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/mcp.mjs)
- **依据**　上游清理工具属于开发脚本，本地插件没有对应的临时进程状态文件。
- **建议**　不引入文件删除操作。
- [x] **验收或复核**　已检查插件启动入口和项目脚本，无相应清理需求。

### 无需移植 · 清理已退出进程的临时状态

- [上游提交 3991a0e](https://github.com/bowenliang123/dsh-context/commit/3991a0e662c43ae6089b7805f2f51d16c67e6c72) · [web.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/web.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/30a21e91f5e0466694db60acf7ed7ad8a11389cc/plugins/context-lens/mcp.mjs)
- **依据**　上游清理工具属于开发脚本，本地插件没有对应的临时进程状态文件。
- **建议**　不引入文件删除操作。
- [x] **验收或复核**　已检查插件启动入口和项目脚本，无相应清理需求。

清单按上游提交去重。待核对项的本地位置由路径匹配推测，需读差异后再做移植判断。
