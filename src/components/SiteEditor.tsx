import { useEffect, useState } from 'react';
import { useRouter } from '../app/router';

interface SiteEdits {
  customHeadHtml: string;
  customBodyHtml: string;
  backendEndpoint: string;
}

const STORAGE_KEY = 'xd_site_editor_data';
const SESSION_ACTIVE_KEY = 'xd_site_edit_mode';

export function SiteEditor() {
  const { path, navigate } = useRouter();
  const [active, setActive] = useState(false);
  const [clickToEdit, setClickToEdit] = useState(true);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);

  const [edits, setEdits] = useState<SiteEdits>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      /* ignore */
    }
    return {
      customHeadHtml: '',
      customBodyHtml: '',
      backendEndpoint: '',
    };
  });

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Check if edit mode is activated via URL query param (?edit=true) or session flag
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasParam = params.get('edit') === 'true' || params.has('edit');
    const hasSession = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true';

    if (hasParam || hasSession) {
      setActive(true);
      sessionStorage.setItem(SESSION_ACTIVE_KEY, 'true');
    }
  }, [path]);

  // Handle redirection if user lands on /edit directly
  useEffect(() => {
    if (path === '/edit') {
      sessionStorage.setItem(SESSION_ACTIVE_KEY, 'true');
      navigate('/?edit=true');
    }
  }, [path, navigate]);

  // Apply custom head and body HTML injections
  useEffect(() => {
    // Injected head container
    let headContainer = document.getElementById('xd-custom-head-injection');
    if (!headContainer && edits.customHeadHtml) {
      headContainer = document.createElement('div');
      headContainer.id = 'xd-custom-head-injection';
      headContainer.style.display = 'none';
      document.head.appendChild(headContainer);
    }
    if (headContainer) {
      headContainer.innerHTML = edits.customHeadHtml;
    }

    // Injected body container
    let bodyContainer = document.getElementById('xd-custom-body-injection');
    if (!bodyContainer && edits.customBodyHtml) {
      bodyContainer = document.createElement('div');
      bodyContainer.id = 'xd-custom-body-injection';
      document.body.prepend(bodyContainer);
    }
    if (bodyContainer) {
      bodyContainer.innerHTML = edits.customBodyHtml;
    }
  }, [edits.customHeadHtml, edits.customBodyHtml]);

  // Toggle in-place contentEditable on page content elements
  useEffect(() => {
    if (!active || !clickToEdit) {
      document.designMode = 'off';
      document.querySelectorAll('[data-editable-applied]').forEach((el) => {
        el.removeAttribute('contenteditable');
        el.removeAttribute('data-editable-applied');
      });
      return;
    }

    const main = document.querySelector('main');
    if (!main) return;

    const textNodes = main.querySelectorAll('h1, h2, h3, h4, p, span, a, button, em, strong, li');
    textNodes.forEach((el) => {
      // Don't make the editor toolbar itself contenteditable
      if (el.closest('.site-editor-bar') || el.closest('.site-editor-drawer')) return;
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('data-editable-applied', 'true');
    });

    return () => {
      textNodes.forEach((el) => {
        el.removeAttribute('contenteditable');
        el.removeAttribute('data-editable-applied');
      });
    };
  }, [active, clickToEdit, path]);

  if (!active) return null;

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleSave = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(edits));
      showStatus('✓ Changes saved successfully');
    } catch {
      showStatus('Error saving to storage');
    }
  };

  const handleExport = () => {
    const clone = document.documentElement.cloneNode(true) as HTMLElement;
    // Remove editor toolbar from export
    const bar = clone.querySelector('.site-editor-bar');
    if (bar) bar.remove();
    const drawer = clone.querySelector('.site-editor-drawer');
    if (drawer) drawer.remove();

    // Clean contenteditable attributes
    clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
    clone.querySelectorAll('[data-editable-applied]').forEach((el) => el.removeAttribute('data-editable-applied'));

    const htmlString = '<!DOCTYPE html>\n' + clone.outerHTML;
    const blob = new Blob([htmlString], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xdtools-website-edited.html';
    a.click();
    URL.revokeObjectURL(url);
    showStatus('✓ Exported website HTML');
  };

  const handleReset = () => {
    if (window.confirm('Reset all custom HTML and restore original website?')) {
      localStorage.removeItem(STORAGE_KEY);
      setEdits({ customHeadHtml: '', customBodyHtml: '', backendEndpoint: '' });
      const headC = document.getElementById('xd-custom-head-injection');
      if (headC) headC.remove();
      const bodyC = document.getElementById('xd-custom-body-injection');
      if (bodyC) bodyC.remove();
      window.location.reload();
    }
  };

  const handleExit = () => {
    sessionStorage.removeItem(SESSION_ACTIVE_KEY);
    setActive(false);
    navigate('/');
    // Clean URL query
    const url = new URL(window.location.href);
    url.searchParams.delete('edit');
    window.history.replaceState({}, '', url.pathname);
  };

  return (
    <>
      <div className="site-editor-bar" role="region" aria-label="Website Editor">
        <div className="site-editor-bar__inner">
          <div className="site-editor-bar__title">
            <span className="site-editor-dot" />
            <strong>Website Edit Mode</strong>
            {statusMsg && <span className="site-editor-status">{statusMsg}</span>}
          </div>

          <div className="site-editor-bar__actions">
            <label className="site-editor-toggle">
              <input
                type="checkbox"
                checked={clickToEdit}
                onChange={(e) => setClickToEdit(e.target.checked)}
              />
              <span>Click to Edit Text</span>
            </label>

            <button
              type="button"
              className="site-editor-btn site-editor-btn--code"
              onClick={() => setCodeDrawerOpen(!codeDrawerOpen)}
            >
              {codeDrawerOpen ? '✕ Close Code' : '＋ Add HTML / Backend Code'}
            </button>

            <button type="button" className="site-editor-btn site-editor-btn--save" onClick={handleSave}>
              💾 Save
            </button>

            <button type="button" className="site-editor-btn site-editor-btn--ghost" onClick={handleExport}>
              ↓ Export HTML
            </button>

            <button type="button" className="site-editor-btn site-editor-btn--ghost" onClick={handleReset}>
              Reset
            </button>

            <button type="button" className="site-editor-btn site-editor-btn--exit" onClick={handleExit}>
              ✕ Exit Edit
            </button>
          </div>
        </div>
      </div>

      {codeDrawerOpen && (
        <div className="site-editor-drawer" role="dialog" aria-label="Add HTML and Backend Code">
          <div className="site-editor-drawer__header">
            <h3>Add HTML Code & Backends to Whole Website</h3>
            <button
              type="button"
              className="site-editor-drawer__close"
              onClick={() => setCodeDrawerOpen(false)}
            >
              ✕
            </button>
          </div>

          <div className="site-editor-drawer__content">
            <div className="site-editor-field">
              <label>Custom Head HTML & Scripts (Analytics, Meta, CSS, Head Tags)</label>
              <textarea
                value={edits.customHeadHtml}
                onChange={(e) => setEdits((prev) => ({ ...prev, customHeadHtml: e.target.value }))}
                placeholder="<!-- Enter custom <script>, <style>, or <meta> tags here -->&#10;<style>&#10;  /* Custom website styles */&#10;</style>"
                spellCheck={false}
              />
            </div>

            <div className="site-editor-field">
              <label>Custom Body HTML (Banners, Widgets, Embeds)</label>
              <textarea
                value={edits.customBodyHtml}
                onChange={(e) => setEdits((prev) => ({ ...prev, customBodyHtml: e.target.value }))}
                placeholder="<!-- Enter custom HTML elements to inject into body -->&#10;<div style='background:#12b76a;color:#fff;padding:8px;text-align:center;'>&#10;  Announcement Banner&#10;</div>"
                spellCheck={false}
              />
            </div>

            <div className="site-editor-field">
              <label>Backend API Endpoint / Webhook URL</label>
              <input
                type="text"
                value={edits.backendEndpoint}
                onChange={(e) => setEdits((prev) => ({ ...prev, backendEndpoint: e.target.value }))}
                placeholder="https://api.example.com/webhook or /api/endpoint"
              />
            </div>

            <div className="site-editor-drawer__footer">
              <button
                type="button"
                className="site-editor-btn site-editor-btn--save"
                onClick={() => {
                  handleSave();
                  setCodeDrawerOpen(false);
                }}
              >
                Apply & Save to Website
              </button>
              <button
                type="button"
                className="site-editor-btn site-editor-btn--ghost"
                onClick={() => setCodeDrawerOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
