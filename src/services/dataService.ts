import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';
import { getTurnstileToken, isTurnstileConfigured, TurnstileChallengeError } from '../lib/turnstile.ts';
import { moderateContent, validateNickname } from '../lib/moderation.ts';
import { SEED_COMMENTS, SEED_POSTS } from '../data/seedPosts.ts';
import type {
  AdminCustomStat,
  AdminDashboardStats,
  Comment,
  DailyVisitStat,
  FeedCursor,
  FeedFilters,
  Language,
  Post,
  PostStatus,
  ReportPayload,
  SalaryStatus,
  StateCountStat,
  StoryType,
  TakedownRequest,
  UserPostCountStat,
} from '../types/index.ts';

function pickMsg(lang: Language, enText: string, pcmText: string): string {
  return lang === 'pcm' ? pcmText : enText;
}

/**
 * Mint a fresh Cloudflare Turnstile token for a Supabase auth request.
 * Returns null when no site key is provisioned (Supabase CAPTCHA off), and
 * raises a human-readable error when the challenge is failed or expires.
 */
async function mintCaptchaToken(lang: Language, action: string): Promise<string | null> {
  if (!isTurnstileConfigured) return null;
  try {
    return await getTurnstileToken({
      action,
      label: pickMsg(
        lang,
        'Quick check — confirm you are human to continue.',
        'Small check — confirm say na human you be before you go on.'
      ),
    });
  } catch (err) {
    const isTurnstile = err instanceof TurnstileChallengeError;
    const expired = isTurnstile && err.failure === 'expired';
    // Surface Turnstile's own code (400020 invalid sitekey, 400021 hostname
    // mismatch, 400070 disabled) so a bad key is obvious without devtools.
    const detail = isTurnstile && err.code ? ` (Turnstile error ${err.code})` : '';
    throw new Error(
      expired
        ? pickMsg(
            lang,
            `The captcha expired${detail}. Please try again.`,
            `Captcha don expire${detail}. Abeg try again.`
          )
        : pickMsg(
            lang,
            `We could not verify the captcha${detail}. Please try again.`,
            `We no fit confirm the captcha${detail}. Abeg try again.`
          )
    );
  }
}

const STORAGE_KEYS = {
  UID: 'ngax_anon_uid',
  POSTS: 'ngax_local_posts_v1',
  COMMENTS: 'ngax_local_comments_v1',
  REACTIONS: 'ngax_local_reactions_v1',
  REPORTS: 'ngax_local_reports_v1',
  TAKEDOWNS: 'ngax_local_takedowns_v1',
  ADMIN_LOCAL: 'ngax_local_admin_session',
  LAST_VISIT_DATE: 'ngax_last_visit_date_v1',
  LOCAL_DAILY_VISITS: 'ngax_local_daily_visits_v1',
  LOCAL_CUSTOM_STATS: 'ngax_admin_custom_stats_v1',
};

/** Short display label for any Post ID (UUID or local ID) */
export function formatShortPostId(id: string): string {
  const cleaned = id.trim();
  if (cleaned.length <= 10) return cleaned.toUpperCase();
  if (cleaned.startsWith('post-')) {
    return cleaned.slice(-8).toUpperCase();
  }
  return cleaned.slice(0, 8).toUpperCase();
}

function getTodayDateString(): string {
  try {
    // Use Africa/Lagos (WAT) date string YYYY-MM-DD for consistent Nigerian daily stats
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getLast14Dates(): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    try {
      dates.push(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Africa/Lagos',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(d)
      );
    } catch {
      dates.push(d.toISOString().slice(0, 10));
    }
  }
  return dates;
}

function getLocalVisitHistory(): DailyVisitStat[] {
  const raw = readLocal<Record<string, { unique_visitors: number; page_views: number }>>(
    STORAGE_KEYS.LOCAL_DAILY_VISITS,
    {}
  );
  const dates = getLast14Dates();
  return dates.map((visit_date) => ({
    visit_date,
    unique_visitors: raw[visit_date]?.unique_visitors ?? 0,
    page_views: raw[visit_date]?.page_views ?? 0,
  }));
}

let visitRecordedThisLoad = false;

/**
 * Privacy-first visit counter: increments ONLY aggregate daily totals.
 * Stores ZERO IPs, ZERO user IDs, ZERO device fingerprints.
 */
export async function recordAnonymousVisit(): Promise<void> {
  if (visitRecordedThisLoad) return;
  visitRecordedThisLoad = true;

  const today = getTodayDateString();
  let isNewToday = true;
  try {
    const last = localStorage.getItem(STORAGE_KEYS.LAST_VISIT_DATE);
    isNewToday = last !== today;
    localStorage.setItem(STORAGE_KEYS.LAST_VISIT_DATE, today);
  } catch {
    isNewToday = true;
  }

  // Always update local fallback counter so preview mode & pre-migration fallback work smoothly
  const map = readLocal<Record<string, { unique_visitors: number; page_views: number }>>(
    STORAGE_KEYS.LOCAL_DAILY_VISITS,
    {}
  );
  const current = map[today] ?? { unique_visitors: 0, page_views: 0 };
  map[today] = {
    unique_visitors: current.unique_visitors + (isNewToday ? 1 : 0),
    page_views: current.page_views + 1,
  };
  writeLocal(STORAGE_KEYS.LOCAL_DAILY_VISITS, map);

  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.rpc('record_site_visit', { p_is_new_today: isNewToday });
    } catch {
      // Migration 002 may not be applied yet; fail silently without blocking user experience
    }
  }
}

const PAGE_SIZE = 6;
const MAX_POSTS_PER_DAY = 3;
const MAX_COMMENTS_PER_DAY = 20;

/** Exact mirror of Postgres public.compute_trending_score */
export function computeTrendingScore(
  reactionsCount: number,
  commentsCount: number,
  createdAtIso: string
): number {
  const hours = Math.max((Date.now() - new Date(createdAtIso).getTime()) / 3600000, 0);
  return (reactionsCount + 2 * commentsCount) / Math.pow(hours + 2, 1.5);
}

// -----------------------------------------------------------------------------
// Local Preview Store Helpers (active only when Supabase env vars are not set)
// -----------------------------------------------------------------------------
function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

function getLocalPosts(): Post[] {
  const existing = readLocal<Post[] | null>(STORAGE_KEYS.POSTS, null);
  if (existing && existing.length > 0) return existing;
  writeLocal(STORAGE_KEYS.POSTS, SEED_POSTS);
  return SEED_POSTS;
}

function getLocalComments(): Comment[] {
  const existing = readLocal<Comment[] | null>(STORAGE_KEYS.COMMENTS, null);
  if (existing && existing.length > 0) return existing;
  writeLocal(STORAGE_KEYS.COMMENTS, SEED_COMMENTS);
  return SEED_COMMENTS;
}

function getLocalReactions(): Record<string, boolean> {
  return readLocal<Record<string, boolean>>(STORAGE_KEYS.REACTIONS, {});
}

