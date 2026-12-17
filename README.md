# Codex Context viewer

> **向 [DSH Context](https://github.com/bowenliang123/dsh-context) 的作者 [bowenliang123](https://github.com/bowenliang123) 和所有贡献者致以最崇高的敬意。**
>
> 从统计卡片的布局、按轮次展开的时间线，到选中一次请求后联动查看上下文，这些设计和交互几乎都照着 DSH Context 做了复刻。我很喜欢原作把一次对话讲清楚的方式，想在 Codex 里也用上它。这里的工作主要是适配 Codex 的本地会话日志和侧栏。喜欢这套设计，欢迎去给[原项目点一颗 ⭐](https://github.com/bowenliang123/dsh-context)。

在 Codex 会话里，逐次查看 **Token 花在了哪里**，核对 **模型读过哪些 Skill、调用过哪些工具和插件**。

[安装](#安装) · [排查用量突增](#排查用量突增) · [核对 Skill](#核对-skill) · [完整手册](docs/guide.md)

![图书检索演示会话的 Token 构成、缓存命中和耗时分布](assets/readme/overview.png)

下面用一次「图书检索」任务走一遍。所有截图都来自插件实际界面，使用虚构的演示日志，共 5 轮、19 次请求。

## 安装

准备好 [Node.js 24 或更高版本](https://nodejs.org/)、Git、支持插件的 Codex CLI 和支持侧栏页签的 Codex 桌面端。打开终端，运行以下两行。

```sh
codex plugin marketplace add Narcissu-s1/codex-context-viewer
codex plugin add codex-context-viewer@codex-context-viewer
```

完全退出并重新启动 Codex，打开一段有对话记录的会话，在侧栏点 **＋ → Codex Context viewer**。点面板顶部的会话名称可以切换会话。

<details>
<summary>为什么要运行两条命令？</summary>

第一条把这个 GitHub 仓库添加为自定义插件市场。Codex 读取[市场清单](.agents/plugins/marketplace.json)，找到仓库里的插件目录。

第二条按 `插件名@市场名` 安装并启用插件。两个名称都叫 `codex-context-viewer`。Codex 从本机缓存运行插件，通过 Node.js 启动本地 MCP 服务。分词器已随包提供，无需执行 npm install，也无需单独启动网页。

</details>

<details>
<summary>下载 ZIP 安装，或只用浏览器看</summary>

[下载 ZIP](https://github.com/Narcissu-s1/codex-context-viewer/archive/refs/heads/main.zip)，完整解压到固定目录，保留隐藏目录。在包含 README.md 的目录打开终端。

```sh
codex plugin marketplace add .
codex plugin add codex-context-viewer@codex-context-viewer
```

如果只想在浏览器里看，可以跳过这两条命令。Windows 上双击「打开监控面板.cmd」，也可以运行 `node ./plugins/context-lens/web.mjs` 后访问 [127.0.0.1:8769](http://127.0.0.1:8769/)。

</details>

## 排查用量突增

**累计用了 168.7k，为什么窗口只占了 12.9k？** 每次请求都可能重新带上前面的对话。顶部统计把每次输入和输出累加，「当前上下文」只看最近一次请求的输入。图中的窗口上限为 128k，最近一次用了 10.1%。

在「上下文时间线」切换 **轮次 / 步骤**。悬停预览，点击柱子固定一次请求，按左右方向键前后对照。按 Esc 回到最新一步。

![左侧展示窗口占用和五轮请求的变化，右侧按类别拆分上下文](assets/readme/timeline.png)

**第 5 轮第 2 步，输入增加了约 2,000 Token。** 选中这一步，在右侧点「比前步」，展开「工具结果」。绿色的 **+2.0k** 指向一条检索测试输出。点开这一行就能看原文。切到「增量」可以只看变化的条目。

![选择 T5 S2 后，时间线只显示工具结果，右侧定位到新增的 exec_command 返回](assets/readme/tools.png)

## 核对 Skill

点击顶部 **调用 → 全会话 → 核对 Skill**。演示会话列出了 7 个 Skill，只有 `search-design` 和 `ui-review` 有读取记录。点右侧的轮次编号，可以回到读取发生的那一步。

<p align="center"><img src="assets/readme/skills.png" width="600" alt="7 个可用 Skill 中，2 个有读取记录，另外 5 个未见读取或注入"></p>

目录里出现了名称，只说明模型看得到这个 Skill。读取记录能证明文件被读过，无法证明模型遵循了全部指令。日志不完整时，也可能看不到读取记录。

在「功能调用」里切换 **本次 / 本轮 / 全会话**，按名称或类型筛选工具、应用、插件和 MCP 调用。名称旁的两个数字分别是已确认次数和记录总数。

![全会话调用列表，展示命令、补丁和书目搜索 MCP 工具](assets/readme/calls.png)

## 从一次调用追到文件和命令

**上下文事件与文件活动**　点击左侧事件定位到请求。右侧可以按路径筛选，展开文件查看读取、写入和搜索记录。

![Skill 读取和注入事件，以及测试文件和样式表的修改记录](assets/readme/files.png)

**命令执行**　按失败或耗时筛选，展开命令查看退出码和工具返回。命令在这一步发出，结果通常在下一步进入上下文。

![命令运行次数、总耗时、程序分布和每条命令对应的请求](assets/readme/commands.png)

**Agent 网络**　点击子代理节点，切换到它的会话，单独查看它用了多少上下文。图中主会话把键盘导航和窄屏布局交给两个子代理检查。

![主会话与两个子代理的任务关系、窗口占用和耗时](assets/readme/agents.png)

## 数据从哪里来

插件只读本机 Codex 会话日志，默认目录为 `~/.codex/sessions`，支持 `CODEX_HOME`。无需 API Key，不上传会话内容。普通 ChatGPT 网页对话不会出现在这里。

请求用量取自日志，分类数字按可见内容估算，耗时由事件时间戳推算。分词使用 [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)，附带 [MIT 许可证](plugins/context-lens/vendor/gpt-tokenizer/LICENSE)。

[查看完整手册](docs/guide.md) · [侧栏打不开时的处理方法](docs/guide.md#菜单中显示未能显示-codex-context-viewer) · [卸载](docs/guide.md#卸载)
