import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedCursor, FeedFilters, Language, Post, SalaryStatus } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { getLgasForState, NIGERIAN_STATES } from '../data/nigeriaLocations.ts';
import {
  fetchFeedPosts,
  subscribeToReactionUpdates,
  togglePostReaction,
} from '../services/dataService.ts';
import { PostCard } from './PostCard.tsx';
import { ReportModal } from './ReportModal.tsx';
import { CloseIcon, FilterIcon, PenNoticeIcon, SearchIcon } from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

interface FeedProps {
  lang: Language;
  uid: string;
  onOpenPost: (post: Post) => void;
  onStartPost: () => void;
  onNotify: (msg: string) => void;
}

export const Feed: React.FC<FeedProps> = ({
  lang,
  uid,
  onOpenPost,
  onStartPost,
  onNotify,
}) => {
  const dict = getDictionary(lang);

  const [filters, setFilters] = useState<FeedFilters>({
    sort: 'trending',
    state: '',
    lga: '',
    salary_status: '',
    search: '',
  });
  const [searchInput, setSearchInput] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // Debounce workplace search input (320ms) so mobile 3G data isn't wasted per keystroke
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === filters.search) return;
    const t = window.setTimeout(() => {
      setFilters((f) => ({ ...f, search: trimmed }));
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchInput, filters.search]);

  const [posts, setPosts] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<FeedCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<Post | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showSearch) {
      searchInputRef.current?.focus();
    }
  }, [showSearch]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFeedPosts(filters, null, uid, lang);
      setPosts(res.posts);
      setCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.feed.loadError);
    } finally {
      setLoading(false);
    }
  }, [dict.feed.loadError, filters, lang, uid]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // Realtime reaction & comment count synchronization
  useEffect(() => {
    return subscribeToReactionUpdates((postId, reactionsCount, commentsCount) => {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, reactions_count: reactionsCount, comments_count: commentsCount }
            : p
        )
      );
    });
  }, []);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || !cursor) return;
    setLoadingMore(true);
    try {
      const res = await fetchFeedPosts(filters, cursor, uid, lang);
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const fresh = res.posts.filter((p) => !seen.has(p.id));
        return [...prev, ...fresh];
      });
      setCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch {
      onNotify(dict.feed.loadMoreError);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, dict.feed.loadMoreError, filters, hasMore, lang, loadingMore, onNotify, uid]);

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadMore]);

  const handleToggleReact = async (target: Post) => {
    const currentlyReacted = Boolean(target.user_has_reacted);
    const delta = currentlyReacted ? -1 : 1;

    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === target.id
          ? {
              ...p,
              user_has_reacted: !currentlyReacted,
              reactions_count: Math.max(0, p.reactions_count + delta),
            }
          : p
      )
    );

    try {
      await togglePostReaction(target.id, uid, currentlyReacted, lang);
    } catch {
      // Rollback on failure
      setPosts((prev) =>
        prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                user_has_reacted: currentlyReacted,
                reactions_count: target.reactions_count,
              }
            : p
        )
      );
      onNotify(dict.feed.reactError);
    }
  };

  const handleShare = async (post: Post) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#post/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `No Go Area X — ${post.company_name || post.location_address}`,
          text: `${post.job_role} in ${post.lga}, ${post.state}`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      onNotify(dict.feed.shareCopied);
    } catch {
      // User dismissed native share or clipboard unavailable
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFilters((f) => ({ ...f, search: searchInput.trim() }));
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setFilters((f) => ({ ...f, search: '' }));
  };

  const lgas = getLgasForState(filters.state);
  const activeFilterCount =
    (filters.state ? 1 : 0) + (filters.lga ? 1 : 0) + (filters.salary_status ? 1 : 0);
  const hasActiveSearch = filters.search.length > 0;

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8 space-y-6">
      {/* Asymmetrical Left-Aligned Notice-Board Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl min-w-0 space-y-1.5">
          <p className="font-signage text-xs tracking-wider text-nigeria-green dark:text-danfo">
            {dict.brand.streetSignLabel}
          </p>
          <h1 className="font-signage text-[26px] sm:text-4xl leading-none text-ink dark:text-paper break-words">
            {dict.feed.title}
          </h1>
          <p className="text-[15px] sm:text-base text-ink-muted dark:text-ink-dark-muted">
            {dict.feed.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onStartPost}
          className="btn-signage w-full md:w-auto bg-danfo text-ink px-5 py-3 text-base inline-flex items-center justify-center gap-2 shrink-0 text-center whitespace-normal sm:whitespace-nowrap"
        >
          <PenNoticeIcon size={19} className="shrink-0" />
          <span>{dict.feed.pinNewCta}</span>
        </button>
      </div>

      {/* Controls Bar: Trending / Latest Tabs + Icon-Only Search Trigger + Filter Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div
          role="tablist"
          aria-label={dict.feed.sortNoticesAria}
          className="inline-flex border-2 border-ink dark:border-paper/80 rounded-[4px] overflow-hidden bg-paper dark:bg-paper-dark"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filters.sort === 'trending'}
            onClick={() => setFilters((f) => ({ ...f, sort: 'trending' }))}
            className={`min-h-[44px] px-3 sm:px-4 py-2 font-signage text-[11px] sm:text-sm uppercase tracking-wide whitespace-nowrap transition-colors ${
              filters.sort === 'trending'
                ? 'bg-nigeria-green text-paper'
                : 'text-ink dark:text-paper hover:bg-paper-warm dark:hover:bg-paper-dark-raised'
            }`}
          >
            {dict.feed.tabTrending}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filters.sort === 'latest'}
            onClick={() => setFilters((f) => ({ ...f, sort: 'latest' }))}
            className={`min-h-[44px] px-3 sm:px-4 py-2 font-signage text-[11px] sm:text-sm uppercase tracking-wide whitespace-nowrap border-l-2 border-ink dark:border-paper/80 transition-colors ${
              filters.sort === 'latest'
                ? 'bg-nigeria-green text-paper'
                : 'text-ink dark:text-paper hover:bg-paper-warm dark:hover:bg-paper-dark-raised'
            }`}
          >
            {dict.feed.tabLatest}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSearch((s) => !s)}
            aria-expanded={showSearch}
            aria-label={dict.feed.searchLabel}
            title={dict.feed.searchLabel}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center border-2 border-ink dark:border-paper/80 rounded-[4px] transition-colors cursor-pointer ${
              showSearch || hasActiveSearch
                ? 'bg-danfo text-ink'
                : 'bg-paper dark:bg-paper-dark text-ink dark:text-paper hover:bg-paper-warm dark:hover:bg-paper-dark-raised'
            }`}
          >
            <SearchIcon size={19} />
          </button>

          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            className={`min-h-[44px] px-3 sm:px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-[11px] sm:text-sm uppercase inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
              showFilters || activeFilterCount > 0
                ? 'bg-danfo text-ink'
                : 'bg-paper dark:bg-paper-dark text-ink dark:text-paper'
            }`}
          >
            <FilterIcon size={18} />
            <span>
              {dict.feed.filterToggle}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Workplace / Company Name Search Box */}
      {(showSearch || hasActiveSearch) && (
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label={dict.feed.searchLabel}
          className="card-notice p-3.5 sm:p-4 space-y-2"
        >
          <label
            htmlFor="workplace-search"
            className="block font-signage text-xs uppercase tracking-wide text-nigeria-green dark:text-danfo"
          >
            {dict.feed.searchLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 flex items-center">
              <SearchIcon
                size={18}
                className="absolute left-3.5 text-ink-muted dark:text-ink-dark-muted pointer-events-none"
              />
              <input
                ref={searchInputRef}
                id="workplace-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={dict.feed.searchPlaceholder}
                className="w-full min-h-[46px] pl-10 pr-10 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-sm sm:text-base"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label={dict.feed.clearSearch}
                  className="absolute right-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-warning-red cursor-pointer"
                >
                  <CloseIcon size={16} />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="btn-signage bg-nigeria-green text-paper px-5 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0"
            >
              {dict.feed.searchBtn}
            </button>
          </div>

          {hasActiveSearch && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-bold">
              <span className="text-ink/85 dark:text-paper/85">
                {dict.feed.searchResultBanner.replace('{query}', filters.search)}
              </span>
              <button
                type="button"
                onClick={handleClearSearch}
                className="underline text-warning-red cursor-pointer"
              >
                {dict.feed.clearSearch}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Expandable State / LGA / Salary Filter Bar */}
      {showFilters && (
        <div className="card-notice p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label htmlFor="filter-state" className="block text-xs font-bold uppercase">
              {dict.wizard.stateLabel}
            </label>
            <select
              id="filter-state"
              value={filters.state}
              onChange={(e) =>
                setFilters((f) => ({ ...f, state: e.target.value, lga: '' }))
              }
              className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-sm"
            >
              <option value="">{dict.feed.allStates}</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-lga" className="block text-xs font-bold uppercase">
              {dict.wizard.lgaLabel}
            </label>
            <select
              id="filter-lga"
              disabled={!filters.state}
              value={filters.lga}
              onChange={(e) => setFilters((f) => ({ ...f, lga: e.target.value }))}
              className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-sm disabled:opacity-50"
            >
              <option value="">{dict.feed.allLgas}</option>
              {lgas.map((lga) => (
                <option key={lga} value={lga}>
                  {lga}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-pay" className="block text-xs font-bold uppercase">
              {dict.feed.payStatusLabel}
            </label>
            <select
              id="filter-pay"
              value={filters.salary_status}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  salary_status: e.target.value as SalaryStatus | '',
                }))
              }
              className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-sm"
            >
              <option value="">{dict.feed.allPay}</option>
              <option value="not_paid">{dict.salary.not_paid}</option>
              <option value="paid_late">{dict.salary.paid_late}</option>
              <option value="paid_less">{dict.salary.paid_less}</option>
              <option value="paid">{dict.salary.paid}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              setFilters((f) => ({ ...f, state: '', lga: '', salary_status: '' }))
            }
            className="min-h-[44px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-xs font-signage uppercase hover:bg-warning-red hover:text-paper transition-colors"
          >
            {dict.feed.resetFilters}
          </button>
        </div>
      )}

      <NigerianDivider variant="adire" />

      {/* Feed Content */}
      {error && (
        <div
          role="alert"
          className="card-notice p-5 border-warning-red text-warning-red space-y-3"
        >
          <p className="font-bold">{error}</p>
          <button
            type="button"
            onClick={loadInitial}
            className="min-h-[44px] px-4 py-2 border-2 border-warning-red rounded-[4px] font-signage text-xs uppercase"
          >
            {dict.feed.retryBtn}
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              className="card-notice p-5 h-56 animate-pulse flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="h-3 w-40 bg-ink/15 dark:bg-paper/15 rounded" />
                <div className="h-6 w-3/4 bg-ink/20 dark:bg-paper/20 rounded" />
                <div className="h-4 w-full bg-ink/10 dark:bg-paper/10 rounded" />
                <div className="h-4 w-5/6 bg-ink/10 dark:bg-paper/10 rounded" />
              </div>
              <div className="h-9 w-32 bg-ink/15 dark:bg-paper/15 rounded" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="card-notice p-7 sm:p-10 max-w-xl space-y-3">
          <h2 className="font-signage text-xl">
            {hasActiveSearch
              ? dict.feed.searchEmptyTitle.replace('{query}', filters.search)
              : dict.feed.emptyTitle}
          </h2>
          <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
            {hasActiveSearch ? dict.feed.searchEmptyBody : dict.feed.emptyBody}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            {hasActiveSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="min-h-[48px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-xs uppercase"
              >
                {dict.feed.clearSearch}
              </button>
            )}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setFilters((f) => ({ ...f, state: '', lga: '', salary_status: '' }))
                }
                className="min-h-[48px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-xs uppercase"
              >
                {dict.feed.resetFilters}
              </button>
            )}
            <button
              type="button"
              onClick={onStartPost}
              className="btn-signage bg-nigeria-green text-paper px-5 py-2.5 text-sm"
            >
              {dict.feed.pinNewCta}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7 pt-2 items-start">
            {posts.map((post, idx) => (
              <PostCard
                key={post.id}
                post={post}
                index={idx}
                lang={lang}
                uid={uid}
                onOpen={onOpenPost}
                onToggleReact={handleToggleReact}
                onReport={(p) => setReportTarget(p)}
                onShare={handleShare}
              />
            ))}
          </div>

          {/* Cursor Pagination Sentinel + Manual 3G Button */}
          <div ref={sentinelRef} className="pt-4 flex flex-col items-center gap-3">
            {hasMore ? (
              <button
                type="button"
                disabled={loadingMore}
                onClick={loadMore}
                className="btn-signage bg-paper text-ink dark:bg-paper-dark-raised dark:text-paper px-6 py-3 text-sm"
              >
                {loadingMore ? dict.feed.loadingMore : dict.feed.loadMore}
              </button>
            ) : (
              <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted">
                {dict.feed.endOfBoard}
              </p>
            )}
          </div>
        </>
      )}

      {reportTarget && (
        <ReportModal
          lang={lang}
          uid={uid}
          targetType="post"
          targetId={reportTarget.id}
          onClose={() => setReportTarget(null)}
          onReported={(autoHidden) => {
            if (autoHidden) {
              setPosts((prev) => prev.filter((p) => p.id !== reportTarget.id));
              onNotify(dict.report.autoHiddenMsg);
            } else {
              onNotify(dict.report.successMsg);
            }
            setReportTarget(null);
          }}
        />
      )}
    </section>
  );
};
