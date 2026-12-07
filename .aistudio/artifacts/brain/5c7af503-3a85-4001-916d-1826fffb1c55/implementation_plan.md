# No Go Area X — Implementation Plan

An anonymous, mobile-first public notice board where Nigerians share honest experiences of unsafe or exploitative workplaces—built with a hand-crafted Nigerian street-signage aesthetic, bilingual English/Pidgin support, client-side voice disguise, and direct Supabase Postgres, Storage, Realtime, and Edge Function integration.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The decisions below reflect your confirmed choices from our alignment step and lock in how the workspace preview and your Supabase production deployment work together. Please review and approve before implementation begins.

- **Confirmed — Direct Supabase Backend + Instant Preview**: The application connects directly to your Supabase project using client environment variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`) with full Postgres SQL migrations, Row Level Security (RLS), ranking functions, Storage buckets, Realtime subscriptions, and Edge Functions. When those variables are not yet configured in the preview environment, an automatic in-browser fallback store mirrors the exact schema, ranking formula, rate limits, and 5-report auto-hide behavior so every screen works immediately.
- **Confirmed — Language Gate Voice Playback**: Clicking `[Pidgin]` or `[English]` serves as the required user gesture to unlock audio (zero autoplay before click). The player attempts drop-in recordings first (`/audio/welcome-pcm.mp3` and `/audio/welcome-en.mp3`) and seamlessly falls back to browser Web Speech synthesis with live captions plus replay and mute controls.
- **Confirmed — Seeded Nigerian Workplace Reports**: Both the Supabase SQL seed script and the preview fallback include realistic sample reports across multiple Nigerian states (Lagos, FCT Abuja, Rivers, Oyo, Kano, Enugu, Ogun) covering all four salary statuses so ranking, state/LGA filters, reactions, and comments can be tested immediately.
- **Default Theme & Fonts**: Light mode (off-white paper `#F7F3EA` with Nigerian flag green `#008751` and ink black `#121212`) is the default with a manual Dark Mode toggle. Display, body, and stamp fonts (`Archivo Black`, `Public Sans`, `Caveat Brush`) are self-hosted via subsetted WOFF2 packages with `font-display: swap` so typography stays fast on 3G and works offline.

---

## 1. Overview & Core Concept

- **What It Does**: **No Go Area X** gives Nigerian workers a zero-account, anonymous public notice board to warn others about unpaid wages, late or reduced pay, and unsafe working conditions. Users choose English or Nigerian Pidgin, pick an anonymous nickname, and either browse/react/comment on ranked workplace reports or post their own experience via text or an automatically voice-disguised audio note.
- **Target Audience & Context**: Mid-range Android smartphone users across Nigeria navigating slow or expensive mobile data (3G/4G), alongside desktop readers. Every screen prioritizes low payload size, large 48px+ tap targets, offline shell caching, and immediate daylight readability.
- **Key Value**: Protects worker anonymity by design—no accounts, no emails, no IP/fingerprint tracking, client-side EXIF/GPS image stripping, and on-device Web Audio voice disguising before any byte leaves the phone—while surfacing high-signal reports via time-decayed community engagement.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Landing & 3D Hero**: Opens directly onto a bold green/danfo-yellow street-signage block featuring a lazy-loaded, matte clay-style 3D folded-arms figure ("I'm not taking this") paired with the uppercase headline *"SAY NO TO POOR SALARY AND WORKING ENVIRONMENT."* and a clear primary call to action. Low-end devices and `prefers-reduced-motion` users automatically receive a crisp custom hand-drawn SVG figure fallback.
2. **Language Gate (Gesture-Unlocked Voice)**: Prompts *"Do you want this page in Pidgin?"* with rectangular `[Pidgin]` and `[English]` tactile buttons. Persisting the selection immediately plays the mission voice line (*"Allow people know work environment we no dey safe"* / *"Let Nigerians know about unsafe working environment"*), showing live captions alongside replay and mute buttons.
3. **Anonymous Nickname Gate**: Captures a local session nickname (3–20 characters) accompanied by *"Never use your real name. Stay anonymous."* / *"Abeg, no use your real name."* Validation blocks profanity, phone/email strings, titles (`Mr`/`Mrs`/`Dr`), and obvious real-name patterns before establishing an anonymous Supabase session UID.
4. **3-Step Post Wizard (Autosaved Draft)**: Displays *"Step 1 of 3"* over a road-line dashed progress bar, autosaving progress locally so dropped connections never erase a draft:
   - **Step 1 — Where**: Optional company name, required location/address, State selector (all 36 states + FCT), dependent Local Government Area (LGA) dropdown covering all 774 Nigerian LGAs, and required job role.
   - **Step 2 — Pay**: Rubber-stamp salary status selector (`NO PAY`, `PAID LATE`, `PAID LESS`, `PAID`) plus optional monthly salary amount in Naira (`₦`).
   - **Step 3 — Story**: Optional photo attachment (max 5MB, canvas-compressed client-side with all EXIF/GPS metadata stripped) plus either a written story (50–2,000 characters) or a Voice Note (hard-capped at 2:00 with live timer, processed client-side through a Web Audio pitch-shift and formant disguise graph with mandatory preview and privacy notice). Requires checking the honest-experience consent box before publishing.
