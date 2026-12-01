/** HEIC/HEIF/AVIF converter: pick photos → choose JPG or PNG → convert on this device → download. */
import { DragEvent, useEffect, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { Key, useI18n } from '../../app/i18n';
import { Link } from '../../app/router';
import { IconBack, IconClose, IconHeic } from '../../components/icons';
import { formatSize } from '../video/plan';
import { triggerDownload, encodePhoto } from './convert';
import { canDecode, loadHeif } from './decode';
import { DEFAULT_QUALITY, FORMATS, HeicError, OutputFormat, clampQuality, isHeifFile, outputName, sniffHeif, uniqueName } from './plan';
import { decodePhoto } from './read';
import './heic.css';

type Status = 'pending' | 'working' | 'done' | 'error';

interface Item {
  id: number;
  file: File;
  status: Status;
  blob?: Blob;
  url?: string;
  name?: string;
  bytes?: number;
  width?: number;
  height?: number;
  scaled?: boolean;
  errorKey?: Key;
}

type Phase = 'idle' | 'ready' | 'working' | 'done';

function errorKey(err: unknown): Key {
  if (err instanceof HeicError) {
    if (err.code === 'read') return 'heic.err.read';
    if (err.code === 'decode') return 'heic.err.decode';
    if (err.code === 'encode') return 'heic.err.encode';
    if (err.code === 'unsupported') return 'heic.err.unsupported';
  }
  return 'heic.err.generic';
}

export function HeicTool() {
  const { t } = useI18n();
  const [items, setItems] = useState<Item[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [quality, setQuality] = useState(DEFAULT_QUALITY);
  const [over, setOver] = useState(false);
  const [notice, setNotice] = useState<Key | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [zipping, setZipping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const idRef = useRef(0);
  const cancelRef = useRef<{ cancelled: boolean } | null>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const supported = canDecode();

  // Free every download link when the page closes, and stop any batch still running.
  useEffect(
    () => () => {
      if (cancelRef.current) cancelRef.current.cancelled = true;
      for (const it of itemsRef.current) if (it.url) URL.revokeObjectURL(it.url);
    },
    [],
  );

  const choose = (list: FileList | File[] | null) => {
    if (!list) return;
    const all = Array.from(list);
    const accepted = all.filter((f) => isHeifFile(f.name, f.type));
    if (!accepted.length) {
      setNotice('heic.notimage');
      return;
    }
    setNotice(all.length > accepted.length ? 'heic.skipped' : null);
    const added = accepted.map((file) => ({ id: ++idRef.current, file, status: 'pending' as Status }));
    setItems((prev) => [...prev, ...added]);
    setPhase('ready');
    // Warm the HEVC decoder while the user picks options — but only if a photo might need it. AVIF
    // is decoded by the browser, so an AVIF-only batch never downloads the 2 MB WebAssembly bundle.
    void (async () => {
      for (const f of accepted) {
        const head = new Uint8Array(await f.slice(0, 65536).arrayBuffer());
        if (sniffHeif(head) !== 'av1') {
          await loadHeif();
          return;
        }
      }
    })().catch(() => {});
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    choose(e.dataTransfer.files);
  };

  const remove = (id: number) => {
    const it = items.find((x) => x.id === id);
    if (it?.url) URL.revokeObjectURL(it.url);
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    if (!next.length) setPhase('idle');
  };

  const reset = () => {
    if (cancelRef.current) cancelRef.current.cancelled = true;
    for (const it of items) if (it.url) URL.revokeObjectURL(it.url);
    setItems([]);
    setPhase('idle');
    setNotice(null);
    setProgress({ done: 0, total: 0 });
    if (inputRef.current) inputRef.current.value = '';
  };

  const run = async () => {
    const queue = items.filter((i) => i.status === 'pending');
    if (!queue.length) return;
    const ctrl = { cancelled: false };
    cancelRef.current = ctrl;
    setPhase('working');
    setProgress({ done: 0, total: queue.length });
    let done = 0;
    for (const { id, file } of queue) {
      if (ctrl.cancelled) break;
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'working' } : it)));
      try {
        const photo = await decodePhoto(file);
        const result = await encodePhoto(photo, { format, quality });
        const url = URL.createObjectURL(result.blob);
        setItems((prev) =>
          prev.map((it) =>
            it.id === id
              ? { ...it, status: 'done', blob: result.blob, url, name: outputName(file.name, format), bytes: result.blob.size, width: result.width, height: result.height, scaled: result.scaled }
              : it,
          ),
        );
      } catch (err) {
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'error', errorKey: errorKey(err) } : it)));
      }
      done++;
      setProgress({ done, total: queue.length });
    }
    cancelRef.current = null;
    setPhase('done');
  };

  const doneItems = items.filter((i) => i.status === 'done' && i.blob);

  const downloadAll = async () => {
    if (!doneItems.length) return;
    setZipping(true);
    try {
      const used = new Set<string>();
      const entries: Record<string, Uint8Array> = {};
      for (const it of doneItems) {
        const bytes = new Uint8Array(await it.blob!.arrayBuffer());
        entries[uniqueName(it.name!, used)] = bytes;
      }
      // JPG and PNG are already compressed, so store them in the ZIP without recompressing.
      const zip = zipSync(entries, { level: 0 });
      triggerDownload(new Blob([zip as BlobPart], { type: 'application/zip' }), 'xdtools-photos.zip');
    } finally {
      setZipping(false);
    }
  };

  const pendingCount = items.filter((i) => i.status === 'pending').length;
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <section className="sec sec--top htool">
      <Link to="/tools" className="tool__back">
        <IconBack size={16} />
        {t('back')}
      </Link>
      <div className="tool__head">
        <h1 className="h1">{t('heic.title')}</h1>
        <p className="tool__sub">{t('heic.sub')}</p>
      </div>

      {!supported && <p className="notice notice--error">{t('heic.err.unsupported')}</p>}

      {supported && phase === 'idle' && (
        <>
          <div
            className={'drop' + (over ? ' is-over' : '')}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <span className="drop__icon">
              <IconHeic size={56} />
            </span>
            <span className="drop__title">{t('heic.drop')}</span>
            <span className="drop__hint">{t('heic.drop.hint')}</span>
          </div>
          {notice && <p className="notice notice--error">{t(notice)}</p>}
        </>
      )}

      {supported && phase !== 'idle' && (
        <>
          {phase === 'ready' && (
            <div className="hcard">
              <span className="hlabel">{t('heic.format')}</span>
              <div className="hfmt" role="radiogroup" aria-label={t('heic.format')}>
                {FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={format === f}
                    className={'hfmt__opt' + (format === f ? ' is-on' : '')}
                    onClick={() => setFormat(f)}
                  >
                    <b>{t(`heic.format.${f}` as Key)}</b>
                    <span>{t(`heic.format.${f}.hint` as Key)}</span>
                  </button>
                ))}
              </div>
              {format === 'jpeg' && (
                <div className="hquality">
                  <label className="hlabel" htmlFor="heic-quality">
                    {t('heic.quality')}: {Math.round(quality * 100)}%
                  </label>
                  <input
                    id="heic-quality"
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.05}
                    value={quality}
                    onChange={(e) => setQuality(clampQuality(Number(e.target.value)))}
                  />
                  <span className="hquality__hint">{t('heic.quality.hint')}</span>
                </div>
              )}
              <p className="hcard__keep">{t('heic.keep')}</p>
            </div>
          )}

          {phase === 'working' && (
            <div className="progress" role="status" aria-live="polite">
              <div className="boot__spin" />
              <p>
                {t('heic.working')} {progress.done} {t('heic.of')} {progress.total}
              </p>
              <div className="progress__bar">
                <i style={{ width: `${pct}%` }} />
              </div>
              <button
                type="button"
                className="linkbtn"
                onClick={() => {
                  if (cancelRef.current) cancelRef.current.cancelled = true;
                }}
              >
                {t('heic.cancel')}
              </button>
            </div>
          )}

          {phase === 'done' && (
            <div className="hcard">
              <p className="hdone">{t('heic.done')}</p>
              <div className="hcard__actions">
                <button type="button" className="btn btn--dark btn--lg" onClick={downloadAll} disabled={zipping || !doneItems.length}>
                  {zipping ? t('heic.zipping') : t('heic.download.all')}
                </button>
                <button type="button" className="linkbtn" onClick={reset}>
                  {t('heic.again')}
                </button>
              </div>
            </div>
          )}

          <ul className="hlist">
            {items.map((it) => (
              <li key={it.id} className={'hitem hitem--' + it.status}>
                {it.status === 'done' && it.url ? (
                  <img className="hitem__thumb" src={it.url} alt="" />
                ) : (
                  <span className="hitem__thumb hitem__thumb--icon">
                    <IconHeic size={26} />
                  </span>
                )}
                <div className="hitem__body">
                  <b className="hitem__name">{it.file.name}</b>
                  <span className="hitem__meta">
                    {it.status === 'done' && it.bytes != null ? `${it.width} × ${it.height} · ${formatSize(it.bytes)}` : formatSize(it.file.size)}
                    {it.scaled ? ` · ${t('heic.scaled')}` : ''}
                  </span>
                  {it.status === 'error' && it.errorKey && <span className="hitem__err">{t(it.errorKey)}</span>}
                  {it.status === 'working' && <span className="hitem__status">{t('heic.working')}</span>}
                  {it.status === 'pending' && phase === 'done' && <span className="hitem__status">{t('heic.pending')}</span>}
                </div>
                <div className="hitem__action">
                  {it.status === 'done' && it.url && (
                    <a className="btn btn--ghost btn--sm" href={it.url} download={it.name}>
                      {t('heic.download')}
                    </a>
                  )}
                  {it.status === 'working' && <div className="boot__spin" />}
                  {phase === 'ready' && (
                    <button type="button" className="hitem__remove" onClick={() => remove(it.id)} aria-label={t('heic.remove')}>
                      <IconClose size={16} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {phase === 'ready' && (
            <div className="hcard__actions">
              <button type="button" className="btn btn--dark btn--lg" onClick={run} disabled={!pendingCount}>
                {t('heic.start')} ({pendingCount})
              </button>
              <button type="button" className="linkbtn" onClick={() => inputRef.current?.click()}>
                {t('heic.add')}
              </button>
              <button type="button" className="linkbtn" onClick={reset}>
                {t('heic.clear')}
              </button>
            </div>
          )}
        </>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/heic,image/heif,image/avif,.heic,.heif,.hif,.avif"
        multiple
        hidden
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = '';
        }}
      />
    </section>
  );
}