function getLocalReportedTargets(): string[] {
  return readLocal<string[]>(STORAGE_KEYS.REPORTS, []);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read local media'));
    reader.readAsDataURL(blob);
  });
}

// -----------------------------------------------------------------------------
// 1. Anonymous Session Identity (Zero PII, Per-Device UID)
// -----------------------------------------------------------------------------
async function requireSupabaseAuthUid(lang: Language = 'en'): Promise<string> {
  if (!supabase) throw new Error(pickMsg(lang, 'Supabase client not configured.', 'Supabase no dey configured.'));
  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session?.user?.id) {
    return sessionData.session.user.id;
  }
  const captchaToken = await mintCaptchaToken(lang, 'anonymous_sign_in');
  const { data, error } = await supabase.auth.signInAnonymously(
    captchaToken ? { options: { captchaToken } } : undefined
  );
  if (error || !data.user?.id) {
    const msg = error?.message || '';
    if (/captcha/i.test(msg)) {
      throw new Error(
        pickMsg(
          lang,
          'Captcha verification failed. Please try posting again.',
          'Captcha no work. Abeg try post again.'
        )
      );
    }
    if (/anonymous/i.test(msg) || /disabled/i.test(msg)) {
      throw new Error(
        pickMsg(
          lang,
          'Enable Anonymous Sign-Ins in Supabase (Authentication → Providers → Anonymous Sign-Ins) to post or upload audio.',
          'Turn on Anonymous Sign-Ins inside Supabase (Authentication → Providers → Anonymous Sign-Ins) so you fit post or upload audio.'
        )
      );
    }
    throw new Error(
      msg || pickMsg(lang, 'Could not start an anonymous Supabase session.', 'We no fit start anonymous session right now.')
    );
  }
  return data.user.id;
}

function isEdgeFunctionUnavailable(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string; context?: { status?: number } };
  const status = e.context?.status;
  if (status === 404 || status === 502 || status === 503) return true;
  if (e.name === 'FunctionsFetchError' || e.name === 'FunctionsRelayError') return true;
  if (
    typeof e.message === 'string' &&
    /failed to send a request to the edge function|failed to fetch/i.test(e.message)
  ) {
    return true;
  }
  return false;
}

let edgeMediaUnavailable = false;

export async function ensureAnonymousSession(): Promise<string> {
  if (isSupabaseConfigured && supabase) {
    try {
      return await requireSupabaseAuthUid();
    } catch {
      // Allow browsing the feed even if Anonymous Sign-Ins isn't enabled yet
    }
  }

  let localUid = localStorage.getItem(STORAGE_KEYS.UID);
  if (!localUid) {
    localUid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(STORAGE_KEYS.UID, localUid);
  }
  return localUid;
}

// -----------------------------------------------------------------------------
// 2. Signed Media Resolution for Private Supabase Buckets
// -----------------------------------------------------------------------------
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function resolveSignedMediaUrl(
  bucket: 'post-images' | 'post-audio',
  path: string | null
): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('data:') || path.startsWith('blob:') || path.startsWith('http')) {
    return path;
  }

  const cacheKey = `${bucket}:${path}`;
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 30_000) {
    return cached.url;
  }

  if (isSupabaseConfigured && supabase) {
    if (!edgeMediaUnavailable) {
      const { data, error } = await supabase.functions.invoke('get-signed-media', {
        body: { bucket, path },
      });
      if (!error && data?.signedUrl) {
        signedUrlCache.set(cacheKey, {
          url: data.signedUrl,
          expiresAt: Date.now() + 14 * 60 * 1000,
        });
        return data.signedUrl;
      }
      if (isEdgeFunctionUnavailable(error)) {
        edgeMediaUnavailable = true;
      }
    }

    // Fallback: direct signed URL via Storage RLS
    const direct = await supabase.storage.from(bucket).createSignedUrl(path, 900);
    if (!direct.error && direct.data?.signedUrl) {
      signedUrlCache.set(cacheKey, {
        url: direct.data.signedUrl,
        expiresAt: Date.now() + 14 * 60 * 1000,
      });
      return direct.data.signedUrl;
    }
  }
  return null;
}

// -----------------------------------------------------------------------------
// 3. Feed Fetching with Cursor Pagination & Ranking Formula
// -----------------------------------------------------------------------------
export interface FeedPageResult {
  posts: Post[];
  nextCursor: FeedCursor | null;
  hasMore: boolean;
}

