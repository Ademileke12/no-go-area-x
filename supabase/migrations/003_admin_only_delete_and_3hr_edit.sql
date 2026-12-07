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
