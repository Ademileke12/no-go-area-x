import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, moderateText, validateNickname } from '../_shared/moderation.ts';

const MAX_POSTS_PER_DAY = 3;
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const ALLOWED_SALARY_STATUSES = new Set(['paid', 'not_paid', 'paid_late', 'paid_less']);

Deno.serve(async (req) => {
  const headers = corsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Anonymous session required' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Verify caller identity via user JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const uid = userData.user.id;
    const adminClient = createClient(supabaseUrl, serviceKey);

    // 1. Enforce daily rate limit (3 posts/day per anonymous UID)
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countErr } = await adminClient
      .from('posts')
      .select('id', { count: 'exact', head: true })
      .eq('author_uid', uid)
      .gte('created_at', since);

    if (countErr) throw countErr;
    if ((count ?? 0) >= MAX_POSTS_PER_DAY) {
      return new Response(
        JSON.stringify({ error: 'Daily limit reached (3 posts per 24 hours). Please try again tomorrow.' }),
        { status: 429, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();

    // 2. Validate required fields & moderation rules
    const nickCheck = validateNickname(String(body.nickname ?? ''));
    if (!nickCheck.allowed) {
      return new Response(JSON.stringify({ error: nickCheck.reason }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (!ALLOWED_SALARY_STATUSES.has(body.salary_status)) {
      return new Response(JSON.stringify({ error: 'Invalid salary status' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const fieldsToModerate = [
      body.company_name ?? '',
      body.location_address ?? '',
      body.job_role ?? '',
      body.story_text ?? '',
    ].join('\n');

    const modCheck = moderateText(fieldsToModerate);
    if (!modCheck.allowed) {
      return new Response(JSON.stringify({ error: modCheck.reason }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (body.story_type === 'text') {
      const len = String(body.story_text ?? '').trim().length;
      if (len < 50 || len > 2000) {
        return new Response(JSON.stringify({ error: 'Story must be between 50 and 2000 characters.' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
    } else if (body.story_type === 'voice') {
      if (!body.audio_path || !String(body.audio_path).startsWith(`${uid}/`)) {
        return new Response(JSON.stringify({ error: 'Invalid voice note attachment.' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
    } else {
      return new Response(JSON.stringify({ error: 'Invalid story type' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    // 3. Optional Image Verification (ownership, size, magic header)
    if (body.image_path) {
      if (!String(body.image_path).startsWith(`${uid}/`)) {
        return new Response(JSON.stringify({ error: 'Invalid image path.' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
      const { data: blob, error: imgErr } = await adminClient.storage
        .from('post-images')
        .download(body.image_path);
      if (imgErr || !blob || blob.size > MAX_MEDIA_BYTES) {
        return new Response(JSON.stringify({ error: 'Image failed verification or exceeds 5MB.' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
      const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
      const isJpeg = head[0] === 0xff && head[1] === 0xd8;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isWebp = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;
      if (!isJpeg && !isPng && !isWebp) {
        await adminClient.storage.from('post-images').remove([body.image_path]);
        return new Response(JSON.stringify({ error: 'Unsupported image binary format.' }), {
          status: 400,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }
    }

    const { data: inserted, error: insertErr } = await adminClient
      .from('posts')
      .insert({
        author_uid: uid,
        nickname: String(body.nickname).trim(),
        company_name: body.company_name ? String(body.company_name).trim() : null,
        location_address: String(body.location_address).trim(),
        state: String(body.state).trim(),
        lga: String(body.lga).trim(),
        job_role: String(body.job_role).trim(),
        salary_status: body.salary_status,
        monthly_salary_ngn: body.monthly_salary_ngn ? Number(body.monthly_salary_ngn) : null,
        story_type: body.story_type,
        story_text: body.story_type === 'text' ? String(body.story_text).trim() : null,
        audio_path: body.story_type === 'voice' ? String(body.audio_path) : null,
        audio_duration_sec: body.story_type === 'voice' ? Math.min(120, Math.max(1, Number(body.audio_duration_sec || 1))) : null,
        image_path: body.image_path ? String(body.image_path) : null,
        status: 'published',
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    return new Response(JSON.stringify({ post: inserted }), {
      status: 201,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('submit-post error:', err);
    return new Response(JSON.stringify({ error: 'Could not publish post. Please try again.' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
});