5. **Public Notice-Board Feed & Post Detail**: Displays pinned paper cards ordered by **Trending** (time-decayed engagement score) or **Latest**, filterable by State, LGA, and Salary Status, with cursor-based infinite scroll (plus a manual load-more button for unreliable networks). Opening a post shows the full text or disguised voice player, compressed attachment, live-updating thumbs-up button, report action, and anonymous comments led by a prominent *"Worked here too?"* / *"You don work here before? Talk your own."* prompt.
6. **Trust, Legal & Moderation (`/terms`, `/takedown`, `/admin`)**: A persistent legal disclaimer sits cleanly in the interface clarifying that posts are unverified personal experiences. Every post and comment includes a Report button (5 reports automatically hide a post pending review). A dedicated Takedown Request page lets affected parties request review, and a minimal `/admin` console behind Supabase moderator sign-in handles reviewing hidden/flagged posts, restoring or taking down entries, and resolving takedown requests.

### Visual Identity & Theme

- **Aesthetic Direction**: Hand-made Nigerian street notice board and Danfo/Lagos signage—warm, tactile, urgent, and unmistakably local. Strictly rejects SaaS templates, purple/blue gradients, glassmorphism, glowing blobs, pill badges, and stock icon packs.
- **Color Palette & Tokens**:
  - `--bg-paper`: `#F7F3EA` (dominant warm off-white paper canvas in light mode)
  - `--brand-green`: `#008751` (Nigerian flag green for primary structure, headers, and primary actions)
  - `--ink`: `#121212` (ink black for typography, crisp borders, and hard offset shadows)
  - `--accent-danfo`: `#FFC20E` (Danfo yellow reserved strictly for emphasis blocks and high-contrast signage accents paired with ink black text for WCAG AA contrast)
  - `--accent-danger`: `#D62828` (warning red reserved for unpaid/exploitative rubber stamps and report warnings)
  - **Dark Mode**: Switches canvas to `--ink` (`#121212`), cards to warm dark charcoal (`#1C1B18`), typography to paper-white (`#F7F3EA`), and border/shadow tokens to high-contrast light ink while preserving the green, yellow, and red accents.
- **Typography & Hierarchy**:
  - *Display & Stamps*: `Archivo Black` (uppercase, tight signage tracking for headlines, section titles, and salary stamps).
  - *Body & Forms*: `Public Sans` (warm humanist sans-serif at 15–16px with 1.55 line height and tabular numerals for Naira amounts, timers, and reaction counts).
  - *Annotations & Pins*: `Caveat Brush` (used sparingly for handwritten margin notes, tape labels, and *"Worked here too?"* callouts).
- **Custom Visual Grammar**:
  - Custom 15-icon hand-drawn SVG set with chunky `2.5px` strokes and slightly organic stroke caps (thumbs up, comment, report, mic, image, location pin, Naira `₦`, share, play/mute, back, close, filter, sun/moon, check, trash).
  - Thin repeating Ankara and Adire geometric SVG strip dividers (`< 2KB` each) separating major sections without cluttering backgrounds.
  - Pinned notice-board cards with thin ink borders, `4px 4px 0` hard offset shadows, masking-tape/pin accents, slight alternating tilt (`≤ 1deg`), and slightly rotated rubber-stamp salary badges.
  - Rectangular buttons (`4–6px` radius, `min-h-[48px]`, hard offset shadow, tactile press-down translation on tap). Left-aligned asymmetrical layouts that stay comfortable on 375px Android screens and expand cleanly to a 2-column notice board on desktop viewports.

### Interactive Feedback & Motion

- Purposeful, hardware-accelerated (`transform` / `opacity`) motion using Framer Motion with full `prefers-reduced-motion` support:
  - Rubber-stamp thump when salary status badges or stamps lock in.
  - Subtle card pin-drop entrance on feed load.
  - Crisp thumbs-up spring bounce on reaction toggle with instant optimistic count update.
  - Clear inline validation states, 3G-friendly skeleton cards, empty filter states, offline banner, and non-blocking confirmation toasts.

---

