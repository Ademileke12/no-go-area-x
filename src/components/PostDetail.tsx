import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Language, Post, SalaryStatus } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { getLgasForState, NIGERIAN_STATES } from '../data/nigeriaLocations.ts';
import {
  fetchPostById,
  formatRemainingEditWindow,
  formatShortPostId,
  getRemainingEditMs,
  togglePostReaction,
  updateOwnPost,
} from '../services/dataService.ts';
import { formatNaira, formatRelativeTime } from './PostCard.tsx';
import { SalaryStamp } from './SalaryStamp.tsx';
import { Comments } from './Comments.tsx';
import { ReportModal } from './ReportModal.tsx';
import {
  BackIcon,
  LocationPinIcon,
  MicIcon,
  PenNoticeIcon,
  ReportIcon,
  ShareIcon,
  ThumbUpIcon,
} from './icons/CustomIcons.tsx';
import { NigerianDivider, NoticePinAccent } from './patterns/NigerianPatterns.tsx';

interface PostDetailProps {
  postId: string;
  initialPost?: Post | null;
  lang: Language;
  uid: string;
  nickname: string;
  onBack: () => void;
  onRequireNickname: () => void;
  onRequestTakedown: (postId: string) => void;
  onNotify: (msg: string) => void;
}

export const PostDetail: React.FC<PostDetailProps> = ({
  postId,
  initialPost,
  lang,
  uid,
  nickname,
  onBack,
  onRequireNickname,
  onRequestTakedown,
  onNotify,
}) => {
  const dict = getDictionary(lang);
  const [post, setPost] = useState<Post | null>(initialPost ?? null);
  const [loading, setLoading] = useState(!initialPost);
  const [showReport, setShowReport] = useState(false);

  // 3-hour grace period edit state
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [isEditing, setIsEditing] = useState(false);
  const [editCompany, setEditCompany] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editState, setEditState] = useState('');
  const [editLga, setEditLga] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editSalaryStatus, setEditSalaryStatus] = useState<SalaryStatus>('not_paid');
  const [editSalaryAmount, setEditSalaryAmount] = useState('');
  const [editStoryText, setEditStoryText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPostById(postId, uid)
      .then((fresh) => {
        if (active && fresh) setPost(fresh);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, uid]);

  // Refresh remaining 3-hour grace countdown every 30s while viewing own post
  useEffect(() => {
    if (!post || post.author_uid !== uid) return;
    const interval = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, [post, uid]);

  const isOwner = Boolean(post && post.author_uid === uid);
  const remainingEditMs = post && isOwner ? (nowTick > 0 ? getRemainingEditMs(post.created_at) : 0) : 0;
  const canEdit = isOwner && remainingEditMs > 0;

  const openEditForm = () => {
    if (!post || !canEdit) return;
    setEditCompany(post.company_name ?? '');
    setEditAddress(post.location_address);
    setEditState(post.state);
    setEditLga(post.lga);
    setEditRole(post.job_role);
    setEditSalaryStatus(post.salary_status);
    setEditSalaryAmount(post.monthly_salary_ngn ? String(post.monthly_salary_ngn) : '');
    setEditStoryText(post.story_text ?? '');
    setEditError(null);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const parsedAmount = editSalaryAmount.trim()
        ? Math.max(0, Math.min(50_000_000, Math.round(Number(editSalaryAmount.replace(/,/g, '')))))
        : null;
      const updated = await updateOwnPost(
        post,
        {
          company_name: editCompany,
          location_address: editAddress,
          state: editState,
          lga: editLga,
          job_role: editRole,
          salary_status: editSalaryStatus,
          monthly_salary_ngn: Number.isFinite(parsedAmount) ? parsedAmount : null,
          story_text: post.story_type === 'text' ? editStoryText : post.story_text,
        },
        uid
      );
      setPost(updated);
      setIsEditing(false);
      onNotify(dict.feed.editSuccessMsg);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update notice.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleReact = async () => {
    if (!post) return;
    const currentlyReacted = Boolean(post.user_has_reacted);
    const delta = currentlyReacted ? -1 : 1;

    setPost((prev) =>
      prev
        ? {
            ...prev,
            user_has_reacted: !currentlyReacted,
            reactions_count: Math.max(0, prev.reactions_count + delta),
          }
        : prev
    );

    try {
      await togglePostReaction(post.id, uid, currentlyReacted);
    } catch {
      setPost((prev) =>
        prev
          ? {
              ...prev,
              user_has_reacted: currentlyReacted,
              reactions_count: Math.max(0, prev.reactions_count - delta),
            }
          : prev
      );
      onNotify('Could not update reaction.');
    }
  };

  const handleShare = async () => {
    if (!post) return;
    const url = `${window.location.origin}${window.location.pathname}#post/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `No Go Area X — ${post.company_name || post.location_address}`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      onNotify(dict.feed.shareCopied);
    } catch {
      // ignore
    }
  };

  const handleCopyPostId = async () => {
    if (!post) return;
    try {
      await navigator.clipboard.writeText(post.id);
      onNotify(`Post ID copied (${formatShortPostId(post.id)}).`);
    } catch {
      onNotify(`Post ID: ${post.id}`);
    }
  };

  if (loading) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="card-notice p-6 h-64 animate-pulse" />
      </section>
    );
  }

  if (!post) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-8 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-3 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] font-bold text-sm"
        >
          <BackIcon size={18} />
          <span>{dict.nav.back}</span>
        </button>
        <div className="card-notice p-6">
          <p className="font-signage text-lg">Notice unavailable</p>
          <p className="text-sm text-ink-muted dark:text-ink-dark-muted mt-1">
            This notice may have been removed by an admin or hidden pending moderation review.
          </p>
        </div>
      </section>
    );
  }

  const editLgas = getLgasForState(editState);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8 space-y-7">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark font-bold text-sm hover:bg-danfo hover:text-ink transition-colors"
        >
          <BackIcon size={18} />
          <span>{dict.nav.feed}</span>
        </button>
      </div>

      {/* Main Notice Sheet */}
      <article className="card-notice relative pt-7 pb-5 px-5 sm:px-7 space-y-5">
        <NoticePinAccent variant="pin" />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-muted dark:text-ink-dark-muted">
              <LocationPinIcon size={15} className="text-nigeria-green dark:text-danfo" />
              <span>{post.state}</span>
              <span aria-hidden="true">·</span>
              <span>{post.lga}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.created_at} className="tabular-nums">
                {formatRelativeTime(post.created_at)}
              </time>
              {post.edited_at && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic">{dict.feed.editedTag}</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 border border-ink/40 dark:border-paper/40 rounded-[3px] bg-paper-warm dark:bg-paper-dark-raised text-ink dark:text-paper">
                POST ID: #{formatShortPostId(post.id)}
              </span>
              <button
                type="button"
                onClick={handleCopyPostId}
                className="text-xs font-bold underline underline-offset-2 text-nigeria-green dark:text-danfo hover:opacity-80 cursor-pointer"
              >
                Copy Full ID
              </button>
            </div>

            <h1 className="font-signage text-2xl sm:text-3xl leading-tight text-ink dark:text-paper">
              {post.company_name || post.location_address}
            </h1>
            {post.company_name && (
              <p className="text-sm font-medium text-ink-muted dark:text-ink-dark-muted">
                {post.location_address}
              </p>
            )}
          </div>

          <SalaryStamp status={post.salary_status} lang={lang} animateThump />
        </div>

        {/* Role & Salary Strip */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold border-y-2 border-ink/15 dark:border-paper/15 py-2.5">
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
            {dict.nicknameGate.currentNickname} {post.nickname}
          </span>
        </div>

        {/* Inline 3-Hour Grace Period Edit Form (Author Only) */}
        {isEditing && canEdit ? (
          <form
            onSubmit={handleSaveEdit}
            className="border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised p-4 sm:p-5 rounded-[4px] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink/20 dark:border-paper/20 pb-2.5">
              <h2 className="font-signage text-base uppercase text-nigeria-green dark:text-danfo">
                {dict.feed.editPost}
              </h2>
              <span className="font-mono text-xs font-bold px-2 py-0.5 bg-danfo text-ink border border-ink rounded-[3px]">
                {dict.feed.editWindowLeft.replace(
                  '{time}',
                  formatRemainingEditWindow(remainingEditMs)
                )}
              </span>
            </div>

            {editError && (
              <p
                role="alert"
                className="text-sm font-bold text-warning-red border-2 border-warning-red bg-warning-red/10 p-3 rounded-[4px]"
              >
                {editError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="edit-company" className="block text-xs font-bold uppercase">
                  {dict.wizard.companyLabel}
                </label>
                <input
                  id="edit-company"
                  type="text"
                  maxLength={120}
                  value={editCompany}
                  onChange={(e) => setEditCompany(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-role" className="block text-xs font-bold uppercase">
                  {dict.wizard.roleLabel}
                </label>
                <input
                  id="edit-role"
                  type="text"
                  required
                  maxLength={100}
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="edit-address" className="block text-xs font-bold uppercase">
                {dict.wizard.locationLabel}
              </label>
              <input
                id="edit-address"
                type="text"
                required
                maxLength={220}
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="edit-state" className="block text-xs font-bold uppercase">
                  {dict.wizard.stateLabel}
                </label>
                <select
                  id="edit-state"
                  required
                  value={editState}
                  onChange={(e) => {
                    setEditState(e.target.value);
                    setEditLga('');
                  }}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                >
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-lga" className="block text-xs font-bold uppercase">
                  {dict.wizard.lgaLabel}
                </label>
                <select
                  id="edit-lga"
                  required
                  value={editLga}
                  onChange={(e) => setEditLga(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                >
                  <option value="">{dict.wizard.lgaPlaceholder}</option>
                  {editLgas.map((lga) => (
                    <option key={lga} value={lga}>
                      {lga}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="edit-pay-status" className="block text-xs font-bold uppercase">
                  {dict.wizard.salaryStatusLabel}
                </label>
                <select
                  id="edit-pay-status"
                  value={editSalaryStatus}
                  onChange={(e) => setEditSalaryStatus(e.target.value as SalaryStatus)}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm"
                >
                  <option value="not_paid">{dict.salary.not_paid}</option>
                  <option value="paid_late">{dict.salary.paid_late}</option>
                  <option value="paid_less">{dict.salary.paid_less}</option>
                  <option value="paid">{dict.salary.paid}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-salary-ngn" className="block text-xs font-bold uppercase">
                  {dict.wizard.salaryAmountLabel}
                </label>
                <input
                  id="edit-salary-ngn"
                  type="number"
                  min={0}
                  max={50000000}
                  value={editSalaryAmount}
                  onChange={(e) => setEditSalaryAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm tabular-nums"
                />
              </div>
            </div>

            {post.story_type === 'text' ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="edit-story" className="block text-xs font-bold uppercase">
                    {dict.wizard.storyTextLabel}
                  </label>
                  <span className="text-xs font-bold tabular-nums text-ink-muted dark:text-ink-dark-muted">
                    {editStoryText.trim().length} / 2000
                  </span>
                </div>
                <textarea
                  id="edit-story"
                  rows={6}
                  minLength={50}
                  maxLength={2000}
                  required
                  value={editStoryText}
                  onChange={(e) => setEditStoryText(e.target.value)}
                  className="w-full p-3 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm leading-relaxed"
                />
              </div>
            ) : (
              <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted">
                Disguised voice audio cannot be swapped after publishing, but you can still update your workplace, location, role, and pay details above within the 3-hour window.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={savingEdit}
                className="btn-signage bg-nigeria-green text-paper px-5 py-2.5 text-xs sm:text-sm"
              >
                {savingEdit ? '...' : dict.feed.saveEditBtn}
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="min-h-[44px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-xs uppercase"
              >
                {dict.feed.cancelEditBtn}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Full Story OR Disguised Voice Player */}
            {post.story_type === 'voice' ? (
              <div className="border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised p-4 rounded-[4px] space-y-3">
                <div className="flex items-center gap-2 font-signage text-sm text-warning-red">
                  <MicIcon size={18} />
                  <span>{dict.feed.voiceNoteTag}</span>
                </div>
                {post.audio_url ? (
                  <audio src={post.audio_url} controls className="w-full" />
                ) : (
                  <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
                    Audio clip unavailable.
                  </p>
                )}
                <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                  {dict.wizard.voice.disclaimer}
                </p>
              </div>
            ) : (
              <p className="text-base leading-relaxed text-ink/95 dark:text-paper/95 whitespace-pre-wrap">
                {post.story_text}
              </p>
            )}

            {post.image_url && (
              <div className="border-2 border-ink dark:border-paper/80 rounded-[4px] overflow-hidden bg-paper-warm dark:bg-paper-dark-raised">
                <img
                  src={post.image_url}
                  alt={`Workplace evidence for ${post.company_name || post.location_address}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[420px] object-contain"
                />
              </div>
            )}
          </>
        )}

        {/* Owner Grace-Period Notice when 3 Hours Have Passed */}
        {isOwner && !canEdit && (
          <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted border-t border-ink/15 dark:border-paper/15 pt-3">
            {dict.feed.editExpiredNote}
          </p>
        )}

        {/* Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t-2 border-ink/15 dark:border-paper/15">
          <button
            type="button"
            onClick={handleToggleReact}
            aria-pressed={Boolean(post.user_has_reacted)}
            className={`btn-signage px-5 py-2.5 text-sm inline-flex items-center gap-2 tabular-nums ${
              post.user_has_reacted
                ? 'bg-nigeria-green text-paper'
                : 'bg-paper-warm text-ink dark:bg-paper-dark-raised dark:text-paper'
            }`}
          >
            <motion.span
              key={post.reactions_count}
              initial={{ scale: 1 }}
              animate={post.user_has_reacted ? { scale: [1, 1.35, 0.94, 1] } : { scale: 1 }}
              transition={{ duration: 0.28 }}
              className="inline-flex"
            >
              <ThumbUpIcon size={20} filled={Boolean(post.user_has_reacted)} />
            </motion.span>
            <span>{post.reactions_count}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && !isEditing && (
              <button
                type="button"
                onClick={openEditForm}
                className="min-h-[44px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] inline-flex items-center gap-1.5 text-xs font-signage uppercase bg-danfo text-ink hover:opacity-90 transition-opacity cursor-pointer"
              >
                <PenNoticeIcon size={16} />
                <span>
                  {dict.feed.editWindowLeft.replace(
                    '{time}',
                    formatRemainingEditWindow(remainingEditMs)
                  )}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] inline-flex items-center gap-1.5 text-xs font-signage uppercase hover:bg-danfo hover:text-ink transition-colors"
            >
              <ShareIcon size={16} />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="min-h-[44px] px-3.5 py-2 border-2 border-warning-red rounded-[4px] inline-flex items-center gap-1.5 text-xs font-signage uppercase text-warning-red hover:bg-warning-red hover:text-paper transition-colors"
            >
              <ReportIcon size={16} />
              <span>{dict.report.button}</span>
            </button>

            <button
              type="button"
              onClick={() => onRequestTakedown(post.id)}
              className="min-h-[44px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] inline-flex items-center gap-1.5 text-xs font-signage uppercase bg-paper-warm dark:bg-paper-dark-raised hover:bg-danfo hover:text-ink transition-colors"
            >
              <span>{dict.nav.takedown}</span>
            </button>
          </div>
        </div>
      </article>

      <NigerianDivider variant="ankara" />

      <Comments
        postId={post.id}
        lang={lang}
        uid={uid}
        nickname={nickname}
        onRequireNickname={onRequireNickname}
        onCommentCountDelta={(delta) =>
          setPost((prev) =>
            prev ? { ...prev, comments_count: Math.max(0, prev.comments_count + delta) } : prev
          )
        }
        onNotify={onNotify}
      />

      {showReport && (
        <ReportModal
          lang={lang}
          uid={uid}
          targetType="post"
          targetId={post.id}
          onClose={() => setShowReport(false)}
          onReported={(autoHidden) => {
            setShowReport(false);
            if (autoHidden) {
              onNotify(dict.report.autoHiddenMsg);
              onBack();
            } else {
              onNotify(dict.report.successMsg);
            }
          }}
        />
      )}
    </section>
  );
};
