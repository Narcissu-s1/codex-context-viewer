# DSH Context 功能对齐清单

对照 Codex Context viewer v1.5.0（`25921ad`）与 [DSH Context 712e87e](https://github.com/bowenliang123/dsh-context/commit/712e87ef9ff2ab90a11e4d6467c80f0440840094)。

新增 Release **0** 个，基线后提交 **0** 个，待处理 **0** 项，过滤 **0** 条。

## 发布记录

基线 [v0.97.0](https://github.com/bowenliang123/dsh-context/releases/tag/v0.97.0) 之后没有新 Release。

## 移植判断

已核对的项目保留在下方，方便复查，不计入新增提交。

### 已对齐 · 给 Token 色带补上轮次分界

- [上游提交 d4a56cc](https://github.com/bowenliang123/dsh-context/commit/d4a56cc6661327bbafb9ec6e9cda015ef70e6667) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/stats.js)、[stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/stats.css)
- **依据**　两张统计卡按各自累计量生成轮次刻度，共用轮次与步数提示。
- **建议**　保留两条轴各自的比例。
- [x] **验收或复核**　5 轮演示显示 4 条分界，累计 200、400、600、1000 时分界为 20%、40%、60%。单轮、缺少轮次、零总量和重复位置均通过，累计量与点击跳转正常。

### 已对齐 · 改善系统提示词长段落和分块信息的可读性

- [上游提交 6cef392](https://github.com/bowenliang123/dsh-context/commit/6cef3922b63af90b56e0482b0103df96b17134d1) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/browser.css)
- **依据**　系统段落由外层统一滚动，名称可换行，步骤、Token 和增删标记分开显示。
- **建议**　保留普通工具输出的限高。
- [x] **验收或复核**　380px 和 920px 的深浅色界面均通过长段落、换行、搜索和分块/平铺、原文/Markdown 切换验证。

### 无需移植 · 特殊程序名与工具名的计数保护

- [上游提交 712e87e](https://github.com/bowenliang123/dsh-context/commit/712e87ef9ff2ab90a11e4d6467c80f0440840094) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/activity.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/25921adc1992e7455b4026955cbe72caefa1cbbf/plugins/context-lens/panel.js)
- **依据**　上游用普通对象累计名称时，constructor 等键可能读到继承属性并导致会话加载失败。本地 activity.js 的 programsOf 和 panel.js 的调用汇总使用 Map。
- **建议**　保留 Map。上游的缓存状态版本 52 属于 DSH 宿主，本地没有同一套持久化缓存。
- [x] **验收或复核**　用 constructor、toString、__proto__ 各重复两次，程序与工具汇总两次独立运行均返回数值 2。

清单按上游提交去重。待核对项的本地位置由路径匹配推测，需读差异后再做移植判断。