export async function fetchFeedPosts(
  filters: FeedFilters,
  cursor: FeedCursor | null,
  uid: string,
  lang: Language = 'en'
): Promise<FeedPageResult> {
  const rawSearch = filters.search.trim();
  const safeSearch = rawSearch.replace(/[,()%*]/g, ' ').replace(/\s+/g, ' ').trim();

  if (isSupabaseConfigured && supabase) {
    let rows: Post[] = [];
    let hasMore = false;
    const offset = cursor?.offset ?? 0;

    if (safeSearch.length > 0) {
      let query = supabase
        .from('ranked_posts')
        .select('*')
        .or(`company_name.ilike.%${safeSearch}%,location_address.ilike.%${safeSearch}%`);

      if (filters.state) query = query.eq('state', filters.state);
      if (filters.lga) query = query.eq('lga', filters.lga);
      if (filters.salary_status) query = query.eq('salary_status', filters.salary_status);

      if (filters.sort === 'trending') {
        query = query.order('trending_score', { ascending: false });
      }
      query = query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + PAGE_SIZE);

      const { data, error } = await query;
      if (error) {
        throw new Error(
          pickMsg(
            lang,
            'Could not search workplaces on the notice board.',
            'We no fit search companies on top the board right now.'
          )
        );
      }
      rows = (data ?? []) as Post[];
      hasMore = rows.length > PAGE_SIZE;
    } else {
      const { data, error } = await supabase.rpc('get_ranked_posts', {
        p_sort: filters.sort,
        p_state: filters.state || null,
        p_lga: filters.lga || null,
        p_salary_status: filters.salary_status || null,
        p_cursor_score: cursor?.score ?? null,
        p_cursor_created_at: cursor?.created_at ?? null,
        p_cursor_id: cursor?.id ?? null,
        p_limit: PAGE_SIZE + 1,
      });

      if (error) {
        throw new Error(
          pickMsg(
            lang,
            'Could not load posts from the notice board.',
            'We no fit load posts from the notice board.'
          )
        );
      }
      rows = (data ?? []) as Post[];
      hasMore = rows.length > PAGE_SIZE;
    }

    const pageRows = hasMore ? rows.slice(0, PAGE_SIZE) : rows;

    // Fetch current user's reactions for these posts
    const postIds = pageRows.map((p) => p.id);
    const reactedSet = new Set<string>();
    const { data: sessionData } = await supabase.auth.getSession();
    const effectiveUid = sessionData.session?.user?.id || uid;
    if (postIds.length > 0 && effectiveUid) {
      const { data: rx } = await supabase
        .from('reactions')
        .select('post_id')
        .eq('author_uid', effectiveUid)
        .in('post_id', postIds);
      (rx ?? []).forEach((r: { post_id: string }) => reactedSet.add(r.post_id));
    }

    const enriched = await Promise.all(
      pageRows.map(async (p) => ({
        ...p,
        user_has_reacted: reactedSet.has(p.id),
        image_url: await resolveSignedMediaUrl('post-images', p.image_path),
        audio_url: await resolveSignedMediaUrl('post-audio', p.audio_path),
      }))
    );

    const last = enriched[enriched.length - 1];
    return {
      posts: enriched,
      hasMore,
      nextCursor:
        hasMore && last
          ? {
              score: last.trending_score,
              created_at: last.created_at,
              id: last.id,
              offset: offset + PAGE_SIZE,
            }
          : null,
    };
  }

  // Local seeded preview store with identical ranking formula & cursor pagination
  const reactionsMap = getLocalReactions();
  const qLower = safeSearch.toLowerCase();
  const all = getLocalPosts()
    .filter((p) => p.status === 'published')
    .filter((p) => (!filters.state ? true : p.state === filters.state))
    .filter((p) => (!filters.lga ? true : p.lga === filters.lga))
    .filter((p) => (!filters.salary_status ? true : p.salary_status === filters.salary_status))
    .filter((p) => {
      if (!qLower) return true;
      const inCompany = p.company_name?.toLowerCase().includes(qLower) ?? false;
      const inAddress = p.location_address.toLowerCase().includes(qLower);
      return inCompany || inAddress;
    })
    .map((p) => ({
      ...p,
      trending_score: computeTrendingScore(p.reactions_count, p.comments_count, p.created_at),
      user_has_reacted: Boolean(reactionsMap[p.id]),
    }));

  all.sort((a, b) => {
    if (filters.sort === 'trending') {
      const diff = (b.trending_score ?? 0) - (a.trending_score ?? 0);
      if (Math.abs(diff) > 1e-9) return diff;
    }
    const timeDiff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });

  let startIndex = 0;
  if (cursor) {
    const idx = all.findIndex((p) => p.id === cursor.id);
    startIndex = idx >= 0 ? idx + 1 : all.length;
  }

  const slice = all.slice(startIndex, startIndex + PAGE_SIZE);
  const hasMore = startIndex + PAGE_SIZE < all.length;
  const last = slice[slice.length - 1];

  return {
    posts: slice,
    hasMore,
    nextCursor:
      hasMore && last
        ? {
            score: last.trending_score,
            created_at: last.created_at,
            id: last.id,
          }
        : null,
  };
}

export async function fetchPostById(postId: string, uid: string): Promise<Post | null> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('id', postId)
      .maybeSingle();
    if (error || !data) return null;

    const { data: sessionData } = await supabase.auth.getSession();
    const effectiveUid = sessionData.session?.user?.id || uid;
    const { data: rx } = effectiveUid
      ? await supabase
          .from('reactions')
          .select('id')
          .eq('post_id', postId)
          .eq('author_uid', effectiveUid)
          .maybeSingle()
      : { data: null };

    const post = data as Post;
    return {
      ...post,
      trending_score: computeTrendingScore(post.reactions_count, post.comments_count, post.created_at),
      user_has_reacted: Boolean(rx),
      image_url: await resolveSignedMediaUrl('post-images', post.image_path),
      audio_url: await resolveSignedMediaUrl('post-audio', post.audio_path),
    };
  }

  const reactionsMap = getLocalReactions();
  const post = getLocalPosts().find((p) => p.id === postId && p.status === 'published');
  if (!post) return null;
  return {
    ...post,
    trending_score: computeTrendingScore(post.reactions_count, post.comments_count, post.created_at),
    user_has_reacted: Boolean(reactionsMap[post.id]),
  };
}

// -----------------------------------------------------------------------------
// 4. Create Post (via Edge Function in Supabase, or validated local store)
// -----------------------------------------------------------------------------
export interface CreatePostInput {
  nickname: string;
  company_name: string;
  location_address: string;
  state: string;
  lga: string;
  job_role: string;
  salary_status: SalaryStatus;
  monthly_salary_ngn: number | null;
  story_type: StoryType;
  story_text: string | null;
  audio_blob: Blob | null;
  audio_duration_sec: number | null;
  image_blob: Blob | null;
}

