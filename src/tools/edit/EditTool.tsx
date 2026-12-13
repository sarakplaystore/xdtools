import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../app/i18n';
import { IconCode } from '../../components/icons';
import './edit.css';
import { TEMPLATES } from './templates';

type CodeTab = 'html' | 'css' | 'js' | 'backend';
type ViewTab = 'preview' | 'backend_tester' | 'guide' | 'console';
type DeviceMode = 'desktop' | 'tablet' | 'mobile';

interface ConsoleEntry {
  id: string;
  type: 'log' | 'info' | 'warn' | 'error';
  message: string;
  time: string;
}

export function EditTool() {
  const { t } = useI18n();
  const [templateId, setTemplateId] = useState<string>('fullstack');

  const currentTemplate = useMemo(() => {
    return TEMPLATES.find((tmpl) => tmpl.id === templateId) || TEMPLATES[0];
  }, [templateId]);

  const [html, setHtml] = useState(currentTemplate.html);
  const [css, setCss] = useState(currentTemplate.css);
  const [js, setJs] = useState(currentTemplate.js);
  const [backendCode, setBackendCode] = useState(currentTemplate.backendCode);

  const [activeCodeTab, setActiveCodeTab] = useState<CodeTab>('html');
  const [activeViewTab, setActiveViewTab] = useState<ViewTab>('preview');
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('desktop');
  const [autoRun, setAutoRun] = useState(true);

  // Backend tester state
  const [apiMethod, setApiMethod] = useState<'GET' | 'POST'>('POST');
  const [apiPayload, setApiPayload] = useState(currentTemplate.apiPayload);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiResult, setApiResult] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<number | null>(null);
  const [apiDuration, setApiDuration] = useState<number | null>(null);

  // Console output
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [copied, setCopied] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Load from template
  const applyTemplate = useCallback((id: string) => {
    const tmpl = TEMPLATES.find((t) => t.id === id);
    if (!tmpl) return;
    setTemplateId(id);
    setHtml(tmpl.html);
    setCss(tmpl.css);
    setJs(tmpl.js);
    setBackendCode(tmpl.backendCode);
    setApiPayload(tmpl.apiPayload);
    setApiResult(null);
    setApiStatus(null);
  }, []);

  // Update preview bundle
  const updatePreview = useCallback(() => {
    if (!iframeRef.current) return;

    const combinedDoc = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <style>${css}</style>
        </head>
        <body>
          ${html}
          <script>
            (function() {
              const origLog = console.log;
              const origError = console.error;
              const origWarn = console.warn;
              const origInfo = console.info;

              function postToParent(type, args) {
                try {
                  const msg = Array.from(args).map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
                  window.parent.postMessage({ type: 'xdtools_console', level: type, message: msg }, '*');
                } catch(e) {}
              }

              console.log = function(...args) { origLog.apply(console, args); postToParent('log', args); };
              console.error = function(...args) { origError.apply(console, args); postToParent('error', args); };
              console.warn = function(...args) { origWarn.apply(console, args); postToParent('warn', args); };
              console.info = function(...args) { origInfo.apply(console, args); postToParent('info', args); };

              window.addEventListener('error', function(e) {
                postToParent('error', [e.message]);
              });
            })();
          </script>
          <script>
            try {
              ${js}
            } catch (err) {
              console.error('Runtime error in client script: ' + err.message);
            }
          </script>
        </body>
      </html>
    `;

    const blob = new Blob([combinedDoc], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    iframeRef.current.src = url;
  }, [html, css, js]);

  // Debounced auto-run
  useEffect(() => {
    if (!autoRun) return;
    const timer = setTimeout(() => {
      updatePreview();
    }, 400);
    return () => clearTimeout(timer);
  }, [html, css, js, autoRun, updatePreview]);

  // Listen for iframe console messages
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'xdtools_console') {
        setLogs((prev) => [
          ...prev.slice(-99),
          {
            id: Math.random().toString(36).substring(2, 9),
            type: event.data.level || 'log',
            message: event.data.message,
            time: new Date().toLocaleTimeString(),
          },
        ]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Send request to /api/edit
  const callBackendApi = async () => {
    setApiLoading(true);
    setApiResult(null);
    const start = performance.now();

    try {
      let options: RequestInit = { method: apiMethod };

      if (apiMethod === 'POST') {
        options = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: apiPayload,
        };
      }

      const res = await fetch('/api/edit', options);
      const duration = Math.round(performance.now() - start);
      const data = await res.json();

      setApiStatus(res.status);
      setApiDuration(duration);
      setApiResult(JSON.stringify(data, null, 2));

      setLogs((prev) => [
        ...prev,
        {
          id: Math.random().toString(36).substring(2, 9),
          type: res.ok ? 'info' : 'error',
          message: `[API ${apiMethod} /api/edit] Status: ${res.status} (${duration}ms)`,
          time: new Date().toLocaleTimeString(),
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setApiStatus(500);
      setApiDuration(Math.round(performance.now() - start));
      setApiResult(`Network/API Error: ${msg}`);
      setLogs((prev) => [
        ...prev,
        {
          id: Math.random().toString(36).substring(2, 9),
          type: 'error',
          message: `[API ${apiMethod} /api/edit Error] ${msg}`,
          time: new Date().toLocaleTimeString(),
        },
      ]);
    } finally {
      setApiLoading(false);
    }
  };

  // Download complete standalone HTML
  const downloadHtml = () => {
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Exported Page — xdtools</title>
  <style>
${css}
  </style>
</head>
<body>
${html}
  <script>
${js}
  </script>
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xdtools-edit.html';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Share URL with state in hash
  const shareUrl = () => {
    try {
      const stateObj = { h: html, c: css, j: js, b: backendCode };
      const encoded = encodeURIComponent(JSON.stringify(stateObj));
      window.location.hash = `data=${encoded}`;
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard errors */
    }
  };

  // Restore from URL hash on first load
  useEffect(() => {
    try {
      const hash = window.location.hash.slice(1);
      if (hash.startsWith('data=')) {
        const raw = decodeURIComponent(hash.replace('data=', ''));
        const parsed = JSON.parse(raw);
        if (parsed.h !== undefined) setHtml(parsed.h);
        if (parsed.c !== undefined) setCss(parsed.c);
        if (parsed.j !== undefined) setJs(parsed.j);
        if (parsed.b !== undefined) setBackendCode(parsed.b);
      }
    } catch {
      /* ignore parsing error */
    }
  }, []);

  return (
    <section className="sec sec--top">
      <div className="editor-wrap">
        {/* Header bar */}
        <div className="editor-bar">
          <div className="editor-bar__group">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
              <IconCode size={22} />
              <span>{t('tool.codeeditor')}</span>
            </span>

            <select
              className="editor-select"
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
              aria-label="Select Template"
            >
              {TEMPLATES.map((tmpl) => (
                <option key={tmpl.id} value={tmpl.id}>
                  {tmpl.name}
                </option>
              ))}
            </select>
          </div>

          <div className="editor-bar__group">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" checked={autoRun} onChange={(e) => setAutoRun(e.target.checked)} />
              <span>Auto Run</span>
            </label>

            <button type="button" className="btn btn--sm btn--dark" onClick={updatePreview}>
              ▶ Run
            </button>

            <button type="button" className="btn btn--sm btn--ghost" onClick={shareUrl}>
              {copied ? '✓ Copied URL' : '🔗 Share'}
            </button>

            <button type="button" className="btn btn--sm btn--ghost" onClick={downloadHtml}>
              ↓ Download
            </button>

            <button type="button" className="btn btn--sm btn--ghost" onClick={() => applyTemplate(templateId)}>
              Reset
            </button>
          </div>
        </div>

        {/* Main Grid: Code on left, Preview / Backend on right */}
        <div className="editor-grid">
          {/* Code Tabs & Textarea */}
          <div className="editor-panel">
            <div className="editor-tabs" role="tablist">
              <button
                type="button"
                className={'editor-tab' + (activeCodeTab === 'html' ? ' is-active' : '')}
                onClick={() => setActiveCodeTab('html')}
              >
                <span>HTML</span>
                <span className="editor-tab__badge">index.html</span>
              </button>

              <button
                type="button"
                className={'editor-tab' + (activeCodeTab === 'css' ? ' is-active' : '')}
                onClick={() => setActiveCodeTab('css')}
              >
                <span>CSS</span>
                <span className="editor-tab__badge">style.css</span>
              </button>

              <button
                type="button"
                className={'editor-tab' + (activeCodeTab === 'js' ? ' is-active' : '')}
                onClick={() => setActiveCodeTab('js')}
              >
                <span>JavaScript</span>
                <span className="editor-tab__badge">client.js</span>
              </button>

              <button
                type="button"
                className={'editor-tab' + (activeCodeTab === 'backend' ? ' is-active' : '')}
                onClick={() => setActiveCodeTab('backend')}
              >
                <span>Backend Node.js</span>
                <span className="editor-tab__badge">api/edit</span>
              </button>
            </div>

            <div className="editor-codebox">
              {activeCodeTab === 'html' && (
                <textarea
                  className="editor-textarea"
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  placeholder="Enter HTML markup here..."
                  spellCheck={false}
                  autoCapitalize="none"
                  autoComplete="off"
                />
              )}

              {activeCodeTab === 'css' && (
                <textarea
                  className="editor-textarea"
                  value={css}
                  onChange={(e) => setCss(e.target.value)}
                  placeholder="Enter CSS stylesheet here..."
                  spellCheck={false}
                  autoCapitalize="none"
                  autoComplete="off"
                />
              )}

              {activeCodeTab === 'js' && (
                <textarea
                  className="editor-textarea"
                  value={js}
                  onChange={(e) => setJs(e.target.value)}
                  placeholder="Enter client JavaScript here..."
                  spellCheck={false}
                  autoCapitalize="none"
                  autoComplete="off"
                />
              )}

              {activeCodeTab === 'backend' && (
                <textarea
                  className="editor-textarea"
                  value={backendCode}
                  onChange={(e) => setBackendCode(e.target.value)}
                  placeholder="// Backend code for /api/edit..."
                  spellCheck={false}
                  autoCapitalize="none"
                  autoComplete="off"
                />
              )}
            </div>
          </div>

          {/* Right Panel: Output, Preview, Backend Tester, Console */}
          <div className="editor-panel">
            <div className="preview-header">
              <div className="editor-tabs" style={{ padding: 0, border: 'none', background: 'transparent' }}>
                <button
                  type="button"
                  className={'editor-tab' + (activeViewTab === 'preview' ? ' is-active' : '')}
                  onClick={() => setActiveViewTab('preview')}
                >
                  <span>Live Preview</span>
                </button>

                <button
                  type="button"
                  className={'editor-tab' + (activeViewTab === 'backend_tester' ? ' is-active' : '')}
                  onClick={() => setActiveViewTab('backend_tester')}
                >
                  <span>Backend API Tester</span>
                  <span className="editor-tab__badge">/api/edit</span>
                </button>

                <button
                  type="button"
                  className={'editor-tab' + (activeViewTab === 'guide' ? ' is-active' : '')}
                  onClick={() => setActiveViewTab('guide')}
                >
                  <span>Backend & Vercel Guide</span>
                </button>

                <button
                  type="button"
                  className={'editor-tab' + (activeViewTab === 'console' ? ' is-active' : '')}
                  onClick={() => setActiveViewTab('console')}
                >
                  <span>Console ({logs.length})</span>
                </button>
              </div>

              {activeViewTab === 'preview' && (
                <div className="device-switcher">
                  <button
                    type="button"
                    className={'device-btn' + (deviceMode === 'desktop' ? ' is-active' : '')}
                    onClick={() => setDeviceMode('desktop')}
                    title="Desktop (100%)"
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    className={'device-btn' + (deviceMode === 'tablet' ? ' is-active' : '')}
                    onClick={() => setDeviceMode('tablet')}
                    title="Tablet (768px)"
                  >
                    Tablet
                  </button>
                  <button
                    type="button"
                    className={'device-btn' + (deviceMode === 'mobile' ? ' is-active' : '')}
                    onClick={() => setDeviceMode('mobile')}
                    title="Mobile (375px)"
                  >
                    Mobile
                  </button>
                </div>
              )}
            </div>

            {/* Preview Iframe */}
            {activeViewTab === 'preview' && (
              <div className="preview-container">
                <iframe
                  ref={iframeRef}
                  className={`preview-iframe preview-iframe--${deviceMode}`}
                  title="Live Preview"
                  sandbox="allow-scripts allow-modals allow-forms allow-same-origin"
                />
              </div>
            )}

            {/* Backend Tester Interface */}
            {activeViewTab === 'backend_tester' && (
              <div className="backend-tester">
                <div className="backend-urlbar">
                  <select
                    className="backend-method"
                    value={apiMethod}
                    onChange={(e) => setApiMethod(e.target.value as 'GET' | 'POST')}
                  >
                    <option value="POST">POST</option>
                    <option value="GET">GET</option>
                  </select>

                  <input className="backend-input" value="/api/edit" readOnly />

                  <button
                    type="button"
                    className="btn btn--sm btn--dark"
                    onClick={callBackendApi}
                    disabled={apiLoading}
                  >
                    {apiLoading ? 'Sending...' : 'Send Request'}
                  </button>
                </div>

                {apiMethod === 'POST' && (
                  <div>
                    <div className="backend-section-title">Request JSON Body</div>
                    <textarea
                      className="backend-body-editor"
                      value={apiPayload}
                      onChange={(e) => setApiPayload(e.target.value)}
                      placeholder='{ "action": "echo", ... }'
                      spellCheck={false}
                    />
                  </div>
                )}

                <div>
                  <div className="backend-section-title">Response</div>
                  <div className="backend-result">
                    <div className="backend-result-hdr">
                      {apiStatus !== null ? (
                        <span
                          className={`backend-status-tag backend-status-tag--${apiStatus < 400 ? 'ok' : 'err'}`}
                        >
                          HTTP {apiStatus} {apiDuration !== null && `· ${apiDuration} ms`}
                        </span>
                      ) : (
                        <span>No request sent yet</span>
                      )}
                      <span>Endpoint: /api/edit</span>
                    </div>

                    <pre className="backend-result-pre">
                      {apiResult || 'Click "Send Request" to test the real /api/edit backend endpoint.'}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {/* Backend & Vercel Guide */}
            {activeViewTab === 'guide' && (
              <div className="guide-panel">
                <div className="guide-card">
                  <h3>⚡ Silent Backend Feature Architecture</h3>
                  <p>
                    This full-stack editor and its backend APIs are configured as a <strong>silent backend feature</strong>. It is not advertised in the public navigation bar or tool grids, but is directly accessible at <code>/edit</code> and via API at <code>/api/edit</code>.
                  </p>
                </div>

                <div className="guide-card">
                  <h3>🚀 Adding Additional Functions on Vercel</h3>
                  <p>
                    Vercel automatically turns any file placed in the <code>api/</code> directory into a Serverless Function with zero extra configuration.
                  </p>
                  <p>To add a new endpoint (for example, <code>/api/custom</code>):</p>
                  <ol className="guide-list">
                    <li>Create <code>api/custom.js</code> in your repository.</li>
                    <li>Export an <code>async function handler(req, res)</code>:</li>
                  </ol>
                  <div className="guide-code">{`// api/custom.js
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'POST') {
    const { message } = req.body || {};
    return res.status(200).json({ status: 'ok', received: message });
  }

  return res.status(200).json({ status: 'ready', endpoint: '/api/custom' });
}`}</div>
                  <p style={{ marginTop: 8 }}>
                    In <code>vercel.json</code>, the SPA rewrite rule is already configured with <code>(?!...|api/)</code>, so all requests to <code>/api/*</code> are immediately routed directly to your Vercel serverless functions without being rewritten to <code>index.html</code>.
                  </p>
                </div>

                <div className="guide-card">
                  <h3>📡 Calling Backend from Frontend Client Code</h3>
                  <p>Inside your HTML/JavaScript, make standard <code>fetch()</code> requests to any backend endpoint:</p>
                  <div className="guide-code">{`// Client-side JavaScript (client.js)
