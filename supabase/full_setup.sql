-- =============================================================================
-- No Go Area X — Initial PostgreSQL Schema, RLS, Triggers, Storage & Ranking
-- =============================================================================
-- Privacy Principle: Never store IPs, emails, or device fingerprints for
-- regular anonymous users. Sessions rely strictly on Supabase Anonymous Auth UIDs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Helper function to check admin role from Supabase JWT app_metadata
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- -----------------------------------------------------------------------------
-- 2. Core Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 3 AND 20),
  company_name text CHECK (company_name IS NULL OR char_length(company_name) <= 120),
  location_address text NOT NULL CHECK (char_length(location_address) BETWEEN 3 AND 220),
  state text NOT NULL CHECK (char_length(state) BETWEEN 2 AND 60),
  lga text NOT NULL CHECK (char_length(lga) BETWEEN 2 AND 80),
  job_role text NOT NULL CHECK (char_length(job_role) BETWEEN 2 AND 100),
  salary_status text NOT NULL CHECK (salary_status IN ('paid', 'not_paid', 'paid_late', 'paid_less')),
  monthly_salary_ngn integer CHECK (monthly_salary_ngn IS NULL OR (monthly_salary_ngn >= 0 AND monthly_salary_ngn <= 50000000)),
  story_type text NOT NULL CHECK (story_type IN ('text', 'voice')),
  story_text text CHECK (story_text IS NULL OR char_length(story_text) BETWEEN 50 AND 2000),
  audio_path text,
  audio_duration_sec integer CHECK (audio_duration_sec IS NULL OR (audio_duration_sec BETWEEN 1 AND 120)),
  image_path text,
  reactions_count integer NOT NULL DEFAULT 0 CHECK (reactions_count >= 0),
  comments_count integer NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
  reports_count integer NOT NULL DEFAULT 0 CHECK (reports_count >= 0),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('pending', 'published', 'hidden')),
  moderation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT posts_story_content_check CHECK (
    (story_type = 'text' AND story_text IS NOT NULL) OR
    (story_type = 'voice' AND audio_path IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 3 AND 20),
  body text NOT NULL CHECK (char_length(body) BETWEEN 5 AND 800),
  reports_count integer NOT NULL DEFAULT 0 CHECK (reports_count >= 0),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reactions_unique_post_author UNIQUE (post_id, author_uid)
);

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type text NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id uuid NOT NULL,
  reporter_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('personal_info', 'defamation', 'hate_or_abuse', 'spam', 'false_report', 'other')),
  details text CHECK (details IS NULL OR char_length(details) <= 400),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_unique_per_target_reporter UNIQUE (target_type, target_id, reporter_uid)
);