## 3. Key Product Decisions & Trade-Offs

- **On-Device Voice Disguise via Offline Web Audio Rendering**
  - *Chosen Approach*: Record audio locally via `MediaRecorder`, decode into an `AudioBuffer`, process through an `OfflineAudioContext` pipeline (playback-rate pitch shift + biquad formant resonance shaping + subtle compression/low-pass filter), and encode into a compact WAV/Opus blob before upload.
  - *Why*: Guarantees the user's raw, identifiable voice never leaves their phone and lets them listen to the exact disguised clip before deciding to post.
  - *Alternatives Considered*: Server-side voice transformation in an Edge Function was rejected because transmitting raw voice audio over the network breaks the core anonymity promise.

- **Client-Side Canvas Image Compression & EXIF/GPS Stripping**
  - *Chosen Approach*: Re-draw uploaded images onto an offscreen HTML5 Canvas (clamping max dimension to 1280px and exporting compressed JPEG/WebP under ~350KB) before uploading to a private Supabase Storage bucket.
  - *Why*: Re-encoding through Canvas mathematically discards all EXIF camera serial numbers and GPS coordinates while saving Nigerian mobile users megabytes of data on slow connections.
  - *Alternatives Considered*: Uploading originals and stripping EXIF on the server wastes user data and temporarily exposes location metadata in transit.

- **Lightweight Lazy-Loaded 3D Hero with Matte Clay Procedural Geometry**
  - *Chosen Approach*: Build the folded-arms character as a clean, multi-part procedural low-poly clay figure in React Three Fiber inside a lazily loaded chunk (`React.lazy` + `Suspense`), automatically switching to a bespoke hand-drawn SVG hero if the device prefers reduced motion, lacks WebGL, or signals `Save-Data` / slow 2G/3G mode.
  - *Why*: Keeps the initial JavaScript bundle lean for mid-range Android devices while delivering the exact tactile matte warm-brown clay figure on capable devices with zero external `.glb` download bloat.
  - *Alternatives Considered*: Bundling Three.js eagerly or loading multi-megabyte `.glb` models would blow past the 200KB initial JS budget on mobile data.

- **Direct Supabase Client + Transparent Preview Fallback**
  - *Chosen Approach*: Abstract all reads, writes, signed media URLs, realtime subscriptions, and admin actions behind a single typed data adapter that executes real Supabase calls whenever `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, and runs an identical schema-faithful local store pre-seeded with Nigerian reports when unconfigured.
  - *Why*: Delivers a real, production-ready Supabase architecture (complete with SQL migrations, RLS, ranking view/RPC, and Deno Edge Functions) without leaving the interactive preview blank before credentials are added.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture & Component Flow

```
┌───────────────────────────────────────────────────────────────────────────┐
│                   NO GO AREA X (PWA / Mobile-First SPA)                   │
│                                                                           │
│  ┌──────────────┐   ┌───────────────┐   ┌──────────────┐   ┌───────────┐ │
│  │ Landing +    │──▶│ Language Gate │──▶│ Nickname     │──▶│ Notice    │ │
│  │ Lazy 3D Hero │   │ (PCM / EN +   │   │ Gate (Local  │   │ Board     │ │
│  │ (R3F / SVG)  │   │ Voice Audio)  │   │ Anon ID)     │   │ Feed      │ │
│  └──────────────┘   └───────────────┘   └──────────────┘   └─────┬─────┘ │
│                                                                  │       │
│  ┌──────────────────────────┐     ┌──────────────────────────────▼─────┐ │
│  │ 3-Step Post Wizard       │     │ Post Detail & "Worked here too?"   │ │
│  │ • 36 States + 774 LGAs   │     │ • Thumbs-Up Realtime Counter       │ │
│  │ • Canvas EXIF Stripper   │     │ • Anonymous Comments + Nickname    │ │
│  │ • Web Audio Voice Masker │     │ • Report Modal (5-Report Auto-Hide)│ │
│  └─────────────┬────────────┘     └──────────────────┬─────────────────┘ │
│                │                                     │                   │
│  ┌─────────────▼─────────────────────────────────────▼─────────────────┐ │
│  │    Typed Data & Realtime Adapter  +  i18n (en / pcm)  +  PWA Shell  │ │
│  └──────────────────────────┬──────────────────────────┬───────────────┘ │
└─────────────────────────────┼──────────────────────────┼─────────────────┘
                              │ (Configured via .env)    │ (Unconfigured preview)
                              ▼                          ▼