export async function createPost(
  input: CreatePostInput,
  uid: string,
  lang: Language = 'en'
): Promise<Post> {
  const nickErr = validateNickname(input.nickname);
  if (nickErr) {
    throw new Error(
      pickMsg(
        lang,
        'Your nickname does not meet anonymity rules. Please update it.',
        'Your nickname no follow anonymous rules. Abeg change am.'
      )
    );
  }

  const textToCheck = [
    input.company_name,
    input.location_address,
    input.job_role,
    input.story_text ?? '',
  ].join('\n');
  const modErr = moderateContent(textToCheck);
  if (modErr) {
    throw new Error(
      modErr === 'named_person'
        ? pickMsg(
            lang,
            'Please do not name private individuals (e.g. Mr/Mrs/Chief + Name). Describe the workplace instead.',
            'Abeg no call person real name (like Mr/Mrs/Chief + Name). Describe the workplace instead.'
          )
        : modErr === 'phone_number'
          ? pickMsg(
              lang,
              'Phone numbers are not allowed for safety and privacy.',
              'Phone number no dey allowed so everybody go dey safe.'
            )
          : modErr === 'email_address'
            ? pickMsg(
                lang,
                'Email addresses are not allowed in posts.',
                'Email address no dey allowed inside post.'
              )
            : pickMsg(
                lang,
                'Please remove abusive language before posting.',
                'Abeg comot swear words before you post.'
              )
    );
  }

  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    let image_path: string | null = null;
    let audio_path: string | null = null;

    if (input.image_blob) {
      const cleanImgMime = (input.image_blob.type || 'image/jpeg').split(';')[0].trim();
      const ext = cleanImgMime.includes('webp') ? 'webp' : 'jpg';
      const key = `${authUid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('post-images')
        .upload(key, input.image_blob, {
          contentType: cleanImgMime,
          upsert: false,
        });
      if (upErr) {
        throw new Error(
          pickMsg(
            lang,
            `Image upload failed: ${upErr.message}`,
            `Photo upload fail: ${upErr.message}`
          )
        );
      }
      image_path = key;
    }

    if (input.story_type === 'voice' && input.audio_blob) {
      const cleanAudioMime = (input.audio_blob.type || 'audio/wav').split(';')[0].trim();
      const ext = cleanAudioMime.includes('wav') ? 'wav' : 'webm';
      const key = `${authUid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('post-audio')
        .upload(key, input.audio_blob, {
          contentType: cleanAudioMime,
          upsert: false,
        });
      if (upErr) {
        throw new Error(
          pickMsg(
            lang,
            `Disguised voice upload failed: ${upErr.message}`,
            `Voice note upload fail: ${upErr.message}`
          )
        );
      }
      audio_path = key;
    }

    const payload = {
      nickname: input.nickname.trim(),
      company_name: input.company_name.trim() || null,
      location_address: input.location_address.trim(),
      state: input.state,
      lga: input.lga,
      job_role: input.job_role.trim(),
      salary_status: input.salary_status,
      monthly_salary_ngn: input.monthly_salary_ngn,
      story_type: input.story_type,
      story_text: input.story_type === 'text' ? input.story_text?.trim() ?? null : null,
      audio_path,
      audio_duration_sec:
        input.story_type === 'voice'
          ? Math.min(120, Math.max(1, Number(input.audio_duration_sec || 1)))
          : null,
      image_path,
    };

    // 1. Prefer deployed Supabase Edge Function for server-side rate limiting & image checks
    const { data, error } = await supabase.functions.invoke('submit-post', {
      body: payload,
    });

    let created: Post | null = null;

    if (!error && data?.post) {
      created = (data as { post: Post }).post;
    } else if (isEdgeFunctionUnavailable(error)) {
      // 2. Fallback to RLS-protected direct Postgres insert when Edge Functions aren't deployed yet
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .eq('author_uid', authUid)
        .gte('created_at', since);

      if ((count ?? 0) >= MAX_POSTS_PER_DAY) {
        throw new Error(
          pickMsg(
            lang,
            'Daily limit reached (3 posts per 24 hours). Please try again tomorrow.',
            'Your daily limit don full (3 posts per 24 hours). Abeg try again tomorrow.'
          )
        );
      }

      const { data: inserted, error: insertErr } = await supabase
        .from('posts')
        .insert({
          author_uid: authUid,
          ...payload,
          status: 'published',
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        throw new Error(
          insertErr?.message ||
            pickMsg(lang, 'Could not save post to Supabase.', 'We no fit save your post right now.')
        );
      }
      created = inserted as Post;
    } else {
      throw new Error(
        error?.message || pickMsg(lang, 'Could not submit post.', 'We no fit send your post.')
      );
    }

    const resolvedImg =
      (await resolveSignedMediaUrl('post-images', created.image_path)) ||
      (input.image_blob ? URL.createObjectURL(input.image_blob) : null);
    const resolvedAudio =
      (await resolveSignedMediaUrl('post-audio', created.audio_path)) ||
      (input.audio_blob ? URL.createObjectURL(input.audio_blob) : null);

    return {
      ...created,
      image_url: resolvedImg,
      audio_url: resolvedAudio,
    };
  }

  // Local store: enforce identical 3 posts/day rate limit
  const existing = getLocalPosts();
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recentByUser = existing.filter(
    (p) => p.author_uid === uid && new Date(p.created_at).getTime() >= dayAgo
  );
  if (recentByUser.length >= MAX_POSTS_PER_DAY) {
    throw new Error(
      pickMsg(
        lang,
        'Daily limit reached (3 posts per 24 hours). Please try again tomorrow.',
        'Your daily limit don full (3 posts per 24 hours). Abeg try again tomorrow.'
      )
    );
  }

  const imageUrl = input.image_blob ? await blobToDataUrl(input.image_blob) : null;
  const audioUrl =
    input.story_type === 'voice' && input.audio_blob
      ? await blobToDataUrl(input.audio_blob)
      : null;

  const newPost: Post = {
    id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author_uid: uid,
    nickname: input.nickname.trim(),
    company_name: input.company_name.trim() || null,
    location_address: input.location_address.trim(),
    state: input.state,
    lga: input.lga,
    job_role: input.job_role.trim(),
    salary_status: input.salary_status,
    monthly_salary_ngn: input.monthly_salary_ngn,
    story_type: input.story_type,
    story_text: input.story_type === 'text' ? input.story_text?.trim() ?? null : null,
    audio_path: audioUrl,
    audio_url: audioUrl,
    audio_duration_sec: input.story_type === 'voice' ? input.audio_duration_sec : null,
    image_path: imageUrl,
    image_url: imageUrl,
    reactions_count: 0,
    comments_count: 0,
    reports_count: 0,
    status: 'published',
    created_at: new Date().toISOString(),
    user_has_reacted: false,
  };

  writeLocal(STORAGE_KEYS.POSTS, [newPost, ...existing]);
  return newPost;
}

export const POST_EDIT_GRACE_MS = 3 * 60 * 60 * 1000; // 3 hours

export function getRemainingEditMs(createdAtIso: string): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (Number.isNaN(createdMs)) return 0;
  return Math.max(0, createdMs + POST_EDIT_GRACE_MS - Date.now());
}