CREATE TABLE IF NOT EXISTS public.takedown_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_reference text,
  requester_name text NOT NULL CHECK (char_length(requester_name) BETWEEN 2 AND 120),
  contact_email text NOT NULL CHECK (char_length(contact_email) BETWEEN 5 AND 160),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 20 AND 2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. Indexes for Fast 3G Queries, Filtering & Rate-Limit Checks
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_posts_published_created
  ON public.posts (created_at DESC, id DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_posts_state_lga_salary
  ON public.posts (state, lga, salary_status)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_posts_author_created
  ON public.posts (author_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comments_post_created
  ON public.comments (post_id, created_at ASC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_comments_author_created
  ON public.comments (author_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reactions_post
  ON public.reactions (post_id);

CREATE INDEX IF NOT EXISTS idx_reports_target
  ON public.reports (target_type, target_id);

-- -----------------------------------------------------------------------------
-- 4. Counter Triggers & 5-Report Auto-Hide Enforcement
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_post_reactions_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts
      SET reactions_count = reactions_count + 1
      WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts
      SET reactions_count = GREATEST(reactions_count - 1, 0)
      WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_reactions_count ON public.reactions;
CREATE TRIGGER trg_sync_reactions_count
  AFTER INSERT OR DELETE ON public.reactions
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_reactions_count();

CREATE OR REPLACE FUNCTION public.sync_post_comments_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'published' THEN
    UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'published' THEN
    UPDATE public.posts SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = OLD.post_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF OLD.status = 'published' AND NEW.status <> 'published' THEN
      UPDATE public.posts SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = NEW.post_id;
    ELSIF OLD.status <> 'published' AND NEW.status = 'published' THEN
      UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_comments_count ON public.comments;
CREATE TRIGGER trg_sync_comments_count
  AFTER INSERT OR UPDATE OR DELETE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_comments_count();

-- Auto-hide a post at 5 reports pending moderator review
CREATE OR REPLACE FUNCTION public.handle_new_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.target_type = 'post' THEN
    UPDATE public.posts
      SET reports_count = reports_count + 1,
          status = CASE WHEN reports_count + 1 >= 5 THEN 'hidden' ELSE status END
      WHERE id = NEW.target_id;
  ELSIF NEW.target_type = 'comment' THEN
    UPDATE public.comments
      SET reports_count = reports_count + 1,
          status = CASE WHEN reports_count + 1 >= 5 THEN 'hidden' ELSE status END
      WHERE id = NEW.target_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_new_report ON public.reports;
CREATE TRIGGER trg_handle_new_report
  AFTER INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_report();

-- -----------------------------------------------------------------------------
-- 5. Feed Ranking Formula: (reactions + 2 * comments) / (hours_since_post + 2)^1.5
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_trending_score(
  p_reactions integer,
  p_comments integer,
  p_created_at timestamptz
)
RETURNS double precision
LANGUAGE sql
STABLE
AS $$
  SELECT (p_reactions + (2.0 * p_comments))
    / POWER(GREATEST(EXTRACT(EPOCH FROM (now() - p_created_at)) / 3600.0, 0.0) + 2.0, 1.5);
$$;

CREATE OR REPLACE VIEW public.ranked_posts AS
SELECT
  p.*,
  public.compute_trending_score(p.reactions_count, p.comments_count, p.created_at) AS trending_score
FROM public.posts p
WHERE p.status = 'published';

CREATE OR REPLACE FUNCTION public.get_ranked_posts(
  p_sort text DEFAULT 'trending',
  p_state text DEFAULT NULL,
  p_lga text DEFAULT NULL,
  p_salary_status text DEFAULT NULL,
  p_cursor_score double precision DEFAULT NULL,
  p_cursor_created_at timestamptz DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 12
)
RETURNS TABLE (
  id uuid,
  author_uid uuid,
  nickname text,
  company_name text,
  location_address text,
  state text,
  lga text,
  job_role text,
  salary_status text,
  monthly_salary_ngn integer,
  story_type text,
  story_text text,
  audio_path text,
  audio_duration_sec integer,
  image_path text,
  reactions_count integer,
  comments_count integer,
  reports_count integer,
  status text,
  created_at timestamptz,
  trending_score double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    rp.id,
    rp.author_uid,
    rp.nickname,
    rp.company_name,
    rp.location_address,
    rp.state,
    rp.lga,
    rp.job_role,
    rp.salary_status,
    rp.monthly_salary_ngn,
    rp.story_type,
    rp.story_text,
    rp.audio_path,
    rp.audio_duration_sec,
    rp.image_path,
    rp.reactions_count,
    rp.comments_count,
    rp.reports_count,
    rp.status,
    rp.created_at,
    rp.trending_score
  FROM public.ranked_posts rp
  WHERE (p_state IS NULL OR rp.state = p_state)
    AND (p_lga IS NULL OR rp.lga = p_lga)
    AND (p_salary_status IS NULL OR rp.salary_status = p_salary_status)
    AND (
      CASE
        WHEN p_sort = 'latest' THEN
          p_cursor_created_at IS NULL
          OR (rp.created_at, rp.id) < (p_cursor_created_at, p_cursor_id)
        ELSE
          p_cursor_score IS NULL
          OR (rp.trending_score, rp.created_at, rp.id) < (p_cursor_score, p_cursor_created_at, p_cursor_id)
      END
    )
  ORDER BY
    CASE WHEN p_sort = 'trending' THEN rp.trending_score END DESC,
    rp.created_at DESC,
    rp.id DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 30);
$$;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.takedown_requests ENABLE ROW LEVEL SECURITY;

-- POSTS
DROP POLICY IF EXISTS "Public reads published posts" ON public.posts;
CREATE POLICY "Public reads published posts"
  ON public.posts FOR SELECT
  USING (status = 'published' OR auth.uid() = author_uid OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated anonymous users insert own posts" ON public.posts;
CREATE POLICY "Authenticated anonymous users insert own posts"
  ON public.posts FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND author_uid = auth.uid());

DROP POLICY IF EXISTS "Users delete own posts or admins delete" ON public.posts;
CREATE POLICY "Users delete own posts or admins delete"
  ON public.posts FOR DELETE
  USING (auth.uid() = author_uid OR public.is_admin());

DROP POLICY IF EXISTS "Admins update posts for moderation" ON public.posts;
CREATE POLICY "Admins update posts for moderation"
  ON public.posts FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- COMMENTS
DROP POLICY IF EXISTS "Public reads published comments" ON public.comments;
CREATE POLICY "Public reads published comments"
  ON public.comments FOR SELECT
  USING (status = 'published' OR auth.uid() = author_uid OR public.is_admin());

DROP POLICY IF EXISTS "Authenticated anonymous users insert own comments" ON public.comments;
CREATE POLICY "Authenticated anonymous users insert own comments"
  ON public.comments FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND author_uid = auth.uid());

DROP POLICY IF EXISTS "Users delete own comments or admins delete" ON public.comments;
CREATE POLICY "Users delete own comments or admins delete"
  ON public.comments FOR DELETE
  USING (auth.uid() = author_uid OR public.is_admin());

DROP POLICY IF EXISTS "Admins update comments for moderation" ON public.comments;
CREATE POLICY "Admins update comments for moderation"
  ON public.comments FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- REACTIONS
DROP POLICY IF EXISTS "Public reads reactions" ON public.reactions;
CREATE POLICY "Public reads reactions"
  ON public.reactions FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users add own reaction" ON public.reactions;
CREATE POLICY "Authenticated users add own reaction"
  ON public.reactions FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND author_uid = auth.uid());

DROP POLICY IF EXISTS "Authenticated users remove own reaction" ON public.reactions;
CREATE POLICY "Authenticated users remove own reaction"
  ON public.reactions FOR DELETE
  USING (auth.uid() = author_uid);

-- REPORTS (insert-only for public, readable only by admins)
DROP POLICY IF EXISTS "Authenticated users submit reports" ON public.reports;
CREATE POLICY "Authenticated users submit reports"
  ON public.reports FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND reporter_uid = auth.uid());

DROP POLICY IF EXISTS "Admins read reports" ON public.reports;
CREATE POLICY "Admins read reports"
  ON public.reports FOR SELECT
  USING (public.is_admin());

-- TAKEDOWN REQUESTS (insert-only for public, managed by admins)
DROP POLICY IF EXISTS "Anyone can submit takedown request" ON public.takedown_requests;
CREATE POLICY "Anyone can submit takedown request"
  ON public.takedown_requests FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins read takedown requests" ON public.takedown_requests;
CREATE POLICY "Admins read takedown requests"
  ON public.takedown_requests FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins update takedown requests" ON public.takedown_requests;
CREATE POLICY "Admins update takedown requests"
  ON public.takedown_requests FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. Private Storage Buckets (Signed URLs Only, Strict Size & MIME Caps)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('post-images', 'post-images', false, 5242880, ARRAY['image/jpeg', 'image/webp', 'image/png']),
  ('post-audio', 'post-audio', false, 6291456, ARRAY['audio/wav', 'audio/x-wav', 'audio/webm', 'audio/ogg', 'audio/mp4'])
ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Anon users upload images to own uid folder" ON storage.objects;
CREATE POLICY "Anon users upload images to own uid folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'post-images'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Anon users upload disguised audio to own uid folder" ON storage.objects;
CREATE POLICY "Anon users upload disguised audio to own uid folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'post-audio'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Authenticated sessions create signed URLs for media" ON storage.objects;
CREATE POLICY "Authenticated sessions create signed URLs for media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id IN ('post-images', 'post-audio')
    AND auth.uid() IS NOT NULL
  );

