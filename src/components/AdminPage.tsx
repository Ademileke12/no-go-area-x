import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AdminCustomStat,
  AdminDashboardStats,
  Language,
  Post,
  SalaryStatus,
  TakedownRequest,
} from '../types/index.ts';
import { formatTemplate, getDictionary } from '../i18n/index.ts';
import { isSupabaseConfigured } from '../lib/supabase.ts';
import {
  addAdminCustomStat,
  deleteAdminCustomStat,
  deletePostAdmin,
  fetchAdminCustomStats,
  fetchAdminDashboardStats,
  fetchAdminModerationData,
  formatShortPostId,
  getAdminSession,
  resolveTakedownAdmin,
  signInAdmin,
  signOutAdmin,
  updatePostStatusAdmin,
} from '../services/dataService.ts';
import { formatNaira, formatRelativeTime } from './PostCard.tsx';
import { SalaryStamp } from './SalaryStamp.tsx';
import {
  BackIcon,
  CheckIcon,
  CloseIcon,
  CommentIcon,
  MicIcon,
  NoGoAreaMark,
  ReportIcon,
  ShieldAnonIcon,
  ThumbUpIcon,
  TrashIcon,
} from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

interface AdminPageProps {
  lang: Language;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

type AdminTab = 'overview' | 'takedowns' | 'posts';
type PostFilter = 'all' | 'published' | 'hidden' | 'flagged';
type TakedownFilter = 'open' | 'all' | 'resolved';

type ExtraMetricKey =
  | 'voice_share'
  | 'photo_share'
  | 'avg_salary'
  | 'auto_hidden_rate'
  | 'avg_reactions'
  | 'avg_comments'
  | 'posts_7d';

const EXTRA_METRICS_STORAGE_KEY = 'ngax_admin_pinned_extra_metrics_v1';

const EXTRA_METRIC_DEFINITIONS: Array<{
  key: ExtraMetricKey;
  compute: (
    s: AdminDashboardStats,
    dict: ReturnType<typeof getDictionary>
  ) => { label: string; value: string; sub: string };
}> = [
  {
    key: 'voice_share',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.voiceShareLabel,
      value: s.total_posts > 0 ? `${Math.round((s.voice_posts_count / s.total_posts) * 100)}%` : '0%',
      sub: formatTemplate(d.admin.extraMetrics.voiceShareSub, {
        voice: s.voice_posts_count,
        text: s.text_posts_count,
      }),
    }),
  },
  {
    key: 'photo_share',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.photoShareLabel,
      value: String(s.photo_posts_count),
      sub: formatTemplate(d.admin.extraMetrics.photoShareSub, {
        pct: s.total_posts > 0 ? Math.round((s.photo_posts_count / s.total_posts) * 100) : 0,
      }),
    }),
  },
  {
    key: 'avg_salary',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.avgSalaryLabel,
      value: s.avg_monthly_salary_ngn ? formatNaira(s.avg_monthly_salary_ngn) : '—',
      sub: d.admin.extraMetrics.avgSalarySub,
    }),
  },
  {
    key: 'auto_hidden_rate',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.autoHiddenLabel,
      value: String(s.auto_hidden_posts_count),
      sub: formatTemplate(d.admin.extraMetrics.autoHiddenSub, { hidden: s.hidden_posts }),
    }),
  },
  {
    key: 'avg_reactions',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.avgReactionsLabel,
      value: s.total_posts > 0 ? (s.total_reactions / s.total_posts).toFixed(1) : '0.0',
      sub: formatTemplate(d.admin.extraMetrics.avgReactionsSub, {
        total: s.total_reactions.toLocaleString('en-NG'),
      }),
    }),
  },
  {
    key: 'avg_comments',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.avgCommentsLabel,
      value: s.total_posts > 0 ? (s.total_comments / s.total_posts).toFixed(1) : '0.0',
      sub: formatTemplate(d.admin.extraMetrics.avgCommentsSub, {
        total: s.total_comments.toLocaleString('en-NG'),
      }),
    }),
  },
  {
    key: 'posts_7d',
    compute: (s, d) => ({
      label: d.admin.extraMetrics.posts7dLabel,
      value: String(s.posts_last_7_days),
      sub: formatTemplate(d.admin.extraMetrics.posts7dSub, { today: s.posts_today }),
    }),
  },
];

