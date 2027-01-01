# DSH Context 功能对齐清单

对照 Codex Context viewer v1.14.0（`48dec4c`）与 [DSH Context af44b2e](https://github.com/bowenliang123/dsh-context/commit/af44b2e057c33d01b365f73f08bf7be78cdfab22)。

新增发布 **0** 个，新增提交 **0** 条，过滤 **0** 条。待处理 **3** 项，涉及 **6** 条提交。

[历史清单（v1.14.0）](https://github.com/Narcissu-s1/codex-context-viewer/blob/v1.14.0/docs/feature-parity.md) · [历史判断和文件指纹](https://github.com/Narcissu-s1/codex-context-viewer/blob/v1.14.0/scripts/parity.json)

## 发布记录

基线 [v0.103.0](https://github.com/bowenliang123/dsh-context/releases/tag/v0.103.0) 之后没有新 Release。

## 待处理事项

### 待复核 · Codex 侧栏 · 再次点击类别恢复全部

- **上游提交**　[d21ae31](https://github.com/bowenliang123/dsh-context/commit/d21ae31a0b26dd92e20ec5d5a165f6416ccc54ef)
- **本地位置**　[panel.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/panel.js)、[activity.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/activity.js)
- **依据**　00f2e9c 保留焦点，回选仅清除类别。
- **建议**　独立网页和模拟 MCP 宿主已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏复核鼠标和键盘激活，以及搜索、排序和成员选择的保留。

### 待复核 · Codex 侧栏 · 筛选项即时切换与选中色

- **上游提交**　[3220d76](https://github.com/bowenliang123/dsh-context/commit/3220d76d6b319ec214f2558e2f06275e4b5a46ec)、[54e0184](https://github.com/bowenliang123/dsh-context/commit/54e018481f57166045d1656b4f9a3ea74e4b5027)、[578b45b](https://github.com/bowenliang123/dsh-context/commit/578b45b99b18c99bc60c364267da01334074395f)
- **本地位置**　[panel.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/panel.css)、[activity.css](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/activity.css)
- **依据**　561354a 调整文件及事件筛选的着色、过渡和窄栏换行。
- **建议**　独立网页和模拟 MCP 宿主在 380/920px 已通过，待实际客户端验收。
- [ ] **验收或复核**　真实侧栏切换深浅主题，检查选中文字、焦点和长计数换行。

### 待复核 · 定义来源 · 程序内部工具定义和数量

- **上游提交**　[7c6e770](https://github.com/bowenliang123/dsh-context/commit/7c6e770fedc914341d57bee2bc5d817505086e35)、[15c5d38](https://github.com/bowenliang123/dsh-context/commit/15c5d38c3e359af5185db8cf9bd25c0c8c85860a)
- **本地位置**　[context.mjs](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/context.mjs)、[browser.js](https://github.com/Narcissu-s1/codex-context-viewer/blob/48dec4cc71be98205a2483a5923534f29d03aaac/plugins/context-lens/browser.js)
- **依据**　现有 additional_tools 的命名空间没有说明定义是否仅供程序内部使用。
- **建议**　保留原始定义，暂不按调用次数推断内部定义数。
- [ ] **验收或复核**　需要有可靠来源标识的 Codex 日志样本，验证定义与派发分别计数。