DROP POLICY IF EXISTS "Admins manage private media" ON storage.objects;
CREATE POLICY "Admins manage private media"
  ON storage.objects FOR ALL
  USING (bucket_id IN ('post-images', 'post-audio') AND public.is_admin());

-- -----------------------------------------------------------------------------
-- 8. Realtime Publication (Live Reaction & Post Updates)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.reactions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- 9. Explicit Role Grants (RLS enforces row-level access on top of these grants)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.posts, public.comments, public.reactions, public.ranked_posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.posts, public.comments TO authenticated;
GRANT INSERT, DELETE ON public.reactions TO authenticated;
GRANT INSERT, SELECT ON public.reports TO authenticated;
GRANT INSERT ON public.takedown_requests TO anon, authenticated;
GRANT SELECT, UPDATE ON public.takedown_requests TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.compute_trending_score(integer, integer, timestamptz) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_ranked_posts(text, text, text, text, double precision, timestamptz, uuid, integer) TO anon, authenticated;

-- Immediately refresh Supabase PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- No Go Area X — Migration 002: Privacy-Safe Visitor Stats & Admin Dashboard RPC
-- =============================================================================
-- Privacy Guarantee: Stores ONLY aggregate daily integer counts.
-- ZERO IP addresses, ZERO device fingerprints, ZERO user-identifying cookies.