function matchPostToReference(ref: string | null, posts: Post[]): Post | null {
  if (!ref) return null;
  const cleaned = ref.trim().replace(/^#/, '').toLowerCase();
  if (!cleaned) return null;

  // 1. Exact ID match
  const exact = posts.find((p) => p.id.toLowerCase() === cleaned);
  if (exact) return exact;

  // 2. Short ID match (first 8 chars or formatted short ID or URL containing #post/<id>)
  const urlMatch = cleaned.match(/post\/([a-z0-9-]+)/i);
  const extractedId = urlMatch ? urlMatch[1].toLowerCase() : cleaned;

  const byPrefix = posts.find(
    (p) =>
      p.id.toLowerCase() === extractedId ||
      p.id.toLowerCase().startsWith(extractedId) ||
      formatShortPostId(p.id).toLowerCase() === extractedId
  );
  if (byPrefix) return byPrefix;

  // 3. Fallback: match by company name or location if at least 4 characters
  if (cleaned.length >= 4) {
    const byWorkplace = posts.find(
      (p) =>
        (p.company_name && p.company_name.toLowerCase().includes(cleaned)) ||
        p.location_address.toLowerCase().includes(cleaned)
    );
    if (byWorkplace) return byWorkplace;
  }

  return null;
}

function formatShortDay(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

export const AdminPage: React.FC<AdminPageProps> = ({ lang, onBack, onNotify }) => {
  const dict = getDictionary(lang);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [posts, setPosts] = useState<Post[]>([]);
  const [takedowns, setTakedowns] = useState<TakedownRequest[]>([]);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [customStats, setCustomStats] = useState<AdminCustomStat[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Filters & search
  const [postSearch, setPostSearch] = useState('');
  const [postFilter, setPostFilter] = useState<PostFilter>('all');
  const [takedownFilter, setTakedownFilter] = useState<TakedownFilter>('open');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Admin extra & custom stat controls
  const [pinnedExtras, setPinnedExtras] = useState<ExtraMetricKey[]>(() => {
    try {
      const saved = localStorage.getItem(EXTRA_METRICS_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as ExtraMetricKey[];
    } catch {
      // ignore
    }
    return ['voice_share', 'avg_salary', 'auto_hidden_rate', 'posts_7d'];
  });
  const [showAddStatForm, setShowAddStatForm] = useState(false);
  const [newStatLabel, setNewStatLabel] = useState('');
  const [newStatValue, setNewStatValue] = useState('');
  const [newStatNote, setNewStatNote] = useState('');
  const [savingCustomStat, setSavingCustomStat] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(EXTRA_METRICS_STORAGE_KEY, JSON.stringify(pinnedExtras));
    } catch {
      // ignore
    }
  }, [pinnedExtras]);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const modData = await fetchAdminModerationData();
      setPosts(modData.posts);
      setTakedowns(modData.takedowns);
      const [dashboardStats, custom] = await Promise.all([
        fetchAdminDashboardStats(modData.posts, modData.takedowns),
        fetchAdminCustomStats(),
      ]);
      setStats(dashboardStats);
      setCustomStats(custom);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    getAdminSession()
      .then((session) => {
        if (session) {
          setAdminEmail(session.email);
          return loadData();
        }
      })
      .finally(() => setChecking(false));
  }, [loadData]);

  // Quick lookup map: author_uid -> total post count so far
  const authorPostCountMap = useMemo(() => {
    const map = new Map<string, number>();
    if (stats?.user_post_counts) {
      for (const u of stats.user_post_counts) {
        map.set(u.author_uid, u.post_count);
      }
    }
    for (const p of posts) {
      if (!map.has(p.author_uid)) {
        const count = posts.filter((x) => x.author_uid === p.author_uid).length;
        map.set(p.author_uid, count);
      }
    }
    return map;
  }, [posts, stats]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const session = await signInAdmin(emailInput.trim(), passwordInput, lang);
      setAdminEmail(session.email);
      setPasswordInput('');
      await loadData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : dict.admin.signInFailed);
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setAdminEmail(null);
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      onNotify(formatTemplate(dict.admin.copiedPostIdToast, { shortId: formatShortPostId(id) }));
    } catch {
      onNotify(`Post ID: ${id}`);
    }
  };

  const handlePostStatus = async (postId: string, status: 'published' | 'hidden') => {
    setBusyActionId(postId);
    try {
      await updatePostStatusAdmin(postId, status, lang);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, status } : p)));
      onNotify(
        formatTemplate(dict.admin.postStatusUpdatedToast, {
          shortId: formatShortPostId(postId),
          status: status === 'published' ? dict.admin.statusPublished : dict.admin.statusHidden,
        })
      );
      loadData().catch(() => {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : dict.admin.postStatusUpdateError);
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePermanentCommot = async (post: Post, alsoResolveTakedownId?: string) => {
    setBusyActionId(alsoResolveTakedownId ?? post.id);
    try {
      await deletePostAdmin(post, lang);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      if (alsoResolveTakedownId) {
        await resolveTakedownAdmin(alsoResolveTakedownId, 'resolved', lang);
        setTakedowns((prev) =>
          prev.map((t) => (t.id === alsoResolveTakedownId ? { ...t, status: 'resolved' } : t))
        );
      }
      setConfirmDeleteId(null);
      onNotify(
        formatTemplate(
          alsoResolveTakedownId ? dict.admin.commotAndResolveToast : dict.admin.commotToast,
          { shortId: formatShortPostId(post.id) }
        )
      );
      loadData().catch(() => {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : dict.admin.commotError);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleHideAndResolve = async (post: Post, takedownId: string) => {
    setBusyActionId(takedownId);
    try {
      await updatePostStatusAdmin(post.id, 'hidden', lang);
      await resolveTakedownAdmin(takedownId, 'resolved', lang);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, status: 'hidden' } : p)));
      setTakedowns((prev) =>
        prev.map((t) => (t.id === takedownId ? { ...t, status: 'resolved' } : t))
      );
      onNotify(
        formatTemplate(dict.admin.hideAndResolveToast, { shortId: formatShortPostId(post.id) })
      );
      loadData().catch(() => {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : dict.admin.hideError);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleUpdateTakedown = async (id: string, status: 'reviewed' | 'resolved') => {
    setBusyActionId(id);
    try {
      await resolveTakedownAdmin(id, status, lang);
      setTakedowns((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
      onNotify(
        formatTemplate(dict.admin.takedownUpdatedToast, {
          status: status === 'reviewed' ? dict.admin.takedownReviewed : dict.admin.takedownResolved,
        })
      );
      loadData().catch(() => {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : dict.admin.takedownUpdateError);
    } finally {
      setBusyActionId(null);
    }
  };

  const toggleExtraMetric = (key: ExtraMetricKey) => {
    setPinnedExtras((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddCustomStat = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCustomStat(true);
    try {
      const created = await addAdminCustomStat(
        {
          label: newStatLabel,
          value: newStatValue,
          note: newStatNote,
        },
        lang
      );
      setCustomStats((prev) => [created, ...prev]);
      setNewStatLabel('');
      setNewStatValue('');
      setNewStatNote('');
      setShowAddStatForm(false);
      onNotify(dict.admin.customStatAddedToast);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : dict.admin.customStatSaveError);
    } finally {
      setSavingCustomStat(false);
    }
  };

  const handleDeleteCustomStat = async (id: string) => {
    await deleteAdminCustomStat(id);
    setCustomStats((prev) => prev.filter((s) => s.id !== id));
    onNotify(dict.admin.customStatRemovedToast);
  };

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().replace(/^#/, '').toLowerCase();
    return posts.filter((p) => {
      if (postFilter === 'published' && p.status !== 'published') return false;
      if (postFilter === 'hidden' && p.status !== 'hidden') return false;
      if (postFilter === 'flagged' && p.reports_count < 1) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        formatShortPostId(p.id).toLowerCase().includes(q) ||
        (p.company_name && p.company_name.toLowerCase().includes(q)) ||
        p.location_address.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q) ||
        p.lga.toLowerCase().includes(q) ||
        p.nickname.toLowerCase().includes(q) ||
        p.author_uid.toLowerCase().includes(q)
      );
    });
  }, [posts, postFilter, postSearch]);

  const filteredTakedowns = useMemo(() => {
    return takedowns.filter((t) => {
      if (takedownFilter === 'open') return t.status !== 'resolved';
      if (takedownFilter === 'resolved') return t.status === 'resolved';
      return true;
    });
  }, [takedowns, takedownFilter]);

  const openTakedownsCount = takedowns.filter((t) => t.status !== 'resolved').length;

  const maxDailyVisitors = useMemo(() => {
    if (!stats?.daily_visits?.length) return 1;
    return Math.max(1, ...stats.daily_visits.map((d) => d.unique_visitors));
  }, [stats]);

  const visitorDelta = stats ? stats.today_visitors - stats.yesterday_visitors : 0;

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark font-bold text-sm hover:bg-danfo hover:text-ink transition-colors"
        >
          <BackIcon size={18} />
          <span>{dict.nav.feed}</span>
        </button>

        {adminEmail && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadData()}
              disabled={loadingData}
              className="min-h-[44px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised rounded-[4px] font-signage text-xs uppercase hover:bg-danfo hover:text-ink transition-colors"
            >
              {loadingData ? dict.admin.refreshingBtn : dict.admin.refreshBtn}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] px-4 py-2 border-2 border-warning-red text-warning-red rounded-[4px] font-signage text-xs uppercase hover:bg-warning-red hover:text-paper transition-colors"
            >
              {dict.admin.signOutBtn}
            </button>
          </div>
        )}
      </div>

      {checking ? (
        <div className="card-notice p-6 h-40 animate-pulse" />
      ) : !adminEmail ? (
        <div className="card-notice max-w-md mx-auto overflow-hidden">
          <div className="bg-ink text-danfo px-5 py-4 border-b-2 border-ink">
            <h1 className="font-signage text-xl">{dict.admin.title}</h1>
            <p className="text-xs text-paper/85 mt-1">{dict.admin.subtitle}</p>
          </div>

          <form onSubmit={handleLogin} className="p-5 space-y-4">
            {!isSupabaseConfigured && (
              <p className="text-xs border-2 border-ink/40 bg-paper-warm dark:bg-paper-dark-raised p-3 rounded-[4px]">
                {dict.admin.previewNote}
              </p>
            )}
            {authError && (
              <p role="alert" className="text-sm font-bold text-warning-red">
                {authError}
              </p>
            )}

            <div className="space-y-1">
              <label htmlFor="admin-email" className="block text-sm font-bold">
                {dict.admin.emailLabel}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full min-h-[48px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="admin-password" className="block text-sm font-bold">
                {dict.admin.passwordLabel}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full min-h-[48px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised"
              />
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="btn-signage w-full bg-nigeria-green text-paper py-3 text-sm"
            >
              {signingIn ? '...' : dict.admin.signInBtn}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-signage text-xs uppercase tracking-widest text-nigeria-green dark:text-danfo inline-flex items-center gap-1.5">
                <NoGoAreaMark iconSize={18} />
                <span>· {dict.admin.commandLedger}</span>
              </p>
              <h1 className="font-signage text-2xl sm:text-3xl mt-0.5">{dict.admin.title}</h1>
              <p className="text-xs text-ink-muted dark:text-ink-dark-muted mt-1">
                {dict.admin.signedInAs}{' '}
                <strong className="text-ink dark:text-paper">{adminEmail}</strong>
              </p>
            </div>

            {/* Primary Tabs */}
            <div className="grid grid-cols-1 sm:inline-flex border-2 border-ink dark:border-paper/80 rounded-[4px] overflow-hidden w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setTab('overview')}
                className={`min-h-[44px] px-4 py-2 font-signage text-xs uppercase cursor-pointer text-left sm:text-center ${
                  tab === 'overview'
                    ? 'bg-nigeria-green text-paper'
                    : 'bg-paper dark:bg-paper-dark hover:bg-danfo/30'
                }`}
              >
                {dict.admin.overviewTab}
              </button>
              <button
                type="button"
                onClick={() => setTab('takedowns')}
                className={`min-h-[44px] px-4 py-2 font-signage text-xs uppercase border-t-2 sm:border-t-0 sm:border-l-2 border-ink dark:border-paper/80 cursor-pointer text-left sm:text-center ${
                  tab === 'takedowns'
                    ? 'bg-warning-red text-paper'
                    : 'bg-paper dark:bg-paper-dark hover:bg-danfo/30'
                }`}
              >
                {dict.admin.takedownsTab} (
                {formatTemplate(dict.admin.openCountLabel, { count: openTakedownsCount })})
              </button>
              <button
                type="button"
                onClick={() => setTab('posts')}
                className={`min-h-[44px] px-4 py-2 font-signage text-xs uppercase border-t-2 sm:border-t-0 sm:border-l-2 border-ink dark:border-paper/80 cursor-pointer text-left sm:text-center ${
                  tab === 'posts'
                    ? 'bg-nigeria-green text-paper'
                    : 'bg-paper dark:bg-paper-dark hover:bg-danfo/30'
                }`}
              >
                {dict.admin.postsTab} ({posts.length})
              </button>
            </div>
          </div>

          <NigerianDivider variant="adire" />

          {/* ================================================================ */}
          {/* TAB 1: STATS & VISITORS OVERVIEW                                 */}
          {/* ================================================================ */}
          {tab === 'overview' && stats && (
            <div className="space-y-6">
              {isSupabaseConfigured && !stats.rpc_available && (
                <div className="border-2 border-ink bg-danfo/35 dark:bg-danfo/20 p-4 rounded-[4px] space-y-1.5">
                  <p className="font-signage text-xs uppercase text-ink dark:text-paper">
                    {dict.admin.migrationTitle}
                  </p>
                  <p className="text-xs text-ink/90 dark:text-paper/90">
                    {dict.admin.migrationBody}
                  </p>
                </div>
              )}

              {/* Core 4 KPI Ledger Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="card-notice p-4 border-t-4 border-t-nigeria-green">
                  <p className="font-signage text-[11px] uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.kpiTotalVisitors}
                  </p>
                  <p className="font-signage text-3xl sm:text-4xl tabular-nums mt-1 text-nigeria-green dark:text-danfo">
                    {stats.total_visitors.toLocaleString('en-NG')}
                  </p>
                  <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted mt-1.5 tabular-nums">
                    {formatTemplate(dict.admin.kpiTotalPageViewsSub, {
                      views: stats.total_page_views.toLocaleString('en-NG'),
                    })}
                  </p>
                </div>

                <div className="card-notice p-4 border-t-4 border-t-danfo">
                  <p className="font-signage text-[11px] uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.kpiDailyVisitors}
                  </p>
                  <p className="font-signage text-3xl sm:text-4xl tabular-nums mt-1 text-ink dark:text-paper">
                    {stats.today_visitors.toLocaleString('en-NG')}
                  </p>
                  <p className="text-xs font-semibold mt-1.5 tabular-nums text-ink-muted dark:text-ink-dark-muted">
                    {formatTemplate(dict.admin.kpiVsYesterday, {
                      delta: visitorDelta >= 0 ? `+${visitorDelta}` : visitorDelta,
                      count: stats.yesterday_visitors,
                    })}
                  </p>
                </div>

                <div className="card-notice p-4 border-t-4 border-t-ink dark:border-t-paper">
                  <p className="font-signage text-[11px] uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.kpiTotalUsers}
                  </p>
                  <p className="font-signage text-3xl sm:text-4xl tabular-nums mt-1 text-ink dark:text-paper">
                    {stats.total_users.toLocaleString('en-NG')}
                  </p>
                  <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted mt-1.5 tabular-nums">
                    {formatTemplate(dict.admin.kpiActivePostingUsers, {
                      count: stats.user_post_counts.length,
                    })}
                  </p>
                </div>

                <div className="card-notice p-4 border-t-4 border-t-warning-red">
                  <p className="font-signage text-[11px] uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.kpiTotalPosts}
                  </p>
                  <p className="font-signage text-3xl sm:text-4xl tabular-nums mt-1 text-warning-red">
                    {stats.total_posts.toLocaleString('en-NG')}
                  </p>
                  <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted mt-1.5 tabular-nums">
                    {formatTemplate(dict.admin.kpiPostsBreakdownSub, {
                      live: stats.published_posts,
                      hidden: stats.hidden_posts,
                      today: stats.posts_today,
                    })}
                  </p>
                </div>
              </div>

              {/* Daily Visitors 14-Day Ledger Bar Chart */}
              <div className="card-notice p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-signage text-lg">{dict.admin.dailyChartTitle}</h2>
                    <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                      {dict.admin.dailyChartSub}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-nigeria-green border border-ink inline-block" />
                      {dict.admin.pastDays}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 bg-danfo border border-ink inline-block" />
                      {dict.admin.todayLabel}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[560px] grid grid-cols-14 gap-2 items-end h-44 pt-6 border-b-2 border-ink dark:border-paper/70 pb-2">
                    {stats.daily_visits.map((day, idx) => {
                      const isToday = idx === stats.daily_visits.length - 1;
                      const heightPct = Math.max(
                        day.unique_visitors > 0 ? 12 : 3,
                        Math.round((day.unique_visitors / maxDailyVisitors) * 100)
                      );
                      return (
                        <div
                          key={day.visit_date}
                          title={`${day.visit_date}: ${day.unique_visitors} / ${day.page_views}`}
                          className="flex flex-col items-center justify-end h-full gap-1"
                        >
                          <span className="text-[10px] font-bold tabular-nums text-ink dark:text-paper">
                            {day.unique_visitors}
                          </span>
                          <div className="w-full flex-1 flex items-end">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-full border-2 border-ink dark:border-paper/80 rounded-t-[2px] transition-all ${
                                isToday ? 'bg-danfo' : 'bg-nigeria-green'
                              }`}
                            />
                          </div>
                          <span className="text-[9px] sm:text-[10px] font-semibold text-ink-muted dark:text-ink-dark-muted whitespace-nowrap">
                            {formatShortDay(day.visit_date).replace(' ', '\u00A0')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Community Pulse + Pay Abuse + Top States */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Engagement & Moderation Pulse */}
                <div className="card-notice p-5 space-y-3">
                  <h2 className="font-signage text-base uppercase">{dict.admin.boardPulseTitle}</h2>
                  <dl className="divide-y divide-ink/15 dark:divide-paper/15 text-sm">
                    <div className="py-2 flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 font-semibold">
                        <ThumbUpIcon size={16} /> {dict.admin.totalReactions}
                      </dt>
                      <dd className="font-signage tabular-nums">{stats.total_reactions}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 font-semibold">
                        <CommentIcon size={16} /> {dict.admin.totalComments}
                      </dt>
                      <dd className="font-signage tabular-nums">{stats.total_comments}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 font-semibold">
                        <ReportIcon size={16} /> {dict.admin.communityReports}
                      </dt>
                      <dd className="font-signage tabular-nums text-warning-red">{stats.total_reports}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 font-semibold">
                        <MicIcon size={16} /> {dict.admin.voiceVsText}
                      </dt>
                      <dd className="font-signage tabular-nums">
                        {stats.voice_posts_count} / {stats.text_posts_count}
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <dt className="inline-flex items-center gap-2 font-semibold">
                        <ShieldAnonIcon size={16} /> {dict.admin.comotRequestsLabel}
                      </dt>
                      <dd className="font-signage tabular-nums">
                        <span className="text-warning-red">
                          {formatTemplate(dict.admin.openLabel, { count: stats.open_takedowns })}
                        </span>{' '}
                        · {formatTemplate(dict.admin.doneLabel, { count: stats.resolved_takedowns })}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Salary Abuse Breakdown */}
                <div className="card-notice p-5 space-y-3">
                  <h2 className="font-signage text-base uppercase">
                    {dict.admin.salaryBreakdownTitle}
                  </h2>
                  <div className="space-y-3">
                    {(
                      [
                        { key: 'not_paid', label: dict.admin.salaryNotPaidLabel, color: 'bg-warning-red' },
                        { key: 'paid_late', label: dict.admin.salaryPaidLateLabel, color: 'bg-danfo' },
                        { key: 'paid_less', label: dict.admin.salaryPaidLessLabel, color: 'bg-ink dark:bg-paper/80' },
                        { key: 'paid', label: dict.admin.salaryPaidLabel, color: 'bg-nigeria-green' },
                      ] as Array<{ key: SalaryStatus; label: string; color: string }>
                    ).map((row) => {
                      const count = stats.salary_breakdown[row.key] ?? 0;
                      const pct = stats.total_posts > 0 ? Math.round((count / stats.total_posts) * 100) : 0;
                      return (
                        <div key={row.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>{row.label}</span>
                            <span className="tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-3 w-full border-2 border-ink dark:border-paper/70 bg-paper-warm dark:bg-paper-dark-raised rounded-[2px] overflow-hidden">
                            <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Top States */}
                <div className="card-notice p-5 space-y-3">
                  <h2 className="font-signage text-base uppercase">{dict.admin.topStatesTitle}</h2>
                  {stats.top_states.length === 0 ? (
                    <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                      {dict.admin.noStateData}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {stats.top_states.map((st, idx) => {
                        const topCount = stats.top_states[0]?.count || 1;
                        const pct = Math.round((st.count / topCount) * 100);
                        return (
                          <div key={st.state} className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>
                                {idx + 1}. {st.state}
                              </span>
                              <span className="tabular-nums">
                                {formatTemplate(dict.admin.postsCountLabel, { count: st.count })}
                              </span>
                            </div>
                            <div className="h-2.5 w-full border border-ink dark:border-paper/60 bg-paper-warm dark:bg-paper-dark-raised rounded-[2px] overflow-hidden">
                              <div className="h-full bg-nigeria-green" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Users Total Post Count Ledger */}
              <div className="card-notice p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-signage text-lg">{dict.admin.usersPostCountTitle}</h2>
                    <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                      {dict.admin.usersPostCountSub}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold border border-ink/40 dark:border-paper/40 px-2.5 py-1 rounded-[3px]">
                    {formatTemplate(dict.admin.usersPostsTotalsBadge, {
                      users: stats.total_users,
                      posts: stats.total_posts,
                    })}
                  </span>
                </div>

                {stats.user_post_counts.length === 0 ? (
                  <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.noUserPostsYet}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b-2 border-ink dark:border-paper/70 font-signage uppercase text-[11px]">
                          <th className="py-2 pr-3">{dict.admin.colNickname}</th>
                          <th className="py-2 pr-3">{dict.admin.colAnonId}</th>
                          <th className="py-2 pr-3 text-right">{dict.admin.colTotalPosts}</th>
                          <th className="py-2 pr-3">{dict.admin.colLastPosted}</th>
                          <th className="py-2 text-right">{dict.admin.colAction}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/15 dark:divide-paper/15">
                        {stats.user_post_counts.map((u) => (
                          <tr key={u.author_uid} className="hover:bg-paper-warm/70 dark:hover:bg-paper-dark-raised/60">
                            <td className="py-2.5 pr-3 font-bold">{u.nickname}</td>
                            <td className="py-2.5 pr-3 font-mono text-xs text-ink-muted dark:text-ink-dark-muted">
                              #{formatShortPostId(u.author_uid)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-signage text-base tabular-nums text-nigeria-green dark:text-danfo">
                              {u.post_count}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-ink-muted dark:text-ink-dark-muted">
                              {formatRelativeTime(u.latest_post_at, lang)}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setPostSearch(u.author_uid);
                                  setPostFilter('all');
                                  setTab('posts');
                                }}
                                className="px-2.5 py-1 border-2 border-ink dark:border-paper/80 rounded-[3px] font-signage text-[10px] uppercase hover:bg-danfo hover:text-ink transition-colors"
                              >
                                {dict.admin.viewPostsBtn}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Admin Custom & Additional Stats Builder */}
              <div className="card-notice p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-signage text-lg">{dict.admin.extraStatsTitle}</h2>
                    <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                      {dict.admin.extraStatsSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddStatForm((v) => !v)}
                    className="min-h-[40px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-danfo text-ink font-signage text-xs uppercase cursor-pointer"
                  >
                    {showAddStatForm ? dict.admin.closeFormBtn : dict.admin.addCustomStatBtn}
                  </button>
                </div>

                {/* Built-in extra live metric toggles */}
                <div className="flex flex-wrap gap-2">
                  {EXTRA_METRIC_DEFINITIONS.map((def) => {
                    const active = pinnedExtras.includes(def.key);
                    const computed = def.compute(stats, dict);
                    return (
                      <button
                        key={def.key}
                        type="button"
                        onClick={() => toggleExtraMetric(def.key)}
                        className={`min-h-[36px] px-3 py-1 border-2 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-ink bg-nigeria-green text-paper dark:border-paper'
                            : 'border-ink/50 dark:border-paper/50 bg-paper-warm dark:bg-paper-dark-raised hover:bg-danfo/40'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {computed.label}
                      </button>
                    );
                  })}
                </div>

                {/* Add Custom Stat Card Form */}
                {showAddStatForm && (
                  <form
                    onSubmit={handleAddCustomStat}
                    className="border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised p-4 rounded-[4px] grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <input
                      type="text"
                      required
                      placeholder={dict.admin.customLabelPlaceholder}
                      value={newStatLabel}
                      onChange={(e) => setNewStatLabel(e.target.value)}
                      className="min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder={dict.admin.customValuePlaceholder}
                      value={newStatValue}
                      onChange={(e) => setNewStatValue(e.target.value)}
                      className="min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm font-bold"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder={dict.admin.customNotePlaceholder}
                        value={newStatNote}
                        onChange={(e) => setNewStatNote(e.target.value)}
                        className="flex-1 min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                      />
                      <button
                        type="submit"
                        disabled={savingCustomStat}
                        className="min-h-[44px] px-4 border-2 border-ink bg-nigeria-green text-paper rounded-[4px] font-signage text-xs uppercase shrink-0"
                      >
                        {savingCustomStat ? '...' : dict.admin.saveBtn}
                      </button>
                    </div>
                  </form>
                )}

                {/* Pinned Live Extra Metrics + Custom Admin Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {EXTRA_METRIC_DEFINITIONS.filter((d) => pinnedExtras.includes(d.key)).map((def) => {
                    const computed = def.compute(stats, dict);
                    return (
                      <div
                        key={def.key}
                        className="border-2 border-ink dark:border-paper/75 bg-paper-warm dark:bg-paper-dark-raised p-3.5 rounded-[4px] space-y-1"
                      >
                        <p className="font-signage text-[11px] uppercase text-ink-muted dark:text-ink-dark-muted">
                          {computed.label}
                        </p>
                        <p className="font-signage text-2xl tabular-nums text-ink dark:text-paper">
                          {computed.value}
                        </p>
                        <p className="text-[11px] text-ink-muted dark:text-ink-dark-muted">
                          {computed.sub}
                        </p>
                      </div>
                    );
                  })}

                  {customStats.map((cs) => (
                    <div
                      key={cs.id}
                      className="border-2 border-ink dark:border-paper/75 bg-danfo/20 dark:bg-danfo/15 p-3.5 rounded-[4px] space-y-1 relative"
                    >
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomStat(cs.id)}
                        aria-label={formatTemplate(dict.admin.removeStatAria, { label: cs.label })}
                        className="absolute top-2 right-2 p-1 text-ink-muted hover:text-warning-red cursor-pointer"
                      >
                        <CloseIcon size={14} />
                      </button>
                      <p className="font-signage text-[11px] uppercase text-ink dark:text-danfo pr-5">
                        {cs.label}
                      </p>
                      <p className="font-signage text-2xl tabular-nums text-ink dark:text-paper">
                        {cs.value}
                      </p>
                      {cs.note && (
                        <p className="text-[11px] text-ink-muted dark:text-ink-dark-muted">{cs.note}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: COMOT POST REQUESTS (TAKEDOWN QUEUE)                      */}
          {/* ================================================================ */}
          {tab === 'takedowns' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-ink-muted dark:text-ink-dark-muted">
                  {dict.admin.takedownsIntro}
                </p>

                <div className="inline-flex border-2 border-ink dark:border-paper/80 rounded-[4px] overflow-hidden">
                  {(
                    [
                      { key: 'open', label: dict.admin.filterOpen },
                      { key: 'all', label: dict.admin.filterAll },
                      { key: 'resolved', label: dict.admin.filterResolved },
                    ] as Array<{ key: TakedownFilter; label: string }>
                  ).map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTakedownFilter(item.key)}
                      className={`min-h-[40px] px-3.5 py-1.5 font-signage text-xs uppercase ${
                        idx > 0 ? 'border-l-2 border-ink dark:border-paper/80' : ''
                      } ${
                        takedownFilter === item.key
                          ? 'bg-ink text-danfo'
                          : 'bg-paper dark:bg-paper-dark'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTakedowns.length === 0 ? (
                <div className="card-notice p-6">
                  <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
                    {dict.admin.noTakedowns}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {filteredTakedowns.map((req) => {
                    const isSupport = Boolean(req.post_reference?.startsWith('[SUPPORT]'));
                    const isAbuseReport = Boolean(req.post_reference?.startsWith('[ABUSE REPORT]'));
                    const matchedPost =
                      isSupport || isAbuseReport
                        ? null
                        : matchPostToReference(req.post_reference, posts);
                    const confirmKey = `td:${req.id}`;
                    const isBusy = busyActionId === req.id;

                    return (
                      <div key={req.id} className="card-notice p-4 sm:p-5 space-y-4">
                        {/* Request Header & Full Requester Details */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink/15 dark:border-paper/15 pb-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-signage text-[11px] uppercase px-2 py-0.5 border-2 rounded-[3px] ${
                                  isSupport
                                    ? 'border-nigeria-green bg-nigeria-green text-paper'
                                    : isAbuseReport
                                      ? 'border-warning-red bg-warning-red text-paper'
                                      : 'border-ink dark:border-paper/80 bg-danfo text-ink'
                                }`}
                              >
                                {isSupport ? 'SUPPORT' : isAbuseReport ? 'ABUSE REPORT' : 'TAKEDOWN'}
                              </span>
                              <span
                                className={`font-signage text-[11px] uppercase px-2 py-0.5 border-2 rounded-[3px] ${
                                  req.status === 'resolved'
                                    ? 'border-nigeria-green text-nigeria-green'
                                    : 'border-warning-red text-warning-red bg-warning-red/10'
                                }`}
                              >
                                {req.status}
                              </span>
                              <span className="text-xs font-mono text-ink-muted dark:text-ink-dark-muted">
                                Req #{formatShortPostId(req.id)}
                              </span>
                              <span className="text-xs text-ink-muted dark:text-ink-dark-muted tabular-nums">
                                · {new Date(req.created_at).toLocaleString('en-NG')}
                              </span>
                            </div>

                            <p className="text-sm font-bold break-words">
                              {dict.admin.requesterLabel}: {req.requester_name}{' '}
                              <a
                                href={`mailto:${req.contact_email}`}
                                className="font-normal text-nigeria-green dark:text-danfo underline break-all"
                              >
                                ({req.contact_email})
                              </a>
                            </p>

                            <p className="text-xs font-mono font-bold text-nigeria-green dark:text-danfo break-all">
                              {dict.admin.postRefSubmitted}:{' '}
                              {req.post_reference || dict.admin.notSpecified}
                            </p>
                          </div>
                        </div>

                        {/* Reason From Comot Post Form */}
                        <div className="border-2 border-ink/25 dark:border-paper/25 bg-paper-warm dark:bg-paper-dark-raised p-3.5 rounded-[4px] space-y-1">
                          <p className="font-signage text-[11px] uppercase text-ink-muted dark:text-ink-dark-muted">
                            {dict.admin.reasonSubmittedTitle}
                          </p>
                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{req.reason}</p>
                        </div>

                        {/* Matched User Post Preview + Direct Commot Controls */}
                        {matchedPost ? (
                          <div className="border-2 border-warning-red/80 bg-warning-red/5 p-4 rounded-[4px] space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                                  <span className="font-mono px-2 py-0.5 bg-ink text-danfo rounded-[2px]">
                                    {formatTemplate(dict.admin.matchedPostPrefix, {
                                      id: formatShortPostId(matchedPost.id),
                                    })}
                                  </span>
                                  <span
                                    className={
                                      matchedPost.status === 'hidden'
                                        ? 'text-warning-red uppercase'
                                        : 'text-nigeria-green uppercase'
                                    }
                                  >
                                    {matchedPost.status}
                                  </span>
                                  <span>
                                    · {matchedPost.state}, {matchedPost.lga}
                                  </span>
                                  <span>
                                    · {dict.admin.authorLabel}: {matchedPost.nickname} (
                                    {formatTemplate(dict.admin.postsTotalLabel, {
                                      count: authorPostCountMap.get(matchedPost.author_uid) ?? 1,
                                    })}
                                    )
                                  </span>
                                </div>
                                <h3 className="font-signage text-base sm:text-lg">
                                  {matchedPost.company_name || matchedPost.location_address}
                                </h3>
                                <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                                  {matchedPost.location_address} · {dict.admin.roleLabel}:{' '}
                                  {matchedPost.job_role} · {dict.admin.reportsLabel}:{' '}
                                  {matchedPost.reports_count}
                                </p>
                              </div>
                              <SalaryStamp status={matchedPost.salary_status} lang={lang} size="sm" />
                            </div>

                            <p className="text-sm text-ink/90 dark:text-paper/90">
                              {matchedPost.story_text || dict.admin.voiceAttachmentBracket}
                            </p>

                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                              {matchedPost.status !== 'hidden' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleHideAndResolve(matchedPost, req.id)}
                                  className="min-h-[44px] px-4 py-2 border-2 border-ink bg-danfo text-ink rounded-[4px] font-signage text-xs uppercase cursor-pointer"
                                >
                                  {dict.admin.hideAndResolveBtn}
                                </button>
                              )}

                              {confirmDeleteId === confirmKey ? (
                                <div className="inline-flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handlePermanentCommot(matchedPost, req.id)}
                                    className="min-h-[44px] px-4 py-2 border-2 border-warning-red bg-warning-red text-paper rounded-[4px] font-signage text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <TrashIcon size={16} />
                                    <span>{dict.admin.confirmPermanentCommotBtn}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] text-xs font-bold"
                                  >
                                    {dict.admin.cancelBtn}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(confirmKey)}
                                  className="min-h-[44px] px-4 py-2 border-2 border-warning-red bg-warning-red text-paper rounded-[4px] font-signage text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <TrashIcon size={16} />
                                  <span>{dict.admin.commotAndResolveBtn}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ) : !isSupport && !isAbuseReport ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-dashed border-ink/35 dark:border-paper/35 p-3 rounded-[4px] text-xs">
                            <span className="text-ink-muted dark:text-ink-dark-muted">
                              {dict.admin.noAutoMatchHint}
                            </span>
                            {req.post_reference && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPostSearch(req.post_reference || '');
                                  setPostFilter('all');
                                  setTab('posts');
                                }}
                                className="px-3 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[3px] font-signage text-[11px] uppercase bg-paper-warm dark:bg-paper-dark-raised hover:bg-danfo hover:text-ink"
                              >
                                {dict.admin.searchInPostsBtn}
                              </button>
                            )}
                          </div>
                        ) : null}

                        {/* Request Status Controls */}
                        {req.status !== 'resolved' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {req.status === 'open' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateTakedown(req.id, 'reviewed')}
                                className="min-h-[40px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-xs uppercase"
                              >
                                {dict.admin.markReviewedBtn}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUpdateTakedown(req.id, 'resolved')}
                              className="min-h-[40px] px-3.5 py-1.5 border-2 border-nigeria-green text-nigeria-green dark:text-danfo dark:border-danfo rounded-[4px] font-signage text-xs uppercase inline-flex items-center gap-1.5"
                            >
                              <CheckIcon size={15} />
                              <span>{dict.admin.resolveBtn}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: ALL & FLAGGED POSTS (COMMOT BY POST ID)                   */}
          {/* ================================================================ */}
          {tab === 'posts' && (
            <div className="space-y-4">
              {/* Search by Post ID / Filter Controls */}
              <div className="card-notice p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <input
                  type="search"
                  value={postSearch}
                  onChange={(e) => setPostSearch(e.target.value)}
                  placeholder={dict.admin.postsSearchPlaceholder}
                  className="flex-1 min-h-[44px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-sm"
                />

                <div className="inline-flex flex-wrap border-2 border-ink dark:border-paper/80 rounded-[4px] overflow-hidden shrink-0">
                  {(
                    [
                      { key: 'all', label: dict.admin.postsFilterAll },
                      { key: 'published', label: dict.admin.postsFilterLive },
                      { key: 'hidden', label: dict.admin.postsFilterHidden },
                      { key: 'flagged', label: dict.admin.postsFilterFlagged },
                    ] as Array<{ key: PostFilter; label: string }>
                  ).map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setPostFilter(item.key)}
                      className={`min-h-[42px] px-3 py-1.5 font-signage text-xs uppercase ${
                        idx > 0 ? 'border-l-2 border-ink dark:border-paper/80' : ''
                      } ${
                        postFilter === item.key
                          ? 'bg-ink text-danfo'
                          : 'bg-paper dark:bg-paper-dark'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPosts.length === 0 ? (
                <div className="card-notice p-6 text-sm text-ink-muted dark:text-ink-dark-muted">
                  {dict.admin.noPostsMatched}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredPosts.map((post) => {
                    const authorTotal = authorPostCountMap.get(post.author_uid) ?? 1;
                    const confirmKey = `post:${post.id}`;
                    const isBusy = busyActionId === post.id;

                    return (
                      <div key={post.id} className="card-notice p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                              <button
                                type="button"
                                onClick={() => handleCopyId(post.id)}
                                title={dict.feed.copyFullId}
                                className="font-mono px-2 py-0.5 border border-ink dark:border-paper/70 bg-paper-warm dark:bg-paper-dark-raised rounded-[3px] hover:bg-danfo hover:text-ink cursor-pointer"
                              >
                                ID #{formatShortPostId(post.id)}
                              </button>
                              <span
                                className={
                                  post.status === 'hidden'
                                    ? 'text-warning-red uppercase'
                                    : 'text-nigeria-green uppercase'
                                }
                              >
                                {post.status}
                              </span>
                              <span>
                                · {dict.admin.reportsLabel}: {post.reports_count}
                              </span>
                              <span>
                                · {post.state}, {post.lga}
                              </span>
                              <span className="text-ink-muted dark:text-ink-dark-muted">
                                · {formatRelativeTime(post.created_at, lang)}
                              </span>
                            </div>

                            <h2 className="font-signage text-lg">
                              {post.company_name || post.location_address}
                            </h2>
                            <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted">
                              {post.job_role} · {dict.admin.postedByLabel}{' '}
                              <strong className="text-ink dark:text-paper">{post.nickname}</strong> (
                              {authorTotal}{' '}
                              {authorTotal === 1
                                ? dict.admin.postSingular
                                : dict.admin.postPlural}{' '}
                              {dict.admin.totalWord})
                            </p>
                          </div>
                          <SalaryStamp status={post.salary_status} lang={lang} size="sm" />
                        </div>

                        <p className="text-sm text-ink/90 dark:text-paper/90 whitespace-pre-wrap">
                          {post.story_text || dict.admin.voiceAttachmentBracket}
                        </p>

                        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-ink/15 dark:border-paper/15">
                          {post.status !== 'published' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePostStatus(post.id, 'published')}
                              className="min-h-[44px] px-4 py-2 border-2 border-ink bg-nigeria-green text-paper rounded-[4px] font-signage text-xs uppercase cursor-pointer"
                            >
                              {dict.admin.restoreBtn}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePostStatus(post.id, 'hidden')}
                              className="min-h-[44px] px-4 py-2 border-2 border-ink bg-danfo text-ink rounded-[4px] font-signage text-xs uppercase cursor-pointer"
                            >
                              {dict.admin.hideBtn}
                            </button>
                          )}

                          {confirmDeleteId === confirmKey ? (
                            <div className="inline-flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handlePermanentCommot(post)}
                                className="min-h-[44px] px-4 py-2 border-2 border-warning-red bg-warning-red text-paper rounded-[4px] font-signage text-xs uppercase inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <TrashIcon size={16} />
                                <span>{dict.admin.confirmComotForeverBtn}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] text-xs font-bold"
                              >
                                {dict.admin.cancelBtn}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(confirmKey)}
                              className="min-h-[44px] px-4 py-2 border-2 border-warning-red text-warning-red hover:bg-warning-red hover:text-paper rounded-[4px] font-signage text-xs uppercase inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <TrashIcon size={16} />
                              <span>{dict.admin.commotBtn}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