┌─────────────────────────────────────────────┐  ┌─────────────────────────┐
│              SUPABASE BACKEND               │  │ Local Seeded Preview    │
│                                             │  │ Store (Mirrors Ranking, │
│  • Anonymous Auth (Per-Device UID, no PII)  │  │ Rate Limits, Auto-Hide) │
│  • Postgres: posts, comments, reactions,    │  └─────────────────────────┘
│    reports, takedown_requests               │
│  • Ranking View/RPC:                        │
│    (reactions + 2*comments)/(hrs + 2)^1.5   │
│  • RLS Policies + 5-Report Auto-Hide Trigger│
│  • Edge Functions (Rate Limit + Moderation) │
│  • Private Storage Buckets + Signed URLs    │
│  • Realtime (Live Reaction Count Broadcast) │
│  • Admin Route Auth (Moderator Review)      │
└─────────────────────────────────────────────┘
```

### Data Model & State

- **`posts`**: `id`, `author_uid` (Supabase anonymous UID), `nickname`, `company_name` (nullable), `location_address`, `state`, `lga`, `job_role`, `salary_status` (`paid` | `not_paid` | `paid_late` | `paid_less`), `monthly_salary_ngn` (nullable integer), `story_text` (nullable), `audio_path` (nullable private bucket key), `audio_duration_sec`, `image_path` (nullable private bucket key), `reactions_count`, `comments_count`, `reports_count`, `status` (`pending` | `published` | `hidden`), `created_at`.
- **`comments`**: `id`, `post_id`, `author_uid`, `nickname`, `body`, `reports_count`, `status` (`published` | `hidden`), `created_at`.
- **`reactions`**: `id`, `post_id`, `author_uid`, `created_at` with a unique constraint on `(post_id, author_uid)` so every anonymous device can toggle one thumbs-up per post.
- **`reports`**: `id`, `target_type` (`post` | `comment`), `target_id`, `reporter_uid`, `reason`, `details`, `created_at` — insert-only via RLS, with a Postgres trigger incrementing `reports_count` and setting `posts.status = 'hidden'` automatically once `reports_count >= 5`.
- **`takedown_requests`**: `id`, `post_id` (optional), `requester_role`, `contact_email`, `reason`, `status`, `created_at` — insert-only for public submissions, readable/resolvable only by authenticated admins.
- **Ranking View & Cursor Pagination**: A Postgres view/RPC computes `trending_score = (reactions_count + 2.0 * comments_count) / POWER((EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600.0) + 2.0, 1.5)` for published posts, supporting composite cursor pagination for both **Trending** and **Latest** tabs alongside State, LGA, and Salary Status indexes.

### Interactive Component & State Mapping

- **Language & Audio Controller**: Stores `lang` (`en` | `pcm`) in `localStorage`, drives the typed bilingual dictionary across all views, and coordinates the gesture-triggered audio playback, live caption display, replay, and mute toggle.
- **Session Identity & Theme State**: Initializes anonymous Supabase auth (`signInAnonymously()`), stores the validated nickname locally (editable with re-validation), and manages the light/dark class on `document.documentElement` with custom dark variant styling.
- **Post Wizard & Media Pipelines**: Maintains an autosaved draft object across Steps 1–3; validates Step 1 location + dependent 36-states/774-LGA dropdowns, Step 2 salary status + NGN formatting, and Step 3 text/voice + image stripping; runs the Web Audio voice disguiser and renders an interactive disguised-audio preview player prior to submission.
- **Feed, Filters & Realtime Sync**: Manages active tab (`trending` | `latest`), State/LGA/Salary filters, cursor pagination state, optimistic thumbs-up toggles with rollback on failure, and live reaction count updates via Supabase Realtime subscriptions.
- **Moderation, Legal & Admin Flow**: Handles post/comment reporting modals with instant visual confirmation, legal/takedown form submissions, and moderator sign-in on `/admin` to inspect flagged or hidden posts and approve/takedown content.

### Security, Privacy & Anonymity Safeguards

- **Zero PII Collection**: Anonymous sessions store only an opaque per-device UID and user-chosen nickname—no IP logging, device fingerprinting, email collection for regular users, or third-party tracking analytics.
- **Strict Boundary Validation & RLS**: Every Postgres table enforces Row Level Security (public reads restricted to `published` rows, inserts bound to `auth.uid()`, deletes restricted to own `author_uid`, reports insert-only, and admin updates gated by moderator role). Edge Functions enforce daily rate limits (3 posts/day, 20 comments/day) and filter profanity, phone numbers, and personal-name patterns before persistence.
- **Private Media & Client-Side Scrubbing**: Images are re-encoded on-device to strip EXIF/GPS metadata, voice notes are frequency- and formant-disguised before leaving the browser, and all media lives in private Storage buckets served via short-lived signed URLs with strict MIME and size caps.