-- -----------------------------------------------------------------------------
-- 1. Aggregate Daily Visitor Counters
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_visit_stats (
  visit_date date PRIMARY KEY DEFAULT (now() AT TIME ZONE 'Africa/Lagos')::date,
  unique_visitors integer NOT NULL DEFAULT 0 CHECK (unique_visitors >= 0),
  page_views integer NOT NULL DEFAULT 0 CHECK (page_views >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_visit_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read daily visit stats" ON public.daily_visit_stats;
CREATE POLICY "Admins read daily visit stats"
  ON public.daily_visit_stats FOR SELECT
  USING (public.is_admin());

-- Public-callable RPC that increments only today's aggregate counts (zero PII)
CREATE OR REPLACE FUNCTION public.record_site_visit(p_is_new_today boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
BEGIN
  INSERT INTO public.daily_visit_stats (visit_date, unique_visitors, page_views, updated_at)
  VALUES (v_today, CASE WHEN p_is_new_today THEN 1 ELSE 0 END, 1, now())
  ON CONFLICT (visit_date) DO UPDATE
    SET unique_visitors = public.daily_visit_stats.unique_visitors + CASE WHEN p_is_new_today THEN 1 ELSE 0 END,
        page_views = public.daily_visit_stats.page_views + 1,
        updated_at = now();
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_site_visit(boolean) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Admin Custom Tracked Stat Cards
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_custom_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 80),
  value text NOT NULL CHECK (char_length(value) BETWEEN 1 AND 60),
  note text CHECK (note IS NULL OR char_length(note) <= 180),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_custom_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage custom stats" ON public.admin_custom_stats;
CREATE POLICY "Admins manage custom stats"
  ON public.admin_custom_stats FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. Admin-Only Aggregated Dashboard Stats RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
  v_yesterday date := ((now() AT TIME ZONE 'Africa/Lagos')::date - INTERVAL '1 day')::date;
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin permissions required';
  END IF;

  SELECT jsonb_build_object(
    'total_visitors', COALESCE((SELECT SUM(unique_visitors) FROM public.daily_visit_stats), 0),
    'today_visitors', COALESCE((SELECT unique_visitors FROM public.daily_visit_stats WHERE visit_date = v_today), 0),
    'yesterday_visitors', COALESCE((SELECT unique_visitors FROM public.daily_visit_stats WHERE visit_date = v_yesterday), 0),
    'total_page_views', COALESCE((SELECT SUM(page_views) FROM public.daily_visit_stats), 0),
    'daily_visits', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'visit_date', to_char(d::date, 'YYYY-MM-DD'),
          'unique_visitors', COALESCE(s.unique_visitors, 0),
          'page_views', COALESCE(s.page_views, 0)
        )
        ORDER BY d::date ASC
      )
      FROM generate_series(v_today - INTERVAL '13 days', v_today, INTERVAL '1 day') AS d
      LEFT JOIN public.daily_visit_stats s ON s.visit_date = d::date
    ), '[]'::jsonb),
    'total_users', COALESCE((SELECT COUNT(*) FROM auth.users), 0),
    'total_posts', COALESCE((SELECT COUNT(*) FROM public.posts), 0),
    'published_posts', COALESCE((SELECT COUNT(*) FROM public.posts WHERE status = 'published'), 0),
    'hidden_posts', COALESCE((SELECT COUNT(*) FROM public.posts WHERE status = 'hidden'), 0),
    'pending_posts', COALESCE((SELECT COUNT(*) FROM public.posts WHERE status = 'pending'), 0),
    'posts_today', COALESCE((SELECT COUNT(*) FROM public.posts WHERE (created_at AT TIME ZONE 'Africa/Lagos')::date = v_today), 0),
    'posts_last_7_days', COALESCE((SELECT COUNT(*) FROM public.posts WHERE created_at >= now() - INTERVAL '7 days'), 0),
    'total_comments', COALESCE((SELECT COUNT(*) FROM public.comments), 0),
    'total_reactions', COALESCE((SELECT COUNT(*) FROM public.reactions), 0),
    'total_reports', COALESCE((SELECT COUNT(*) FROM public.reports), 0),
    'voice_posts_count', COALESCE((SELECT COUNT(*) FROM public.posts WHERE story_type = 'voice'), 0),
    'text_posts_count', COALESCE((SELECT COUNT(*) FROM public.posts WHERE story_type = 'text'), 0),
    'photo_posts_count', COALESCE((SELECT COUNT(*) FROM public.posts WHERE image_path IS NOT NULL), 0),
    'auto_hidden_posts_count', COALESCE((SELECT COUNT(*) FROM public.posts WHERE status = 'hidden' AND reports_count >= 5), 0),
    'avg_monthly_salary_ngn', (SELECT ROUND(AVG(monthly_salary_ngn))::integer FROM public.posts WHERE monthly_salary_ngn IS NOT NULL AND monthly_salary_ngn > 0),
    'open_takedowns', COALESCE((SELECT COUNT(*) FROM public.takedown_requests WHERE status <> 'resolved'), 0),
    'resolved_takedowns', COALESCE((SELECT COUNT(*) FROM public.takedown_requests WHERE status = 'resolved'), 0),
    'salary_breakdown', jsonb_build_object(
      'paid', COALESCE((SELECT COUNT(*) FROM public.posts WHERE salary_status = 'paid'), 0),
      'not_paid', COALESCE((SELECT COUNT(*) FROM public.posts WHERE salary_status = 'not_paid'), 0),
      'paid_late', COALESCE((SELECT COUNT(*) FROM public.posts WHERE salary_status = 'paid_late'), 0),
      'paid_less', COALESCE((SELECT COUNT(*) FROM public.posts WHERE salary_status = 'paid_less'), 0)
    ),
    'top_states', COALESCE((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT state, COUNT(*)::integer AS count
        FROM public.posts
        GROUP BY state
        ORDER BY count DESC, state ASC
        LIMIT 6
      ) t
    ), '[]'::jsonb),
    'user_post_counts', COALESCE((
      SELECT jsonb_agg(row_to_json(u))
      FROM (
        SELECT
          author_uid::text AS author_uid,
          (ARRAY_AGG(nickname ORDER BY created_at DESC))[1] AS nickname,
          COUNT(*)::integer AS post_count,
          MAX(created_at) AS latest_post_at
        FROM public.posts
        GROUP BY author_uid
        ORDER BY post_count DESC, latest_post_at DESC
        LIMIT 25
      ) u
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT SELECT ON public.daily_visit_stats TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_custom_stats TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats() TO authenticated;

-- Immediately refresh Supabase PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- No Go Area X — Migration 003: Admin-Only Post Delete & 3-Hour Author Edit Window
-- =============================================================================
-- Policy:
--   1. Only admins can delete (commot) posts permanently. Regular users cannot delete
--      posts once pinned; they must submit a Comot Post request if needed.
--   2. Authors get a 3-hour grace period from created_at to edit their own published
--      post details (company, address, state, LGA, job role, salary, or story text).
--   3. A BEFORE UPDATE trigger protects immutable fields (counters, status, author_uid,
--      created_at, media paths) when a non-admin edits their own post.

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

-- 1. Restrict DELETE on public.posts strictly to admins
DROP POLICY IF EXISTS "Users delete own posts or admins delete" ON public.posts;
DROP POLICY IF EXISTS "Only admins delete posts" ON public.posts;
CREATE POLICY "Only admins delete posts"
  ON public.posts FOR DELETE
  USING (public.is_admin());

-- 2. Allow authors to UPDATE their own published post within 3 hours of posting
DROP POLICY IF EXISTS "Authors edit own post within 3 hours" ON public.posts;
CREATE POLICY "Authors edit own post within 3 hours"
  ON public.posts FOR UPDATE
  USING (
    auth.uid() = author_uid
    AND status = 'published'
    AND now() <= created_at + INTERVAL '3 hours'
  )
  WITH CHECK (
    auth.uid() = author_uid
    AND status = 'published'
    AND now() <= created_at + INTERVAL '3 hours'
  );

-- 3. Guard protected fields during non-admin author edits & stamp edited_at
CREATE OR REPLACE FUNCTION public.guard_author_post_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admins and internal security-definer counter triggers bypass author edit restrictions
  IF public.is_admin() OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Enforce strict 3-hour edit window
  IF now() > OLD.created_at + INTERVAL '3 hours' THEN
    RAISE EXCEPTION 'The 3-hour edit grace period for this post has expired.';
  END IF;

  -- Preserve immutable / server-managed fields
  NEW.id := OLD.id;
  NEW.author_uid := OLD.author_uid;
  NEW.nickname := OLD.nickname;
  NEW.story_type := OLD.story_type;
  NEW.audio_path := OLD.audio_path;
  NEW.audio_duration_sec := OLD.audio_duration_sec;
  NEW.image_path := OLD.image_path;
  NEW.reactions_count := OLD.reactions_count;
  NEW.comments_count := OLD.comments_count;
  NEW.reports_count := OLD.reports_count;
  NEW.status := OLD.status;
  NEW.moderation_note := OLD.moderation_note;
  NEW.created_at := OLD.created_at;
  NEW.edited_at := now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_author_post_edit ON public.posts;
CREATE TRIGGER trg_guard_author_post_edit
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_author_post_edit();

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
