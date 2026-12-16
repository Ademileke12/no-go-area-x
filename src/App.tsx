import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { AppRoute, Language, Post } from './types/index.ts';
import { getDictionary } from './i18n/index.ts';
import { ensureAnonymousSession, recordAnonymousVisit } from './services/dataService.ts';
import { Landing } from './components/Landing.tsx';
import { LanguageGate } from './components/LanguageGate.tsx';
import { NicknameGate } from './components/NicknameGate.tsx';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls.tsx';
import { NigerianDivider } from './components/patterns/NigerianPatterns.tsx';
import { CloseIcon, MenuIcon, MoonIcon, NoGoAreaMark, SunIcon } from './components/icons/CustomIcons.tsx';

const Feed = lazy(() => import('./components/Feed.tsx').then((m) => ({ default: m.Feed })));
const PostWizard = lazy(() =>
  import('./components/PostWizard.tsx').then((m) => ({ default: m.PostWizard }))
);
const PostDetail = lazy(() =>
  import('./components/PostDetail.tsx').then((m) => ({ default: m.PostDetail }))
);
const TermsPage = lazy(() =>
  import('./components/LegalPages.tsx').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./components/LegalPages.tsx').then((m) => ({ default: m.PrivacyPage }))
);
const ContactPage = lazy(() =>
  import('./components/LegalPages.tsx').then((m) => ({ default: m.ContactPage }))
);
const TakedownPage = lazy(() =>
  import('./components/LegalPages.tsx').then((m) => ({ default: m.TakedownPage }))
);
const AdminPage = lazy(() =>
  import('./components/AdminPage.tsx').then((m) => ({ default: m.AdminPage }))
);

const LANG_KEY = 'ngax_lang_choice';
const NICKNAME_KEY = 'ngax_nickname';
const THEME_KEY = 'ngax_theme';
const TERMS_ACCEPTED_KEY = 'ngax_terms_accepted';

