import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, moderateText, validateNickname } from '../_shared/moderation.ts';

const MAX_COMMENTS_PER_DAY = 20;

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

    // Rate limit: 20 comments / 24h per anonymous UID
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countErr } = await adminClient
      .from('comments')
      .select('id', { count: 'exact', head: true })
      .eq('author_uid', uid)
      .gte('created_at', since);

    if (countErr) throw countErr;
    if ((count ?? 0) >= MAX_COMMENTS_PER_DAY) {
      return new Response(
        JSON.stringify({ error: 'Daily comment limit reached (20 per 24 hours).' }),
        { status: 429, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const nickCheck = validateNickname(String(body.nickname ?? ''));
    if (!nickCheck.allowed) {
      return new Response(JSON.stringify({ error: nickCheck.reason }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const text = String(body.body ?? '').trim();
    if (text.length < 5 || text.length > 800) {
      return new Response(JSON.stringify({ error: 'Comment must be between 5 and 800 characters.' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const modCheck = moderateText(text);
    if (!modCheck.allowed) {
      return new Response(JSON.stringify({ error: modCheck.reason }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const { data: comment, error: insertErr } = await adminClient
      .from('comments')
      .insert({
        post_id: String(body.post_id),
        author_uid: uid,
        nickname: String(body.nickname).trim(),
        body: text,
        status: 'published',
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    return new Response(JSON.stringify({ comment }), {
      status: 201,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('submit-comment error:', err);
    return new Response(JSON.stringify({ error: 'Could not post comment. Please try again.' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
});
