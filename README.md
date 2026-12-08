# No Go Area X

> **Say no to poor salary and working environment.**
>
> *English*: "Let Nigerians know about unsafe working environment"
> *Pidgin*: "Allow people know work environment we no dey safe"

**No Go Area X** is an anonymous, mobile-first public workplace notice board built for Nigerian workers on mid-range Android devices and slow/expensive mobile data connections.

---

## Visual Identity & Design System

Built as a tactile Nigerian street notice board and Danfo signage experience:

- **Palette**: Nigerian Flag Green (`#008751`), Warm Off-White Paper (`#F7F3EA`), Ink Black (`#121212`), Danfo Yellow (`#FFC20E`), Warning Red (`#D62828`), plus full Dark Ink mode (`#121212` canvas with paper-white text).
- **Typography**: Self-hosted subsetted Latin WOFF2 via `@fontsource` (`Archivo Black` for signage headings & rubber stamps, `Public Sans` for readable body copy & tabular figures, `Caveat Brush` for street annotations).
- **Custom Iconography & Textiles**: Hand-drawn chunky `2.5px` stroke SVG icon set (`src/components/icons/CustomIcons.tsx`) and `<2KB` repeating Ankara, Adire, and Danfo SVG strip dividers (`src/components/patterns/NigerianPatterns.tsx`).
- **Lazy 3D Hero**: Multi-part matte low-poly clay folded-arms figure in React Three Fiber (`src/components/FoldedArms3DScene.tsx`), split into a lazy-loaded chunk with an automatic hand-drawn SVG fallback on low-memory devices, `Save-Data` / 2G connections, and `prefers-reduced-motion`.

---

## Quick Setup (Local & Supabase)

### 1. Install & Run Locally

```bash
npm install
cp .env.example .env
npm run dev
```

Without Supabase environment variables configured, the app runs in a schema-faithful local preview mode pre-seeded with realistic Nigerian workplace reports so every flow (Language Gate, Nickname Gate, 3-Step Post Wizard, Voice Disguiser, Feed Ranking, Filters, Comments, Reporting, and `/admin`) can be tested immediately.

### 2. Provision Your Supabase Project

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. In **Authentication → Providers**, enable **Anonymous Sign-Ins**.
3. Run the SQL migration in `supabase/migrations/001_initial_schema.sql` via the Supabase SQL Editor or CLI:
   ```bash
   supabase db push
   ```
4. *(Optional)* Seed sample Nigerian reports:
   - `supabase/seed_stories.sql` — **recommended**: 10 production-ready stories + 5 comments with fixed IDs, safe to re-run, needs no existing user.
   - `supabase/seed.sql` — smaller dev seed that reuses an existing `auth.users` row.
5. Deploy the Edge Functions for rate limiting, moderation, image verification, and private media signed URLs:
   ```bash
   supabase secrets set ALLOWED_ORIGIN=https://your-domain.ng
   supabase functions deploy submit-post
   supabase functions deploy submit-comment
   supabase functions deploy get-signed-media
   ```
