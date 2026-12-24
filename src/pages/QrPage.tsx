import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../app/i18n';
import { Link } from '../app/router';
import { IconBack, IconClose, IconDownload, IconQr, IconShield } from '../components/icons';
import { encodeQr, encodeRandomQr, encodeScanRandomQr, qrPngUrl, QR_MAX_BYTES } from '../tools/qr/encode';
import { RANDOM_MIN_ENTRIES, pickRandom } from '../tools/qr/random';
import '../tools/qr/qr.css';

type Mode = 'single' | 'random';
type PickWhen = 'now' | 'scan';
const MAX_ENTRIES = 20;

export default function QrPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('single');
  const [pickWhen, setPickWhen] = useState<PickWhen>('now');
  const [text, setText] = useState('');
  const [entries, setEntries] = useState<string[]>(['', '']);
  const [picked, setPicked] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const single = useMemo(() => encodeQr(text), [text]);
  const randomNow = useMemo(() => encodeRandomQr(entries, picked ?? undefined), [entries, picked]);
  const randomScan = useMemo(() => encodeScanRandomQr(entries, origin), [entries, origin]);
  const random = pickWhen === 'now' ? randomNow : randomScan;
  const result = mode === 'single' ? single : random;
  const tooLong = result.status === 'too-long';
  const started = entries.some((entry) => entry.trim());

  // Keep the chosen entry stable while editing; re-roll only when the pick becomes invalid.
  useEffect(() => {
    if (randomNow.status === 'ready') {
      if (picked !== randomNow.index) setPicked(randomNow.index);
    } else if (picked !== null) {
      setPicked(null);
    }
  }, [randomNow, picked]);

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

  function switchWhen(next: PickWhen) {
    setPickWhen(next);
    setCopied(false);
  }

  function updateText(value: string) {
    setText(value);
    setDownloadError(false);
  }

  function updateEntry(index: number, value: string) {
    setEntries((prev) => prev.map((entry, i) => (i === index ? value : entry)));
    setDownloadError(false);
    setCopied(false);
  }

  function addEntry() {
    if (entries.length >= MAX_ENTRIES) return;
    setEntries((prev) => [...prev, '']);
    setCopied(false);
  }

  function removeEntry(index: number) {
    if (entries.length <= RANDOM_MIN_ENTRIES) return;
    setEntries((prev) => prev.filter((_, i) => i !== index));
    setPicked(null);
    setDownloadError(false);
    setCopied(false);
  }

  function rollAnother() {
    const choices = entries
      .map((entry, i) => (entry.trim() && i !== picked ? i : -1))
      .filter((i) => i >= 0);
    if (choices.length < 1) return;
    setPicked(pickRandom(choices));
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

  async function copyPayload() {
    if (random.status !== 'ready') return;
    try {
      await navigator.clipboard.writeText(random.payload);
      setCopied(true);
    } catch {
      /* the text can still be selected by hand */
    }
  }

  const notice = tooLong
    ? t('qr.tooLong')
    : mode === 'random' && result.status === 'need-entries' && started
      ? t('qr.random.needTwo')
      : null;

  const placeholder = tooLong
    ? t('qr.shorten')
    : mode === 'random'
      ? t('qr.random.needTwo')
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

      {mode === 'random' && (
        <div className="qr-tool__condition">
          <span className="qr-tool__condition-label">{t('qr.random.when.label')}</span>
          <div className="qr-tool__when" role="radiogroup" aria-label={t('qr.random.when.label')}>
            <button
              type="button"
              role="radio"
              aria-checked={pickWhen === 'now'}
              className={'qr-tool__when-opt' + (pickWhen === 'now' ? ' is-on' : '')}
              onClick={() => switchWhen('now')}
            >
              <b>{t('qr.random.when.now')}</b>
              <span>{t('qr.random.when.now.hint')}</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={pickWhen === 'scan'}
              className={'qr-tool__when-opt' + (pickWhen === 'scan' ? ' is-on' : '')}
              onClick={() => switchWhen('scan')}
            >
              <b>{t('qr.random.when.scan')}</b>
              <span>{t('qr.random.when.scan.hint')}</span>
            </button>
          </div>
          <p className="qr-tool__condition-note">
            {t(pickWhen === 'now' ? 'qr.random.when.now.note' : 'qr.random.when.scan.note')}
          </p>
        </div>
      )}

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
              <label className="h2" htmlFor="qr-entry-0">{t('qr.random.content')}</label>
              <p className="qr-tool__hint">{t('qr.random.hint')}</p>
              <div className="qr-tool__links">
                {entries.map((entry, i) => (
                  <div
                    className={'qr-tool__link-row' + (pickWhen === 'now' && random.status === 'ready' && random.index === i ? ' is-picked' : '')}
                    key={i}
                  >
                    <span className="qr-tool__link-num" aria-hidden="true">{i + 1}</span>
                    <textarea
                      id={`qr-entry-${i}`}
                      className="input qr-tool__link-input"
                      rows={1}
                      value={entry}
                      onChange={(e) => updateEntry(i, e.target.value)}
                      placeholder={t('qr.random.placeholder')}
                      aria-label={`${t('qr.random.link')} ${i + 1}`}
                    />
                    <button
                      type="button"
                      className="qr-tool__link-remove"
                      disabled={entries.length <= RANDOM_MIN_ENTRIES}
                      onClick={() => removeEntry(i)}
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
                  onClick={addEntry}
                  disabled={entries.length >= MAX_ENTRIES}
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
              <label className="qr-tool__encoded-label" htmlFor="qr-payload">{t('qr.random.payload')}</label>
              <textarea
                id="qr-payload"
                className="input qr-tool__encoded-input"
                readOnly
                rows={2}
                value={random.payload}
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className="qr-tool__encoded-actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={copyPayload}>
                  {copied ? t('qr.random.copied') : t('qr.random.copy')}
                </button>
                {pickWhen === 'now' && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={rollAnother}>
                    {t('qr.random.another')}
                  </button>
                )}
              </div>
            </div>
          )}
          {downloadError && <p className="notice notice--error" role="alert">{t('qr.downloadError')}</p>}
        </div>
      </div>
    </section>
  );
}
