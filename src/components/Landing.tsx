import React, { useEffect, useState } from 'react';
import type { Language, Post } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { SEED_POSTS } from '../data/seedPosts.ts';
import { fetchFeedPosts } from '../services/dataService.ts';
import { SalaryStamp } from './SalaryStamp.tsx';
import { PenNoticeIcon, ShieldAnonIcon } from './icons/CustomIcons.tsx';

interface LandingProps {
  lang: Language;
  uid: string;
  onEnterBoard: () => void;
  onShareStory: () => void;
  onOpenPost: (post: Post) => void;
}

export const Landing: React.FC<LandingProps> = ({
  lang,
  uid,
  onEnterBoard,
  onShareStory,
  onOpenPost,
}) => {
  const dict = getDictionary(lang);
  const [previewPosts, setPreviewPosts] = useState<Post[]>(() => SEED_POSTS.slice(0, 2));

  useEffect(() => {
    let active = true;
    fetchFeedPosts(
      { sort: 'trending', state: '', lga: '', salary_status: '', search: '' },
      null,
      uid,
      lang
    )
      .then((res) => {
        if (active && res.posts.length > 0) {
          setPreviewPosts(res.posts.slice(0, 2));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid, lang]);

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-12 space-y-10">
      {/* Calm, High-Contrast 2-Column Hero: Clear Message Left + Live Notice Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Core Message & Primary Actions */}
        <div className="lg:col-span-7 min-w-0 space-y-6">
          <div className="inline-flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-nigeria-green dark:text-danfo">
            <span className="inline-block w-2 h-2 rounded-full bg-nigeria-green dark:bg-danfo" />
            <span>{dict.landing.kicker}</span>
            <span className="text-ink-muted dark:text-ink-dark-muted">·</span>
            <span className="text-ink-muted dark:text-ink-dark-muted">
              {dict.landing.statStates}
            </span>
          </div>

          <h1 className="font-signage text-[32px] sm:text-5xl lg:text-[54px] leading-[1.06] tracking-tight text-ink dark:text-paper break-words">
            {dict.landing.headline}
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-ink/85 dark:text-paper/85 max-w-xl">
            {dict.landing.subcopy}
          </p>

          <blockquote className="border-l-4 border-nigeria-green dark:border-danfo pl-4 py-0.5 text-base sm:text-lg font-bold italic text-ink/90 dark:text-paper/90 max-w-xl">
            &ldquo;{dict.brand.mission}&rdquo;
          </blockquote>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2 min-w-0">
            <button
              type="button"
              onClick={onEnterBoard}
              className="btn-signage min-h-[52px] w-full sm:w-auto bg-nigeria-green hover:bg-nigeria-green-dark text-paper px-6 py-4 text-base sm:text-lg text-center whitespace-normal sm:whitespace-nowrap"
            >
              {dict.landing.primaryCta} →
            </button>

            <button
              type="button"
              onClick={onShareStory}
              className="btn-signage min-h-[52px] w-full sm:w-auto bg-danfo hover:bg-danfo-dark text-ink px-6 py-4 text-base sm:text-lg inline-flex items-center justify-center gap-2.5 text-center whitespace-normal sm:whitespace-nowrap"
            >
              <PenNoticeIcon size={20} className="shrink-0" />
              <span>{dict.landing.secondaryCta}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-bold text-ink-muted dark:text-ink-dark-muted">
            <span>{dict.landing.statAnon}</span>
            <span>·</span>
            <span>{dict.landing.statVoice}</span>
            <span>·</span>
            <span>{dict.landing.exifWipedTag}</span>
          </div>
        </div>

        {/* Right: Lightweight Live Notice Board Preview (Replaces Heavy 3D Scene) */}
        <div className="lg:col-span-5 min-w-0 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-signage text-xs uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
              {dict.brand.streetSignLabel}
            </span>
            <button
              type="button"
              onClick={onEnterBoard}
              className="min-h-[44px] px-2 inline-flex items-center text-xs font-bold text-nigeria-green dark:text-danfo hover:underline underline-offset-4 cursor-pointer"
            >
              {dict.nav.feed} →
            </button>
          </div>

          <div className="space-y-3.5">
            {previewPosts.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => onOpenPost(post)}
                className="card-notice w-full text-left p-4 sm:p-5 space-y-2.5 hover:-translate-y-0.5 transition-transform cursor-pointer block"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-signage text-sm sm:text-base text-ink dark:text-paper truncate">
                      {post.company_name || post.location_address}
                    </p>
                    <p className="text-xs font-semibold text-ink-muted dark:text-ink-dark-muted truncate">
                      {post.job_role} · {post.state}
                    </p>
                  </div>
                  <SalaryStamp
                    status={post.salary_status}
                    lang={lang}
                    size="sm"
                    className="shrink-0"
                  />
                </div>

                {post.story_text && (
                  <p className="text-sm text-ink/85 dark:text-paper/85 line-clamp-2 leading-relaxed">
                    {post.story_text}
                  </p>
                )}

                <div className="flex items-center justify-between text-xs font-bold text-ink-muted dark:text-ink-dark-muted pt-1">
                  <span>@{post.nickname}</span>
                  <span className="text-nigeria-green dark:text-danfo">
                    {post.reactions_count} ▲ · {post.comments_count} 💬
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calmer 2-Column Trust & Disclaimer Strip (Subtle 1px borders instead of heavy shadows) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch pt-6 border-t border-ink/15 dark:border-paper/15">
        <div className="md:col-span-7 min-w-0 rounded-[6px] border border-ink/20 dark:border-paper/20 bg-paper dark:bg-paper-dark p-5 sm:p-6 space-y-2">
          <div className="flex items-center gap-2 text-nigeria-green dark:text-danfo">
            <ShieldAnonIcon size={20} className="shrink-0" />
            <h2 className="font-signage text-base sm:text-lg">{dict.landing.protectTitle}</h2>
          </div>
          <p className="text-sm sm:text-[15px] leading-relaxed text-ink/80 dark:text-paper/80">
            {dict.landing.protectBody}
          </p>
        </div>

        <div className="md:col-span-5 min-w-0 rounded-[6px] border border-ink/20 dark:border-paper/20 bg-paper-warm/70 dark:bg-paper-dark-raised p-5 sm:p-6 space-y-2">
          <p className="font-signage text-sm text-warning-red">
            {dict.landing.disclaimerTitle}
          </p>
          <p className="text-sm sm:text-[15px] leading-relaxed text-ink/85 dark:text-paper/85">
            {dict.legal.persistentNotice}
          </p>
        </div>
      </div>
    </section>
  );
};
