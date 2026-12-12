'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, AlertCircle, Gift, Loader2, MailCheck } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuth } from '@/hooks/useAuth';
import { getPostAuthDestination } from '@/lib/auth-return';
import { isFirebaseReady } from '@/lib/firebase';
import { Brand } from '@/components/layout/Brand';
import { LanguageMenu } from '@/components/layout/LanguageMenu';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function AuthPage() {
  const t = useTranslations();
  const router = useRouter();
  const {
    user, loading, error, signInWithGoogle, signInWithEmail, signUpWithEmail, clearError,
  } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pending, setPending] = useState<'google' | 'email' | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const busy = loading || !!pending || !!user;
  const unavailable = !loading && !isFirebaseReady();

  useEffect(() => {
    if (user && !loading && !pending) {
      router.replace(getPostAuthDestination(window.location.search));
    }
  }, [user, loading, pending, router]);

  function changeMode(create: boolean) {
    clearError();
    setSigningUp(create);
    setPassword('');
    setVerificationSent(false);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setPending('email');
    try {
      if (signingUp) {
        const success = await signUpWithEmail(email.trim(), password, displayName.trim() || undefined);
        if (success) {
          changeMode(false);
          setVerificationSent(true);
        }
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } finally {
      setPending(null);
    }
  }

  async function handleGoogleSignIn() {
    setPending('google');
    try {
      await signInWithGoogle();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="store-container flex h-16 items-center justify-between">
        <Link href="/" className="inline-flex"><Brand /></Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <LanguageMenu />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[490px] px-4 pb-12 pt-6 sm:pt-14">
        <section className="store-card p-5 sm:p-9">
          <h1 className="text-center text-3xl font-semibold tracking-tight sm:text-4xl">
            {signingUp ? t('auth.createYourAccount') : t('auth.welcomeBack')}
          </h1>
          <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">
            {t('auth.transformPhotos')}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {[false, true].map((create) => (
              <Button
                key={String(create)}
                variant="ghost"
                aria-pressed={create === signingUp}
                disabled={busy}
                className="h-11 px-1 text-sm aria-pressed:bg-card aria-pressed:shadow-sm"
                onClick={() => changeMode(create)}
              >
                {create ? t('auth.tabSignUp') : t('auth.tabSignIn')}
              </Button>
            ))}
          </div>
          {verificationSent && (
            <div className="mt-5 flex gap-3 rounded-2xl bg-muted p-4 text-sm" role="status">
              <MailCheck className="size-5 shrink-0 text-primary" />
              <p>{t('auth.verificationSent')}</p>
            </div>
          )}
          {(error || unavailable) && (
            <div className="mt-5 flex gap-3 rounded-2xl bg-destructive/5 p-4 text-sm text-destructive" role="alert">
              <AlertCircle className="size-5 shrink-0" />
              <p>{t(`auth.errors.${unavailable ? 'unavailable' : error}`)}</p>
            </div>
          )}
          {unavailable ? (
            <Button asChild className="mt-6 h-12 w-full">
              <Link href="/generate">{t('preview.cta.button')}</Link>
            </Button>
          ) : (
            <>
              <form className="mt-6 space-y-4" onSubmit={handleSubmit} aria-busy={busy}>
                {signingUp && (
                  <div className="space-y-2">
                    <Label htmlFor="displayName">{t('auth.nameOptional')}</Label>
                    <Input
                      id="displayName"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t('auth.namePlaceholder')}
                      disabled={busy}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="email">{t('auth.email')}</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">{t('auth.password')}</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={signingUp ? 'new-password' : 'current-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={signingUp ? t('auth.passwordPlaceholder') : undefined}
                    disabled={busy}
                  />
                </div>
                {signingUp && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Gift className="size-4 shrink-0 text-primary" />
                    {t('auth.newUsersReceive')}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="mt-1 h-12 w-full">
                  {pending === 'email' || (busy && !pending) ? (
                    <><Loader2 className="animate-spin" />{t('common.pleaseWait')}</>
                  ) : signingUp ? t('common.createAccount') : t('common.signIn')}
                </Button>
              </form>
              <div className="my-4 flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex-1 border-t" />
                {t('common.or')}
                <span className="flex-1 border-t" />
              </div>
              <Button variant="outline" onClick={handleGoogleSignIn} disabled={busy} className="h-12 w-full">
                {pending === 'google' && <Loader2 className="animate-spin" />}
                {t('auth.continueWithGoogle')}
              </Button>
            </>
          )}
        </section>
        <Button asChild variant="link" className="mt-4 w-full">
          <Link href="/"><ArrowLeft />{t('auth.backToHome')}</Link>
        </Button>
      </main>
    </div>
  );
}