const response = await fetch('/api/edit', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    action: 'execute',
    code: 'console.log("Hello server"); return { math: 10 * 4.2 };'
  })
});
const data = await response.json();
console.log('Result:', data.result);`}</div>
                </div>

                <div className="guide-card">
                  <h3>🛠️ Supported Actions on /api/edit</h3>
                  <ul className="guide-list">
                    <li><code>action: "execute"</code> — Executes sandboxed Node.js VM code and returns output, errors, and return values.</li>
                    <li><code>action: "mock"</code> — Simulates custom HTTP status codes (200, 201, 404, 500), custom headers, and response payloads.</li>
                    <li><code>action: "render"</code> — Performs server-side HTML template variable interpolation (<code>{"{{variable}}"}</code>).</li>
                    <li><code>action: "echo"</code> — Inspects incoming headers, method, and payload for network debugging.</li>
                    <li><code>GET /api/edit</code> — Health check returning server uptime, timestamp, and documentation.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Console Output */}
            {activeViewTab === 'console' && (
              <div className="console-panel">
                <div className="console-bar">
                  <span>Console logs & runtime errors</span>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    style={{ height: 26, fontSize: 11 }}
                    onClick={() => setLogs([])}
                  >
                    Clear Console
                  </button>
                </div>

                <div className="console-logs">
                  {logs.length === 0 ? (
                    <div className="console-empty">No console messages yet. Run code to view output.</div>
                  ) : (
                    logs.map((entry) => (
                      <div key={entry.id} className={`console-item console-item--${entry.type}`}>
                        <span style={{ opacity: 0.6, marginRight: 8, fontSize: 11 }}>{entry.time}</span>
                        <span>{entry.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
