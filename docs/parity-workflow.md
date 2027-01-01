# DSH Context 变更追踪

[本次清单](feature-parity.md) · [对标项目](https://github.com/bowenliang123/dsh-context) · [判断依据与基线](../scripts/parity.json)

## 运行

在本仓库根目录使用 Python 3.10+、Git 和已登录的 GitHub CLI。脚本使用标准库，不需要启动插件或读取会话日志。

```sh
python -X utf8 scripts/parity.py
```

本地结果写入 `docs/feature-parity.md`。脚本只在 `dist/dsh-upstream` 获取上游 Git 对象，不检出或执行上游代码。网络失败、缓存地址不符或主线历史改写时停止，保留上次成功的清单。

[GitHub Actions](../.github/workflows/feature-parity.yml) 每天按北京时间 09:17 首次检查，13:37 和 20:47 再次检查。三个时段共用同一规则。当前分支当天已有成功运行且报告仍可下载时，跳过生成并在摘要中链接原报告。失败、漏跑或报告已删除时，下次检查会重新生成。任务串行执行，避免延迟触发时同时生成多份报告。

手动运行也计入当天。需要获取当天稍后的新提交时，在 Run workflow 中勾选「即使今天已有报告也重新生成」。各次调度都依赖 GitHub，实际开始时间可能延迟。

在 [Actions 的「DSH Context 功能对齐」](https://github.com/Narcissu-s1/codex-context-viewer/actions/workflows/feature-parity.yml) 中看运行摘要或下载 feature-parity。定时运行只生成报告，仓库内的清单保留上次手动提交的快照。

## 如何判断

1. 以最后核对过的提交和 Release 发布时间为基线。独立查询正式版、预发布版与 main，合并各版本和主线可达的提交，用完整 SHA 去重。发布说明只作概览，不额外生成同名任务。
2. 排除纯空白、可验证的排版重排、仅版本号、推广文案及仅文档、测试或 CI 的提交。保留会改变字号、颜色、溢出和交互的 CSS 修改。无法判断的格式调整留待核对。
3. 未审阅的提交保留原标题、正文摘录及文件路径，按模块匹配候选文件。点击提交查看实际 diff 和测试。确认用户可见行为，再查本地是否已有等效机制。遇到回滚、后续覆盖或同功能连续修补时，先看最终差异再合并判断。
4. 对每项记录现状、建议和可重复验收条件。P0 用于会话无法打开、数据丢失等确实影响本地的故障，P1 用于主要功能缺口，P2 用于体验优化。宿主特有机制或已具备的行为写明无需移植的理由。
5. 在 `scripts/parity.json` 的 reviews 中以完整提交 SHA 保存结论。files 使用插件目录下的文件名。reviewed_files 记录这些文件按 UTF-8、LF 换行计算的 SHA-256，本地文件变动后相关结论会重新标记为待复核。核对同一文件涉及的全部条目后再更新指纹。

## 何时推进基线

清单只展示待处理事项。结论、证据、建议、验收条件和文件列表完全相同的提交合并展示，保留每条提交链接。已对齐或无需移植的判断在当前周期仍参与文件指纹校验，相关代码变动后会重新进入复核。

每轮核对完成后，在 `scripts/parity.json` 中推进基线。先确认范围内每条提交已过滤、已有结论或已按完整 SHA 记录为待复核。将 `archive` 指向保留本轮判断的本地仓库标签或提交，将 `baseline` 推进到最后核对的上游提交。独立更新 `release` 和 `published`，以便主线先合入、之后才发布的版本仍能进入发布记录。

只保留未完成的 `reviews` 和它们引用的文件指纹。基线前的待复核项会继续显示，归档条目不再因日常代码变动重新出现。重新运行脚本，核对待复核的提交集合。直接编辑生成的 Markdown 会在下次运行时被覆盖。

本次从 [v1.14.0 的完整清单](https://github.com/Narcissu-s1/codex-context-viewer/blob/v1.14.0/docs/feature-parity.md) 归档 159 条已处理判断，保留 6 条待复核提交。起点为 DSH Context 主线 `af44b2e` 和正式版 `v0.103.0`。
