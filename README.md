<h1 align="center"><img src="plugins/context-lens/assets/lens.png" width="42" alt="透镜图标"> Codex Context viewer</h1>

<p align="center">在 Codex 侧栏逐次查看 Token 用量，核对模型读过哪些 Skill、调用过哪些工具。</p>

<p align="center">
  <a href="https://github.com/Narcissu-s1/codex-context-viewer/tree/v1.10.0">v1.10.0</a> ·
  <a href="#安装"><strong>安装</strong></a> ·
  <a href="#更新">更新</a> ·
  <a href="#追踪-token-增量">查用量</a> ·
  <a href="#核对-skill">核对 Skill</a> ·
  <a href="docs/guide.md">手册</a>
</p>

> **向 [DSH Context](https://github.com/bowenliang123/dsh-context) 的作者 [bowenliang123](https://github.com/bowenliang123) 和所有贡献者致以最崇高的敬意。**
>
> 我想在 Codex 里也能像使用 DSH Context 一样，点一下时间线就看清一次请求。统计卡片、时间线和上下文浏览器的布局与交互几乎都照着原作复刻。我主要做了 Codex 本地日志解析和侧栏适配。喜欢这套设计，欢迎[给原作点颗星 ⭐](https://github.com/bowenliang123/dsh-context)。

![图书检索演示的 5 轮、19 次请求。第 5 轮第 2 步的输入增加了 1,977 Token。](assets/readme/requests.svg)

**只让 Codex 跑一遍测试，输入怎么就多了 1,977 个 Token？** 在这次演示中，测试输出就占了约 1,957 个。

## 安装

推荐通过 **GitHub 市场** 安装，方便 Codex 在启动时自动更新插件。准备好 [Node.js 24+](https://nodejs.org/)、Git、支持插件的 Codex CLI 和支持侧栏页签的 Codex 桌面端，然后在终端执行以下两条命令。

```sh
codex plugin marketplace add Narcissu-s1/codex-context-viewer
codex plugin add codex-context-viewer@codex-context-viewer
```

完全退出并重启 Codex，打开已有对话，在侧栏点 **＋ → Codex Context viewer**。点击面板顶部的会话名即可切换会话。

<details>
<summary>为什么两个名字一样？</summary>

安装命令使用 `插件名@市场名`，这里两者都叫 `codex-context-viewer`。第一条命令让 Codex 从 GitHub 获取[市场清单](.agents/plugins/marketplace.json)，第二条将插件安装到本机缓存并启用。桌面端会通过 Node.js 启动本地 MCP 服务，分词器已随包提供。

</details>

<details>
<summary>下载 ZIP 安装，或直接用浏览器打开</summary>

[下载 ZIP](https://github.com/Narcissu-s1/codex-context-viewer/archive/refs/heads/main.zip)，完整解压到固定目录，保留隐藏目录。在包含 README.md 的目录打开终端。

**使用侧栏**，运行以下命令，然后重启 Codex。

```sh
codex plugin marketplace add .
codex plugin add codex-context-viewer@codex-context-viewer
```

**只用浏览器**，准备好 Node.js 24+ 即可跳过插件安装。Windows 上双击「打开监控面板.cmd」，或运行 `node ./plugins/context-lens/web.mjs`，访问 [127.0.0.1:8769](http://127.0.0.1:8769/)。

</details>

## 更新

**从 v1.9.0 起，点击面板顶部的版本号**，就能看到当前版本、GitHub 主分支版本和上次检查时间。橙色上箭头 **↑** 表示有新版。面板每 24 小时最多检查一次，断网时仍可查看本地统计。

| 安装方式 | 如何更新 |
| --- | --- |
| GitHub 市场（上方推荐方式） | 完全退出并重启 Codex，等待市场自动刷新，再打开侧栏核对版本。 |
| 本地市场（`codex plugin marketplace add .`） | 更新原目录中的文件，再将插件重新安装到 Codex 缓存。 |
| 独立网页版 | 更新源码或解压新版 ZIP，重启网页服务并刷新页面。 |

<details>
<summary>通过 GitHub 安装，重启后仍是旧版？</summary>

在任意目录执行以下命令，手动刷新市场并安装新版。完成后重启 Codex，无需先卸载。

```sh
codex plugin marketplace upgrade codex-context-viewer
codex plugin add codex-context-viewer@codex-context-viewer
```

在 Codex CLI 0.179.0 的隔离测试中，启动 `app-server` 后，Git 市场和已安装的插件从 v1.7.0 自动升级到了 v1.8.0，无需修改 `config.toml`。已打开的页签可能仍在运行旧版本。

</details>

<details>
<summary>通过 Git 克隆或 ZIP 添加了本地市场？</summary>

如果安装时用的是 `codex plugin marketplace add .`，请先更新当初添加市场的目录。

- **Git 克隆**　在原仓库根目录执行 `git pull --ff-only`。确认更新成功后再继续。
- **ZIP 下载**　[下载最新 ZIP](https://github.com/Narcissu-s1/codex-context-viewer/archive/refs/heads/main.zip)，将解压后的仓库内容放回原目录，保留隐藏目录 `.agents`，确保 `README.md` 仍在原位置。

更新文件后，执行以下命令将新版安装到 Codex 缓存，然后重启 Codex。

```sh
codex plugin add codex-context-viewer@codex-context-viewer
```

</details>

<details>
<summary>面板没有版本号，怎么确认安装的是哪一版？</summary>

在终端执行以下命令。

```sh
codex plugin list -m codex-context-viewer --json
```

在 `installed` 列表中找到 `codex-context-viewer`，确认 `version` 与[最新插件清单](https://github.com/Narcissu-s1/codex-context-viewer/blob/main/plugins/context-lens/.codex-plugin/plugin.json)一致，且 `enabled` 为 `true`。

</details>

## 追踪 Token 增量

以下 8 张截图均来自插件实际界面。图表和截图共用一份虚构的「图书检索」日志，包含 5 轮对话、19 次请求。

### 先分清累计用量和窗口占用

这段对话累计用了 **168.7k Token**，最后一次请求却只占了 **128k 窗口的 10.1%**。两个数字回答的是不同的问题。

| 看哪里 | 演示读数 | 统计范围 |
| --- | ---: | --- |
| Token 统计 | 168.7k | 19 次请求的输入和输出之和，重复带上的历史也会重复计入 |
| 当前上下文 | 12.9k | 最近一次请求的输入，选中历史步骤时仍显示最新值 |

![统计面板显示累计用量 168.7k，缓存命中率 90.96%，活跃时长 2 分 11 秒](assets/readme/overview.png)

### 找到突然变高的柱子

在「上下文时间线」选 **轮次** 找到第 5 轮，切到 **步骤**，点击第 2 根柱子固定请求。用 ← → 对照相邻步骤，按 Esc 回到最新请求。

![时间线展示 5 轮请求，右侧上下文浏览器按类别列出输入内容](assets/readme/timeline.png)

### 追到具体的工具返回

第 5 轮第 2 步，输入从 **10,241** 增至 **12,218**。在右侧选 **比前步 → 工具结果**，时间线就只显示工具结果。点击绿色 **+2.0k** 所在的 `exec_command` 行，可以读到检索测试的逐条输出。

![选中 T5 S2 后，工具结果新增一项，约 2,000 Token，右侧显示具体命令返回](assets/readme/tools.png)

展开 `functions.exec` 的参数或返回，可以逐项查看实际执行的工具、来源、状态和日志中保留的内容。脚本里出现但没有执行记录的工具单列为线索。系统提示词切到 Markdown 后，每个代码块可以独立换行和复制。

## 核对 Skill

点 **调用 → 全会话 → 核对 Skill**。默认范围是「本轮」，排查之前的读取记录时先切换到「全会话」。

<p align="center"><img src="assets/readme/skills.png" width="600" alt="7 个可用 Skill 中，search-design 和 ui-review 有读取记录，另外 5 个未见读取或注入"></p>

演示中有 7 个可用 Skill，日志只记录了两次读取。点 `search-design` 右侧的 **1 轮 #1**，就能回到那次请求。

- **出现在目录里**，说明模型可以看到这个 Skill 的名称和简介。
- **读取 SKILL.md**，表示日志中有读取证据。程序内部调用 `skills.read` 时，面板还会核对返回给模型的正文，区分完整、部分、归属不明和未见传回。点击 **正文** 可定位到对应片段。
- **未见读取或注入**，说明所选范围内没有找到相应证据。日志无法证明模型是否遵循了全部指令。

### 查工具、插件、应用和 MCP

在「功能调用」按名称或类型筛选。名称旁的数字表示 **已确认次数 / 记录总数**。点击右侧轮次编号回到调用发生的请求，点击 **参数** 或 **返回** 查看相应的上下文片段。

![全会话调用列表，展示终端命令、补丁和书目搜索 MCP 工具](assets/readme/calls.png)

## 继续追查

<details>
<summary><strong>哪些文件被读写过？</strong>　上下文事件与文件活动</summary>

点击左侧事件定位请求。在右侧按路径筛选，展开文件查看读取、写入和搜索记录。文件活动统计到时间线选中的步骤为止。切换到「整个团队」后，可多选 Agent，展开同一文件查看各自的操作，点击「预览」查看日志中的命令返回或补丁，也可以跳转到来源请求。

![Skill 读取和注入事件，以及测试文件和样式表的修改记录](assets/readme/files.png)

</details>

<details>
<summary><strong>哪条命令失败了，哪条最慢？</strong>　命令执行</summary>

按失败或耗时筛选，展开命令查看退出码，再点「查看工具结果」。命令在这一步发出，结果通常在下一步进入上下文。

![命令运行次数、总耗时、程序分布和每条命令对应的请求](assets/readme/commands.png)

</details>

<details>
<summary><strong>子代理各用了多少上下文？</strong>　Agent 网络</summary>

图中主会话把键盘导航和窄屏布局交给两个子代理检查。悬停查看各自的窗口占用，点击节点切换到对应会话。

![主会话与两个子代理的任务关系、窗口占用和耗时](assets/readme/agents.png)

</details>

## 数据与隐私

插件只读本机 Codex 会话日志，默认目录为 `~/.codex/sessions`，支持 `CODEX_HOME`。无需 API Key，不上传会话内容。普通 ChatGPT 网页对话不会出现在这里。

打开面板时，插件会从 GitHub 读取[公开插件清单](https://github.com/Narcissu-s1/codex-context-viewer/blob/main/plugins/context-lens/.codex-plugin/plugin.json)，请求中不含会话内容、路径或本机版本号。同一 `CODEX_HOME` 下的面板共用 24 小时缓存，检查失败也会记录尝试时间。断网时本地统计照常工作。

请求用量取自日志，分类数字按可见内容估算，耗时由事件时间戳推算。分词使用 [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)，附带 [MIT 许可证](plugins/context-lens/vendor/gpt-tokenizer/LICENSE)。

[使用手册](docs/guide.md) · [侧栏打不开](docs/guide.md#菜单中显示未能显示-codex-context-viewer) · [统计口径](docs/guide.md#数据口径) · [卸载](docs/guide.md#卸载)
