# DSH Context 功能对齐清单

对照 Codex Context viewer v1.14.0（`1c187dc`）与 [DSH Context e0ab631 至 af44b2e](https://github.com/bowenliang123/dsh-context/compare/e0ab6310b3bc118d092eb5adc8e1921daf2ecd7f...af44b2e057c33d01b365f73f08bf7be78cdfab22)。

新增 Release **11** 个，基线后提交 **185** 个，待处理 **6** 项，过滤 **28** 条。

## 发布记录

### [<code>v0.98.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.98.0) · 正式版 · 2026-12-21

- <code>The Fleet tab added a Fleet File Activity card</code>
- <code>DeepSeek-family models fall back to official DeepSeek rates</code>
- <code>The Token Stats strip marks turn boundaries</code>
- <code>Context tooltips show the step duration beside the step count</code>
- <code>Context views keep their live fold between agent events</code>
- <code>SQLite sessions reuse their overview cache rows</code>
- <code>Sessions with tool or program names like `constructor` open again</code>
- <code>The zoomed context timeline keeps its scroll position across resizes</code>
- <code>System prompt blocks are easier to read</code>
- <code>Tooling only, no user-facing behaviour change — lint and typecheck moved to Bun, TypeScript 7.1.2, plus `pnpm cleantmp` and `pnpm jsdelivr:purge` scripts</code>
- <code>Node is the declared development runtime</code>

### [<code>v0.99.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.99.0) · 正式版 · 2026-12-22

- <code>The Fleet tab added a Context Added &amp; Usage card</code>
- <code>The context increment card keeps its data through background refreshes</code>
- <code>Development dependencies refreshed</code>
- <code>The check gate auto-fixes lint findings</code>

### [<code>v0.99.1</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.99.1) · 正式版 · 2026-12-23

- <code>Context timeline flags show Timeline plugin task-tree milestones</code>
- <code>Long-session Context tab refreshes no longer cluster into UI stalls</code>
- <code>DeepSeek-family cost estimates prefer official DeepSeek rates and peak pricing</code>
- <code>Fleet Timeline card (formerly Context Added &amp; Usage) layout and flag tooltips polished</code>
- <code>Test, typecheck, format, and lint toolchain moved to Bun 1.5</code>
- <code>Check gate and maintenance scripts streamlined</code>

### [<code>v0.100.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.100.0) · 正式版 · 2026-12-25

- <code>Complete overhaul of Skill and Skill Catalog in Context Browser — how loaded skills and skill catalog updates render is rebuilt from the ground up: structured catalog entries, a dedicated skill detail view, and first-class Raw/Catalog and Markdown/Raw switching with search.</code>
- <code>Fleet performance overhaul and smarter Timeline flags — Fleet Timeline replaces up to 72 concurrent per-agent cold reads with one bounded batch pipeline for faster, reliable loading on large fleets, while flags gain direction-aware colors, clearer hover states, and predictable click/Esc selection.</code>
- <code>Complete display overhaul for Skill and Skill Catalog in Context Browser</code>
- <code>Keyboard shortcut to open the context sidebar</code>
- <code>Fleet Timeline performance and scalability overhaul on large agent families</code>
- <code>PTC tool-call statistics count inner calls and separate program carriers</code>
- <code>Source chips for tools registered through `ctx.tools.include`</code>
- <code>Fleet Timeline flag visual and interaction upgrade</code>
- <code>Increment outlines and overview card polish</code>
- <code>Compatibility verification staged on DSH `0.3.0-rc.5`</code>
- <code>Client styles stay fresh across hot reloads on both module-loader generations</code>
- <code>Build and dependency maintenance</code>
- <code>build: switch build and watch from tsdown to bun build</code>
- <code>build: drop host .d.ts generation and npm publishing</code>

### [<code>v0.100.1</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.100.1) · 正式版 · 2026-12-25

- <code>Support for DSH `0.4.0-alpha.1+` and fix for #336 — Context history content and header loading work again on DSH `0.4.0-alpha.1` (resolving [#336](https://github.com/bowenliang123/dsh-context/issues/336)), and `0.4.0-alpha.1+` is now officially declared and tested in the compatibility matrix alongside all previously supported lines.</code>
- <code>More reliable Fleet and pricing reads — fleet-series, snapshot, and heads routes pick up `sessionPersistence` even when it activates after route mount, and token estimation never produces `NaN` from non-string block fields.</code>
- <code>Synchronized fade-in for token and timing strips</code>
- <code>Support DSH `0.4.0-alpha.1+` and restore history context content and header loading</code>
- <code>Resolve `sessionPersistence` per read on fleet-series, snapshot, and heads routes</code>
- <code>Guard non-string content block fields from `NaN` token estimates</code>
- <code>Add `pnpm webdev` for a local dsh source checkout</code>
- <code>Disable bracket spacing to shrink source</code>
- <code>data(recoms): add cheso sponsor</code>

### [<code>v0.101.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.101.0) · 正式版 · 2026-12-27

- <code>Adapted to DSH `0.4.0-rc.1` — `0.4.0-rc.1` (Cordis `4.3.0`) is now the staged and pinned `0.4` baseline in place of the `0.4.0` alpha tags, `engines.dsh` and peer ranges declare `&gt;=0.4.0-rc.1` with all alpha tokens removed, and fold, history, compaction, and client seams are verified across all five pinned RCs (`0.2.0-rc.2`, `0.2.1-rc.2`, `0.2.2-rc.1`, `0.3.0-rc.5`, `0.4.0-rc.1`).</code>
- <code>Split step-delta bars on the Session panel context card — rising category bars on the Session panel context card are now split into their constituent per-step blocks in chronological order (oldest at the bottom, newest on top) with 0.5px hairline gaps, matched on step-granularity Timeline DNA bars and backed by more accurate injected-content hover tips.</code>
- <code>Desktop stability and faster large-session backfill — route action and error responses now cancel their bodies to stop the Electron `/dev/shm` shared-memory leak behind white blocks and freezes</code>
- <code>DSH `0.4.0-rc.1` baseline and compatibility alignment</code>
- <code>Session panel context card bars split into chronological step blocks</code>
- <code>Generation-aware compaction reserve policy from the host</code>
- <code>Cancel route action and error response bodies to stop Electron renderer SHM/FD leaks</code>
- <code>Faster and durable cold backfill for large sessions, with complete overview rows</code>
- <code>Harden fold and parsing against extreme numbers and prototype-chain keys</code>
- <code>Consume `/context` token before opening modal and guard stray Enter</code>
- <code>Open fleet lane sessions on their main Context tab</code>
- <code>Address workspace file previews by absolute path</code>
- <code>Keep code fence banners from covering the prompt toolbar</code>
- <code>Show estimated tokens on system prompt block footers</code>
- <code>Remove obsolete cache-row sweep and legacy registry test double</code>
- <code>Clarify watch build logs</code>
- <code>data(recoms): remove powercontext sponsor</code>

### [<code>v0.101.1</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.101.1) · 正式版 · 2026-12-27

- <code>Timeline Delta details now show request usage — selecting a request in Timeline Delta mode keeps its actual prompt and output tokens, cache hit rate, output speed, and active time visible next to the net delta.</code>
- <code>Linked hover across swimlanes and Fleet Timeline — hovering a cross-agent record spotlights its hop and shows a full tooltip, and hovering either the record or a Fleet Timeline flag highlights the matching counterpart without changing selection or filters.</code>
- <code>System prompt blocks are zebra-striped — alternating block backgrounds make long system prompts easier to scan, while changed blocks keep their accent highlight.</code>
- <code>Zebra-striped system prompt blocks</code>
- <code>Show usage metrics in Timeline delta detail</code>
- <code>Linked hover for Cross-Agent Collaboration and Fleet Timeline</code>
- <code>Hover highlight for zebra-striped tally rows</code>
- <code>Primary label color for Context Browser category percentages</code>
- <code>Unified Output Speed terminology</code>
- <code>Refreshed Update plugin wizard screenshot</code>

### [<code>v0.101.2</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.101.2) · 正式版 · 2026-12-28

- <code>Token Stats donut ring closes the unattributed segment — the unattributed arc and its legend dot now use a defined theme color, so the ring no longer shows a gap in the app or web.</code>
- <code>Paint the unattributed token ring segment with a defined theme color</code>

### [<code>v0.101.3</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.101.3) · 正式版 · 2026-12-29

- <code>`apply_patch` now counts in File Activity — DSH&#x27;s built-in `apply_patch` tool is now tracked alongside `write`/`edit` (resolving [#345](https://github.com/bowenliang123/dsh-context/issues/345)), with per-segment file records and safer handling of stopped or partial patches.</code>
- <code>Clearer, faster filter chips and linked stat hover — filter chips switch instantly with solid selected fills, re-clicking an active event chip resets to All, and Context Insights stat cards now link hover highlights across cards.</code>
- <code>Clear event kind filter by re-clicking its chip</code>
- <code>Cross-card stats hover linking on Context Insights</code>
- <code>Count `apply_patch` in File Activity</code>
- <code>Pass result `meta` to nested PTC file-op folding</code>
- <code>Solid selected fills and instant switching on filter chips</code>
- <code>Correct text colors on selected Inject and Write chips</code>
- <code>Clear stats hover when pointer moves into blank areas</code>
- <code>Slimmer token and timing strips</code>
- <code>Clearer Chinese label for block counts</code>
- <code>Faster test suite and parallel compat matrix</code>

### [<code>v0.102.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.102.0) · 正式版 · 2026-12-31

- <code>Adapted to DSH 0.4.1&#x27;s `run_code`-only default mode — Context Browser now surfaces second-layer tools across its categories: Tool Schemas lists inner SDK tool definitions with source badges and per-category inner tool counts, results expand nested PTC tool calls, and collapsed browser/assistant rows and program blocks show linked inner tool chips.</code>
- <code>Accurate tool source attribution from live registrations</code>
- <code>Inner SDK prefetch retry</code>
- <code>Fleet Timeline clarity — Hovering a minute column highlights it, valued agents are prioritized, and minute ledger rows are easier to read.</code>
- <code>Context Browser: inner SDK tool definitions</code>
- <code>Context Browser: inner tool counts and source badges</code>
- <code>Context Browser: nested PTC tool calls in results</code>
- <code>Collapsed rows and program blocks</code>
- <code>Live tool attribution</code>
- <code>Fleet Timeline minute hover</code>
- <code>Valued agents first</code>
- <code>Retry failed inner SDK prefetch</code>
- <code>Zero line deltas for zero-write `apply_patch` refusals</code>
- <code>Dark-mode card title dividers</code>
- <code>Prompt code blocks</code>
- <code>Cursor affordances</code>
- <code>Simplified inner tool and PTC result views</code>
- <code>data(recoms): add modelflare sponsor</code>

### [<code>v0.103.0</code>](https://github.com/bowenliang123/dsh-context/releases/tag/v0.103.0) · 正式版 · 2026-12-31

- <code>PTC-loaded skills now appear in the Context Browser — Skills loaded by inner `tools.skill` calls inside `run_code` programs show up in the Skills category with loaded badges, a tag naming the loading tool, and a Partial marker when only part of the skill instructions is present in the outer result.</code>
- <code>New Fleet Agent Network default filter setting — Fleet · Default Agent Network Filter (All / Running, default All) in the Context settings card controls how the Fleet tab&#x27;s Agent Network filter starts; toggling the filter in the view still applies for the current view.</code>
- <code>Fleet: default Agent Network filter setting</code>
- <code>Watch artifacts: watcher PID header</code>
- <code>Context Browser: show PTC-loaded skills</code>
- <code>Settings: view default rows follow view order</code>
- <code>Tests: offline recom stub</code>


## 移植判断

已核对的项目保留在下方，方便复查，不计入新增提交。

### 已对齐 · 团队文件活动汇总

- [上游提交 5a80e44](https://github.com/bowenliang123/dsh-context/commit/5a80e44ec7248f1a118066d7a6e5a9908072def2) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)、[activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)
- **依据**　复用委派树，按工作目录和路径合并操作，跳过继承记录。选中历史步骤时按时间对齐其他线程。
- **建议**　保留 Codex 日志适配和单会话入口。
- [x] **验收或复核**　20 个线程共 1,255 条文件记录逐条核对请求索引及路径，模拟双线程检查合并与历史截断。

### 已对齐 · 按需加载团队文件活动

- [上游提交 e734a85](https://github.com/bowenliang123/dsh-context/commit/e734a85599d38f1167fb95d61addd907f8799460) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)、[bridge.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/bridge.js)、[web.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/web.mjs)
- **依据**　可见时使用轻量提取，不分词。按线程版本复用结果，限制缓存并支持失败重试。网页支持中止，内嵌面板停止后续派发并忽略过期响应。
- **建议**　保留 Codex 日志适配和单会话入口。
- [x] **验收或复核**　模拟 19 个子线程中一个读取失败，重试仅增加一次文件查询，所有线程恢复。

### 已对齐 · 侧栏文件预览（历史日志适配）

- [上游提交 cf1122e](https://github.com/bowenliang123/dsh-context/commit/cf1122eacfb420c0bcb62452fa4734b59e44b35d) · [panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)、[activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　在面板内展示当时的命令返回或补丁，保留来源请求跳转。不打开磁盘当前版本。
- **建议**　保留 Codex 日志适配和单会话入口。
- [x] **验收或复核**　网页与 380px 深色内嵌测试均可打开预览，文件列表和会话概览不携带预览正文。

### 已对齐 · 历史详情版本隔离

- [上游提交 70e5ca1](https://github.com/bowenliang123/dsh-context/commit/70e5ca1a534f3dd4c60008463d04016e198b6b81) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　命中旧快照时读取原记录，淘汰后核对版本。
- **建议**　沿用当前实现。
- [x] **验收或复核**　历史测试覆盖原路径改写、缓存淘汰和子线程追加。

### 已对齐 · 文件操作的 Agent 归属和筛选

- [上游提交 9959af4](https://github.com/bowenliang123/dsh-context/commit/9959af418f178a66325cba70a6338288fb995276) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)、[activity.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.css)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)
- **依据**　提供 Agent 搜索、多选、来源标签和跨会话请求定位。
- **建议**　保留 Codex 日志适配和单会话入口。
- [x] **验收或复核**　380px 真实会话筛选子线程后，成功跳到来源请求及下一步工具返回。

### 已对齐 · 步骤详情与计时

- [上游提交 6dfda3d](https://github.com/bowenliang123/dsh-context/commit/6dfda3d98511fcfca81f0caafdddb1fc08f90b1f) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[stats.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.mjs)
- **依据**　保留输入、输出、缓存、速度与变化值。
- **建议**　沿用当前实现。
- [x] **验收或复核**　核对单步耗时、零值和未知值。

### 已对齐 · 按成员展开输入增量

- [上游提交 78a650f](https://github.com/bowenliang123/dsh-context/commit/78a650f5684045019a726af73843d3404020e42d) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[pulse-model.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse-model.mjs)
- **依据**　按节点独立取正差，其他成员轨可展开。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 样本中分层与合并轨一致，累计用量仍在团队统计中查看。

### 已对齐 · 团队时间与标题

- [上游提交 c2fa5d7](https://github.com/bowenliang123/dsh-context/commit/c2fa5d7679f3ff112456369a28245f9e6ce80c22) · [pulse-model.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse-model.mjs)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　活跃时间取并集，自然时间保留空档。
- **建议**　沿用当前实现。
- [x] **验收或复核**　覆盖并发重叠、跨轮间隙与单节点。

### 已对齐 · 团队时间线边界与对齐

- [上游提交 dd208a7](https://github.com/bowenliang123/dsh-context/commit/dd208a7a14b259aa148349e43a916dc519a9502c) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　保留本地网格结构及独立、统一两种刻度。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 在 380 和 920px 验证首尾格与双轨零线，边界误差 0px。

### 已对齐 · 团队刷新与按需读取

- [上游提交 bf6546f](https://github.com/bowenliang123/dsh-context/commit/bf6546f63d16e023ce2747e5883afc4cd996086d) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)
- **依据**　前端合并请求，按成员读取，刷新失败时保留旧图。
- **建议**　沿用当前实现。
- [x] **验收或复核**　核对版本变化、失败重试及旧图保留。

### 已对齐 · 团队时间与标题

- [上游提交 09d8c94](https://github.com/bowenliang123/dsh-context/commit/09d8c945a3497e97f6f6d55c7f7807cd6c6159f2) · [pulse-model.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse-model.mjs)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　活跃时间取并集，自然时间保留空档。
- **建议**　沿用当前实现。
- [x] **验收或复核**　覆盖并发重叠、跨轮间隙与单节点。

### 已对齐 · 计划里程碑

- [上游提交 ce52298](https://github.com/bowenliang123/dsh-context/commit/ce522983b690117e1698e4686d0caaeee4517d9e) · [analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　按确认成功的计划更新生成里程碑。
- **建议**　沿用当前实现。
- [x] **验收或复核**　失败、重放及未确认记录不重复计入。

### 已对齐 · 团队时间与标题

- [上游提交 2178c51](https://github.com/bowenliang123/dsh-context/commit/2178c5169fd07ffbee0c94eb6720d986b7ce1a32) · [pulse-model.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse-model.mjs)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　活跃时间取并集，自然时间保留空档。
- **建议**　沿用当前实现。
- [x] **验收或复核**　覆盖并发重叠、跨轮间隙与单节点。

### 已对齐 · 团队时间与标题

- [上游提交 7254fc8](https://github.com/bowenliang123/dsh-context/commit/7254fc802cf3de746c86c632b11cea7c65326a98) · [pulse-model.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse-model.mjs)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　活跃时间取并集，自然时间保留空档。
- **建议**　沿用当前实现。
- [x] **验收或复核**　覆盖并发重叠、跨轮间隙与单节点。

### 已对齐 · 团队时间线边界与对齐

- [上游提交 36ebce0](https://github.com/bowenliang123/dsh-context/commit/36ebce0541aea2bd9e1d4ba55b1e9fc1570704fe) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　保留本地网格结构及独立、统一两种刻度。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 在 380 和 920px 验证首尾格与双轨零线，边界误差 0px。

### 已对齐 · 团队时间线边界与对齐

- [上游提交 14f89c1](https://github.com/bowenliang123/dsh-context/commit/14f89c118745721c7c22679a4314091b6cabf064) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　保留本地网格结构及独立、统一两种刻度。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 在 380 和 920px 验证首尾格与双轨零线，边界误差 0px。

### 已对齐 · 历史详情版本隔离

- [上游提交 911c626](https://github.com/bowenliang123/dsh-context/commit/911c626ab35ac4812eb696d57bafe280da452cbf) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　命中旧快照时读取原记录，淘汰后核对版本。
- **建议**　沿用当前实现。
- [x] **验收或复核**　历史测试覆盖原路径改写、缓存淘汰和子线程追加。

### 已对齐 · 同版本并发读取

- [上游提交 78f3f8d](https://github.com/bowenliang123/dsh-context/commit/78f3f8d76d41fe349d21eaa41bfb25c3416ed68d) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　03f9491 按包含会话 ID 的版本合并在途分析，完成后仅缓存当前会话。
- **建议**　沿用当前实现。
- [x] **验收或复核**　A/B/A 下普通、ZST 和多文件三类样本中，A 的每个文件都只扫描一次。

### 已对齐 · 团队时间线边界与对齐

- [上游提交 2386b0b](https://github.com/bowenliang123/dsh-context/commit/2386b0bcaaa935119f6648465b76264fe5bff7e2) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　保留本地网格结构及独立、统一两种刻度。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 在 380 和 920px 验证首尾格与双轨零线，边界误差 0px。

### 已对齐 · 团队事件双向定位

- [上游提交 59aafe0](https://github.com/bowenliang123/dsh-context/commit/59aafe04afe77eb7ac0f340decf46e56b42fe056) · [network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)、[network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　委派、回报和完成分开记录，时间线可固定事件并联动成员。
- **建议**　沿用当前实现。
- [x] **验收或复核**　重放去重，单独的完成记录不推断为回报。

### 已对齐 · Skill 浏览和证据

- [上游提交 9ff6016](https://github.com/bowenliang123/dsh-context/commit/9ff601609a93d9446acae7915a5df1efa21b8738) · [skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　保留搜索、原文、来源及命中统计。
- **建议**　沿用当前实现。
- [x] **验收或复核**　按来源筛选并核对旧请求快照。

### 已对齐 · Skill 来源及历史正文定位

- [上游提交 3085c96](https://github.com/bowenliang123/dsh-context/commit/3085c963c1c0cd3dcb352345189a9198535c183d) · [skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　按提供方和证据区分目录，正文来自历史输入。
- **建议**　沿用当前实现。
- [x] **验收或复核**　同名不同来源可区分，未来读取不改写旧请求。

### 已对齐 · Skill 浏览和证据

- [上游提交 fab8472](https://github.com/bowenliang123/dsh-context/commit/fab8472a180b74ba81d8a7265ba2d2c9d8f4dac1) · [skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　保留搜索、原文、来源及命中统计。
- **建议**　沿用当前实现。
- [x] **验收或复核**　按来源筛选并核对旧请求快照。

### 已对齐 · Skill 来源及历史正文定位

- [上游提交 4f6b150](https://github.com/bowenliang123/dsh-context/commit/4f6b1506cf3e7f483e33210f3fa34cd4e7cadf29) · [skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　按提供方和证据区分目录，正文来自历史输入。
- **建议**　沿用当前实现。
- [x] **验收或复核**　同名不同来源可区分，未来读取不改写旧请求。

### 已对齐 · 派发与工具归属

- [上游提交 425492e](https://github.com/bowenliang123/dsh-context/commit/425492e3dc22b5b805b3aff04f7ae0940f6181c6) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)
- **依据**　按调用 ID 结算，分别记录应用、插件及 MCP 来源。
- **建议**　沿用当前实现。
- [x] **验收或复核**　同名不同 ID 分开，同一次派发的不同来源不叠加。

### 已对齐 · 派发与工具归属

- [上游提交 bcf32fb](https://github.com/bowenliang123/dsh-context/commit/bcf32fbd2d78bd032a6f478d254b8b2e42adec77) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)
- **依据**　按调用 ID 结算，分别记录应用、插件及 MCP 来源。
- **建议**　沿用当前实现。
- [x] **验收或复核**　同名不同 ID 分开，同一次派发的不同来源不叠加。

### 已对齐 · Skill 浏览和证据

- [上游提交 00e1cf6](https://github.com/bowenliang123/dsh-context/commit/00e1cf610a680857c9a0e561a04338500b024d32) · [skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　保留搜索、原文、来源及命中统计。
- **建议**　沿用当前实现。
- [x] **验收或复核**　按来源筛选并核对旧请求快照。

### 已对齐 · 团队时间线边界与对齐

- [上游提交 d6a29c8](https://github.com/bowenliang123/dsh-context/commit/d6a29c8cf17e00ed1080615f15de50a980007c1d) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　保留本地网格结构及独立、统一两种刻度。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R1 在 380 和 920px 验证首尾格与双轨零线，边界误差 0px。

### 已对齐 · 统计悬停层次

- [上游提交 0fe6a5b](https://github.com/bowenliang123/dsh-context/commit/0fe6a5b144871cd0c8d2746adac7014610f6e7d4) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)、[stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.css)
- **依据**　直接指向与跨卡关联的项目分别着色。
- **建议**　沿用当前实现。
- [x] **验收或复核**　检查工具、思考与回复的联动及移焦清除。

### 已对齐 · 团队刷新与按需读取

- [上游提交 6e58650](https://github.com/bowenliang123/dsh-context/commit/6e5865031f45998d5abc8847481e444757a8ee3d) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)
- **依据**　前端合并请求，按成员读取，刷新失败时保留旧图。
- **建议**　沿用当前实现。
- [x] **验收或复核**　核对版本变化、失败重试及旧图保留。

### 已对齐 · 团队事件双向定位

- [上游提交 3205be0](https://github.com/bowenliang123/dsh-context/commit/3205be040426f1434f0278dcb5c5b07e63408795) · [network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)、[network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　委派、回报和完成分开记录，时间线可固定事件并联动成员。
- **建议**　沿用当前实现。
- [x] **验收或复核**　重放去重，单独的完成记录不推断为回报。

### 已对齐 · 异常正文按块隔离

- [上游提交 1ae0f30](https://github.com/bowenliang123/dsh-context/commit/1ae0f3035cc78a1bcbf79786955c61e034312aad) · [context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　无法解析的内容保留原位置，分词跳过未知文本。
- **建议**　沿用当前实现。
- [x] **验收或复核**　异常块前后文本与图片仍可查看，用量不变。

### 已对齐 · 未归因颜色与色带动画

- [上游提交 9101aa7](https://github.com/bowenliang123/dsh-context/commit/9101aa7d0bdef217dbb8012b378d7aaf17423de1) · [stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.css)、[stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)
- **依据**　已有未归因颜色及减少动画处理。
- **建议**　沿用当前实现。
- [x] **验收或复核**　检查未归因段和减少动画模式。

### 已对齐 · 工作区路径与预览

- [上游提交 5f17324](https://github.com/bowenliang123/dsh-context/commit/5f17324d699211fcb995c0b85a45f41010921d69) · [activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　按工作目录解析路径，历史内容从日志获取。
- **建议**　沿用当前实现。
- [x] **验收或复核**　同名不同工作区区分，子会话追加时核对版本。

### 已对齐 · 团队事件双向定位

- [上游提交 17f51c7](https://github.com/bowenliang123/dsh-context/commit/17f51c78345d02b5a87d9e778cd28877d7f52136) · [network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)、[network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　委派、回报和完成分开记录，时间线可固定事件并联动成员。
- **建议**　沿用当前实现。
- [x] **验收或复核**　重放去重，单独的完成记录不推断为回报。

### 已对齐 · 同一步的多项事件

- [上游提交 ad98221](https://github.com/bowenliang123/dsh-context/commit/ad98221b46ab34e4b907e744c9a8916ac0d7b54d) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　按事件类型预览，支持展开及跳转到原步。
- **建议**　沿用当前实现。
- [x] **验收或复核**　检查多项注入、压缩并存及超过四项的提示。

### 已对齐 · 逐步 DNA 增量

- [上游提交 0eae118](https://github.com/bowenliang123/dsh-context/commit/0eae1186a2ed5f67d43d7e82e5974541eab192ef) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　同一轨道按加入顺序绘制新增片段，边界不可靠时显示净差。
- **建议**　沿用当前实现。
- [x] **验收或复核**　A/B/A 保留顺序，压缩换轨不产生虚假增量。

### 已对齐 · 逐步 DNA 增量

- [上游提交 f88ce4a](https://github.com/bowenliang123/dsh-context/commit/f88ce4ad227dd5ba1505f3c500177a534e8b88e4) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　同一轨道按加入顺序绘制新增片段，边界不可靠时显示净差。
- **建议**　沿用当前实现。
- [x] **验收或复核**　A/B/A 保留顺序，压缩换轨不产生虚假增量。

### 已对齐 · 单会话与团队用量校验

- [上游提交 04d414a](https://github.com/bowenliang123/dsh-context/commit/04d414a1e8902aeb137e67e58cdc3d6e10ab8380) · [team-metrics.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team-metrics.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)
- **依据**　两条路径共用字段校验。595da8f 补齐不同响应 ID 的旧格式记录。
- **建议**　沿用当前实现。
- [x] **验收或复核**　越界分项按未知处理。混合样本两处均为 2 步、31 Token，镜像不重复。

### 已对齐 · 提示词估值与增删状态

- [上游提交 3bca515](https://github.com/bowenliang123/dsh-context/commit/3bca5159c52a3f17010bfb8c08845a538be9560b) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　在比对时保留 Token 估值、增加和移除标记。
- **建议**　沿用当前实现。
- [x] **验收或复核**　切换分块和搜索时增删高亮优先。

### 已对齐 · 系统提示词长段落与搜索

- [上游提交 cc935e2](https://github.com/bowenliang123/dsh-context/commit/cc935e2ce2531925d8491cbb6777cbd5923785d2) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)
- **依据**　外层统一滚动，工具栏和分块标题保留可见范围。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R4 验证 60 行代码、搜索、平铺与分块、原文与 Markdown 切换。

### 已对齐 · 系统分块与分类占比

- [上游提交 d4981ad](https://github.com/bowenliang123/dsh-context/commit/d4981addbf7e8bd6ac6d56ae296a6ab34ea0d718) · [browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　51f98f1 按筛选后可见段交替着色，分类百分比使用正文色。
- **建议**　沿用当前实现。
- [x] **验收或复核**　只命中第 1、3 段时底色交替，定位和增删高亮保留。

### 已对齐 · 系统分块与分类占比

- [上游提交 55edfea](https://github.com/bowenliang123/dsh-context/commit/55edfea196b1021d1e2b796899f0ebb8bc435c03) · [browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　51f98f1 按筛选后可见段交替着色，分类百分比使用正文色。
- **建议**　沿用当前实现。
- [x] **验收或复核**　只命中第 1、3 段时底色交替，定位和增删高亮保留。

### 已对齐 · 步骤详情与计时

- [上游提交 eba964f](https://github.com/bowenliang123/dsh-context/commit/eba964fdbdf74e859bb5c2937d589da563a916ce) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[stats.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.mjs)
- **依据**　保留输入、输出、缓存、速度与变化值。
- **建议**　沿用当前实现。
- [x] **验收或复核**　核对单步耗时、零值和未知值。

### 已对齐 · 输出速度术语

- [上游提交 3b3b6ec](https://github.com/bowenliang123/dsh-context/commit/3b3b6ecc19c50dba4f4ff8fc580d9d01b34ab428) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)、[stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)、[index.html](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/index.html)
- **依据**　区分输出速度与平均输出速度，保留含等待时间的说明。
- **建议**　沿用当前实现。
- [x] **验收或复核**　无有效时长时不产生虚假速度。

### 已对齐 · 团队事件双向定位

- [上游提交 67ff9d5](https://github.com/bowenliang123/dsh-context/commit/67ff9d557281bacd714b53196b7038b97faaa0de) · [network.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.mjs)、[network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)
- **依据**　委派、回报和完成分开记录，时间线可固定事件并联动成员。
- **建议**　沿用当前实现。
- [x] **验收或复核**　重放去重，单独的完成记录不推断为回报。

### 已对齐 · 未归因颜色与色带动画

- [上游提交 96587ce](https://github.com/bowenliang123/dsh-context/commit/96587cecbe89cecd9e4cbe08fd8cb07f775467a4) · [stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.css)、[stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)
- **依据**　已有未归因颜色及减少动画处理。
- **建议**　沿用当前实现。
- [x] **验收或复核**　检查未归因段和减少动画模式。

### 已对齐 · 空白区域清除联动

- [上游提交 9b42b2c](https://github.com/bowenliang123/dsh-context/commit/9b42b2cd62ccdf2e2569fe532420f858313e805b) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)
- **依据**　指针离开命中区域或焦点移出时清除统计高亮。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R5 已验证图例行间、圆心、色带及键盘移焦，固定步骤保持。

### 已对齐 · 程序内派发的文件操作

- [上游提交 357e7c8](https://github.com/bowenliang123/dsh-context/commit/357e7c86c1b5e0f535b5510dcda69310d8cd1849) · [activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)
- **依据**　抽查的 Codex 执行项无 DSH 的 meta，沿用结构化命令与输出命中证据。
- **建议**　沿用当前实现。
- [x] **验收或复核**　直接与程序内读取和搜索的路径、命中数一致。精确读取窗口无来源，不推断。

### 已对齐 · 补丁文件活动与历史预览

- [上游提交 c90b1a1](https://github.com/bowenliang123/dsh-context/commit/c90b1a152ffe8311617a859d6fc32a1021f379e9) · [patch.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/patch.mjs)、[activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)、[activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　758ad44 优先使用结构化文件变更，按调用 ID 补齐迟到结果。
- **建议**　沿用当前实现。
- [x] **验收或复核**　多文件、移动、部分完成、失败、重放、跨步骤和续读测试通过。

### 已对齐 · 普通标题光标

- [上游提交 7279a58](https://github.com/bowenliang123/dsh-context/commit/7279a58327f0f489fba1b922ae09d3f2445bbb7b) · [panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)
- **依据**　普通卡片标题使用默认箭头，可操作按钮及禁用态沿用各自样式。
- **建议**　保留当前实现。
- [x] **验收或复核**　检查标题、按钮和不可用项。

### 已对齐 · 程序参数与返回中的实际派发

- [上游提交 361c25f](https://github.com/bowenliang123/dsh-context/commit/361c25f22f32d68aa180c596c816219a35cc44a3) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[media.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/media.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　按外层调用和执行项关联。折叠时分组显示名称、次数和失败数，展开后分段读取指定执行项。脚本线索单列。
- **建议**　保留当前实现。
- [x] **验收或复核**　并发倒序、重放、延迟结果、压缩、历史重写和第 33 项定位通过。32 个程序的 98 次派发只计 98 次。

### 已对齐 · 程序参数与返回中的实际派发

- [上游提交 6357083](https://github.com/bowenliang123/dsh-context/commit/6357083355d56114324563e2caed621e74249633) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[media.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/media.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　按外层调用和执行项关联。折叠时分组显示名称、次数和失败数，展开后分段读取指定执行项。脚本线索单列。
- **建议**　保留当前实现。
- [x] **验收或复核**　并发倒序、重放、延迟结果、压缩、历史重写和第 33 项定位通过。32 个程序的 98 次派发只计 98 次。

### 已对齐 · 程序参数与返回中的实际派发

- [上游提交 8a176cd](https://github.com/bowenliang123/dsh-context/commit/8a176cdf30187de3016378d8640fdb34c282b1a4) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[media.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/media.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　按外层调用和执行项关联。折叠时分组显示名称、次数和失败数，展开后分段读取指定执行项。脚本线索单列。
- **建议**　保留当前实现。
- [x] **验收或复核**　并发倒序、重放、延迟结果、压缩、历史重写和第 33 项定位通过。32 个程序的 98 次派发只计 98 次。

### 已对齐 · 程序参数与返回中的实际派发

- [上游提交 0e83345](https://github.com/bowenliang123/dsh-context/commit/0e833454406ed39e591ac6602e4114b8cabb1037) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[media.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/media.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　按外层调用和执行项关联。折叠时分组显示名称、次数和失败数，展开后分段读取指定执行项。脚本线索单列。
- **建议**　保留当前实现。
- [x] **验收或复核**　并发倒序、重放、延迟结果、压缩、历史重写和第 33 项定位通过。32 个程序的 98 次派发只计 98 次。

### 已对齐 · 程序参数与返回中的实际派发

- [上游提交 f73c774](https://github.com/bowenliang123/dsh-context/commit/f73c774a1a8712b912a0bb04a40a8ab04e4156b5) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[media.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/media.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　按外层调用和执行项关联。折叠时分组显示名称、次数和失败数，展开后分段读取指定执行项。脚本线索单列。
- **建议**　保留当前实现。
- [x] **验收或复核**　并发倒序、重放、延迟结果、压缩、历史重写和第 33 项定位通过。32 个程序的 98 次派发只计 98 次。

### 已对齐 · 深色主题卡片分隔线

- [上游提交 491eb0f](https://github.com/bowenliang123/dsh-context/commit/491eb0f8fcfedf1e504bfd32c27aa66450f17677) · [panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)
- **依据**　通用卡片标题已有主题分隔线。
- **建议**　保留当前实现。
- [x] **验收或复核**　深色主题下检查标题与内容的边界。

### 已对齐 · 系统提示词代码块独立操作

- [上游提交 6a0706f](https://github.com/bowenliang123/dsh-context/commit/6a0706fa1d2734b82ffe6bb360f00d23d3e46142) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)
- **依据**　各代码块分别控制换行和复制，未闭合且有后续页时标明可复制范围。
- **建议**　保留当前实现。
- [x] **验收或复核**　380px Chrome 覆盖相邻代码块、原文、Markdown、分块、平铺、检索和分页。

### 已对齐 · 系统提示词代码块独立操作

- [上游提交 4e280d1](https://github.com/bowenliang123/dsh-context/commit/4e280d123883be22a87d614f7b273bf1dc494ca0) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)
- **依据**　各代码块分别控制换行和复制，未闭合且有后续页时标明可复制范围。
- **建议**　保留当前实现。
- [x] **验收或复核**　380px Chrome 覆盖相邻代码块、原文、Markdown、分块、平铺、检索和分页。

### 已对齐 · 突出时段内有增量的成员

- [上游提交 73a31ec](https://github.com/bowenliang123/dsh-context/commit/73a31ecf80b73dcb19903136da8c3588b9ba700a) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　正增量以浅色底区分，保留增量降序，缺失值另列。
- **建议**　保留当前实现。
- [x] **验收或复核**　核对正增量、零值、输入缺失和成员联动。

### 已对齐 · 团队时间线整列高亮

- [上游提交 daa37ba](https://github.com/bowenliang123/dsh-context/commit/daa37ba4ea0112f6c4e9abf4b02119b44623ba25) · [pulse.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/pulse.js)、[team.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/team.css)
- **依据**　现有双轨整列高亮，并支持固定时段。
- **建议**　保留当前实现。
- [x] **验收或复核**　380px 深色和 920px 浅色覆盖首尾、固定和整列双轨。

### 已对齐 · 内层工具来源

- [上游提交 4e7767c](https://github.com/bowenliang123/dsh-context/commit/4e7767c97e71e2dfe6c7a17bc48ee35a90ec052a) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)
- **依据**　从执行记录展示应用、插件和 MCP。仅同一快照中唯一匹配的历史定义补充来源。
- **建议**　保留当前实现。
- [x] **验收或复核**　不同来源分组，冲突不回填，早期快照不显示未来来源。

### 已对齐 · 拒绝补丁不计增删

- [上游提交 1000b25](https://github.com/bowenliang123/dsh-context/commit/1000b25e3941611afa275f5145b0e35655d80529) · [patch.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/patch.mjs)、[activity.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.mjs)
- **依据**　拒绝和失败不计入增删，补齐 isError、is_error 两种失败字段。
- **建议**　保留当前实现。
- [x] **验收或复核**　错误标志覆盖缺省和 completed，部分成功只累计已确认文件。

### 已对齐 · 程序内读取的 Skill 正文

- [上游提交 05f4f61](https://github.com/bowenliang123/dsh-context/commit/05f4f61cd2fbda742111008bc5e7722e8a9a0407) · [calls.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/calls.mjs)、[analyze.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/analyze.mjs)、[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[skills.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/skills.mjs)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　核对内层读取和实际返回内容，区分全文、连续节选、未见传回和归属不明。按请求及片段定位。
- **建议**　保留当前实现。
- [x] **验收或复核**　五组返回样本及同名多来源、失败、跨步和混排通过。无关 JSON 仍是普通结果。

### 已对齐 · Agent 网络默认筛选

- [上游提交 8c339f0](https://github.com/bowenliang123/dsh-context/commit/8c339f0ff0ad944f61a9ac3dd9551c18bbc010d4) · [network.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.js)、[network.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/network.css)
- **依据**　新增默认只看运行中选项。每次打开会话时读取面板偏好，当前手选保持独立，宿主禁用存储时仅当前面板生效。
- **建议**　保留当前实现。
- [x] **验收或复核**　默认全部、手动切换、无运行成员和切换会话后的默认视图均通过。

### 已对齐 · 统计环边缘悬停稳定

- [上游提交 af44b2e](https://github.com/bowenliang123/dsh-context/commit/af44b2e057c33d01b365f73f08bf7be78cdfab22) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)、[stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.css)
- **依据**　本地描边加宽且弧段不外移。
- **建议**　保留当前实现。
- [x] **验收或复核**　两种布局、两个环共 40 点，各观察 12 帧，初次命中后高亮额外变化为 0 次。

### 已对齐 · 给 Token 色带补上轮次分界

- [上游提交 d4a56cc](https://github.com/bowenliang123/dsh-context/commit/d4a56cc6661327bbafb9ec6e9cda015ef70e6667) · [stats.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.js)、[stats.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/stats.css)
- **依据**　两张统计卡按各自累计量生成轮次刻度，共用轮次与步数提示。
- **建议**　保留两条轴各自的比例。
- [x] **验收或复核**　5 轮演示显示 4 条分界，累计 200、400、600、1000 时分界为 20%、40%、60%。单轮、缺少轮次、零总量和重复位置均通过，累计量与点击跳转正常。

### 已对齐 · 系统提示词长段落与搜索

- [上游提交 6cef392](https://github.com/bowenliang123/dsh-context/commit/6cef3922b63af90b56e0482b0103df96b17134d1) · [browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)、[browser.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.css)
- **依据**　外层统一滚动，工具栏和分块标题保留可见范围。
- **建议**　沿用当前实现。
- [x] **验收或复核**　R4 验证 60 行代码、搜索、平铺与分块、原文与 Markdown 切换。

### 已对齐 · 特殊程序名与工具名的计数保护

- [上游提交 712e87e](https://github.com/bowenliang123/dsh-context/commit/712e87ef9ff2ab90a11e4d6467c80f0440840094) · [activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)、[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)
- **依据**　上游用普通对象累计名称时，constructor 等键可能读到继承属性并导致会话加载失败。本地 activity.js 的 programsOf 和 panel.js 的调用汇总使用 Map。
- **建议**　保留 Map。上游的缓存状态版本 52 属于 DSH 宿主，本地没有同一套持久化缓存。
- [x] **验收或复核**　用 constructor、toString、__proto__ 各重复两次，程序与工具汇总两次独立运行均返回数值 2。

### 已对齐 · 调整侧栏宽度时保持总览缩放位置

- [上游提交 a404290](https://github.com/bowenliang123/dsh-context/commit/a404290973bceb3c7e1b5604fd24e22b50b67ad4) · [timeline.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/timeline.js)
- **依据**　时间线按上次有效图宽和滚动位置恢复可见范围，忽略布局变化期间浏览器提前截断的位置。
- **建议**　保留最右端吸附，同步底部滑块。
- [x] **验收或复核**　已在 380、920、1160、1340px 窗口间切换，验证左端、中间、接近末尾和最右端。图表从 334px 拉宽至 454px 时，左端位置由 22.52% 变为 22.55%。

### 待复核 · Codex 侧栏 · 筛选项即时切换与选中色

- [上游提交 3220d76](https://github.com/bowenliang123/dsh-context/commit/3220d76d6b319ec214f2558e2f06275e4b5a46ec) · [panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)、[activity.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.css)
- **依据**　561354a 调整文件及事件筛选的着色、过渡和窄栏换行。
- **建议**　独立网页和模拟 MCP 宿主在 380/920px 已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏切换深浅主题，检查选中文字、焦点和长计数换行。

### 待复核 · Codex 侧栏 · 再次点击类别恢复全部

- [上游提交 d21ae31](https://github.com/bowenliang123/dsh-context/commit/d21ae31a0b26dd92e20ec5d5a165f6416ccc54ef) · [panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.js)、[activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.js)
- **依据**　00f2e9c 保留焦点，回选仅清除类别。
- **建议**　独立网页和模拟 MCP 宿主已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏复核鼠标和键盘激活，以及搜索、排序和成员选择的保留。

### 待复核 · Codex 侧栏 · 筛选项即时切换与选中色

- [上游提交 54e0184](https://github.com/bowenliang123/dsh-context/commit/54e018481f57166045d1656b4f9a3ea74e4b5027) · [panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)、[activity.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.css)
- **依据**　561354a 调整文件及事件筛选的着色、过渡和窄栏换行。
- **建议**　独立网页和模拟 MCP 宿主在 380/920px 已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏切换深浅主题，检查选中文字、焦点和长计数换行。

### 待复核 · Codex 侧栏 · 筛选项即时切换与选中色

- [上游提交 578b45b](https://github.com/bowenliang123/dsh-context/commit/578b45b99b18c99bc60c364267da01334074395f) · [panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/panel.css)、[activity.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/activity.css)
- **依据**　561354a 调整文件及事件筛选的着色、过渡和窄栏换行。
- **建议**　独立网页和模拟 MCP 宿主在 380/920px 已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏切换深浅主题，检查选中文字、焦点和长计数换行。

### 待复核 · 定义来源 · 程序内部工具定义和数量

- [上游提交 7c6e770](https://github.com/bowenliang123/dsh-context/commit/7c6e770fedc914341d57bee2bc5d817505086e35) · [context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　现有 additional_tools 的命名空间没有说明定义是否仅供程序内部使用。
- **建议**　保留原始定义，暂不按调用次数推断内部定义数。
- [ ] **验收或复核**　需要有可靠来源标识的 Codex 日志样本，验证定义与派发分别计数。

### 待复核 · 定义来源 · 程序内部工具定义和数量

- [上游提交 15c5d38](https://github.com/bowenliang123/dsh-context/commit/15c5d38c3e359af5185db8cf9bd25c0c8c85860a) · [context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/context.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/browser.js)
- **依据**　现有 additional_tools 的命名空间没有说明定义是否仅供程序内部使用。
- **建议**　保留原始定义，暂不按调用次数推断内部定义数。
- [ ] **验收或复核**　需要有可靠来源标识的 Codex 日志样本，验证定义与派发分别计数。

### 无需移植 · feat(pricing): fall back to official DeepSeek family rates

- [上游提交 79100c5](https://github.com/bowenliang123/dsh-context/commit/79100c522487aa62b7bf06a1ec21b0f85352f45d) · 本地位置待定位
- **依据**　无可靠的引擎预留参数及实际计价数据。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): migrate oxlint linter to bun linter

- [上游提交 0b54992](https://github.com/bowenliang123/dsh-context/commit/0b54992ea3fdf080efb018a7538a7e4dc53fa514) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(deps): update typescript to version 7.1.2

- [上游提交 acc15e1](https://github.com/bowenliang123/dsh-context/commit/acc15e1d058d8fe8d3f54c26cce82b86abfe1eda) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(build): replace TypeScript typecheck command with Bun check

- [上游提交 881ddcc](https://github.com/bowenliang123/dsh-context/commit/881ddcc4d499cc111a3c15f9bb03eba9d6b58123) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(tooling): add jsdelivr:purge command to clear CDN cache

- [上游提交 f64a65c](https://github.com/bowenliang123/dsh-context/commit/f64a65cf99e57cf174360189beae64a71e1d958f) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): enforce curly multi-or-nest in src and tests

- [上游提交 1682c3a](https://github.com/bowenliang123/dsh-context/commit/1682c3acb60ec6ae2850e053e7b52d385e0517bf) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): drop single-param arrow parens in src and tests

- [上游提交 133de99](https://github.com/bowenliang123/dsh-context/commit/133de99b3bce0d4409cea0f12cbac161c21c3b40) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): drop redundant parentheses in src and tests

- [上游提交 ce09d0f](https://github.com/bowenliang123/dsh-context/commit/ce09d0fe5ade3d0e29685347e25afad61921c5d4) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(packaging): declare node alongside bun in devEngines

- [上游提交 c17673f](https://github.com/bowenliang123/dsh-context/commit/c17673f1d6d7ef576769d0cc53f4fcfab72d409a) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(deps): update dependencies within their ranges

- [上游提交 45fe91d](https://github.com/bowenliang123/dsh-context/commit/45fe91d24755e9d31c9371acfaa22d649c613217) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(deps): pin the dev cordis to the floor's peer range

- [上游提交 7c2d247](https://github.com/bowenliang123/dsh-context/commit/7c2d24755efb7b750d70387cf226ca13532203a3) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(check): update lint command to use lint:fix for automatic fixes

- [上游提交 f75ef0d](https://github.com/bowenliang123/dsh-context/commit/f75ef0d21189f57df3e1fb1c7af69ccdb2599bf2) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(cleantmp): list entries one per line before deleting them

- [上游提交 0f93e01](https://github.com/bowenliang123/dsh-context/commit/0f93e01ac75bb9556033304f7a3742b1002f9aa3) · 本地位置待定位
- **依据**　宿主输入框、快捷键、开发进程清理无对应入口。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(cleanTmp): improve logging for removed and kept entries

- [上游提交 bcace6e](https://github.com/bowenliang123/dsh-context/commit/bcace6e2775acb8a34bc87291994feefa229df15) · 本地位置待定位
- **依据**　宿主输入框、快捷键、开发进程清理无对应入口。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(format): add bun fmt with .oxfmtrc.json and reformat repository

- [上游提交 f42d201](https://github.com/bowenliang123/dsh-context/commit/f42d201d7b4bbdea6cabe286eb04f68a9997be3f) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(check): update pre-commit gate to include formatting in checks

- [上游提交 0c0cc57](https://github.com/bowenliang123/dsh-context/commit/0c0cc57583aba154a513f51edd6573908f3b42dc) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(test): migrate test runner to bun test

- [上游提交 5c5f068](https://github.com/bowenliang123/dsh-context/commit/5c5f0685d58ec9c2bf6694cda57202838492bd05) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(pricing): prefer official DeepSeek family rates

- [上游提交 7eb38bf](https://github.com/bowenliang123/dsh-context/commit/7eb38bf559b446c92cc852b8b1bff8ca9db51dac) · 本地位置待定位
- **依据**　无可靠的引擎预留参数及实际计价数据。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(check): update pre-commit gate to run tests instead of coverage

- [上游提交 220541d](https://github.com/bowenliang123/dsh-context/commit/220541daa76bbe04bc4368fc1129d99ed863cf82) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(check): update pre-commit gate to run fmt, lint:fix, typecheck, and test in sequence

- [上游提交 eb71689](https://github.com/bowenliang123/dsh-context/commit/eb716897a0c2db0d763dfddb76e55c7af4053157) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(test): update test command to use dots for output formatting

- [上游提交 89aae26](https://github.com/bowenliang123/dsh-context/commit/89aae260cd767637bb6aa72b0a3f835c57dbd0d6) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(scripts): remove register script and associated command from package.json

- [上游提交 afc17dc](https://github.com/bowenliang123/dsh-context/commit/afc17dcd89b0cee2eb59ae7430c44774a7e6fa47) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(scripts): update script commands to use bun instead of node

- [上游提交 c589e64](https://github.com/bowenliang123/dsh-context/commit/c589e646201341307f2828999c738ab2d54812c0) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(scripts): print only below-threshold coverage rows in pnpm test

- [上游提交 cd070fe](https://github.com/bowenliang123/dsh-context/commit/cd070fec93c0f950e26ab21bc671ac6fbd6d82f6) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): enable type awareness in bun linter configuration

- [上游提交 75770a4](https://github.com/bowenliang123/dsh-context/commit/75770a40221cc40d72d60a5e01a170168c14d9d7) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(config): update TypeScript target and library to ES2024

- [上游提交 8441a30](https://github.com/bowenliang123/dsh-context/commit/8441a30a4320f3a0395dddf3188c36db8409d368) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): unify shared lint rules across src and tests

- [上游提交 056a27a](https://github.com/bowenliang123/dsh-context/commit/056a27a56039d66c546dc46ae3a241feecfebf8c) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): remove no-script option from linting scripts

- [上游提交 fe2f13b](https://github.com/bowenliang123/dsh-context/commit/fe2f13b983d576999f27d3ac01facde9e1034938) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · refactor: improve variable handling and update linting configurations

- [上游提交 344d95f](https://github.com/bowenliang123/dsh-context/commit/344d95f772eb8622c6e7322a6e15195844f3538b) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix: remove unnecessary template literals in fixture path resolution

- [上游提交 1b05fa6](https://github.com/bowenliang123/dsh-context/commit/1b05fa6c38495786b25f9b68b3d3e928f5cc0308) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to yaml files

- [上游提交 ba4584b](https://github.com/bowenliang123/dsh-context/commit/ba4584ba20d2ef450a63b7f7f274c234277b6298) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to locale/*.json files

- [上游提交 684dac0](https://github.com/bowenliang123/dsh-context/commit/684dac0ef278d6af10ccc61af360872cfecd7fea) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to i18n json files

- [上游提交 cc5d0f9](https://github.com/bowenliang123/dsh-context/commit/cc5d0f958865a2f766a084174000297b90c222a7) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to markdown files

- [上游提交 e581cb6](https://github.com/bowenliang123/dsh-context/commit/e581cb62703cd724c2a116df218cc76236dd7fff) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to screenshots.json file

- [上游提交 c3ea7ee](https://github.com/bowenliang123/dsh-context/commit/c3ea7eeeaa42ee5f928d471feaa3b73d3d6252f2) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): apply fmt to html files

- [上游提交 1553849](https://github.com/bowenliang123/dsh-context/commit/1553849077a58a417ebc6c9396d1d842361c4f2e) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(context): add keyboard shortcut to open context sidebar

- [上游提交 b0fe398](https://github.com/bowenliang123/dsh-context/commit/b0fe398dc6e293666969719fcb26f3b4ec941566) · 本地位置待定位
- **依据**　宿主输入框、快捷键、开发进程清理无对应入口。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(context): remove redundant icon from skill hero header

- [上游提交 eb6f691](https://github.com/bowenliang123/dsh-context/commit/eb6f691e1c86d708be1d72f016e9fefb41373957) · 本地位置待定位
- **依据**　沿用中文 Skill 标题和现有图标。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(context): rename skill body section label to Skill Content

- [上游提交 022b409](https://github.com/bowenliang123/dsh-context/commit/022b40958fcb533ae5adde86e7ddcb1b2f46164c) · 本地位置待定位
- **依据**　沿用中文 Skill 标题和现有图标。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(context): unify skill injection tag labels to title case

- [上游提交 0727acc](https://github.com/bowenliang123/dsh-context/commit/0727accb81d580503f68f77eab6c6371f8ac80e8) · 本地位置待定位
- **依据**　沿用中文 Skill 标题和现有图标。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(i18n): align skill noun terminology across locales with dsh

- [上游提交 5b7d31f](https://github.com/bowenliang123/dsh-context/commit/5b7d31f060d26c4d65b64fcf63b661f2762f1dd8) · 本地位置待定位
- **依据**　沿用中文 Skill 标题和现有图标。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(styles): vertically center align KPI items in overview section

- [上游提交 29f3524](https://github.com/bowenliang123/dsh-context/commit/29f352406d5ef09f44da92621ffae865fb0cd449) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(client): emit stylesheet metadata for HMR with legacy 0.2.x style fallback

- [上游提交 dc2dcec](https://github.com/bowenliang123/dsh-context/commit/dc2dcec0f74860adb6640a3c1d621ca2998fb994) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · build: switch build and watch from tsdown to bun build

- [上游提交 51ff72c](https://github.com/bowenliang123/dsh-context/commit/51ff72cefa80d5ce50b3667d9ceb6bc790b20656) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · build: drop host .d.ts generation and npm publishing

- [上游提交 c553205](https://github.com/bowenliang123/dsh-context/commit/c553205e528e8a813091ef4bb67cc8a1b5588ae7) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore: update compatibility references to dsh version 0.3.0-rc.5

- [上游提交 de0aa14](https://github.com/bowenliang123/dsh-context/commit/de0aa14e0f4b0746fc7f672b3a895cb0a1babf3b) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(ui): remove the timing card range label

- [上游提交 b2ddb5b](https://github.com/bowenliang123/dsh-context/commit/b2ddb5b3ad67ed1a4dd0f3fb0e29e85619f2d0d7) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(lint): enable targeted performance lint rules and clean up violations

- [上游提交 e430a25](https://github.com/bowenliang123/dsh-context/commit/e430a256756e3eba929cd99f200d49901e39ccc1) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(deps): update tailwindcss packages to 4.3.5

- [上游提交 bd2cb8b](https://github.com/bowenliang123/dsh-context/commit/bd2cb8bfdcc984fc091fa16b2e50c3dade578942) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(ui): adjust margin for lc-tstrip to improve layout consistency

- [上游提交 a6c91d0](https://github.com/bowenliang123/dsh-context/commit/a6c91d08caab0d6c1d1dcbd3bea7b6b3cf3d1167) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(deps): drop unused typescript devDependency

- [上游提交 f9828dc](https://github.com/bowenliang123/dsh-context/commit/f9828dc7521b82134d7a1fe7dea9c51b4213941f) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · refactor(manifest): remove unused dshReleases from compatibility

- [上游提交 7dcbbd2](https://github.com/bowenliang123/dsh-context/commit/7dcbbd2c3657cab3571bfd3d922864203051a4c1) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(fleet): resolve sessionPersistence per read on fleet-series, snapshot and heads routes

- [上游提交 c6b9325](https://github.com/bowenliang123/dsh-context/commit/c6b932586e9d76df1c127d1551599a7279d0e4fe) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(compat): support dsh 0.4.0-alpha.1+ across client seams, manifest and matrix

- [上游提交 b709ff9](https://github.com/bowenliang123/dsh-context/commit/b709ff98c45ce49c5222224ecb38429b4ff596eb) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(tooling): add pnpm webdev for the local dsh source checkout

- [上游提交 1fed63f](https://github.com/bowenliang123/dsh-context/commit/1fed63fabc1459fa30774716814064810f68758b) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(recoms): preview local recom data in watch builds only

- [上游提交 4d636d3](https://github.com/bowenliang123/dsh-context/commit/4d636d36c6c0c44338ec83409990b301c48fd7fe) · 本地位置待定位
- **依据**　无推广卡片。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · data(recoms): add cheso sponsor

- [上游提交 d8fb433](https://github.com/bowenliang123/dsh-context/commit/d8fb433bb6d17db135962d51101a6e2ed7788676) · 本地位置待定位
- **依据**　无推广卡片。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(recoms): rotate local watch preview cards on mount

- [上游提交 a8ec5f6](https://github.com/bowenliang123/dsh-context/commit/a8ec5f6ef68191a12e22be1c7084a92714d26b3e) · 本地位置待定位
- **依据**　无推广卡片。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · style: disable bracket spacing to shrink source

- [上游提交 5f4ef4f](https://github.com/bowenliang123/dsh-context/commit/5f4ef4fc20c2a8b43c3c2af45e671b31d5de4a5c) · 本地位置待定位
- **依据**　保留本地代码风格与检查方式。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(fold): normalize worker pool configs before postMessage

- [上游提交 3da8ea9](https://github.com/bowenliang123/dsh-context/commit/3da8ea9381fa208dcce2380eca973eea0221a8db) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(backfill): offload cold folds above 8k events and align completion with cache durability

- [上游提交 f95b48e](https://github.com/bowenliang123/dsh-context/commit/f95b48e9e1a4b16126e2fd4d0889f5c2b1650b7c) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(backfill): reload plugin-cache-only cold folds in overview

- [上游提交 2e3da4d](https://github.com/bowenliang123/dsh-context/commit/2e3da4d72c90dded843af17014808ce4fced8541) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(reserve): serve generation-aware compaction reserve policy from host

- [上游提交 337ef8e](https://github.com/bowenliang123/dsh-context/commit/337ef8e6657bae57e34d64dab8f6908edc427f51) · 本地位置待定位
- **依据**　无可靠的引擎预留参数及实际计价数据。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(compat): stage dsh 0.4.0-alpha.2 baseline and update matrix, CI, READMEs and compatibility doc

- [上游提交 7c95226](https://github.com/bowenliang123/dsh-context/commit/7c9522624b43dbe3bc146fb13a5b98ce8dd746ed) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(reserve): derive compaction reserve policy by shape and read isolated preset engines

- [上游提交 ceb6fe2](https://github.com/bowenliang123/dsh-context/commit/ceb6fe2d77d90c360f7f1b2eff996d1b0301cda6) · 本地位置待定位
- **依据**　无可靠的引擎预留参数及实际计价数据。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(backfill): reload ownCache-persisted coldSnapshot folds from plugin cache

- [上游提交 598a686](https://github.com/bowenliang123/dsh-context/commit/598a68680ee4085cb35bbdc574119a082d569ae3) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(compat): stage dsh 0.4.0-rc.1 baseline and drop 0.4.0-alpha references

- [上游提交 ab4ca38](https://github.com/bowenliang123/dsh-context/commit/ab4ca38f584291de325bfdbd151d7bd5799e09c1) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(watch): clarify build logs with time, color, and sizes

- [上游提交 7336571](https://github.com/bowenliang123/dsh-context/commit/7336571bf116341d90f3e61981966202f1a010ce) · 本地位置待定位
- **依据**　上游构建、依赖和发布工具不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(compat): remove obsolete cache-row sweep and registry test double

- [上游提交 5a5c09f](https://github.com/bowenliang123/dsh-context/commit/5a5c09f06f5d05d9fd8d26cb2040b73588556edc) · 本地位置待定位
- **依据**　本地没有 DSH 的 SQLite、回填与工作线程配置。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(compat): drop alpha peer tokens and align tests to RC versions

- [上游提交 636d3fd](https://github.com/bowenliang123/dsh-context/commit/636d3fd7a7fc72551699d0834f3fe7729e738a8f) · 本地位置待定位
- **依据**　Codex 使用独立插件清单和宿主版本。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(client): cancel route action and error response bodies

- [上游提交 4f7a785](https://github.com/bowenliang123/dsh-context/commit/4f7a785eab546984150a398d829daf02a6ecee10) · 本地位置待定位
- **依据**　本地读取错误正文，无同类丢弃响应路径。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(client): consume /context token before opening modal and guard stray Enter

- [上游提交 89398c1](https://github.com/bowenliang123/dsh-context/commit/89398c1b7fbe010c13c25ba11a73267fa3bca54a) · 本地位置待定位
- **依据**　宿主输入框、快捷键、开发进程清理无对应入口。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(client): highlight zebra-striped tally rows on hover

- [上游提交 38fe5dc](https://github.com/bowenliang123/dsh-context/commit/38fe5dcc16738fb509ecb65cb0708cc6b429d321) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · feat(ui): bring stats pop hover and card linking to context insights

- [上游提交 1eff120](https://github.com/bowenliang123/dsh-context/commit/1eff1204dfc5e90034f30c2cdb5103849cd271fc) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(i18n): update block times translation for clarity in Chinese

- [上游提交 ebda0ac](https://github.com/bowenliang123/dsh-context/commit/ebda0ac12a100307ecbe5535ae3b5a0eaf5bc166) · 本地位置待定位
- **依据**　上游跨会话概览与内容块计数无对应视图，单会话统计卡已有联动。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · fix(ui): reduce token and timing strip height to 6px

- [上游提交 002cc6e](https://github.com/bowenliang123/dsh-context/commit/002cc6e24b8f9b002bde37cbfd94e33b82f0a0df) · 本地位置待定位
- **依据**　保留 8px 色带的点击面积。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · perf(test): parallelize compat matrix and cut test tail bottlenecks

- [上游提交 1152f8c](https://github.com/bowenliang123/dsh-context/commit/1152f8c6b8a653ec1dfa369ac337a22014909810) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · chore(test): keep test timings cache only in gitignored .tmp

- [上游提交 fef17a0](https://github.com/bowenliang123/dsh-context/commit/fef17a07475c6841c81690399b40186981f7c3d7) · 本地位置待定位
- **依据**　检查命令、测试矩阵与耗时缓存不适用。
- **建议**　保留本地实现。
- [x] **验收或复核**　核对上游变更范围，未发现需同步的本地行为。

### 无需移植 · 内层 SDK 注释与预取重试

- [上游提交 6a88875](https://github.com/bowenliang123/dsh-context/commit/6a88875330ef98df67960369b68be74a9fa4085e) · 本地位置待定位
- **依据**　本地没有对应的 SDK 预取接口和估值注释。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 上游注册表的工具身份

- [上游提交 97474bc](https://github.com/bowenliang123/dsh-context/commit/97474bcb4b34c54a0a08cd6d7d8cd07a5a01dbdc) · 本地位置待定位
- **依据**　依赖 npm、Cordis 实时注册和重载。历史日志只采用已记录的来源。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 推广配置及图片

- [上游提交 f43059f](https://github.com/bowenliang123/dsh-context/commit/f43059f58588a98dd7337c54d595d6ffde5619be) · 本地位置待定位
- **依据**　与本地功能无关。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 内层 SDK 注释与预取重试

- [上游提交 020822b](https://github.com/bowenliang123/dsh-context/commit/020822b1f064504cb577710da0d3d8d7aedf567c) · 本地位置待定位
- **依据**　本地没有对应的 SDK 预取接口和估值注释。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 上游注册表的工具身份

- [上游提交 4e3f4a1](https://github.com/bowenliang123/dsh-context/commit/4e3f4a117c8ce54a1ce0a44a06cdacda6e3f97e5) · 本地位置待定位
- **依据**　依赖 npm、Cordis 实时注册和重载。历史日志只采用已记录的来源。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 构建监听进程标识

- [上游提交 6a866ca](https://github.com/bowenliang123/dsh-context/commit/6a866cadd49a27fdd405a79023130a2915b866e8) · 本地位置待定位
- **依据**　本地没有对应的构建监听流程。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 统一设置页排序

- [上游提交 96077f8](https://github.com/bowenliang123/dsh-context/commit/96077f839b490502b9e15d91e57eae17adb4e0ee) · 本地位置待定位
- **依据**　本地按卡片操作，没有统一设置页。
- **建议**　跳过。
- [x] **验收或复核**　核对上游文件及宿主依赖。

### 无需移植 · 按持久化版本复用 SQLite 概览缓存

- [上游提交 512e483](https://github.com/bowenliang123/dsh-context/commit/512e48333eaa9fdbf765eccf205e7ba4af7df6a5) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　本地从会话文件读取数据，使用进程内缓存，没有 DSH 的 SQLite 持久化层。
- **建议**　保留现有缓存方式。
- [x] **验收或复核**　已核对 service.mjs 的数据来源和缓存生命周期。

### 无需移植 · 增强 SQLite 持久化兼容性

- [上游提交 e0ab631](https://github.com/bowenliang123/dsh-context/commit/e0ab6310b3bc118d092eb5adc8e1921daf2ecd7f) · [service.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/service.mjs)
- **依据**　本地从会话文件读取数据，使用进程内缓存，没有 DSH 的 SQLite 持久化层。
- **建议**　保留现有缓存方式。
- [x] **验收或复核**　已核对 service.mjs 的数据来源和缓存生命周期。

### 无需移植 · 新增开发临时文件清理脚本

- [上游提交 759f06a](https://github.com/bowenliang123/dsh-context/commit/759f06a02faf6f95dd189668735083bdaad6825d) · [web.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/web.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　上游清理工具属于开发脚本，本地插件没有对应的临时进程状态文件。
- **建议**　不引入文件删除操作。
- [x] **验收或复核**　已检查插件启动入口和项目脚本，无相应清理需求。

### 无需移植 · 清理已退出进程的临时状态

- [上游提交 3991a0e](https://github.com/bowenliang123/dsh-context/commit/3991a0e662c43ae6089b7805f2f51d16c67e6c72) · [web.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/web.mjs)、[mcp.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/1c187dcf4b994ac5d1a8b6206aa15ee2e3346555/plugins/context-lens/mcp.mjs)
- **依据**　上游清理工具属于开发脚本，本地插件没有对应的临时进程状态文件。
- **建议**　不引入文件删除操作。
- [x] **验收或复核**　已检查插件启动入口和项目脚本，无相应清理需求。

## 过滤记录

- [ca489c2](https://github.com/bowenliang123/dsh-context/commit/ca489c2c3a5838411591f82349e01cb583e7927c) · 仅文档、测试或 CI
- [85d9ec4](https://github.com/bowenliang123/dsh-context/commit/85d9ec4f0e1fe1dff08998e49bfcaacc44061dd9) · 仅版本号
- [d4bb23e](https://github.com/bowenliang123/dsh-context/commit/d4bb23e1293739917c1f2cac3a2dc8228c8165c1) · 仅文档、测试或 CI
- [81a30f6](https://github.com/bowenliang123/dsh-context/commit/81a30f6fed2fd10716150ed1b693902a17b7350a) · 仅版本号
- [b18c0c4](https://github.com/bowenliang123/dsh-context/commit/b18c0c4fa16648560cc35f93c571f461376c584f) · 仅文档、测试或 CI
- [3d6a226](https://github.com/bowenliang123/dsh-context/commit/3d6a2260cbe95e7fc32ad5d7c75da690fd41b0ac) · 仅文档、测试或 CI
- [03fd6d5](https://github.com/bowenliang123/dsh-context/commit/03fd6d54c1ba0275827fbaf6b46edfc2827950e0) · 仅文档、测试或 CI
- [b1b3f29](https://github.com/bowenliang123/dsh-context/commit/b1b3f29792d6c5ff6541f2bf70a0b525e28135fa) · 仅文档、测试或 CI
- [c3be3a3](https://github.com/bowenliang123/dsh-context/commit/c3be3a3b9073dbb09aed734416a50eb4c457be2a) · 仅文档、测试或 CI
- [99a6722](https://github.com/bowenliang123/dsh-context/commit/99a6722be203682585c8b335c05dd044351bc4ca) · 仅版本号
- [10ff0db](https://github.com/bowenliang123/dsh-context/commit/10ff0db721fcdb12f62390be9f6149a181849394) · 仅版本号
- [ac6d2c3](https://github.com/bowenliang123/dsh-context/commit/ac6d2c38a803c007346579e08fb90b179e168cdb) · 仅文档、测试或 CI
- [0848694](https://github.com/bowenliang123/dsh-context/commit/08486945a4313aca473ba8a4eeab7a7cd4244c38) · 仅推广文案
- [1024c27](https://github.com/bowenliang123/dsh-context/commit/1024c270b66fc43bec4dd75ea8608139c6c56030) · 仅文档、测试或 CI
- [3c1704f](https://github.com/bowenliang123/dsh-context/commit/3c1704ffbc7bef77ae575cdf4262256cf9f0ceaa) · 仅版本号
- [9cf6364](https://github.com/bowenliang123/dsh-context/commit/9cf636435c4aa2a1310e0609d78a81c88397604e) · 仅推广文案
- [32f3693](https://github.com/bowenliang123/dsh-context/commit/32f369327081baa84744ad37f22da628995fc05d) · 仅文档、测试或 CI
- [5cb7e16](https://github.com/bowenliang123/dsh-context/commit/5cb7e160c443729b5d5bd2eb52ca8023ed31bcd2) · 仅文档、测试或 CI
- [ea5e15c](https://github.com/bowenliang123/dsh-context/commit/ea5e15c7f9b123f6402a24eb686cbee884151756) · 仅版本号
- [6d72688](https://github.com/bowenliang123/dsh-context/commit/6d7268877ad24099bb74d5685522a3735f68baeb) · 仅文档、测试或 CI
- [788edbf](https://github.com/bowenliang123/dsh-context/commit/788edbf373092c4ddba6839e0c960eb3653ae5c1) · 仅版本号
- [f784e60](https://github.com/bowenliang123/dsh-context/commit/f784e60ecfc0676f5843f1aa9b3c0a9d3a25366e) · 仅版本号
- [e2bcb39](https://github.com/bowenliang123/dsh-context/commit/e2bcb390af34a375c0e459e5aa499907748b6977) · 仅版本号
- [0c4a83f](https://github.com/bowenliang123/dsh-context/commit/0c4a83f7b24dd76218452596b6779e0fff5dfa4f) · 仅文档、测试或 CI
- [89dcc20](https://github.com/bowenliang123/dsh-context/commit/89dcc20c6d0fb7f96b85892ec182a60117417fb2) · 仅文档、测试或 CI
- [9c67d23](https://github.com/bowenliang123/dsh-context/commit/9c67d23fb5c54b71821e7a575006d8514e8eaa78) · 仅版本号
- [38829a8](https://github.com/bowenliang123/dsh-context/commit/38829a8296537c774b072f8a19fa14f042c1ba7a) · 仅文档、测试或 CI
- [c8ebe7d](https://github.com/bowenliang123/dsh-context/commit/c8ebe7de966047c6731589cdee8c7e2bde3035f3) · 仅版本号

清单按上游提交去重。待核对项的本地位置由路径匹配推测，需读差异后再做移植判断。
