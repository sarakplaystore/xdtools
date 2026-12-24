import { useMemo, useRef, useState } from 'react';
import { useI18n } from '../app/i18n';
import { Link } from '../app/router';
import { IconBack, IconDownload, IconQr, IconShield } from '../components/icons';
import { encodeQr, QR_MAX_BYTES, qrPngUrl } from '../tools/qr/encode';
import '../tools/qr/qr.css';

export default function QrPage() {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [downloadError, setDownloadError] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const result = useMemo(() => encodeQr(text), [text]);
  const tooLong = result.status === 'too-long';

  function updateText(value: string) {
    setText(value);
    setDownloadError(false);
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

  return (
    <section className="sec sec--top qr-tool">
      <Link to="/tools" className="tool__back">
        <IconBack size={16} /> {t('back')}
      </Link>
      <div className="tool__head">
        <h1 className="h1">{t('tool.qr')}</h1>
        <p className="tool__sub">{t('qr.sub')}</p>
      </div>

      <div className="qr-tool__grid">
        <div className="qr-tool__card">
          <label className="h2" htmlFor="qr-text">{t('qr.content')}</label>
          <textarea
            ref={input}
            className="input qr-tool__input"
            id="qr-text"
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder="https://example.com"
            aria-describedby={tooLong ? 'qr-count qr-too-long' : 'qr-count'}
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
          {tooLong && <p id="qr-too-long" className="notice notice--error" role="alert">{t('qr.tooLong')}</p>}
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
                <p>{t(tooLong ? 'qr.shorten' : 'qr.empty')}</p>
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
          {downloadError && <p className="notice notice--error" role="alert">{t('qr.downloadError')}</p>}
        </div>
      </div>
    </section>
  );
}
