import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders } from '../_shared/moderation.ts';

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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const { bucket, path } = await req.json();
    if (!['post-images', 'post-audio'].includes(bucket) || typeof path !== 'string') {
      return new Response(JSON.stringify({ error: 'Invalid media request' }), {
        status: 400,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    // Verify media belongs to a published post before signing
    const column = bucket === 'post-images' ? 'image_path' : 'audio_path';
    const { data: post } = await adminClient
      .from('posts')
      .select('id, status')
      .eq(column, path)
      .eq('status', 'published')
      .maybeSingle();

    if (!post) {
      return new Response(JSON.stringify({ error: 'Media not available' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const { data, error } = await adminClient.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 15); // 15-minute signed URL

    if (error || !data) throw error;

    return new Response(JSON.stringify({ signedUrl: data.signedUrl }), {
      status: 200,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('get-signed-media error:', err);
    return new Response(JSON.stringify({ error: 'Unable to sign media URL' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
});
