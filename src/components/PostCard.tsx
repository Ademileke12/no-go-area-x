import React from 'react';
import { motion } from 'motion/react';
import type { Language, Post } from '../types/index.ts';
import { formatTemplate, getDictionary } from '../i18n/index.ts';
import {
  formatRemainingEditWindow,
  formatShortPostId,
  getRemainingEditMs,
} from '../services/dataService.ts';
import { SalaryStamp } from './SalaryStamp.tsx';
import { NoticePinAccent } from './patterns/NigerianPatterns.tsx';
import {
  CommentIcon,
  LocationPinIcon,
  MicIcon,
  PenNoticeIcon,
  ReportIcon,
  ShareIcon,
  ThumbUpIcon,
} from './icons/CustomIcons.tsx';

interface PostCardProps {
  post: Post;
  index: number;
  lang: Language;
  uid: string;
  onOpen: (post: Post) => void;
  onToggleReact: (post: Post) => void;
  onReport: (post: Post) => void;
  onShare: (post: Post) => void;
}

export function formatRelativeTime(iso: string, lang: Language = 'en'): string {
  const dict = getDictionary(lang);
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return dict.feed.timeJustNow;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return formatTemplate(dict.feed.timeMinsAgo, { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return formatTemplate(dict.feed.timeHrsAgo, { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 30) return formatTemplate(dict.feed.timeDaysAgo, { n: days });
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  index,
  lang,
  uid,
  onOpen,
  onToggleReact,
  onReport,
  onShare,
}) => {
  const dict = getDictionary(lang);
  // Subtle alternating notice-board tilt (max 1deg), straightens cleanly on hover/focus
  const tiltClass =
    index % 3 === 0
      ? '-rotate-[0.65deg] hover:rotate-0 focus-within:rotate-0'
      : index % 3 === 1
        ? 'rotate-[0.6deg] hover:rotate-0 focus-within:rotate-0'
        : '-rotate-[0.35deg] hover:rotate-0 focus-within:rotate-0';

  const pinType = index % 2 === 0 ? 'tape' : 'pin';
  const isOwner = post.author_uid === uid;
  const remainingEditMs = isOwner ? getRemainingEditMs(post.created_at) : 0;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.04, 0.24) }}
      className={`card-notice relative pt-6 pb-4 px-4 sm:px-5 flex flex-col justify-between gap-4 transition-transform duration-150 ${tiltClass}`}
    >
      <NoticePinAccent variant={pinType} />

      {/* Top Row: Location Metadata + Rubber Stamp */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-muted dark:text-ink-dark-muted">
              <LocationPinIcon size={14} className="shrink-0 text-nigeria-green dark:text-danfo" />
              <span>{post.state}</span>
              <span aria-hidden="true">·</span>
              <span>{post.lga}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.created_at} className="tabular-nums">
                {formatRelativeTime(post.created_at, lang)}
              </time>
              {post.edited_at && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic">{dict.feed.editedTag}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] font-bold text-ink/75 dark:text-paper/75">
                ID #{formatShortPostId(post.id)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onOpen(post)}
              className="text-left group block w-full focus-visible:outline-none"
            >
              <h2 className="font-signage text-[17px] sm:text-xl leading-snug text-ink dark:text-paper group-hover:text-nigeria-green dark:group-hover:text-danfo transition-colors break-words">
                {post.company_name || post.location_address}
              </h2>
              {post.company_name && (
                <p className="text-xs font-medium text-ink-muted dark:text-ink-dark-muted mt-0.5 break-words">
                  {post.location_address}
                </p>
              )}
            </button>
          </div>

          <div className="shrink-0 pt-0.5">
            <SalaryStamp status={post.salary_status} lang={lang} size="sm" />
          </div>
        </div>

        {/* Role & Optional Monthly Salary Line (clean unboxed text) */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-ink dark:text-paper border-y border-ink/15 dark:border-paper/15 py-2">
          <span>{post.job_role}</span>
          {post.monthly_salary_ngn !== null && post.monthly_salary_ngn > 0 && (
            <>
              <span aria-hidden="true" className="text-ink-muted">
                /
              </span>
              <span className="tabular-nums text-nigeria-green dark:text-danfo">
                {formatNaira(post.monthly_salary_ngn)} {dict.salary.perMonth}
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-ink-muted">
            ·
          </span>
          <span className="font-medium text-ink-muted dark:text-ink-dark-muted">
            {dict.feed.postedByPrefix} {post.nickname}
          </span>
        </div>

        {/* Story Snippet or Voice Note Callout */}
        <button
          type="button"
          onClick={() => onOpen(post)}
          className="text-left w-full block space-y-2.5"
        >
          {post.story_type === 'voice' ? (
            <div className="border-2 border-ink dark:border-paper/70 bg-danfo/25 dark:bg-danfo/15 p-3 rounded-[4px] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-signage text-xs sm:text-sm uppercase text-ink dark:text-paper">
                <MicIcon size={18} className="text-warning-red shrink-0" />
                <span>{dict.feed.voiceNoteTag}</span>
              </div>
              {post.audio_duration_sec && (
                <span className="text-xs font-bold tabular-nums">
                  {Math.floor(post.audio_duration_sec / 60)}:
                  {String(post.audio_duration_sec % 60).padStart(2, '0')}
                </span>
              )}
            </div>
          ) : (
            <p className="text-[15px] sm:text-base leading-relaxed text-ink/90 dark:text-paper/90 line-clamp-4 break-words">
              {post.story_text}
            </p>
          )}

          {post.image_url && (
            <div className="overflow-hidden border-2 border-ink dark:border-paper/70 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised">
              <img
                src={post.image_url}
                alt={`Workplace attachment for ${post.company_name || post.location_address}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full max-h-44 object-cover"
              />
            </div>
          )}
        </button>
      </div>

      {/* Bottom Action Bar (48px tap targets) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-ink/15 dark:border-paper/15">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleReact(post)}
            aria-pressed={Boolean(post.user_has_reacted)}
            aria-label={formatTemplate(dict.feed.reactAria, { count: post.reactions_count })}
            className={`min-h-[44px] px-3 py-1.5 border-2 rounded-[4px] inline-flex items-center gap-1.5 text-sm font-bold tabular-nums transition-colors ${
              post.user_has_reacted
                ? 'border-ink bg-nigeria-green text-paper dark:border-paper'
                : 'border-ink/60 dark:border-paper/60 bg-paper-warm dark:bg-paper-dark-raised text-ink dark:text-paper hover:bg-danfo hover:text-ink'
            }`}
          >
            <motion.span
              key={post.reactions_count}
              initial={{ scale: 1 }}
              animate={post.user_has_reacted ? { scale: [1, 1.32, 0.94, 1] } : { scale: 1 }}
              transition={{ duration: 0.28 }}
              className="inline-flex"
            >
              <ThumbUpIcon size={18} filled={Boolean(post.user_has_reacted)} />
            </motion.span>
            <span>{post.reactions_count}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpen(post)}
            aria-label={formatTemplate(dict.feed.commentsAria, { count: post.comments_count })}
            className="min-h-[44px] px-3 py-1.5 border-2 border-ink/60 dark:border-paper/60 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised inline-flex items-center gap-1.5 text-sm font-bold tabular-nums hover:bg-danfo hover:text-ink transition-colors"
          >
            <CommentIcon size={18} />
            <span>{post.comments_count}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onShare(post)}
            aria-label={dict.feed.shareAria}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[4px] text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-paper hover:bg-paper-warm dark:hover:bg-paper-dark-raised transition-colors"
          >
            <ShareIcon size={18} />
          </button>

          <button
            type="button"
            onClick={() => onReport(post)}
            aria-label={dict.report.button}
            title={dict.report.button}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[4px] text-ink-muted dark:text-ink-dark-muted hover:text-warning-red hover:bg-warning-red/10 transition-colors"
          >
            <ReportIcon size={18} />
          </button>

          {isOwner && remainingEditMs > 0 && (
            <button
              type="button"
              onClick={() => onOpen(post)}
              title={dict.feed.editPost}
              className="min-h-[44px] px-2.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-danfo text-ink font-signage text-[10px] uppercase inline-flex items-center gap-1 hover:opacity-90 transition-opacity"
            >
              <PenNoticeIcon size={14} />
              <span>
                {dict.feed.editWindowLeft.replace(
                  '{time}',
                  formatRemainingEditWindow(remainingEditMs)
                )}
              </span>
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
};
