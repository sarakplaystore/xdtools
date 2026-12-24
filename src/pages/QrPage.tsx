import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../app/i18n';
import { Link } from '../app/router';
import { IconBack, IconClose, IconDownload, IconQr, IconShield } from '../components/icons';
import { encodeQr, encodeRandomQr, qrPngUrl, QR_MAX_BYTES } from '../tools/qr/encode';
import { normalizeLink, RANDOM_MIN_LINKS } from '../tools/qr/random';
import '../tools/qr/qr.css';

type Mode = 'single' | 'random';
const MAX_LINKS = 20;

export default function QrPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('single');
  const [text, setText] = useState('');
  const [links, setLinks] = useState<string[]>(['', '']);
  const [downloadError, setDownloadError] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const single = useMemo(() => encodeQr(text), [text]);
  const random = useMemo(() => encodeRandomQr(links, origin), [links, origin]);
  const result = mode === 'single' ? single : random;
  const tooLong = result.status === 'too-long';
  const invalid = new Set(links.map((link, i) => (link.trim() && !normalizeLink(link) ? i : -1)).filter((i) => i >= 0));
  const started = links.some((link) => link.trim());

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(id);
  }, [copied]);

  function switchMode(next: Mode) {
    setMode(next);
    setDownloadError(false);
    setCopied(false);
  }

  function updateText(value: string) {
    setText(value);
    setDownloadError(false);
  }

  function updateLink(index: number, value: string) {
    setLinks((prev) => prev.map((link, i) => (i === index ? value : link)));
    setDownloadError(false);
    setCopied(false);
  }

  function addLink() {
    if (links.length >= MAX_LINKS) return;
    setLinks((prev) => [...prev, '']);
    setCopied(false);
  }

  function removeLink(index: number) {
    if (links.length <= RANDOM_MIN_LINKS) return;
    setLinks((prev) => prev.filter((_, i) => i !== index));
    setDownloadError(false);
    setCopied(false);
  }

  function downloadPng() {
    if (result.status !== 'ready') return;
    try {
      const url = qrPngUrl(result.code);
      if (!url.startsWith('data:image/png;')) throw new Error('PNG unavailable');
      const link = document.createElement('a');
      link.href = url;
      link.download = 'qr-code.png';
      document.body.append(link);
      link.click();
      link.remove();
      setDownloadError(false);
    } catch {
      setDownloadError(true);
    }
  }

  async function copyLink() {
    if (random.status !== 'ready') return;
    try {
      await navigator.clipboard.writeText(random.url);
      setCopied(true);
    } catch {
      /* the link can still be selected by hand */
    }
  }

  const notice = tooLong
    ? t('qr.tooLong')
    : result.status === 'invalid-link'
      ? t('qr.random.invalid')
      : mode === 'random' && result.status === 'need-links' && started
        ? t('qr.random.needTwo')
        : null;

  const placeholder = tooLong
    ? t('qr.shorten')
    : mode === 'random'
      ? result.status === 'invalid-link' ? t('qr.random.invalid') : t('qr.random.needTwo')
      : t('qr.empty');

  return (
    <section className="sec sec--top qr-tool">
      <Link to="/tools" className="tool__back">
        <IconBack size={16} /> {t('back')}
      </Link>
      <div className="tool__head">
        <h1 className="h1">{t('tool.qr')}</h1>
        <p className="tool__sub">{t('qr.sub')}</p>
      </div>

      <div className="qr-tool__modes" role="tablist" aria-label={t('qr.mode.label')}>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'single'}
          className={'qr-tool__mode' + (mode === 'single' ? ' is-active' : '')}
          onClick={() => switchMode('single')}
        >
          {t('qr.mode.single')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'random'}
          className={'qr-tool__mode' + (mode === 'random' ? ' is-active' : '')}
          onClick={() => switchMode('random')}
        >
          {t('qr.mode.random')}
        </button>
      </div>

      <div className="qr-tool__grid">
        <div className="qr-tool__card">
          {mode === 'single' ? (
            <>
              <label className="h2" htmlFor="qr-text">{t('qr.content')}</label>
              <textarea
                ref={input}
                className="input qr-tool__input"
                id="qr-text"
                value={text}
                onChange={(e) => updateText(e.target.value)}
                placeholder="https://example.com"
                aria-describedby={tooLong ? 'qr-count qr-notice' : 'qr-count'}
                aria-invalid={tooLong || undefined}
              />
              <div className="qr-tool__input-footer">
                <span id="qr-count">{result.bytes} / {QR_MAX_BYTES} {t('qr.bytes')}</span>
                <button
                  className="btn btn--ghost btn--sm"
                  type="button"
                  onClick={() => { updateText(''); input.current?.focus(); }}
                  disabled={!text}
                >
                  {t('qr.clear')}
                </button>
              </div>
            </>
          ) : (
            <>
              <label className="h2" htmlFor="qr-link-0">{t('qr.content')}</label>
              <p className="qr-tool__hint">{t('qr.random.hint')}</p>
              <div className="qr-tool__links">
                {links.map((link, i) => (
                  <div className="qr-tool__link-row" key={i}>
                    <span className="qr-tool__link-num" aria-hidden="true">{i + 1}</span>
                    <input
                      id={`qr-link-${i}`}
                      className={'input qr-tool__link-input' + (invalid.has(i) ? ' is-invalid' : '')}
                      type="url"
                      inputMode="url"
                      value={link}
                      onChange={(e) => updateLink(i, e.target.value)}
                      placeholder="https://example.com"
                      aria-label={`${t('qr.random.link')} ${i + 1}`}
                      aria-invalid={invalid.has(i) || undefined}
                    />
                    <button
                      type="button"
                      className="qr-tool__link-remove"
                      disabled={links.length <= RANDOM_MIN_LINKS}
                      onClick={() => removeLink(i)}
                      aria-label={`${t('qr.random.remove')} ${i + 1}`}
                      title={t('qr.random.remove')}
                    >
                      <IconClose size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="qr-tool__input-footer">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={addLink}
                  disabled={links.length >= MAX_LINKS}
                >
                  + {t('qr.random.add')}
                </button>
                <span id="qr-count">{result.bytes} / {QR_MAX_BYTES} {t('qr.bytes')}</span>
              </div>
            </>
          )}
          {notice && <p id="qr-notice" className="notice notice--error" role="alert">{notice}</p>}
          <p className="qr-tool__privacy">
            <IconShield size={18} /> {t('qr.private')}
          </p>
        </div>

        <div className="qr-tool__card">
          <h2 className="h2">{t('qr.preview')}</h2>
          <div className="qr-tool__preview">
            {result.status === 'ready' ? (
              <img className="qr-tool__image" src={result.svgUrl} alt={t('qr.imageAlt')} width={240} height={240} />
            ) : (
              <div className="qr-tool__placeholder">
                <IconQr size={48} />
                <p>{placeholder}</p>
              </div>
            )}
          </div>
          <div className="qr-tool__actions">
            <button type="button" className="btn btn--dark" disabled={result.status !== 'ready'} onClick={downloadPng}>
              <IconDownload size={18} /> {t('qr.downloadPng')}
            </button>
            {result.status === 'ready' ? (
              <a className="btn btn--ghost" href={result.svgUrl} download="qr-code.svg">{t('qr.downloadSvg')}</a>
            ) : (
              <button type="button" className="btn btn--ghost" disabled>{t('qr.downloadSvg')}</button>
            )}
          </div>
          {mode === 'random' && random.status === 'ready' && (
            <div className="qr-tool__encoded">
              <label className="qr-tool__encoded-label" htmlFor="qr-encoded-url">{t('qr.random.encoded')}</label>
              <div className="qr-tool__encoded-row">
                <input
                  id="qr-encoded-url"
                  className="input qr-tool__encoded-input"
                  readOnly
                  value={random.url}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button type="button" className="btn btn--ghost btn--sm" onClick={copyLink}>
                  {copied ? t('qr.random.copied') : t('qr.random.copy')}
                </button>
              </div>
            </div>
          )}
          {downloadError && <p className="notice notice--error" role="alert">{t('qr.downloadError')}</p>}
        </div>
      </div>
    </section>
  );
}