export function formatRemainingEditWindow(remainingMs: number): string {
  const totalMins = Math.max(1, Math.ceil(remainingMs / 60000));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export interface UpdatePostInput {
  company_name: string;
  location_address: string;
  state: string;
  lga: string;
  job_role: string;
  salary_status: SalaryStatus;
  monthly_salary_ngn: number | null;
  story_text: string | null;
}

/**
 * Authors can edit their own post ONLY within the 3-hour grace period.
 * Permanent removal (Comot Post) is restricted strictly to admins.
 */
export async function updateOwnPost(
  post: Post,
  input: UpdatePostInput,
  uid: string,
  lang: Language = 'en'
): Promise<Post> {
  if (getRemainingEditMs(post.created_at) <= 0) {
    throw new Error(
      pickMsg(
        lang,
        'The 3-hour edit grace period for this notice has ended. Submit a Comot Post request if it needs review.',
        'The 3-hour edit time for dis post don pass. Send Comot Post request if e need review.'
      )
    );
  }

  const cleanAddress = input.location_address.trim();
  const cleanRole = input.job_role.trim();
  const cleanCompany = input.company_name.trim() || null;
  const cleanStory =
    post.story_type === 'text' ? input.story_text?.trim() ?? '' : post.story_text;

  if (cleanAddress.length < 3 || !input.state || !input.lga || cleanRole.length < 2) {
    throw new Error(
      pickMsg(
        lang,
        'Location address, State, LGA, and Job role are required.',
        'Address, State, LGA, and Work role must dey filled.'
      )
    );
  }

  if (post.story_type === 'text' && (!cleanStory || cleanStory.length < 50 || cleanStory.length > 2000)) {
    throw new Error(
      pickMsg(
        lang,
        'Story text must be between 50 and 2,000 characters.',
        'Story must dey between 50 and 2,000 letters.'
      )
    );
  }

  const textToCheck = [cleanCompany ?? '', cleanAddress, cleanRole, cleanStory ?? ''].join('\n');
  const modErr = moderateContent(textToCheck);
  if (modErr) {
    throw new Error(
      modErr === 'named_person'
        ? pickMsg(
            lang,
            'Please do not name private individuals (e.g. Mr/Mrs/Chief + Name). Describe the workplace instead.',
            'Abeg no call person real name (like Mr/Mrs/Chief + Name). Describe the workplace instead.'
          )
        : modErr === 'phone_number'
          ? pickMsg(
              lang,
              'Phone numbers are not allowed for safety and privacy.',
              'Phone number no dey allowed so everybody go dey safe.'
            )
          : modErr === 'email_address'
            ? pickMsg(
                lang,
                'Email addresses are not allowed in posts.',
                'Email address no dey allowed inside post.'
              )
            : pickMsg(
                lang,
                'Please remove abusive language before saving.',
                'Abeg comot swear words before you save.'
              )
    );
  }

  const patch = {
    company_name: cleanCompany,
    location_address: cleanAddress,
    state: input.state,
    lga: input.lga,
    job_role: cleanRole,
    salary_status: input.salary_status,
    monthly_salary_ngn: input.monthly_salary_ngn,
    story_text: post.story_type === 'text' ? cleanStory : post.story_text,
  };

  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    const { data, error } = await supabase
      .from('posts')
      .update(patch)
      .eq('id', post.id)
      .eq('author_uid', authUid)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new Error(
        error.message || pickMsg(lang, 'Could not update notice.', 'We no fit update dis notice.')
      );
    }
    if (!data) {
      throw new Error(
        pickMsg(
          lang,
          'Could not update this notice. Your 3-hour grace period may have expired or migration 003 needs to be run in Supabase.',
          'We no fit update dis notice. Maybe your 3-hour edit time don pass.'
        )
      );
    }

    const updated = data as Post;
    return {
      ...updated,
      user_has_reacted: post.user_has_reacted,
      image_url: post.image_url,
      audio_url: post.audio_url,
      trending_score: computeTrendingScore(
        updated.reactions_count,
        updated.comments_count,
        updated.created_at
      ),
    };
  }

  const editedAt = new Date().toISOString();
  let updatedPost: Post | null = null;
  const posts = getLocalPosts().map((p) => {
    if (p.id !== post.id || p.author_uid !== uid) return p;
    updatedPost = {
      ...p,
      ...patch,
      edited_at: editedAt,
    };
    return updatedPost;
  });
  if (!updatedPost) {
    throw new Error(
      pickMsg(lang, 'Could not find your notice to edit.', 'We no see your notice to edit.')
    );
  }
  writeLocal(STORAGE_KEYS.POSTS, posts);
  return updatedPost;
}

// -----------------------------------------------------------------------------
// 5. Reactions (Thumbs-Up Toggle + Supabase Realtime Subscription)
// -----------------------------------------------------------------------------
export async function togglePostReaction(
  postId: string,
  uid: string,
  currentlyReacted: boolean,
  lang: Language = 'en'
): Promise<{ reacted: boolean; delta: number }> {
  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    if (currentlyReacted) {
      const { error } = await supabase
        .from('reactions')
        .delete()
        .eq('post_id', postId)
        .eq('author_uid', authUid);
      if (error) {
        throw new Error(
          error.message || pickMsg(lang, 'Could not update reaction.', 'Thumbs up no update.')
        );
      }
      return { reacted: false, delta: -1 };
    } else {
      const { error } = await supabase
        .from('reactions')
        .insert({ post_id: postId, author_uid: authUid });
      if (error) {
        throw new Error(
          error.message || pickMsg(lang, 'Could not add reaction.', 'Thumbs up no save.')
        );
      }
      return { reacted: true, delta: 1 };
    }
  }

  const reactions = getLocalReactions();
  const nextReacted = !currentlyReacted;
  if (nextReacted) {
    reactions[postId] = true;
  } else {
    delete reactions[postId];
  }
  writeLocal(STORAGE_KEYS.REACTIONS, reactions);

  const delta = nextReacted ? 1 : -1;
  const posts = getLocalPosts().map((p) =>
    p.id === postId
      ? { ...p, reactions_count: Math.max(0, p.reactions_count + delta) }
      : p
  );
  writeLocal(STORAGE_KEYS.POSTS, posts);
  return { reacted: nextReacted, delta };
}

export function subscribeToReactionUpdates(
  onPostCountChange: (postId: string, reactionsCount: number, commentsCount: number) => void
): () => void {
  const client = supabase;
  if (isSupabaseConfigured && client) {
    const channel = client
      .channel('public:posts:counts')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts' },
        (payload) => {
          const updated = payload.new as Partial<Post>;
          if (
            updated.id &&
            typeof updated.reactions_count === 'number' &&
            typeof updated.comments_count === 'number'
          ) {
            onPostCountChange(updated.id, updated.reactions_count, updated.comments_count);
          }
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }

  // Cross-tab sync in preview mode via StorageEvent
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEYS.POSTS || !e.newValue) return;
    try {
      const updatedPosts = JSON.parse(e.newValue) as Post[];
      updatedPosts.forEach((p) => {
        onPostCountChange(p.id, p.reactions_count, p.comments_count);
      });
    } catch {
      // ignore
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

// -----------------------------------------------------------------------------
// 6. Comments
// -----------------------------------------------------------------------------
export async function fetchComments(postId: string, lang: Language = 'en'): Promise<Comment[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('comments')
      .select('*')
      .eq('post_id', postId)
      .eq('status', 'published')
      .order('created_at', { ascending: true });
    if (error) {
      throw new Error(pickMsg(lang, 'Could not load comments.', 'We no fit load comments.'));
    }
    return (data ?? []) as Comment[];
  }

  return getLocalComments()
    .filter((c) => c.post_id === postId && c.status === 'published')
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export async function createComment(
  postId: string,
  nickname: string,
  body: string,
  uid: string,
  lang: Language = 'en'
): Promise<Comment> {
  const nickErr = validateNickname(nickname);
  if (nickErr) {
    throw new Error(
      pickMsg(
        lang,
        'Please choose a valid anonymous nickname first.',
        'Abeg pick correct anonymous nickname first.'
      )
    );
  }
  const cleanBody = body.trim();
  if (cleanBody.length < 5 || cleanBody.length > 800) {
    throw new Error(
      pickMsg(
        lang,
        'Comment must be between 5 and 800 characters.',
        'Comment must dey between 5 and 800 letters.'
      )
    );
  }
  const modErr = moderateContent(cleanBody);
  if (modErr) {
    throw new Error(
      modErr === 'named_person'
        ? pickMsg(lang, 'Do not name private individuals in comments.', 'No call person real name inside comment.')
        : modErr === 'phone_number' || modErr === 'email_address'
          ? pickMsg(
              lang,
              'Do not share phone numbers or email addresses.',
              'No drop phone number or email address.'
            )
          : pickMsg(
              lang,
              'Please remove abusive language from your comment.',
              'Abeg comot swear words inside your comment.'
            )
    );
  }

  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    const { data, error } = await supabase.functions.invoke('submit-comment', {
      body: { post_id: postId, nickname: nickname.trim(), body: cleanBody },
    });
    if (!error && data?.comment) {
      return (data as { comment: Comment }).comment;
    }
    if (isEdgeFunctionUnavailable(error)) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from('comments')
        .select('id', { count: 'exact', head: true })
        .eq('author_uid', authUid)
        .gte('created_at', since);

      if ((count ?? 0) >= MAX_COMMENTS_PER_DAY) {
        throw new Error(
          pickMsg(
            lang,
            'Daily comment limit reached (20 per 24 hours).',
            'Your daily comment limit don full (20 per 24 hours).'
          )
        );
      }

      const { data: inserted, error: insertErr } = await supabase
        .from('comments')
        .insert({
          post_id: postId,
          author_uid: authUid,
          nickname: nickname.trim(),
          body: cleanBody,
          status: 'published',
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        throw new Error(
          insertErr?.message || pickMsg(lang, 'Could not post comment.', 'We no fit drop your comment.')
        );
      }
      return inserted as Comment;
    }
    throw new Error(
      error?.message || pickMsg(lang, 'Could not post comment.', 'We no fit drop your comment.')
    );
  }

  const allComments = getLocalComments();
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recent = allComments.filter(
    (c) => c.author_uid === uid && new Date(c.created_at).getTime() >= dayAgo
  );
  if (recent.length >= MAX_COMMENTS_PER_DAY) {
    throw new Error(
      pickMsg(
        lang,
        'Daily comment limit reached (20 per 24 hours).',
        'Your daily comment limit don full (20 per 24 hours).'
      )
    );
  }

  const created: Comment = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    post_id: postId,
    author_uid: uid,
    nickname: nickname.trim(),
    body: cleanBody,
    reports_count: 0,
    status: 'published',
    created_at: new Date().toISOString(),
  };

  writeLocal(STORAGE_KEYS.COMMENTS, [...allComments, created]);
  const updatedPosts = getLocalPosts().map((p) =>
    p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p
  );
  writeLocal(STORAGE_KEYS.POSTS, updatedPosts);
  return created;
}

