/**
 * Backend API handler for xdtools full-stack code editor (/api/edit).
 * Works across both Vercel Serverless Functions and Vite local development server.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as vm from 'node:vm';

export interface EditApiExecutePayload {
  action: 'execute' | 'eval';
  code: string;
  context?: Record<string, unknown>;
}

export interface EditApiEchoPayload {
  action: 'echo';
  [key: string]: unknown;
}

export interface EditApiMockPayload {
  action: 'mock';
  statusCode?: number;
  headers?: Record<string, string>;
  responseData?: unknown;
  delayMs?: number;
}

export interface EditApiRenderPayload {
  action: 'render';
  html: string;
  data?: Record<string, unknown>;
}

export type EditApiPayload =
  | EditApiExecutePayload
  | EditApiEchoPayload
  | EditApiMockPayload
  | EditApiRenderPayload
  | { action?: string; [key: string]: unknown };

/** Helper to read raw body from IncomingMessage. */
export async function readRequestBody(req: IncomingMessage): Promise<string> {
  const reqWithBody = req as IncomingMessage & { body?: unknown };
  if (reqWithBody.body !== undefined && reqWithBody.body !== null) {
    if (typeof reqWithBody.body === 'string') return reqWithBody.body;
    return JSON.stringify(reqWithBody.body);
  }

  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Execute JavaScript safely in an isolated VM sandbox. */
export function executeCodeSandbox(code: string, userContext: Record<string, unknown> = {}) {
  const logs: string[] = [];
  const errors: string[] = [];

  const customConsole = {
    log: (...args: unknown[]) => logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    info: (...args: unknown[]) => logs.push('[INFO] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    warn: (...args: unknown[]) => logs.push('[WARN] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
    error: (...args: unknown[]) => errors.push('[ERROR] ' + args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')),
  };

  const sandbox: Record<string, unknown> = {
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
    // Wrap code in a function or allow top-level expressions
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
  } catch (err: unknown) {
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

/** Render HTML by interpolating simple variables {{key}}. */
export function renderTemplateHtml(html: string, data: Record<string, unknown> = {}): string {
  let output = html;
  for (const [k, v] of Object.entries(data)) {
    const regex = new RegExp(`{{\\s*${k}\\s*}}`, 'g');
    output = output.replace(regex, String(v));
  }
  return output;
}

/**
 * Main HTTP request dispatcher for /api/edit.
 */
export async function handleEditApi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // CORS headers for local preview and cross-origin calls
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const sendJson = (statusCode: number, data: unknown) => {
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
    let payload: EditApiPayload = {};

    if (rawBody.trim()) {
      try {
        payload = JSON.parse(rawBody);
      } catch {
        // If not JSON, treat as raw text or echo
        payload = { action: 'echo', rawText: rawBody };
      }
    }

    const rawPayload: Record<string, unknown> = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
    const action = typeof rawPayload.action === 'string' ? rawPayload.action : 'echo';

    switch (action) {
      case 'execute':
      case 'eval': {
        const code = typeof rawPayload.code === 'string' ? rawPayload.code : '';
        const execution = executeCodeSandbox(code, (rawPayload.context as Record<string, unknown>) || {});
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
        const statusCode = typeof rawPayload.statusCode === 'number' ? rawPayload.statusCode : 200;
        const delay = Math.min(Math.max(Number(rawPayload.delayMs) || 0, 0), 2000);
        if (rawPayload.headers && typeof rawPayload.headers === 'object') {
          for (const [k, v] of Object.entries(rawPayload.headers as Record<string, unknown>)) {
            res.setHeader(k, String(v));
          }
        }
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        sendJson(statusCode, rawPayload.responseData ?? { status: 'mocked', received: rawPayload });
        return;
      }

      case 'render': {
        const rawHtml = typeof rawPayload.html === 'string' ? rawPayload.html : '';
        const rendered = renderTemplateHtml(rawHtml, (rawPayload.data as Record<string, unknown>) || {});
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
          body: rawPayload,
          timestamp: new Date().toISOString(),
          backend: 'xdtools-node-api',
        });
        return;
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    sendJson(500, {
      status: 'error',
      message: 'Failed to process API request',
      error: message,
      timestamp: new Date().toISOString(),
    });
  }
}
