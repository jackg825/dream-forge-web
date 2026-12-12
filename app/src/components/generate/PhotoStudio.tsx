'use client';

import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useTranslations } from 'next-intl';
import { ArrowRight, Check, Copy, Download, ImagePlus, Loader2, LockKeyhole, RotateCcw, Upload } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { FillImage } from '@/components/ui/fill-image';
import { cn } from '@/lib/utils';
import { angles, designPrompt, exportViews, readImage, sampleViews, type Angle, type Views } from '@/lib/studio';

type Selection = 'photo' | 'sheet' | 'view';

// Memory only, so SPA navigation (including changing language) can resume a draft.
const emptyDraft = { photo: '', views: null as Views | null, notes: '', saved: false };
const useDraft = create<typeof emptyDraft>(() => emptyDraft);

function replaceDraft(next: typeof emptyDraft) {
  const previous = useDraft.getState();
  const retained = new Set([next.photo, ...Object.values(next.views ?? {})]);
  for (const url of [previous.photo, ...Object.values(previous.views ?? {})]) {
    if (url && !retained.has(url)) URL.revokeObjectURL(url);
  }
  useDraft.setState(next);
}

export function PhotoStudio({ sample, pick }: { sample: boolean; pick: boolean }) {
  const t = useTranslations('studio');
  const labels = useTranslations('site.hero');
  const draft = useDraft();
  const photo = sample ? '/studio/pip-source.webp' : draft.photo;
  const views = sample ? sampleViews : draft.views;
  const { notes } = draft;
  const [angle, setAngle] = useState<Angle | 'original'>('front');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sampleSaved, setSampleSaved] = useState(false);
  const saved = sample ? sampleSaved : draft.saved;
  const input = useRef<HTMLInputElement>(null);
  const didPick = useRef(false);
  const selection = useRef<Selection>('photo');
  const promptText = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const stage = views ? 'review' : photo ? 'design' : 'photo';
  const prompt = designPrompt(notes);
  const shown = views && angle !== 'original' ? views[angle] : photo;

  useEffect(() => {
    if (pick && !didPick.current && !photo && navigator.userActivation?.isActive) input.current?.click();
    didPick.current = true;
  }, [pick, photo]);

  useEffect(() => {
    if (sample || !photo || saved) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sample, photo, saved]);

  function choose(kind: Selection) {
    if (views && !saved && kind !== 'view' && !window.confirm(t('discard'))) return;
    selection.current = kind;
    input.current?.click();
  }

  async function load(file?: File, kind = selection.current) {
    if (!file || busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await readImage(file, kind);
      let source = photo;
      let next: Views | null = null;
      if (typeof result !== 'string') {
        next = result;
        setAngle('front');
      } else if (kind === 'view' && views && angle !== 'original') {
        next = { ...views, [angle]: result };
      } else {
        source = result;
        setCopied(false);
      }
      replaceDraft({ photo: source, views: next, notes: kind === 'photo' ? '' : notes, saved: false });
      heading.current?.focus();
    } catch (e) {
      const key = e instanceof Error && ['sheetSize', 'viewSize'].includes(e.message) ? e.message : 'invalid';
      setError(t(key));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    setError('');
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      if (promptText.current) {
        promptText.current.closest('details')!.open = true;
        promptText.current.select();
      }
      setError(t('manual'));
    }
  }

  async function download() {
    if (!views) return;
    setError('');
    setBusy(true);
    try {
      await exportViews(views, sample);
      if (sample) setSampleSaved(true);
      else if (useDraft.getState().views === views) useDraft.setState({ saved: true });
    } catch {
      setError(t('downloadError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl">
      <input type="file" className="hidden" ref={input} accept="image/jpeg,image/png,image/webp"
        onChange={event => { void load(event.target.files?.[0]); event.target.value = ''; }} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-9">
        <p className="store-eyebrow">{sample ? t('sample') : t('local')}</p>
        <ol className="flex gap-4 text-sm text-muted-foreground">
          {(['photo', 'design', 'review'] as const).map((step, i) => (
            <li key={step} aria-current={step === stage ? 'step' : undefined}
              className="inline-flex items-center gap-1.5 aria-[current=step]:font-semibold aria-[current=step]:text-foreground">
              <span className={cn('grid size-6 place-items-center rounded-full text-xs', step === stage ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{i + 1}</span>
              {t(step + 'Step')}
            </li>
          ))}
        </ol>
      </div>
      <div className="grid items-center gap-6 md:grid-cols-[1.15fr_1fr] md:gap-12 lg:gap-20">
        <div className={cn('relative overflow-hidden rounded-[32px] border bg-white', !photo ? 'max-md:order-2' : '')}>
          {photo ? (
            <div className="relative h-[clamp(230px,37svh,430px)] md:h-auto md:aspect-square">
              <FillImage loading="eager" src={shown} alt={views ? labels(angle) : labels('original')} className="object-contain" />
            </div>
          ) : (
            <button type="button" className="group relative block aspect-[1.55] w-full cursor-pointer outline-offset-[-4px] md:aspect-square"
              onClick={() => choose('photo')} onDragOver={event => event.preventDefault()}
              onDrop={event => { event.preventDefault(); void load(event.dataTransfer.files[0], 'photo'); }} disabled={busy}>
              <FillImage loading="eager" src="/studio/pip-front.webp" alt={labels('alt', { view: labels('front') })}
                className="object-contain p-5 motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-105" />
              <span className="absolute right-4 bottom-4 w-1/4 overflow-hidden rounded-2xl border-2 border-white shadow-md aspect-[1.1]">
                <FillImage src="/studio/pip-source.webp" alt={labels('originalAlt')} className="object-cover" />
              </span>
            </button>
          )}
          {views && (
            <div role="group" aria-label={t('switch')} className="grid grid-cols-5 gap-1 border-t bg-card p-2 sm:p-3">
              {(['original', ...angles] as const).map(item => (
                <button type="button" key={item} aria-pressed={angle === item} onClick={() => setAngle(item)}
                  className="flex min-h-11 cursor-pointer flex-col items-center gap-1 rounded-2xl p-1.5 text-xs text-muted-foreground hover:bg-muted aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:ring-2 aria-pressed:ring-primary">
                  <span className="relative aspect-square w-full max-w-14 overflow-hidden rounded-lg bg-white">
                    <FillImage src={item === 'original' ? photo : views[item]} alt="" className={item === 'original' ? 'object-cover' : 'object-contain'} />
                  </span>
                  {labels(item)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <h1 ref={heading} tabIndex={-1} className="studio-page-title scroll-mt-24 outline-none">{t(stage + 'Title')}</h1>
          <p className="studio-page-subtitle">{t(stage + 'Info')}</p>
          {error && <p className="mt-4 text-sm text-destructive" role="alert">{error}</p>}
          <div className="mt-6 flex flex-col gap-3" aria-busy={busy}>
            {!photo ? (
              <>
                <Button size="lg" onClick={() => choose('photo')} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}{labels('start')}</Button>
                <p className="text-center text-xs text-muted-foreground">{t('format')}</p>
                <Button size="lg" variant="outline" asChild><Link href="/generate?example=champ">{labels('example')}<ArrowRight /></Link></Button>
              </>
            ) : views ? (
              <>
                <Button size="lg" disabled={busy} onClick={download}>{saved ? <Check /> : <Download />}{t(saved ? 'again' : 'download')}</Button>
                <p role="status" className="text-sm leading-relaxed text-muted-foreground">{t(saved ? 'done' : 'contains')}</p>
                {sample ? (
                  <Button variant="outline" size="lg" asChild><Link href="/generate?start=photo">{t('own')}<ArrowRight /></Link></Button>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {angle !== 'original' && <Button variant="outline" disabled={busy} onClick={() => choose('view')}>{t('replace', { angle: labels(angle) })}</Button>}
                    <Button variant="ghost" disabled={busy} onClick={() => choose('sheet')}>{t('resplit')}</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => choose('photo')}><RotateCcw />{t('newPhoto')}</Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <label className="text-sm font-medium" htmlFor="features">{t('features')}</label>
                <input id="features" maxLength={280} value={notes} onChange={event => { useDraft.setState({ notes: event.target.value }); setCopied(false); }}
                  placeholder={t('placeholder')} className="rounded-xl border bg-card px-4 py-3" />
                <Button size="lg" variant={copied ? 'outline' : 'default'} onClick={copy}>{copied ? <Check /> : <Copy />}{t(copied ? 'copied' : 'copy')}</Button>
                <details className="text-sm text-muted-foreground">
                  <summary className="cursor-pointer py-2">{t('prompt')}</summary>
                  <textarea className="mt-1 h-44 w-full rounded-xl border bg-card p-3" aria-label={t('prompt')} ref={promptText} readOnly value={prompt} />
                </details>
                <p className="border-t pt-4 text-sm leading-relaxed text-muted-foreground">{t('importInfo')}</p>
                <Button size="lg" variant={copied ? 'default' : 'outline'} disabled={busy} onClick={() => choose('sheet')}>{busy ? <Loader2 className="animate-spin" /> : <Upload />}{t('import')}</Button>
                <Button variant="ghost" disabled={busy} onClick={() => choose('photo')}>{t('change')}</Button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-2"><LockKeyhole className="size-4 shrink-0" />{t('privacy')}</span>
        {photo && !sample && (
          <button type="button" disabled={busy} className="min-h-11 cursor-pointer hover:underline" onClick={() => {
            if (!saved && !window.confirm(t('discard'))) return;
            replaceDraft(emptyDraft);
            setError('');
            setCopied(false);
          }}>{t('clear')}</button>
        )}
        {!photo && <Link href="/generate?mode=cloud" className="inline-flex items-center gap-1 py-2 font-medium text-foreground hover:underline">{t('cloudLink')}<ArrowRight className="size-4" /></Link>}
        {sample && <a href="/studio/credits.txt" className="underline">{t('credit')}</a>}
      </div>
    </section>
  );
}