export async function deleteOwnComment(
  commentId: string,
  postId: string,
  uid: string,
  lang: Language = 'en'
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId)
      .eq('author_uid', authUid);
    if (error) {
      throw new Error(
        error.message || pickMsg(lang, 'Could not delete comment.', 'We no fit comot your comment.')
      );
    }
    return;
  }

  const all = getLocalComments();
  const next = all.filter((c) => !(c.id === commentId && c.author_uid === uid));
  if (next.length !== all.length) {
    writeLocal(STORAGE_KEYS.COMMENTS, next);
    const updatedPosts = getLocalPosts().map((p) =>
      p.id === postId ? { ...p, comments_count: Math.max(0, p.comments_count - 1) } : p
    );
    writeLocal(STORAGE_KEYS.POSTS, updatedPosts);
  }
}

// -----------------------------------------------------------------------------
// 7. Reports (Auto-Hide at 5 Reports) & Takedown Requests
// -----------------------------------------------------------------------------
export async function submitReport(
  payload: ReportPayload,
  uid: string,
  lang: Language = 'en'
): Promise<{ autoHidden: boolean }> {
  if (isSupabaseConfigured && supabase) {
    const authUid = await requireSupabaseAuthUid(lang);
    const { error } = await supabase.from('reports').insert({
      target_type: payload.target_type,
      target_id: payload.target_id,
      reporter_uid: authUid,
      reason: payload.reason,
      details: payload.details?.trim() || null,
    });
    if (error) {
      if (error.code === '23505') {
        throw new Error(
          pickMsg(
            lang,
            'You have already reported this item.',
            'You don report dis item before.'
          )
        );
      }
      throw new Error(
        error.message || pickMsg(lang, 'Could not submit report.', 'We no fit send your report.')
      );
    }
    return { autoHidden: false };
  }

  const key = `${payload.target_type}:${payload.target_id}`;
  const reported = getLocalReportedTargets();
  if (reported.includes(key)) {
    throw new Error(
      pickMsg(lang, 'You have already reported this item.', 'You don report dis item before.')
    );
  }
  writeLocal(STORAGE_KEYS.REPORTS, [...reported, key]);

  let autoHidden = false;
  if (payload.target_type === 'post') {
    const updated = getLocalPosts().map((p) => {
      if (p.id !== payload.target_id) return p;
      const nextCount = p.reports_count + 1;
      if (nextCount >= 5) autoHidden = true;
      return {
        ...p,
        reports_count: nextCount,
        status: nextCount >= 5 ? ('hidden' as PostStatus) : p.status,
      };
    });
    writeLocal(STORAGE_KEYS.POSTS, updated);
  } else {
    const updated = getLocalComments().map((c) => {
      if (c.id !== payload.target_id) return c;
      const nextCount = c.reports_count + 1;
      if (nextCount >= 5) autoHidden = true;
      return {
        ...c,
        reports_count: nextCount,
        status: nextCount >= 5 ? ('hidden' as const) : c.status,
      };
    });
    writeLocal(STORAGE_KEYS.COMMENTS, updated);
  }

  return { autoHidden };
}

export async function submitTakedownRequest(
  input: {
    post_reference: string;
    requester_name: string;
    contact_email: string;
    reason: string;
  },
  lang: Language = 'en'
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('takedown_requests').insert({
      post_reference: input.post_reference.trim() || null,
      requester_name: input.requester_name.trim(),
      contact_email: input.contact_email.trim(),
      reason: input.reason.trim(),
    });
    if (error) {
      throw new Error(
        pickMsg(
          lang,
          'Could not submit takedown request.',
          'We no fit send your Comot Post request.'
        )
      );
    }
    return;
  }

  const current = readLocal<TakedownRequest[]>(STORAGE_KEYS.TAKEDOWNS, []);
  const created: TakedownRequest = {
    id: `td-${Date.now()}`,
    post_reference: input.post_reference.trim() || null,
    requester_name: input.requester_name.trim(),
    contact_email: input.contact_email.trim(),
    reason: input.reason.trim(),
    status: 'open',
    created_at: new Date().toISOString(),
  };
  writeLocal(STORAGE_KEYS.TAKEDOWNS, [created, ...current]);
}

