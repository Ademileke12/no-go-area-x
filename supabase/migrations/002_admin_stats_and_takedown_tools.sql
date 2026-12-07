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
