import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { AppRoute, Language, Post } from './types/index.ts';
import { getDictionary } from './i18n/index.ts';
import { ensureAnonymousSession, recordAnonymousVisit } from './services/dataService.ts';
import { Landing } from './components/Landing.tsx';
import { LanguageGate } from './components/LanguageGate.tsx';
import { NicknameGate } from './components/NicknameGate.tsx';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls.tsx';
import { NigerianDivider } from './components/patterns/NigerianPatterns.tsx';
import { MoonIcon, SunIcon } from './components/icons/CustomIcons.tsx';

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
const TakedownPage = lazy(() =>
  import('./components/LegalPages.tsx').then((m) => ({ default: m.TakedownPage }))
);
const AdminPage = lazy(() =>
  import('./components/AdminPage.tsx').then((m) => ({ default: m.AdminPage }))
);

const LANG_KEY = 'ngax_lang_choice';
const NICKNAME_KEY = 'ngax_nickname';
const THEME_KEY = 'ngax_theme';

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

  const [{ route, postId }, setRouteState] = useState(() => parseRouteFromLocation());
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [takedownPostRef, setTakedownPostRef] = useState<string>('');
  const [afterNicknameTarget, setAfterNicknameTarget] = useState<AppRoute>('feed');
  const [afterLangTarget, setAfterLangTarget] = useState<AppRoute>('nickname');
  const [toast, setToast] = useState<string | null>(null);

  const dict = getDictionary(lang);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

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
    if (!nickname) {
      setAfterNicknameTarget('wizard');
      navigate('nickname');
    } else {
      navigate('wizard');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col paper-board-bg text-ink dark:text-paper">
      <OfflineBanner lang={lang} />

      {/* Clean Single-Row 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-paper dark:bg-ink border-b-2 border-ink dark:border-paper/80">
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="font-signage text-lg sm:text-xl tracking-tight text-nigeria-green dark:text-danfo whitespace-nowrap shrink-0 cursor-pointer"
          >
            NO GO AREA X
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-bold"
          >
            <button
              type="button"
              onClick={() => navigate('feed')}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'feed' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.feed}
            </button>
            <button
              type="button"
              onClick={() => navigate('language')}
              className="whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer"
            >
              {dict.nav.switchLang}
            </button>
            <button
              type="button"
              onClick={() => navigate('terms')}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'terms' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.terms}
            </button>
            <button
              type="button"
              onClick={() => {
                setTakedownPostRef('');
                navigate('takedown');
              }}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 cursor-pointer ${
                route === 'takedown' ? 'text-nigeria-green dark:text-danfo underline' : ''
              }`}
            >
              {dict.nav.takedown}
            </button>
          </nav>

          {/* Zone 3: Primary Action + Compact Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light paper theme' : 'Switch to dark ink theme'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised hover:bg-danfo hover:text-ink transition-colors"
            >
              {darkMode ? <SunIcon size={18} /> : <MoonIcon size={18} />}
            </button>

            <PWAInstallButton lang={lang} />

            <button
              type="button"
              onClick={handleStartWizard}
              className="min-h-[40px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/85 rounded-[4px] bg-nigeria-green text-paper font-signage text-xs uppercase tracking-wide whitespace-nowrap shrink-0 shadow-[2px_2px_0px_#121212] hover:bg-nigeria-green-dark transition-colors cursor-pointer"
            >
              {dict.nav.post}
            </button>
          </div>
        </div>
      </header>

      {/* Main View */}
      <main className="flex-1">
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
                notify('Your warning is now pinned to the public notice board.');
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

          {route === 'terms' && <TermsPage lang={lang} onBack={() => navigate('feed')} />}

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
          <p className="text-xs sm:text-sm font-semibold text-ink/90 dark:text-paper/90 max-w-3xl">
            {dict.legal.persistentNotice}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-ink/15 dark:border-paper/15 text-xs font-bold">
            <span className="font-signage text-nigeria-green dark:text-danfo">
              NO GO AREA X · {dict.brand.tagline}
            </span>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('feed')}
                className="hover:underline"
              >
                {dict.nav.feed}
              </button>
              <button
                type="button"
                onClick={() => navigate('language')}
                className="hover:underline"
              >
                {lang === 'en' ? 'Pidgin / English' : 'English / Pidgin'}
              </button>
              <button
                type="button"
                onClick={() => navigate('terms')}
                className="hover:underline"
              >
                {dict.nav.terms}
              </button>
              <button
                type="button"
                onClick={() => navigate('takedown')}
                className="hover:underline"
              >
                {dict.nav.takedown}
              </button>
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="hover:underline text-ink-muted dark:text-ink-dark-muted"
              >
                {dict.nav.admin}
              </button>
            </div>
          </div>
        </div>
      </footer>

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