// -----------------------------------------------------------------------------
// 8. Admin Moderation Helpers (Protected by Supabase Auth)
// -----------------------------------------------------------------------------
export async function signInAdmin(
  email: string,
  password: string,
  lang: Language = 'en'
): Promise<{ email: string }> {
  if (isSupabaseConfigured && supabase) {
    const captchaToken = await mintCaptchaToken(lang, 'admin_sign_in');
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error || !data.user) {
      const msg = error?.message || '';
      if (/captcha/i.test(msg)) {
        throw new Error(
          pickMsg(
            lang,
            'Captcha verification failed. Please try signing in again.',
            'Captcha no work. Abeg try sign in again.'
          )
        );
      }
      throw new Error(msg || pickMsg(lang, 'Admin sign-in failed.', 'Admin sign-in fail.'));
    }
    const role = (data.user.app_metadata as Record<string, unknown> | undefined)?.role;
    if (role !== 'admin') {
      await supabase.auth.signOut();
      throw new Error(
        pickMsg(
          lang,
          'This account does not have moderator permissions.',
          'Dis account no get moderator permission.'
        )
      );
    }
    return { email: data.user.email ?? email };
  }

  // Preview mode: require non-empty moderator credentials so the admin UI can be evaluated
  if (!email.includes('@') || password.length < 6) {
    throw new Error(
      pickMsg(
        lang,
        'Enter a valid moderator email and password (min 6 characters) for preview.',
        'Put correct moderator email and password (at least 6 letters) for preview.'
      )
    );
  }
  sessionStorage.setItem(STORAGE_KEYS.ADMIN_LOCAL, email);
  return { email };
}

export async function getAdminSession(): Promise<{ email: string } | null> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getUser();
    const role = (data.user?.app_metadata as Record<string, unknown> | undefined)?.role;
    if (data.user && role === 'admin') {
      return { email: data.user.email ?? 'admin' };
    }
    return null;
  }
  const email = sessionStorage.getItem(STORAGE_KEYS.ADMIN_LOCAL);
  return email ? { email } : null;
}

export async function signOutAdmin(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
    return;
  }
  sessionStorage.removeItem(STORAGE_KEYS.ADMIN_LOCAL);
}

export async function fetchAdminModerationData(): Promise<{
  posts: Post[];
  takedowns: TakedownRequest[];
}> {
  if (isSupabaseConfigured && supabase) {
    const [{ data: posts }, { data: takedowns }] = await Promise.all([
      supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('takedown_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    return {
      posts: (posts ?? []) as Post[],
      takedowns: (takedowns ?? []) as TakedownRequest[],
    };
  }

  const posts = [...getLocalPosts()].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const takedowns = readLocal<TakedownRequest[]>(STORAGE_KEYS.TAKEDOWNS, []);
  return { posts, takedowns };
}

function buildFallbackStats(
  posts: Post[],
  commentsCount: number,
  reactionsCount: number,
  reportsCount: number,
  takedowns: TakedownRequest[],
  rpcAvailable: boolean
): AdminDashboardStats {
  const today = getTodayDateString();
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const dailyVisits = getLocalVisitHistory();
  const totalVisitors = dailyVisits.reduce((sum, d) => sum + d.unique_visitors, 0);
  const totalPageViews = dailyVisits.reduce((sum, d) => sum + d.page_views, 0);
  const todayRow = dailyVisits[dailyVisits.length - 1];
  const yesterdayRow = dailyVisits[dailyVisits.length - 2];

  const salaryBreakdown: Record<SalaryStatus, number> = {
    paid: 0,
    not_paid: 0,
    paid_late: 0,
    paid_less: 0,
  };
  const stateMap = new Map<string, number>();
  const userMap = new Map<string, UserPostCountStat>();

  let published = 0;
  let hidden = 0;
  let pending = 0;
  let postsToday = 0;
  let postsLast7 = 0;
  let voiceCount = 0;
  let textCount = 0;
  let photoCount = 0;
  let autoHiddenCount = 0;
  let salarySum = 0;
  let salaryNum = 0;

  for (const p of posts) {
    if (p.status === 'published') published++;
    else if (p.status === 'hidden') hidden++;
    else pending++;

    if (p.created_at.slice(0, 10) === today) postsToday++;
    if (new Date(p.created_at).getTime() >= sevenDaysAgo) postsLast7++;
    if (p.story_type === 'voice') voiceCount++;
    else textCount++;
    if (p.image_path || p.image_url) photoCount++;
    if (p.status === 'hidden' && p.reports_count >= 5) autoHiddenCount++;
    if (p.monthly_salary_ngn && p.monthly_salary_ngn > 0) {
      salarySum += p.monthly_salary_ngn;
      salaryNum++;
    }

    salaryBreakdown[p.salary_status] = (salaryBreakdown[p.salary_status] ?? 0) + 1;
    stateMap.set(p.state, (stateMap.get(p.state) ?? 0) + 1);

    const existingUser = userMap.get(p.author_uid);
    if (!existingUser) {
      userMap.set(p.author_uid, {
        author_uid: p.author_uid,
        nickname: p.nickname,
        post_count: 1,
        latest_post_at: p.created_at,
      });
    } else {
      existingUser.post_count += 1;
      if (new Date(p.created_at).getTime() > new Date(existingUser.latest_post_at).getTime()) {
        existingUser.latest_post_at = p.created_at;
        existingUser.nickname = p.nickname;
      }
    }
  }

  const topStates: StateCountStat[] = Array.from(stateMap.entries())
    .map(([state, count]) => ({ state, count }))
    .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state))
    .slice(0, 6);

  const userPostCounts = Array.from(userMap.values())
    .sort(
      (a, b) =>
        b.post_count - a.post_count ||
        new Date(b.latest_post_at).getTime() - new Date(a.latest_post_at).getTime()
    )
    .slice(0, 25);

  const openTakedowns = takedowns.filter((t) => t.status !== 'resolved').length;
  const resolvedTakedowns = takedowns.filter((t) => t.status === 'resolved').length;

  return {
    total_visitors: totalVisitors,
    today_visitors: todayRow?.unique_visitors ?? 0,
    yesterday_visitors: yesterdayRow?.unique_visitors ?? 0,
    total_page_views: totalPageViews,
    daily_visits: dailyVisits,
    total_users: userMap.size,
    total_posts: posts.length,
    published_posts: published,
    hidden_posts: hidden,
    pending_posts: pending,
    posts_today: postsToday,
    posts_last_7_days: postsLast7,
    total_comments: commentsCount,
    total_reactions: reactionsCount,
    total_reports: reportsCount,
    voice_posts_count: voiceCount,
    text_posts_count: textCount,
    photo_posts_count: photoCount,
    auto_hidden_posts_count: autoHiddenCount,
    avg_monthly_salary_ngn: salaryNum > 0 ? Math.round(salarySum / salaryNum) : null,
    open_takedowns: openTakedowns,
    resolved_takedowns: resolvedTakedowns,
    salary_breakdown: salaryBreakdown,
    top_states: topStates,
    user_post_counts: userPostCounts,
    rpc_available: rpcAvailable,
  };
}