6. Create a moderator account in **Authentication → Users** and assign `{"role": "admin"}` in that user's `raw_app_meta_data` so they can sign in at `/admin` (or `#admin`).
7. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env` (or in your hosting dashboard).
8. Enable CAPTCHA (see below).

### 3. Enable CAPTCHA with Cloudflare Turnstile

Supabase's CAPTCHA protection rejects any sign-in that arrives without a captcha
token. The app mints one automatically for both credential flows — the admin
password sign-in and the anonymous session created when a first-time visitor
posts — but it needs a **site key** to render the widget:

1. Create a Turnstile site at [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile)
   (widgets mode, domain = your deployed origin). Copy the **Site key**.
2. In Supabase: **Authentication → Attack Protection → Enable CAPTCHA protection**
   → provider **Cloudflare Turnstile** → paste the **Secret key** → save.
3. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (the *site* key, never the secret) in
   `.env` locally and in Vercel under **Settings → Environment Variables**, then redeploy.

If the site key is missing the app still works while Supabase CAPTCHA is off;
once CAPTCHA is on and the key is missing, sign-ins fail with Supabase's
`no captcha_token found` error. The challenge card only appears at the moment
credentials are requested and each attempt gets a fresh, single-use token.

### 4. Add Pre-Recorded Welcome Voice Clips (Optional)

Drop compressed mono MP3 clips into:
- `public/audio/welcome-pcm.mp3`
- `public/audio/welcome-en.mp3`

Until uploaded, the Language Gate uses a Web Speech synthesis fallback triggered strictly on the user's button click (zero autoplay).

### 5. Deploy to Vercel or Netlify

- **Build command**: `npm run build`
- **Output directory**: `dist`
- **Environment variables**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `VITE_APP_URL`
- Add an SPA rewrite rule (`/* -> /index.html`) so direct `/admin` links resolve cleanly.

---

## Anonymity Model, Threat Assumptions & Known Limits

### Anonymity Model

1. **No Accounts or PII**: Regular users never provide emails, phone numbers, real names, or passwords. Sessions use Supabase Anonymous Auth (`signInAnonymously()`) issuing an opaque per-device UUID stored locally.
2. **Nickname Guardrails**: The client and Edge Functions block 3–20 character violations, titles (`Mr`/`Mrs`/`Chief`/`Alhaji`/`Dr`), two-word real-name patterns, common Nigerian real-name matches, emails, phone numbers, and profanity.
3. **On-Device EXIF/GPS Stripping**: Uploaded photos are decoded and re-drawn onto a fresh HTML5 Canvas before upload (`src/lib/imageProcessor.ts`), mathematically discarding camera serial numbers, EXIF headers, and GPS coordinates while compressing files for 3G data.
4. **On-Device Voice Disguise**: Voice notes (hard-capped at 120 seconds) are processed inside an `OfflineAudioContext` on the user's phone (`src/lib/voiceDisguiser.ts`) using pitch shifting, formant-altering biquad filters, subtle modulation, and normalization. The raw voice recording is discarded in memory and never transmitted to any server.
5. **Private Storage Buckets**: Both `post-images` and `post-audio` buckets are private and served exclusively through short-lived 15-minute signed URLs issued for published posts.
6. **Zero Tracking Analytics**: No third-party ad pixels, session replay scripts, or device fingerprinting libraries are loaded.

### Threat Assumptions

- **In Scope**: Protects against casual workplace retaliation, employer search by email/account, photo GPS leakage, naive voice recognition by colleagues/managers, and spam/brigading via daily rate limits (3 posts/day, 20 comments/day) and 5-report auto-hide.
- **Abuse & Legal Risk**: Automated moderation rejects Nigerian phone numbers (`+234`/`080`/`070`/`081`/`090`/`091`), email addresses, and titled individual naming. Every post/comment has a Report button (5 unique reports auto-hide content pending moderator review) alongside a dedicated Takedown Request workflow.

### Known Limits (Honest Disclosures)

- **Network-Level Metadata**: Standard HTTPS traffic still exposes a user's IP address to ISPs, CDNs (Vercel/Netlify), and Supabase edge infrastructure even though the application database never stores IP addresses. Users facing severe legal or physical retaliation should use a trusted VPN or Tor Browser.
- **Stylometric & Contextual Identification**: If a workplace has only one employee in a specific role and the user posts unique dates or private conversation quotes, an employer may infer authorship from context alone.
- **Voice Disguise Limits**: Client-side pitch and formant shifting defeats casual human recognition, not determined forensic acoustic de-anonymization. Workers in high-risk environments should prefer written text stories over voice notes.
- **Browser Storage Persistence**: Clearing browser data resets the anonymous session UID, which removes the user's ability to self-delete previous posts (moderators can still remove posts via the Takedown Request page).
- **Pidgin Copy Review**: All Nigerian Pidgin strings in `src/i18n/pcm.ts` are marked with `/* REVIEW_PCM */` for native-speaker editorial sign-off prior to public launch.