function parseRouteFromLocation(): { route: AppRoute; postId: string | null } {
  if (window.location.pathname === '/admin') {
    return { route: 'admin', postId: null };
  }
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash || hash === 'landing') return { route: 'landing', postId: null };
  if (hash === 'language') return { route: 'language', postId: null };
  if (hash === 'nickname') return { route: 'nickname', postId: null };
  if (hash === 'feed') return { route: 'feed', postId: null };
  if (hash === 'wizard') return { route: 'wizard', postId: null };
  if (hash === 'terms') return { route: 'terms', postId: null };
  if (hash === 'privacy') return { route: 'privacy', postId: null };
  if (hash === 'contact') return { route: 'contact', postId: null };
  if (hash === 'takedown') return { route: 'takedown', postId: null };
  if (hash === 'admin') return { route: 'admin', postId: null };
  if (hash.startsWith('post/')) {
    return { route: 'post', postId: hash.slice(5) };
  }
  return { route: 'landing', postId: null };
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'pcm' ? 'pcm' : 'en';
  });
  const [hasChosenLang, setHasChosenLang] = useState<boolean>(() =>
    Boolean(localStorage.getItem(LANG_KEY))
  );
  const [nickname, setNickname] = useState<string>(() => localStorage.getItem(NICKNAME_KEY) ?? '');
  const [uid, setUid] = useState<string>('');
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem(THEME_KEY) === 'dark');
  const [termsAccepted, setTermsAccepted] = useState<boolean>(
    () => localStorage.getItem(TERMS_ACCEPTED_KEY) === 'true'
  );

  const [{ route, postId }, setRouteState] = useState(() => parseRouteFromLocation());
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [takedownPostRef, setTakedownPostRef] = useState<string>('');
  const [afterNicknameTarget, setAfterNicknameTarget] = useState<AppRoute>('feed');
  const [afterLangTarget, setAfterLangTarget] = useState<AppRoute>('nickname');
  const [toast, setToast] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dict = getDictionary(lang);

  // Sync dark mode class and document lang on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = lang === 'pcm' ? 'pcm' : 'en';
  }, [lang]);

  // Establish per-device anonymous session UID (no PII) & increment aggregate daily visit count
  useEffect(() => {
    ensureAnonymousSession().then(setUid).catch(() => {});
    recordAnonymousVisit().catch(() => {});
  }, []);

  // Hash navigation listener
  useEffect(() => {
    const onHashChange = () => {
      setRouteState(parseRouteFromLocation());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, nextPostId?: string) => {
    setMobileMenuOpen(false);
    if (nextRoute === 'post' && nextPostId) {
      window.location.hash = `post/${nextPostId}`;
      setRouteState({ route: 'post', postId: nextPostId });
    } else if (nextRoute === 'landing') {
      window.location.hash = '';
      setRouteState({ route: 'landing', postId: null });
    } else {
      window.location.hash = nextRoute;
      setRouteState({ route: nextRoute, postId: null });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const handleAcceptTerms = useCallback(() => {
    setTermsAccepted(true);
    localStorage.setItem(TERMS_ACCEPTED_KEY, 'true');
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSelectLanguage = (chosen: Language) => {
    setLang(chosen);
    setHasChosenLang(true);
    localStorage.setItem(LANG_KEY, chosen);
  };

  const handleEnterFromLanding = (intent: 'feed' | 'wizard') => {
    if (!hasChosenLang) {
      setAfterLangTarget(intent === 'wizard' ? 'wizard' : 'nickname');
      navigate('language');
      return;
    }
    if (intent === 'wizard') {
      if (!nickname) {
        setAfterNicknameTarget('wizard');
        navigate('nickname');
      } else {
        navigate('wizard');
      }
      return;
    }
    if (!nickname) {
      setAfterNicknameTarget('feed');
      navigate('nickname');
    } else {
      navigate('feed');
    }
  };

  const handleLanguageContinue = () => {
    if (afterLangTarget === 'wizard') {
      if (!nickname) {
        setAfterNicknameTarget('wizard');
        navigate('nickname');
      } else {
        navigate('wizard');
      }
      return;
    }
    if (!nickname) {
      setAfterNicknameTarget('feed');
      navigate('nickname');
    } else {
      navigate('feed');
    }
  };

  const handleSaveNickname = (clean: string) => {
    setNickname(clean);
    localStorage.setItem(NICKNAME_KEY, clean);
    if (afterNicknameTarget === 'post' && postId) {
      navigate('post', postId);
    } else {
      navigate(afterNicknameTarget);
    }
  };

  const handleOpenPost = (post: Post) => {
    setSelectedPost(post);
    navigate('post', post.id);
  };

  const handleStartWizard = () => {
    setMobileMenuOpen(false);
    if (!nickname) {
      setAfterNicknameTarget('wizard');
      navigate('nickname');
    } else {
      navigate('wizard');
    }
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col paper-board-bg text-ink dark:text-paper">
      <OfflineBanner lang={lang} />

      {/* Clean Single-Row 3-Zone Top Bar + Mobile Quick Nav */}
      <header className="sticky top-0 z-30 bg-paper dark:bg-ink border-b-2 border-ink dark:border-paper/80">
        <div className="mx-auto max-w-6xl px-3 sm:px-4 min-h-[60px] py-1.5 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="min-h-[48px] px-1.5 font-signage text-sm sm:text-xl tracking-tight text-nigeria-green dark:text-danfo whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center [&_svg]:w-5 [&_svg]:h-5 sm:[&_svg]:w-6 sm:[&_svg]:h-6"
          >
            <NoGoAreaMark iconSize={24} />
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label={dict.nav.primaryNavAria}
            className="hidden md:flex items-center gap-2 lg:gap-4 text-sm font-bold"
          >
            <button
              type="button"
              onClick={() => navigate('feed')}
              className={`min-h-[48px] px-2.5 inline-flex items-center whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'feed' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.feed}
            </button>
            <button
              type="button"
              onClick={() => navigate('language')}
              className="min-h-[48px] px-2.5 inline-flex items-center whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer"
            >
              {dict.nav.switchLang}
            </button>
            <button
              type="button"
              onClick={() => navigate('terms')}
              className={`min-h-[48px] px-2.5 inline-flex items-center whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'terms' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.terms}
            </button>
            <button
              type="button"
              onClick={() => navigate('contact')}
              className={`min-h-[48px] px-2.5 inline-flex items-center whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'contact' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.contact}
            </button>
            <button
              type="button"
              onClick={() => {
                setTakedownPostRef('');
                navigate('takedown');
              }}
              className={`min-h-[48px] px-2.5 inline-flex items-center whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'takedown' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.takedown}
            </button>
          </nav>

          {/* Zone 3: Theme Toggle + Desktop Actions + Mobile Hamburger Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? dict.nav.toggleThemeLight : dict.nav.toggleThemeDark}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised hover:bg-danfo hover:text-ink transition-colors cursor-pointer"
            >
              {darkMode ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            </button>

            <div className="hidden md:flex items-center gap-2">
              <PWAInstallButton lang={lang} />

              <button
                type="button"
                onClick={handleStartWizard}
                className="min-h-[48px] px-4 py-2 border-2 border-ink dark:border-paper/85 rounded-[4px] bg-nigeria-green text-paper font-signage text-xs uppercase tracking-wide whitespace-nowrap shrink-0 shadow-[2px_2px_0px_#121212] hover:bg-nigeria-green-dark transition-colors cursor-pointer"
              >
                {dict.nav.post}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? dict.nav.closeMenuAria : dict.nav.openMenuAria}
              className={`md:hidden min-h-[48px] min-w-[48px] flex items-center justify-center border-2 border-ink dark:border-paper/80 rounded-[4px] transition-colors cursor-pointer ${
                mobileMenuOpen
                  ? 'bg-danfo text-ink'
                  : 'bg-paper-warm dark:bg-paper-dark-raised text-ink dark:text-paper'
              }`}
            >
              {mobileMenuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Hamburger Menu Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label={dict.nav.primaryNavAria}
            className="md:hidden border-t-2 border-ink dark:border-paper/80 bg-paper dark:bg-paper-dark px-4 py-4 space-y-2.5 shadow-[0_6px_0px_#121212]"
          >
            <button
              type="button"
              onClick={handleStartWizard}
              className="btn-signage w-full bg-nigeria-green text-paper px-4 py-3 text-base text-center"
            >
              {dict.nav.post}
            </button>

            <div className="grid grid-cols-1 divide-y divide-ink/15 dark:divide-paper/15 border-2 border-ink dark:border-paper/75 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised">
              <button
                type="button"
                onClick={() => navigate('feed')}
                className={`min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer ${
                  route === 'feed' ? 'text-nigeria-green dark:text-danfo underline underline-offset-4' : ''
                }`}
              >
                {dict.nav.feed}
              </button>
              <button
                type="button"
                onClick={() => navigate('language')}
                className="min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer"
              >
                {dict.nav.switchLang}
              </button>
              <button
                type="button"
                onClick={() => navigate('terms')}
                className={`min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer ${
                  route === 'terms' ? 'text-nigeria-green dark:text-danfo underline underline-offset-4' : ''
                }`}
              >
                {dict.nav.terms}
              </button>
              <button
                type="button"
                onClick={() => navigate('privacy')}
                className={`min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer ${
                  route === 'privacy' ? 'text-nigeria-green dark:text-danfo underline underline-offset-4' : ''
                }`}
              >
                {dict.nav.privacy}
              </button>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className={`min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer ${
                  route === 'contact' ? 'text-nigeria-green dark:text-danfo underline underline-offset-4' : ''
                }`}
              >
                {dict.nav.contact}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTakedownPostRef('');
                  navigate('takedown');
                }}
                className={`min-h-[48px] px-4 py-2.5 text-left text-base font-bold cursor-pointer ${
                  route === 'takedown' ? 'text-nigeria-green dark:text-danfo underline underline-offset-4' : ''
                }`}
              >
                {dict.nav.takedown}
              </button>
            </div>

            <div className="pt-1">
              <PWAInstallButton lang={lang} fullWidth />
            </div>
          </nav>
        )}
      </header>

      {/* Main View */}
      <main className="flex-1 min-w-0 overflow-x-clip">
        <Suspense
          fallback={
            <div className="mx-auto max-w-3xl px-4 py-10">
              <div className="card-notice p-6 h-44 animate-pulse" />
            </div>
          }
        >
          {route === 'landing' && (
            <Landing
              lang={lang}
              onEnterBoard={() => handleEnterFromLanding('feed')}
              onShareStory={() => handleEnterFromLanding('wizard')}
            />
          )}

          {route === 'language' && (
            <LanguageGate
              currentLang={lang}
              hasChosen={hasChosenLang}
              onSelectLanguage={handleSelectLanguage}
              onContinue={handleLanguageContinue}
            />
          )}

          {route === 'nickname' && (
            <NicknameGate
              lang={lang}
              initialNickname={nickname}
              onSaveNickname={handleSaveNickname}
              onSkipToFeed={() => navigate('feed')}
            />
          )}

          {route === 'feed' && (
            <Feed
              lang={lang}
              uid={uid}
              onOpenPost={handleOpenPost}
              onStartPost={handleStartWizard}
              onNotify={notify}
            />
          )}

          {route === 'wizard' && (
            <PostWizard
              lang={lang}
              nickname={nickname}
              uid={uid}
              onRequireNickname={() => {
                setAfterNicknameTarget('wizard');
                navigate('nickname');
              }}
              onCancel={() => navigate('feed')}
              onPublished={(created) => {
                setSelectedPost(created);
                notify(dict.wizard.publishedToast);
                navigate('post', created.id);
              }}
            />
          )}

          {route === 'post' && postId && (
            <PostDetail
              postId={postId}
              initialPost={selectedPost?.id === postId ? selectedPost : null}
              lang={lang}
              uid={uid}
              nickname={nickname}
              onBack={() => navigate('feed')}
              onRequireNickname={() => {
                setAfterNicknameTarget('post');
                navigate('nickname');
              }}
              onRequestTakedown={(refId) => {
                setTakedownPostRef(refId);
                navigate('takedown');
              }}
              onNotify={notify}
            />
          )}

          {route === 'terms' && (
            <TermsPage
              lang={lang}
              onBack={() => navigate('feed')}
              termsAccepted={termsAccepted}
              onAcceptTerms={handleAcceptTerms}
              onOpenPrivacy={() => navigate('privacy')}
              onOpenContact={() => navigate('contact')}
            />
          )}

          {route === 'privacy' && (
            <PrivacyPage
              lang={lang}
              onBack={() => navigate('feed')}
              onOpenTerms={() => navigate('terms')}
              onOpenContact={() => navigate('contact')}
            />
          )}

          {route === 'contact' && <ContactPage lang={lang} onBack={() => navigate('feed')} />}

          {route === 'takedown' && (
            <TakedownPage
              key={takedownPostRef || 'blank'}
              lang={lang}
              initialPostRef={takedownPostRef}
              onBack={() => navigate('feed')}
            />
          )}

          {route === 'admin' && (
            <AdminPage lang={lang} onBack={() => navigate('feed')} onNotify={notify} />
          )}
        </Suspense>
      </main>

      {/* Persistent Legal Notice & Quiet Street Footer */}
      <footer className="mt-10 bg-paper dark:bg-paper-dark border-t-2 border-ink dark:border-paper/80">
        <NigerianDivider variant="danfo" />
        <div className="mx-auto max-w-6xl px-4 py-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-semibold text-ink/90 dark:text-paper/90 max-w-3xl">
              {dict.legal.persistentNotice}
            </p>
            <a
              href={`mailto:${dict.legal.supportEmail}`}
              className="min-h-[48px] px-3.5 py-2 inline-flex items-center border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-xs sm:text-sm font-bold hover:bg-danfo hover:text-ink transition-colors"
            >
              {dict.legal.supportEmail}
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-ink/15 dark:border-paper/15 text-xs sm:text-sm font-bold">
            <span className="font-signage text-nigeria-green dark:text-danfo inline-flex flex-wrap items-center gap-1.5">
              <NoGoAreaMark iconSize={18} />
              <span>· {dict.brand.tagline}</span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => navigate('feed')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.feed}
              </button>
              <button
                type="button"
                onClick={() => navigate('language')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.langSwitchPair}
              </button>
              <button
                type="button"
                onClick={() => navigate('privacy')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.privacy}
              </button>
              <button
                type="button"
                onClick={() => navigate('terms')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.terms}
              </button>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.contact}
              </button>
              <button
                type="button"
                onClick={() => navigate('takedown')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 cursor-pointer"
              >
                {dict.nav.takedown}
              </button>
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="min-h-[48px] px-3 py-2 inline-flex items-center hover:underline underline-offset-4 text-ink-muted dark:text-ink-dark-muted cursor-pointer"
              >
                {dict.nav.admin}
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* First-Visit Terms & Privacy Acceptance Banner */}
      {!termsAccepted && route !== 'terms' && route !== 'privacy' && (
        <aside
          role="region"
          aria-label={dict.legal.termsAcceptBannerTitle}
          className="sticky bottom-0 z-40 border-t-2 border-ink dark:border-paper/85 bg-danfo text-ink px-4 py-3.5 shadow-[0_-4px_0px_#121212]"
        >
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs sm:text-sm">
              <p className="font-signage uppercase tracking-wide">{dict.legal.termsAcceptBannerTitle}</p>
              <p className="font-semibold text-ink/90">{dict.legal.termsAcceptBannerBody}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('terms')}
                className="min-h-[48px] px-4 py-2 border-2 border-ink rounded-[4px] bg-paper text-ink text-xs sm:text-sm font-bold hover:bg-paper-warm transition-colors cursor-pointer"
              >
                {dict.legal.termsReadBtn}
              </button>
              <button
                type="button"
                onClick={() => navigate('privacy')}
                className="min-h-[48px] px-4 py-2 border-2 border-ink rounded-[4px] bg-paper text-ink text-xs sm:text-sm font-bold hover:bg-paper-warm transition-colors cursor-pointer"
              >
                {dict.legal.privacyReadBtn}
              </button>
              <button
                type="button"
                onClick={handleAcceptTerms}
                className="btn-signage min-h-[48px] px-5 py-2 bg-nigeria-green text-paper text-xs sm:text-sm"
              >
                {dict.legal.termsAcceptBtn}
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Non-blocking Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 border-2 border-ink bg-ink text-danfo px-4 py-3 rounded-[4px] shadow-[4px_4px_0px_#008751] text-sm font-bold"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
