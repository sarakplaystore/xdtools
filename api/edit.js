/**
 * Vercel Serverless Function: /api/edit
 * Native Node.js 22+ ES module with zero external dependencies.
 * Handles code execution, mock APIs, HTML rendering, and request inspection.
 */
import * as vm from 'node:vm';

export async function readRequestBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return req.body;
    return JSON.stringify(req.body);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function executeCodeSandbox(code, userContext = {}) {
  const logs = [];
  const errors = [];

  const customConsole = {
    log: (...args) => logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    info: (...args) => logs.push('[INFO] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    warn: (...args) => logs.push('[WARN] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    error: (...args) => errors.push('[ERROR] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
  };

  const sandbox = {
    console: customConsole,
    JSON,
    Math,
    Date,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURI,
    decodeURI,
    encodeURIComponent,
    decodeURIComponent,
    Buffer,
    ...userContext,
  };

  const context = vm.createContext(sandbox);
  const start = Date.now();

  try {
    const wrapped = `(() => {\n${code}\n})()`;
    const result = vm.runInContext(wrapped, context, { timeout: 2000 });
    const durationMs = Date.now() - start;

    return {
      success: true,
      result: result === undefined ? null : result,
      logs,
      errors,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      error: message,
      logs,
      errors: [...errors, message],
      durationMs,
    };
  }
}

export function renderTemplateHtml(html, data = {}) {
  let output = html;
  for (const [k, v] of Object.entries(data)) {
    const regex = new RegExp(`{{\\s*${k}\\s*}}`, 'g');
    output = output.replace(regex, String(v));
  }
  return output;
}

export async function handleEditApi(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const sendJson = (statusCode, data) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data, null, 2));
  };

  if (req.method === 'GET') {
    sendJson(200, {
      status: 'ok',
      service: 'xdtools-edit-api',
      message: 'Full-stack code editor backend API is active and running.',
      timestamp: new Date().toISOString(),
      routes: {
        get: 'Check status and documentation',
        post: 'Execute code, echo requests, mock responses, or render HTML templates',
      },
      supportedActions: ['execute', 'echo', 'mock', 'render', 'status'],
      examples: [
        { action: 'echo', message: 'Hello xdtools!' },
        { action: 'execute', code: 'console.log("running in node vm"); return { sum: 20 + 22 };' },
        { action: 'mock', statusCode: 200, responseData: { custom: true } },
        { action: 'render', html: '<h1>Hello {{name}}</h1>', data: { name: 'World' } },
      ],
    });
    return;
  }

  try {
    const rawBody = await readRequestBody(req);
    let payload = {};

    if (rawBody.trim()) {
      try {
        payload = JSON.parse(rawBody);
      } catch {
        payload = { action: 'echo', rawText: rawBody };
      }
    }

    const action = payload.action || 'echo';

    switch (action) {
      case 'execute':
      case 'eval': {
        const code = typeof payload.code === 'string' ? payload.code : '';
        const execution = executeCodeSandbox(code, payload.context || {});
        sendJson(execution.success ? 200 : 400, {
          status: execution.success ? 'success' : 'error',
          action: 'execute',
          result: execution.result,
          error: execution.error,
          logs: execution.logs,
          errors: execution.errors,
          durationMs: execution.durationMs,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      case 'mock': {
        const statusCode = typeof payload.statusCode === 'number' ? payload.statusCode : 200;
        const delay = Math.min(Math.max(Number(payload.delayMs) || 0, 0), 2000);
        if (payload.headers && typeof payload.headers === 'object') {
          for (const [k, v] of Object.entries(payload.headers)) {
            res.setHeader(k, String(v));
          }
        }
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        sendJson(statusCode, payload.responseData ?? { status: 'mocked', received: payload });
        return;
      }

      case 'render': {
        const rawHtml = typeof payload.html === 'string' ? payload.html : '';
        const rendered = renderTemplateHtml(rawHtml, payload.data || {});
        sendJson(200, {
          status: 'success',
          action: 'render',
          renderedHtml: rendered,
          length: rendered.length,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      case 'status': {
        sendJson(200, {
          status: 'ok',
          uptimeSeconds: process.uptime(),
          nodeVersion: process.version,
          memoryUsage: process.memoryUsage(),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      case 'echo':
      default: {
        sendJson(200, {
          status: 'success',
          action: 'echo',
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: payload,
          timestamp: new Date().toISOString(),
          backend: 'xdtools-node-api',
        });
        return;
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    sendJson(500, {
      status: 'error',
      message: 'Failed to process API request',
      error: message,
      timestamp: new Date().toISOString(),
    });
  }
}

export default async function handler(req, res) {
  return handleEditApi(req, res);
}
