(() => {
  if (window.parent === window) {
    window.lensThread = Promise.resolve(new URLSearchParams(location.search).get('thread'));
    window.queryLens = async (args, { signal } = {}) => {
      const params = new URLSearchParams();
      for (const [name, value] of Object.entries(args)) {
        if (value != null && value !== false) params.set(name, value);
      }
      const response = await fetch('/api?' + params, { cache: 'no-store', signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '读取会话失败');
      return data;
    };
    return;
  }

  // 内嵌面板通过 MCP Apps 与宿主通信，无需另开 HTTP 服务。
  const pending = new Map();
  let nextId = 1;
  let closed = false;
  let resolveThread;
  window.lensThread = new Promise(resolve => { resolveThread = resolve; });

  function send(message) {
    window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*');
  }

  function call(method, params) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(new Error('面板已关闭'));
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('等待 Codex 响应超时'));
      }, method === 'ui/initialize' ? 10000 : 60000);
      pending.set(id, { resolve, reject, timer });
      send({ id, method, params });
    });
  }

  window.addEventListener('message', ({ source, data }) => {
    if (source !== window.parent || data?.jsonrpc !== '2.0') return;
    if (data.method === 'ui/notifications/tool-result') {
      resolveThread(data.params?.structuredContent?.threadId || null);
    } else if (data.method === 'ui/resource-teardown') {
      closed = true;
      resolveThread(null);
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error('面板已关闭'));
      }
      pending.clear();
      send({ id: data.id, result: {} });
    } else if (!data.method && pending.has(data.id)) {
      const entry = pending.get(data.id);
      pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) entry.reject(new Error(data.error.message));
      else entry.resolve(data.result);
    }
  });

  const ready = call('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'codex-context-viewer', version: '1.10.0' },
    appCapabilities: {},
  }).then(() => {
    send({ method: 'ui/notifications/initialized' });
    // 宿主未传入入口工具结果时，仍可从本地列表选择会话。
    setTimeout(() => resolveThread(null), 2500);
  });
  ready.catch(() => resolveThread(null));

  window.queryLens = async (args, { signal } = {}) => {
    await ready;
    signal?.throwIfAborted();
    const params = Object.fromEntries(Object.entries(args).filter(([, value]) => value != null));
    const result = await call('tools/call', { name: 'lens_query', arguments: params });
    signal?.throwIfAborted();
    if (result.isError) throw new Error(result.content?.[0]?.text || '读取会话失败');
    return result.structuredContent;
  };
})();