export async function fetchAdminDashboardStats(
  loadedPosts?: Post[],
  loadedTakedowns?: TakedownRequest[]
): Promise<AdminDashboardStats> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
    if (!error && data && typeof data === 'object') {
      const raw = data as Partial<AdminDashboardStats>;
      return {
        total_visitors: Number(raw.total_visitors ?? 0),
        today_visitors: Number(raw.today_visitors ?? 0),
        yesterday_visitors: Number(raw.yesterday_visitors ?? 0),
        total_page_views: Number(raw.total_page_views ?? 0),
        daily_visits: Array.isArray(raw.daily_visits) ? raw.daily_visits : getLocalVisitHistory(),
        total_users: Number(raw.total_users ?? 0),
        total_posts: Number(raw.total_posts ?? 0),
        published_posts: Number(raw.published_posts ?? 0),
        hidden_posts: Number(raw.hidden_posts ?? 0),
        pending_posts: Number(raw.pending_posts ?? 0),
        posts_today: Number(raw.posts_today ?? 0),
        posts_last_7_days: Number(raw.posts_last_7_days ?? 0),
        total_comments: Number(raw.total_comments ?? 0),
        total_reactions: Number(raw.total_reactions ?? 0),
        total_reports: Number(raw.total_reports ?? 0),
        voice_posts_count: Number(raw.voice_posts_count ?? 0),
        text_posts_count: Number(raw.text_posts_count ?? 0),
        photo_posts_count: Number(raw.photo_posts_count ?? 0),
        auto_hidden_posts_count: Number(raw.auto_hidden_posts_count ?? 0),
        avg_monthly_salary_ngn:
          typeof raw.avg_monthly_salary_ngn === 'number' ? raw.avg_monthly_salary_ngn : null,
        open_takedowns: Number(raw.open_takedowns ?? 0),
        resolved_takedowns: Number(raw.resolved_takedowns ?? 0),
        salary_breakdown: raw.salary_breakdown ?? {
          paid: 0,
          not_paid: 0,
          paid_late: 0,
          paid_less: 0,
        },
        top_states: Array.isArray(raw.top_states) ? raw.top_states : [],
        user_post_counts: Array.isArray(raw.user_post_counts) ? raw.user_post_counts : [],
        rpc_available: true,
      };
    }

    // Graceful fallback before migration 002 is run in Supabase SQL Editor
    const [{ count: commentsCount }, { count: reactionsCount }, { count: reportsCount }] =
      await Promise.all([
        supabase.from('comments').select('id', { count: 'exact', head: true }),
        supabase.from('reactions').select('id', { count: 'exact', head: true }),
        supabase.from('reports').select('id', { count: 'exact', head: true }),
      ]);

    return buildFallbackStats(
      loadedPosts ?? [],
      commentsCount ?? 0,
      reactionsCount ?? 0,
      reportsCount ?? 0,
      loadedTakedowns ?? [],
      false
    );
  }

  const localPosts = loadedPosts ?? getLocalPosts();
  const localComments = getLocalComments();
  const localTakedowns = loadedTakedowns ?? readLocal<TakedownRequest[]>(STORAGE_KEYS.TAKEDOWNS, []);
  const totalReactions = localPosts.reduce((sum, p) => sum + p.reactions_count, 0);
  const totalReports = localPosts.reduce((sum, p) => sum + p.reports_count, 0);

  return buildFallbackStats(
    localPosts,
    localComments.length,
    totalReactions,
    totalReports,
    localTakedowns,
    true
  );
}

export async function updatePostStatusAdmin(
  postId: string,
  status: PostStatus,
  lang: Language = 'en'
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('posts').update({ status }).eq('id', postId);
    if (error) {
      throw new Error(
        error.message ||
          pickMsg(lang, 'Could not update post status.', 'We no fit update post status.')
      );
    }
    return;
  }

  const updated = getLocalPosts().map((p) => (p.id === postId ? { ...p, status } : p));
  writeLocal(STORAGE_KEYS.POSTS, updated);
}

/** Permanently commots (deletes) a post and cleans up any attached private media */
export async function deletePostAdmin(
  post: Pick<Post, 'id' | 'image_path' | 'audio_path'>,
  lang: Language = 'en'
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    if (post.image_path) {
      await supabase.storage.from('post-images').remove([post.image_path]).catch(() => {});
    }
    if (post.audio_path) {
      await supabase.storage.from('post-audio').remove([post.audio_path]).catch(() => {});
    }
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    if (error) {
      throw new Error(
        error.message || pickMsg(lang, 'Could not delete post.', 'We no fit comot dis post.')
      );
    }
    return;
  }

  const remaining = getLocalPosts().filter((p) => p.id !== post.id);
  writeLocal(STORAGE_KEYS.POSTS, remaining);
  const remainingComments = getLocalComments().filter((c) => c.post_id !== post.id);
  writeLocal(STORAGE_KEYS.COMMENTS, remainingComments);
}

export async function resolveTakedownAdmin(
  id: string,
  status: 'reviewed' | 'resolved',
  lang: Language = 'en'
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('takedown_requests')
      .update({ status })
      .eq('id', id);
    if (error) {
      throw new Error(
        error.message ||
          pickMsg(lang, 'Could not update takedown status.', 'We no fit update dis request.')
      );
    }
    return;
  }

  const updated = readLocal<TakedownRequest[]>(STORAGE_KEYS.TAKEDOWNS, []).map((t) =>
    t.id === id ? { ...t, status } : t
  );
  writeLocal(STORAGE_KEYS.TAKEDOWNS, updated);
}

export async function fetchAdminCustomStats(): Promise<AdminCustomStat[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('admin_custom_stats')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    if (!error && data) {
      return data as AdminCustomStat[];
    }
  }
  return readLocal<AdminCustomStat[]>(STORAGE_KEYS.LOCAL_CUSTOM_STATS, []);
}

export async function addAdminCustomStat(
  input: {
    label: string;
    value: string;
    note?: string;
  },
  lang: Language = 'en'
): Promise<AdminCustomStat> {
  const cleanLabel = input.label.trim();
  const cleanValue = input.value.trim();
  const cleanNote = input.note?.trim() || undefined;

  if (cleanLabel.length < 2 || cleanValue.length < 1) {
    throw new Error(
      pickMsg(
        lang,
        'Enter a stat label (min 2 chars) and value.',
        'Put stat name (at least 2 letters) and value.'
      )
    );
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('admin_custom_stats')
      .insert({
        label: cleanLabel,
        value: cleanValue,
        note: cleanNote ?? null,
      })
      .select('*')
      .single();
    if (!error && data) {
      return data as AdminCustomStat;
    }
  }

  const created: AdminCustomStat = {
    id: `stat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: cleanLabel,
    value: cleanValue,
    note: cleanNote,
    created_at: new Date().toISOString(),
  };
  const existing = readLocal<AdminCustomStat[]>(STORAGE_KEYS.LOCAL_CUSTOM_STATS, []);
  writeLocal(STORAGE_KEYS.LOCAL_CUSTOM_STATS, [created, ...existing]);
  return created;
}

export async function deleteAdminCustomStat(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('admin_custom_stats').delete().eq('id', id);
    if (!error) return;
  }
  const next = readLocal<AdminCustomStat[]>(STORAGE_KEYS.LOCAL_CUSTOM_STATS, []).filter(
    (s) => s.id !== id
  );
  writeLocal(STORAGE_KEYS.LOCAL_CUSTOM_STATS, next);
}
