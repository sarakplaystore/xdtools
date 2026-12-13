export interface EditorTemplate {
  id: string;
  name: string;
  description: string;
  html: string;
  css: string;
  js: string;
  backendCode: string;
  apiPayload: string;
}

export const TEMPLATES: EditorTemplate[] = [
  {
    id: 'fullstack',
    name: 'Full-Stack App + Backend API',
    description: 'HTML form connecting to the /api/edit backend endpoint with real-time JSON response',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Full-Stack Live Demo</title>
</head>
<body>
  <div class="card">
    <div class="badge">Live Full-Stack Demo</div>
    <h1>HTML + Backend API</h1>
    <p class="sub">This page sends requests to the real <code>/api/edit</code> backend endpoint on this server.</p>

    <form id="apiForm" class="form">
      <div class="field">
        <label for="name">Your Name</label>
        <input type="text" id="name" placeholder="e.g. Sarak" value="Developer" required />
      </div>

      <div class="field">
        <label for="actionType">Backend Action</label>
        <select id="actionType">
          <option value="echo">Echo Request (inspect headers & data)</option>
          <option value="execute">Execute Server-Side Node.js Code</option>
          <option value="render">Render Template on Server</option>
        </select>
      </div>

      <div class="field">
        <label for="message">Message / Input</label>
        <input type="text" id="message" placeholder="Type something for the backend..." value="Building full-stack apps with xdtools" />
      </div>

      <button type="submit" id="submitBtn">Send to /api/edit</button>
    </form>

    <div id="statusBox" class="status-box hidden">
      <div class="status-header">
        <span class="dot"></span>
        <strong id="statusTitle">Backend Response</strong>
        <span id="durationBadge" class="duration"></span>
      </div>
      <pre id="responseJson"></pre>
    </div>
  </div>
</body>
</html>`,
    css: `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f4f6f9;
  color: #0f1419;
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 24px 16px;
}
.card {
  background: #ffffff;
  border-radius: 18px;
  padding: 32px;
  max-width: 520px;
  width: 100%;
  box-shadow: 0 10px 30px rgba(15, 20, 25, 0.08);
  border: 1px solid #e8ebf0;
}
.badge {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  color: #2f6bff;
  background: #eaf1ff;
  padding: 4px 10px;
  border-radius: 999px;
  margin-bottom: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
h1 { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
.sub { font-size: 14px; color: #5b6573; margin-bottom: 24px; line-height: 1.5; }
code { background: #eef2f7; padding: 2px 6px; border-radius: 4px; font-family: monospace; font-size: 13px; }
.form { display: grid; gap: 16px; }
.field { display: grid; gap: 6px; }
label { font-size: 13px; font-weight: 600; color: #2d3748; }
input, select {
  padding: 10px 14px;
  border: 1px solid #d8dee6;
  border-radius: 10px;
  font-size: 14px;
  outline: none;
  transition: border-color 0.15s;
}
input:focus, select:focus { border-color: #2f6bff; box-shadow: 0 0 0 3px rgba(47, 107, 255, 0.15); }
button {
  background: #0f1419;
  color: #ffffff;
  border: none;
  border-radius: 12px;
  padding: 12px;
  font-size: 14.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, transform 0.1s;
}
button:hover { background: #2f6bff; }
button:active { transform: scale(0.98); }
.status-box {
  margin-top: 24px;
  background: #0f1419;
  color: #e2e8f0;
  padding: 16px;
  border-radius: 12px;
  font-size: 13px;
}
.hidden { display: none; }
.status-header { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-size: 12px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #12b76a; }
.duration { margin-left: auto; color: #94a3b8; }
pre {
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.45;
  color: #38bdf8;
  white-space: pre-wrap;
}`,
    js: `const form = document.getElementById('apiForm');
const submitBtn = document.getElementById('submitBtn');
const statusBox = document.getElementById('statusBox');
const responseJson = document.getElementById('responseJson');
const durationBadge = document.getElementById('durationBadge');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitBtn.disabled = true;
  submitBtn.innerText = 'Calling /api/edit...';

  const name = document.getElementById('name').value;
  const action = document.getElementById('actionType').value;
  const message = document.getElementById('message').value;

  const startTime = performance.now();

  let bodyData = { action, name, message };
  if (action === 'execute') {
    bodyData.code = \`console.log("Processing request for: " + \${JSON.stringify(name)});\nreturn { greeting: "Hello " + \${JSON.stringify(name)} + "!", timestamp: new Date().toISOString(), processed: true };\`;
  } else if (action === 'render') {
    bodyData.html = '<h1>Welcome, {{name}}!</h1><p>{{message}}</p>';
    bodyData.data = { name, message };
  }

  try {
    const res = await fetch('/api/edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyData)
    });

    const data = await res.json();
    const duration = Math.round(performance.now() - startTime);

    statusBox.classList.remove('hidden');
    durationBadge.textContent = duration + ' ms · HTTP ' + res.status;
    responseJson.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    statusBox.classList.remove('hidden');
    responseJson.textContent = 'Network Error: ' + err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = 'Send to /api/edit';
  }
});`,
    backendCode: `// Server-side Node.js logic executed when action is 'execute'
console.log("Incoming backend task from client");
const result = {
  status: "processed",
  serverTime: new Date().toISOString(),
  uptime: process.uptime(),
  engine: "V8 / Node.js VM Sandbox"
};
return result;`,
    apiPayload: JSON.stringify(
      {
        action: 'execute',
        code: 'console.log("Server VM computation running");\nconst nums = [1, 2, 3, 4, 5];\nreturn { sum: nums.reduce((a, b) => a + b, 0), powered: nums.map(n => n * n) };',
      },
      null,
      2,
    ),
  },
  {
    id: 'landing',
    name: 'HTML5 Landing Page',
    description: 'Clean responsive webpage with styled cards, navigation, and interactive JavaScript',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTML5 Modern Webpage</title>
</head>
<body>
  <header class="header">
    <div class="logo">⚡ xdtools edit</div>
    <button id="themeBtn" class="pill-btn">Toggle Dark</button>
  </header>

  <main class="hero">
    <div class="tag">Instant Web Editor</div>
    <h1>Build & Test Frontend Code</h1>
    <p>Write your HTML, style with CSS, and add interactive scripts with live instant preview.</p>

    <div class="grid">
      <div class="box">
        <h3>HTML5 Semantic</h3>
        <p>Full support for modern tags, audio, video, canvas, SVG, and forms.</p>
      </div>
      <div class="box">
        <h3>CSS3 Reactive</h3>
        <p>Flexbox, Grid, custom properties, animations, and responsive media queries.</p>
      </div>
      <div class="box">
        <h3>Backend Connected</h3>
        <p>Direct access to backend APIs on <code>/api/edit</code>.</p>
      </div>
    </div>
  </main>
</body>
</html>`,
    css: `:root {
  --bg: #ffffff;
  --text: #0f1419;
  --card-bg: #f8fafc;
  --border: #e2e8f0;
  --accent: #2f6bff;
}
body.dark {
  --bg: #0f1419;
  --text: #f8fafc;
  --card-bg: #1a222c;
  --border: #2d3748;
  --accent: #38bdf8;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, sans-serif;
  min-height: 100vh;
  transition: background 0.2s, color 0.2s;
  padding: 24px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  max-width: 800px;
  margin: 0 auto 40px;
}
.logo { font-weight: 700; font-size: 18px; }
.pill-btn {
  background: var(--card-bg);
  color: var(--text);
  border: 1px solid var(--border);
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.hero { max-width: 800px; margin: 0 auto; text-align: center; }
.tag {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  background: rgba(47, 107, 255, 0.1);
  padding: 4px 12px;
  border-radius: 999px;
  margin-bottom: 12px;
}
h1 { font-size: 32px; font-weight: 800; margin-bottom: 12px; }
p { color: #64748b; font-size: 16px; margin-bottom: 32px; }
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
  text-align: left;
}
.box {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 20px;
}
.box h3 { font-size: 16px; margin-bottom: 8px; color: var(--accent); }
.box p { font-size: 14px; color: #64748b; margin: 0; line-height: 1.4; }`,
    js: `const themeBtn = document.getElementById('themeBtn');
themeBtn.addEventListener('click', () => {
  document.body.classList.toggle('dark');
  themeBtn.textContent = document.body.classList.contains('dark') ? 'Toggle Light' : 'Toggle Dark';
});`,
    backendCode: `// Backend status check
return { message: "Landing page backend alive", time: Date.now() };`,
    apiPayload: JSON.stringify({ action: 'echo', source: 'landing_template' }, null, 2),
  },
  {
    id: 'backend_api',
    name: 'Backend API Tester & Mock',
    description: 'Test backend endpoints, execute Node.js scripts, and simulate mock REST responses',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Backend Code & API Tester</title>
</head>
<body>
  <div class="app">
    <h2>⚡ Node.js Backend Code Sandbox</h2>
    <p>Test calculations, logic, or simulate mock APIs directly on the server.</p>

    <div class="actions">
      <button id="btnSum">Run Math Benchmark</button>
      <button id="btnMock">Simulate Mock 201 API</button>
      <button id="btnRender">Render Server Template</button>
    </div>

    <div class="output-panel">
      <div class="output-label">Execution Result:</div>
      <pre id="output">Click a button to test the backend API...</pre>
    </div>
  </div>
</body>
</html>`,
    css: `body {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: #0d1117;
  color: #c9d1d9;
  padding: 24px;
  display: grid;
  place-content: center;
  min-height: 100vh;
}
.app { max-width: 600px; width: 100%; }
h2 { color: #58a6ff; margin-bottom: 6px; }
p { color: #8b949e; font-size: 13px; margin-bottom: 20px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
button {
  background: #21262d;
  color: #c9d1d9;
  border: 1px solid #30363d;
  padding: 8px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
}
button:hover { background: #30363d; color: #ffffff; }
.output-panel {
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  padding: 16px;
}
.output-label { font-size: 12px; color: #8b949e; margin-bottom: 8px; text-transform: uppercase; }
pre { font-size: 12.5px; color: #7ee787; white-space: pre-wrap; overflow-x: auto; }`,
    js: `const out = document.getElementById('output');

async function callApi(payload) {
  out.textContent = 'Calling /api/edit...';
  const res = await fetch('/api/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const json = await res.json();
  out.textContent = JSON.stringify(json, null, 2);
}

document.getElementById('btnSum').addEventListener('click', () => {
  callApi({
    action: 'execute',
    code: 'console.log("Generating prime numbers...");\\nconst primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29];\\nreturn { totalPrimes: primes.length, largest: Math.max(...primes) };'
  });
});

document.getElementById('btnMock').addEventListener('click', () => {
  callApi({
    action: 'mock',
    statusCode: 201,
    headers: { 'x-powered-by': 'xdtools-backend' },
    responseData: { orderId: 'ORD-' + Math.floor(Math.random() * 10000), status: 'CREATED', paid: true }
  });
});

document.getElementById('btnRender').addEventListener('click', () => {
  callApi({
    action: 'render',
    html: '<h1>Order #{{orderId}}</h1><p>Status: {{status}}</p>',
    data: { orderId: 'ORD-9821', status: 'Delivered' }
  });
});`,
    backendCode: `// Sample backend handler
const payload = { action: 'execute', code: 'return { serverOk: true };' };
return payload;`,
    apiPayload: JSON.stringify({ action: 'status' }, null, 2),
  },
];
