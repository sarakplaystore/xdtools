import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, test } from 'vitest';
import { executeCodeSandbox, handleEditApi, renderTemplateHtml } from '../src/engine/editApi';

/** Create a mock HTTP IncomingMessage with given method, url, and body */
function createMockRequest(method: string, url: string, body?: unknown): IncomingMessage {
  const req = new EventEmitter() as unknown as IncomingMessage & { method: string; url: string; headers: Record<string, string> };
  req.method = method;
  req.url = url;
  req.headers = { 'content-type': 'application/json' };

  process.nextTick(() => {
    if (body !== undefined) {
      const payload = typeof body === 'string' ? body : JSON.stringify(body);
      req.emit('data', Buffer.from(payload));
    }
    req.emit('end');
  });

  return req as IncomingMessage;
}

/** Create a mock HTTP ServerResponse that collects output */
function createMockResponse(): ServerResponse & {
  _statusCode: number;
  _headers: Record<string, string>;
  _body: string;
  getJson: () => Record<string, unknown>;
} {
  const res = {
    _statusCode: 200,
    _headers: {} as Record<string, string>,
    _body: '',
    get statusCode() {
      return this._statusCode;
    },
    set statusCode(val: number) {
      this._statusCode = val;
    },
    setHeader(key: string, val: string) {
      this._headers[key.toLowerCase()] = val;
      return this;
    },
    getHeader(key: string) {
      return this._headers[key.toLowerCase()];
    },
    end(data?: unknown) {
      if (data) this._body += String(data);
    },
    getJson() {
      return JSON.parse(this._body);
    },
  };
  return res as unknown as ServerResponse & {
    _statusCode: number;
    _headers: Record<string, string>;
    _body: string;
    getJson: () => Record<string, unknown>;
  };
}

describe('executeCodeSandbox', () => {
  test('evaluates simple JS expression and returns value', () => {
    const res = executeCodeSandbox('const a = 10; const b = 25; return a + b;');
    expect(res.success).toBe(true);
    expect(res.result).toBe(35);
    expect(res.errors).toEqual([]);
  });

  test('captures console.log output inside VM', () => {
    const res = executeCodeSandbox('console.log("hello", 123); console.info("status ok"); return true;');
    expect(res.success).toBe(true);
    expect(res.logs).toContain('hello 123');
    expect(res.logs).toContain('[INFO] status ok');
    expect(res.result).toBe(true);
  });

  test('catches runtime errors cleanly without crashing', () => {
    const res = executeCodeSandbox('const x = null; return x.nonExistent();');
    expect(res.success).toBe(false);
    expect(res.error).toBeDefined();
    expect(res.errors.length).toBeGreaterThan(0);
  });
});

describe('renderTemplateHtml', () => {
  test('interpolates variables in html template', () => {
    const html = '<div class="card"><h1>{{ title }}</h1><p>{{desc}}</p></div>';
    const rendered = renderTemplateHtml(html, { title: 'Hello World', desc: 'Sample description' });
    expect(rendered).toBe('<div class="card"><h1>Hello World</h1><p>Sample description</p></div>');
  });
});

describe('handleEditApi', () => {
  test('handles OPTIONS with CORS headers', async () => {
    const req = createMockRequest('OPTIONS', '/api/edit');
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(204);
    expect(res.getHeader('access-control-allow-origin')).toBe('*');
  });

  test('GET /api/edit returns API status and capabilities', async () => {
    const req = createMockRequest('GET', '/api/edit');
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(200);
    const data = res.getJson();
    expect(data.status).toBe('ok');
    expect(data.service).toBe('xdtools-edit-api');
    expect(Array.isArray(data.supportedActions)).toBe(true);
  });

  test('POST /api/edit with action: echo returns request details', async () => {
    const req = createMockRequest('POST', '/api/edit', { action: 'echo', testKey: 'testVal' });
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(200);
    const data = res.getJson();
    expect(data.status).toBe('success');
    expect(data.action).toBe('echo');
    expect((data.body as Record<string, unknown>).testKey).toBe('testVal');
  });

  test('POST /api/edit with action: execute runs code in backend sandbox', async () => {
    const req = createMockRequest('POST', '/api/edit', {
      action: 'execute',
      code: 'console.log("server executing"); return { serverHandled: true, calc: 6 * 7 };',
    });
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(200);
    const data = res.getJson();
    expect(data.status).toBe('success');
    expect(data.result).toEqual({ serverHandled: true, calc: 42 });
    expect(data.logs).toContain('server executing');
  });

  test('POST /api/edit with action: mock returns custom status and headers', async () => {
    const req = createMockRequest('POST', '/api/edit', {
      action: 'mock',
      statusCode: 201,
      headers: { 'x-custom-header': 'xdtools-mock' },
      responseData: { created: true, id: 99 },
    });
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.getHeader('x-custom-header')).toBe('xdtools-mock');
    const data = res.getJson();
    expect(data).toEqual({ created: true, id: 99 });
  });

  test('POST /api/edit with action: render returns processed HTML', async () => {
    const req = createMockRequest('POST', '/api/edit', {
      action: 'render',
      html: '<h3>Hello {{username}}!</h3>',
      data: { username: 'ArenaUser' },
    });
    const res = createMockResponse();

    await handleEditApi(req, res);

    expect(res.statusCode).toBe(200);
    const data = res.getJson();
    expect(data.renderedHtml).toBe('<h3>Hello ArenaUser!</h3>');
  });
});
