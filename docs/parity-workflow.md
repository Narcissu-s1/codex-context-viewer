# DSH Context 变更追踪

[本次清单](feature-parity.md) · [对标项目](https://github.com/bowenliang123/dsh-context) · [判断依据与基线](../scripts/parity.json)

## 运行

在本仓库根目录使用 Python 3.10+、Git 和已登录的 GitHub CLI。脚本使用标准库，不需要启动插件或读取会话日志。

```sh
python -X utf8 scripts/parity.py
```

本地结果写入 `docs/feature-parity.md`。脚本只在 `dist/dsh-upstream` 获取上游 Git 对象，不检出或执行上游代码。网络失败、缓存地址不符或主线历史改写时停止，保留上次成功的清单。

[GitHub Actions](../.github/workflows/feature-parity.yml) 配置为北京时间每天 09:17，也可手动运行。工作流进入默认分支并启用 Actions 后生效。在 [Actions 的「DSH Context 功能对齐」](https://github.com/Narcissu-s1/codex-context-viewer/actions/workflows/feature-parity.yml) 中看运行摘要或下载 feature-parity。定时运行只生成报告，仓库内的清单保留上次手动提交的快照。

## 如何判断

1. 以最后核对过的提交和 Release 发布时间为基线。独立查询正式版、预发布版与 main，合并各版本和主线可达的提交，用完整 SHA 去重。发布说明只作概览，不额外生成同名任务。
2. 排除纯空白、可验证的排版重排、仅版本号、推广文案及仅文档、测试或 CI 的提交。保留会改变字号、颜色、溢出和交互的 CSS 修改。无法判断的格式调整留待核对。
3. 未审阅的提交保留原标题、正文摘录及文件路径，按模块匹配候选文件。点击提交查看实际 diff 和测试。确认用户可见行为，再查本地是否已有等效机制。遇到回滚、后续覆盖或同功能连续修补时，先看最终差异再合并判断。
4. 对每项记录现状、建议和可重复验收条件。P0 用于会话无法打开、数据丢失等确实影响本地的故障，P1 用于主要功能缺口，P2 用于体验优化。宿主特有机制或已具备的行为写明无需移植的理由。
5. 在 `scripts/parity.json` 的 reviews 中以完整提交 SHA 保存结论。files 使用插件目录下的文件名。reviewed_files 记录这些文件按 UTF-8、LF 换行计算的 SHA-256，本地文件变动后相关结论会重新标记为待复核。核对同一文件涉及的全部条目后再更新指纹。

## 何时推进基线

运行一次不会清空待办。只有确认一段提交都已验收或决定跳过，才把 baseline 推进到最后核对的提交。release 和 published 独立记录最后核对的发布标签和发布时间，主分支先合入、之后才发布的版本仍会出现在发布记录中。

已审核条目会保留在清单中用于复核，不计入新增提交。若只完成一部分，保留旧基线，逐条标记已对齐。不要直接编辑生成的 Markdown 保存判断，下次运行会重写它。
