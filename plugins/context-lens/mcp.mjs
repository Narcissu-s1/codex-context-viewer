import { createInterface } from 'node:readline';
import { getData, page } from './service.mjs';
import manifest from './plugin.json' with { type: 'json' };

const title = manifest.extensions['com.openai'].interface.displayName;
const resource = {
  name: title,
  uri: 'ui://context-lens/panel.html',
  mimeType: 'text/html;profile=mcp-app',
};
// 客户端可能保留升级前的页签地址，旧进程的安装目录也可能已被清理。
const panelHtml = page();
const legacyPanel = /^ui:\/\/context-lens\/panel-\d+\.\d+\.\d+\.html$/;
const queryTypes = ['sessions', 'inspect', 'detail', 'browse', 'piece', 'skills', 'network', 'pulse', 'agent', 'command', 'files', 'filePreview', 'duplicates', 'version'];
const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const tools = [
  {
    name: 'lens_open',
    title,
    description: manifest.description,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations,
    _meta: {
      ui: { resourceUri: resource.uri, visibility: ['app'] },
      'openai/ui': { entrypoints: [{ type: 'thread' }] },
    },
  },
  {
    name: 'lens_query',
    title: '读取本地会话统计',
    description: '供面板查询本地统计。version 仅访问 GitHub 公开的插件清单，不发送会话内容。',
    inputSchema: {
      type: 'object',
      required: ['op'],
      properties: {
        op: { type: 'string', enum: queryTypes },
        id: { type: 'string' },
        initial: { type: 'boolean' },
        refresh: { type: 'boolean' },
        group: { type: 'string', enum: ['all', 'main', 'agent'] },
        query: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 100 },
        request: { type: 'integer', minimum: 0 },
        version: { type: 'string' },
        piece: { type: 'integer', minimum: 0 },
        dispatch: { type: 'integer', minimum: 0 },
        offset: { type: 'integer', minimum: 0 },
        compare: { type: 'integer', minimum: -1 },
      },
      additionalProperties: false,
    },
    annotations: { ...annotations, openWorldHint: true },
    _meta: { ui: { visibility: ['app'] } },
  },
];

async function dispatch(method, params) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: params.protocolVersion || '2025-11-25',
        serverInfo: { name: manifest.name, title, version: manifest.version },
        capabilities: { resources: {}, tools: {} },
      };
    case 'ping':
      return {};
    case 'tools/list':
      return { tools };
    case 'resources/list':
      return { resources: [resource] };
    case 'resources/templates/list':
      return { resourceTemplates: [] };
    case 'resources/read':
      if (params.uri !== resource.uri && !legacyPanel.test(params.uri)) throw new RangeError('面板资源不存在');
      return { contents: [{ ...resource, uri: params.uri, text: panelHtml }] };
    case 'tools/call': {
      if (params.name === 'lens_open') {
        const threadId = params._meta?.threadId || params._meta?.thread_id || null;
        return { content: [], structuredContent: { threadId } };
      }
      if (params.name !== 'lens_query') throw new RangeError('未知工具');
      const args = params.arguments;
      if (!queryTypes.includes(args?.op)) {
        throw new RangeError('未知查询类型');
      }
      try {
        return { content: [], structuredContent: await getData(args) };
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
      }
    }
    default:
      return undefined;
  }
}

// stdio 每行一条 JSON-RPC 消息，通知不回包，避免向宿主混入日志。
function reply(id, body) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...body }) + '\n');
}

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    reply(null, { error: { code: -32700, message: '无法解析 JSON' } });
    continue;
  }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    reply(null, { error: { code: -32600, message: '无效的请求' } });
    continue;
  }
  if (message.id === undefined) continue;
  // 版本检查可能等待外网，不能堵住侧栏的本地查询。
  if (message.method === 'tools/call' && message.params?.arguments?.op === 'version') {
    void respond(message);
  } else {
    await respond(message);
  }
}

async function respond(message) {
  try {
    const result = await dispatch(message.method, message.params || {});
    if (result === undefined) {
      reply(message.id, { error: { code: -32601, message: '未知方法' } });
    } else {
      reply(message.id, { result });
    }
  } catch (error) {
    const code = error instanceof RangeError ? -32602 : -32603;
    reply(message.id, { error: { code, message: error.message } });
  }
}
