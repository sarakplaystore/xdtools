import { useEffect, useState } from 'react';
import { useI18n } from '../app/i18n';
import { Link } from '../app/router';
import { IconQr } from '../components/icons';
import { pickDifferentRandom, pickRandom, decodeRandomLinkHash } from '../tools/qr/random';
import '../tools/qr/qr.css';

/** Opened by QR codes that hold 2+ links: picks one at random and redirects to it. */
export default function RandomLinkPage() {
  const { t } = useI18n();
  const [urls] = useState(() => decodeRandomLinkHash(window.location.hash));
  const [picked, setPicked] = useState<string | null>(() => (urls.length ? pickRandom(urls) : null));
  const [redirecting, setRedirecting] = useState(true);

  useEffect(() => {
    if (!picked || !redirecting) return;
    const id = setTimeout(() => {
      try {
        window.location.replace(picked);
      } catch {
        setRedirecting(false);
      }
    }, 250);
    return () => clearTimeout(id);
  }, [picked, redirecting]);

  const again = () => {
    if (!picked || urls.length < 2) return;
    setPicked(pickDifferentRandom(urls, picked));
    setRedirecting(true);
  };

  return (
    <section className="sec sec--top sec--center rand">
      {picked ? (
        <>
          <div className="rand__icon"><IconQr size={40} /></div>
          <h1 className="h1">{t('rand.title')}</h1>
          <p className="lead">
            {t('rand.sub').replace('{n}', String(urls.length))}
          </p>
          <div className="rand__actions">
            <a className="btn btn--dark" href={picked}>{t('rand.open')}</a>
            <button type="button" className="btn btn--ghost" onClick={again} disabled={urls.length < 2}>
              {t('rand.another')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="rand__icon"><IconQr size={40} /></div>
          <h1 className="h1">{t('rand.invalid.title')}</h1>
          <p className="lead">{t('rand.invalid.text')}</p>
          <Link to="/tools/qr" className="btn btn--dark">{t('rand.make')}</Link>
        </>
      )}
    </section>
  );
}
