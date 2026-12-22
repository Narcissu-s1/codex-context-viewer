;(() => {
  const button = document.getElementById('version')
  const current = button.querySelector('span').textContent
  const messages = {checking:'正在检查', current:'已是最新', available:'查看更新', ahead:'本地版本较新', unknown:'检查未成功'}
  let info = {state:'checking'}

  function detail() {
    const box = document.getElementById('versionInfo')
    if (!box) return
    const {latest, checkedAt, state} = info
    const time = checkedAt ? new Date(checkedAt).toLocaleString('zh-CN',{hour12:false}) : ''
    box.innerHTML = `<div class="split"><b>当前版本 ${esc(current)}</b>
      <span>${latest ? 'GitHub 主分支 v'+esc(latest) : messages[state]}</span></div>
      <p>${state === 'available' ? '发现新版本。请完全退出并重启 Codex，等待市场刷新后重新打开面板。' :
        state === 'unknown' ? '暂时无法确认最新版本，本地统计仍可使用。' :
        state === 'ahead' ? '本机版本高于 GitHub 主分支，无需降级。' :
        state === 'current' ? '当前版本与 GitHub 主分支一致。' : '正在读取公开的插件清单。'}</p>
      <b>通过 GitHub 市场安装</b>
      <p>支持原生更新的 Codex 会在启动时检查 Git 市场。如果仍是旧版，可在终端执行以下命令，然后重启 Codex。</p>
      <pre>codex plugin marketplace upgrade codex-context-viewer
codex plugin add codex-context-viewer@codex-context-viewer</pre>
      <details><summary>本地目录、ZIP 或网页版</summary>
        <p>先更新原目录中的源码或解压新版 ZIP。使用本地市场时，执行下面的命令并重启 Codex。只用网页版时，重启网页服务即可。</p>
        <pre>codex plugin add codex-context-viewer@codex-context-viewer</pre>
      </details>
      <p>${time?'上次检查 '+esc(time)+'。':''}面板每 24 小时最多读取一次公开清单，不上传会话，也不更改安装目录。</p>
      <a href="https://github.com/Narcissu-s1/codex-context-viewer#更新" target="_blank" rel="noopener noreferrer">查看 GitHub 更新说明 ↗</a>`
  }

  button.onclick = () => {
    modal('版本与更新','<div id="versionInfo"></div>')
    detail()
  }

  async function refresh() {
    try { info = await queryLens({op:'version'}) }
    catch { info = {state:'unknown'} }
    const {state,latest} = info
    const available = state === 'available'
    button.dataset.state = state
    button.querySelector('span').textContent = available ? current+' ↑' : current
    button.querySelector('small').textContent = available ? '发现 v'+latest+' · 查看更新' : messages[state]
    button.title = current + ' · ' + (available ? '发现新版 v'+latest+'，点击查看更新' : messages[state]+'，点击查看详情')
    button.setAttribute('aria-label',button.title)
    detail()
    const day = 86400000
    setTimeout(refresh, Math.max(60000, (info.checkedAt || Date.now()) + day - Date.now()))
  }
  refresh()
})()
