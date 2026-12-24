import { useEffect, useState } from 'react';
import { useI18n } from '../app/i18n';
import { Link } from '../app/router';
import { IconQr } from '../components/icons';
import { classifyEntry, decodeRandomLinkHash, pickDifferentRandom, pickRandom } from '../tools/qr/random';
import '../tools/qr/qr.css';

/** Opened by QR codes that hold 2+ entries: picks one at random, opens it or shows its text. */
export default function RandomLinkPage() {
  const { t } = useI18n();
  const [entries] = useState(() => decodeRandomLinkHash(window.location.hash));
  const [picked, setPicked] = useState<string | null>(() => (entries.length ? pickRandom(entries) : null));
  const [redirecting, setRedirecting] = useState(true);
  const [copied, setCopied] = useState(false);

  const choice = picked === null ? null : classifyEntry(picked);
  const href = choice?.kind === 'url' ? choice.href : null;

  useEffect(() => {
    if (!href || !redirecting) return;
    const id = setTimeout(() => {
      try {
        window.location.replace(href);
      } catch {
        setRedirecting(false);
      }
    }, 250);
    return () => clearTimeout(id);
  }, [href, redirecting]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(id);
  }, [copied]);

  const again = () => {
    if (!picked || entries.length < 2) return;
    setPicked(pickDifferentRandom(entries, picked));
    setRedirecting(true);
    setCopied(false);
  };

  const copy = async () => {
    if (!choice) return;
    try {
      await navigator.clipboard.writeText(choice.kind === 'url' ? choice.href : choice.text);
      setCopied(true);
    } catch {
      /* the text can still be selected by hand */
    }
  };

  return (
    <section className="sec sec--top sec--center rand">
      <div className="rand__icon"><IconQr size={40} /></div>
      {!choice ? (
        <>
          <h1 className="h1">{t('rand.invalid.title')}</h1>
          <p className="lead">{t('rand.invalid.text')}</p>
          <Link to="/tools/qr" className="btn btn--dark">{t('rand.make')}</Link>
        </>
      ) : choice.kind === 'url' ? (
        <>
          <h1 className="h1">{t('rand.title')}</h1>
          <p className="lead">{t('rand.sub').replace('{n}', String(entries.length))}</p>
          <div className="rand__actions">
            <a className="btn btn--dark" href={choice.href}>{t('rand.open')}</a>
            <button type="button" className="btn btn--ghost" onClick={again} disabled={entries.length < 2}>
              {t('rand.another')}
            </button>
          </div>
        </>
      ) : (
        <>
          <h1 className="h1">{t('rand.text.title')}</h1>
          <p className="lead">{t('rand.text.sub').replace('{n}', String(entries.length))}</p>
          <div className="rand__text">{choice.text}</div>
          <div className="rand__actions">
            <button type="button" className="btn btn--dark" onClick={copy}>
              {copied ? t('rand.copied') : t('rand.copy')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={again} disabled={entries.length < 2}>
              {t('rand.another')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
