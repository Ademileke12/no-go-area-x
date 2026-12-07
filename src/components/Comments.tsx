import React, { useEffect, useState } from 'react';
import type { Comment, Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import {
  createComment,
  deleteOwnComment,
  fetchComments,
} from '../services/dataService.ts';
import { formatRelativeTime } from './PostCard.tsx';
import { ReportModal } from './ReportModal.tsx';
import { CommentIcon, ReportIcon, TrashIcon } from './icons/CustomIcons.tsx';

interface CommentsProps {
  postId: string;
  lang: Language;
  uid: string;
  nickname: string;
  onRequireNickname: () => void;
  onCommentCountDelta: (delta: number) => void;
  onNotify: (msg: string) => void;
}

export const Comments: React.FC<CommentsProps> = ({
  postId,
  lang,
  uid,
  nickname,
  onRequireNickname,
  onCommentCountDelta,
  onNotify,
}) => {
  const dict = getDictionary(lang);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<Comment | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchComments(postId, lang)
      .then((list) => {
        if (active) setComments(list);
      })
      .catch(() => {
        if (active) setError(dict.feed.commentsLoadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dict.feed.commentsLoadError, lang, postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nickname) {
      onRequireNickname();
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComment(postId, nickname, body, uid, lang);
      setComments((prev) => [...prev, created]);
      setBody('');
      onCommentCountDelta(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.feed.commentsPostError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwn = async (comment: Comment) => {
    try {
      await deleteOwnComment(comment.id, postId, uid, lang);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      onCommentCountDelta(-1);
    } catch {
      onNotify(dict.feed.commentsDeleteError);
    }
  };

  return (
    <section aria-labelledby="worked-here-heading" className="space-y-5">
      {/* Prominent "Worked here too?" Prompt at the top of the comment area */}
      <div className="border-2 border-ink dark:border-paper/85 bg-danfo text-ink p-4 sm:p-5 rounded-[6px] shadow-[4px_4px_0px_#121212] space-y-3">
        <div>
          <h2
            id="worked-here-heading"
            className="text-2xl sm:text-3xl font-bold leading-tight"
            style={{ fontFamily: 'var(--font-hand)' }}
          >
            {dict.feed.workedHerePrompt}
          </h2>
          <p className="text-sm font-medium text-ink/90 mt-0.5">
            {dict.feed.workedHereSub}
          </p>
        </div>

        {!nickname ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs font-bold uppercase tracking-wide">
              {dict.feed.needNicknameForComment}
            </p>
            <button
              type="button"
              onClick={onRequireNickname}
              className="btn-signage bg-ink text-danfo px-4 py-2.5 text-sm"
            >
              {dict.nicknameGate.title}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {error && (
              <p
                role="alert"
                className="bg-paper px-3 py-2 border-2 border-warning-red rounded-[4px] text-xs font-bold text-warning-red"
              >
                {error}
              </p>
            )}

            <textarea
              rows={3}
              maxLength={800}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError(null);
              }}
              placeholder={dict.feed.commentPlaceholder}
              className="w-full p-3 border-2 border-ink rounded-[4px] bg-paper text-ink text-sm sm:text-base placeholder:text-ink-muted"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold">
                {dict.nicknameGate.currentNickname}: <u>{nickname}</u>{' '}
                <button
                  type="button"
                  onClick={onRequireNickname}
                  className="ml-1 underline text-ink/80 hover:text-ink"
                >
                  ({dict.nicknameGate.changeNickname})
                </button>
              </span>

              <button
                type="submit"
                disabled={submitting || body.trim().length < 5}
                className="btn-signage bg-nigeria-green text-paper px-5 py-2.5 text-sm"
              >
                {submitting ? '...' : dict.feed.postCommentBtn}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Existing Comments List */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 font-signage text-sm uppercase text-ink dark:text-paper">
          <CommentIcon size={18} />
          <span>
            {dict.feed.commentsHeading} ({comments.length})
          </span>
        </div>

        {loading ? (
          <div className="card-notice p-4 animate-pulse h-20" />
        ) : comments.length === 0 ? (
          <p className="text-sm text-ink-muted dark:text-ink-dark-muted py-2">
            {dict.feed.noCommentsYet}
          </p>
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => {
              const isMine = comment.author_uid === uid;
              return (
                <li
                  key={comment.id}
                  className="card-notice p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <strong className="font-signage text-nigeria-green dark:text-danfo">
                        {comment.nickname}
                      </strong>
                      <span aria-hidden="true">·</span>
                      <time
                        dateTime={comment.created_at}
                        className="text-ink-muted dark:text-ink-dark-muted tabular-nums"
                      >
                        {formatRelativeTime(comment.created_at, lang)}
                      </time>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setReportTarget(comment)}
                        aria-label={dict.report.button}
                        className="min-h-[36px] px-2 py-1 inline-flex items-center gap-1 text-xs font-bold text-ink-muted dark:text-ink-dark-muted hover:text-warning-red"
                      >
                        <ReportIcon size={14} />
                        <span>{dict.report.button}</span>
                      </button>

                      {isMine && (
                        <button
                          type="button"
                          onClick={() => handleDeleteOwn(comment)}
                          aria-label={dict.feed.deleteOwn}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-warning-red"
                        >
                          <TrashIcon size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm sm:text-[15px] leading-relaxed text-ink/90 dark:text-paper/90 whitespace-pre-wrap">
                    {comment.body}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {reportTarget && (
        <ReportModal
          lang={lang}
          uid={uid}
          targetType="comment"
          targetId={reportTarget.id}
          onClose={() => setReportTarget(null)}
          onReported={(autoHidden) => {
            if (autoHidden) {
              setComments((prev) => prev.filter((c) => c.id !== reportTarget.id));
              onCommentCountDelta(-1);
            }
            onNotify(dict.report.successMsg);
            setReportTarget(null);
          }}
        />
      )}
    </section>
  );
};
