-- =============================================================================
-- No Go Area X — Production Feed Seed: 10 workplace stories + 5 comments
-- =============================================================================
-- The live feed reads from Supabase, so run this in the SQL Editor
-- (Dashboard -> SQL Editor -> New query -> paste -> Run) to populate it.
--
-- Safe to re-run: every row uses a fixed UUID with ON CONFLICT DO NOTHING, so
-- running it twice will not duplicate anything.
--
-- Notes:
--   * posts.author_uid has a foreign key to auth.users(id). If the project has
--     no users yet, the script creates one placeholder author that CANNOT be
--     signed into (empty password hash). Do not delete that user afterwards --
--     auth.users rows cascade-delete the posts attributed to them.
--   * posts.comments_count is maintained by the sync_post_comments_count trigger,
--     so the posts below are inserted with comments_count = 0 and the trigger
--     increments them as the comments land.
--   * reactions_count is written directly (no reaction rows are created), so the
--     trend counters look alive from the first page load.

DO $$
DECLARE
  seed_uid uuid;
BEGIN
  -- ---------------------------------------------------------------------------
  -- 1. Make sure we have an author to attribute the stories to
  -- ---------------------------------------------------------------------------
  SELECT id INTO seed_uid FROM auth.users ORDER BY created_at ASC LIMIT 1;

  IF seed_uid IS NULL THEN
    BEGIN
      seed_uid := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, created_at, updated_at,
        raw_app_meta_data, raw_user_meta_data, is_sso_user
      ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        seed_uid,
        'authenticated',
        'authenticated',
        'seed-author@nogoareax.local',
        '',                       -- empty hash = this account can never sign in
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('sub', seed_uid, 'provider', 'email'),
        false
      );
      RAISE NOTICE 'Created placeholder seed author % in auth.users.', seed_uid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Could not create a placeholder author in auth.users (%). Open the app once so an anonymous user exists, then re-run this script.', SQLERRM;
    END;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 2. The 10 stories (mirrors src/data/seedPosts.ts)
  -- ---------------------------------------------------------------------------
  INSERT INTO public.posts (
    id, author_uid, nickname, company_name, location_address, state, lga,
    job_role, salary_status, monthly_salary_ngn, story_type, story_text,
    audio_path, audio_duration_sec, image_path,
    reactions_count, comments_count, reports_count, status, created_at
  ) VALUES
  (
    '74060929-e3b4-4399-b8d7-acb349debaf8', seed_uid, 'KadunaRider12', 'Sahel Cold Haulage Ltd',
    'Tudun Wada Road, beside Sabon Gari market gate', 'Kaduna', 'Kaduna North',
    'Long-Distance Delivery Driver', 'not_paid', 110000, 'text',
    'Five months, zero alert. They collect the freight cash at the gate and tell us to hold on while the boss travels. I have bought diesel with my own money on three trips from Kaduna to Lagos and nobody has refunded a kobo. We sleep in the truck cabin at parks because there is no lodging allowance.',
    NULL, NULL, NULL, 67, 0, 0, 'published', now() - interval '44 hours'
  ),
  (
    '5ec48da2-7633-4eba-acd8-e345517d6cf3', seed_uid, 'UghelliSiteHand', 'Northbridge Energy Services',
    'Ekredjelwu Road, near Otor-Ogor junction', 'Delta', 'Ughelli North',
    'Rig Support Handyman', 'paid_late', 130000, 'text',
    'Salary lands six weeks late every single cycle and there is no overtime line on the payslip even though we do 12-hour shifts on the flow line. Last month a compressor hose burst beside me and management still had us on deck with no gas detector, no gloves and no emergency drill. One slip here and nobody will answer for you.',
    NULL, NULL, NULL, 58, 0, 0, 'published', now() - interval '52 hours'
  ),
  (
    '21f7e1d6-ae2a-49f7-b68c-2c6ae3b09f2b', seed_uid, 'OnitshaTrader', 'Chinemere Electronics Plaza',
    'Building Materials Market, Shop B14, Owerri Road', 'Anambra', 'Onitsha North',
    'Sales Assistant & Store Keeper', 'paid_less', 60000, 'text',
    'We agreed on ₦60,000, but every month shop upkeep and loading fee chop it down to about ₦41,000. Work runs from 7am to 8pm, seven days a week, with no rest day and no overtime. The owner takes our phones during opening hours so you cannot even look for another job while standing behind the counter.',
    NULL, NULL, NULL, 74, 0, 0, 'published', now() - interval '60 hours'
  ),
  (
    '080be849-e49a-4272-a176-b7575b82cc24', seed_uid, 'JosNorthChef', 'Hilltop Bites Restaurant',
    'Joseph Gomwalk Road, opposite the Secretariat', 'Plateau', 'Jos North',
    'Kitchen Assistant', 'not_paid', 45000, 'text',
    'Two months deep and still no pay, while the kitchen extractor has been dead since January so the whole grill area fills with smoke every evening. They stopped buying gloves and sanitizer until sales pick up, and the back door is blocked by stacked crates. Please check the fire exit before you sign anything.',
    NULL, NULL, NULL, 46, 0, 0, 'published', now() - interval '70 hours'
  ),
  (
    'dd217e32-4de4-4ec4-b7cf-f2784cac4d33', seed_uid, 'AkureBookshop', 'Folasade Books & Stationery',
    'Oda Road, Akure, near the shopping complex', 'Ondo', 'Akure North',
    'Bookshop Attendant', 'paid_late', 55000, 'text',
    'Pay always arrives on the 25th of the following month, so you are always one month behind on rent. During stocktaking they lock us inside the shop overnight with no extra pay and no meal, and any book found missing is deducted from whoever was on duty that day.',
    NULL, NULL, NULL, 39, 0, 0, 'published', now() - interval '80 hours'
  ),
  (
    'effd51bb-1077-4de6-8ddf-b87d2ef7ec59', seed_uid, 'AbaShoeMaker', 'Ariaria Footworks Ltd',
    'Aba Stadium Road, Ariaria International Market', 'Abia', 'Aba North',
    'Shoe Pattern Cutter', 'paid_less', 75000, 'text',
    'We were promised ₦75,000 plus a production bonus, but wastage charges are shared across the whole cutting line every week and take home is around ₦52,000. Nobody supplies dust masks while we cut solvents and rubber all day, and two guys already left complaining of burning eyes and chest pain.',
    NULL, NULL, NULL, 82, 0, 0, 'published', now() - interval '95 hours'
  ),
  (
    '9ee4f3a7-7945-4d08-8354-af30cd5f4f41', seed_uid, 'SokotoTextile', 'Sokoto Rima Weaving Works',
    'Kalambaina Road, Industrial Layout, Block C', 'Sokoto', 'Sokoto North',
    'Loom Operator', 'not_paid', 50000, 'text',
    'Three months of wages are still hanging and the manager keeps saying the order has not cleared. The looms run loud enough to make your ears ring and no ear plugs are issued, yet supervisors still write you down for absent if you step out for five minutes to catch your breath.',
    NULL, NULL, NULL, 51, 0, 0, 'published', now() - interval '110 hours'
  ),
  (
    'e878df94-3011-4e80-a53a-947a158b4be9', seed_uid, 'KatsinaMechanic', 'Yardula Auto Fix',
    'Katsina-Kano Road, by Dandali junction', 'Katsina', 'Katsina',
    'Apprentice Mechanic', 'not_paid', 25000, 'text',
    'Two years of serving and the only money I ever saw was ₦5,000 at Christmas. The master deducts from me every time a spanner goes missing, cars go up on worn-out rubber jack stands, and there is no gloves or eye protection when we drain hot oil. One collapse and it is my body under the car.',
    NULL, NULL, NULL, 96, 0, 0, 'published', now() - interval '130 hours'
  ),
  (
    '9b659c59-7050-4eee-a9b2-94dd77f4cc9c', seed_uid, 'MakurdiFarmer', 'Agbeke Agro Estates',
    'Gboko Road, farm gate near Wurukum', 'Benue', 'Makurdi',
    'Field Supervisor', 'paid_late', 80000, 'text',
    'Half the month they pay you in cassava or maize instead of cash and call it advance from the farm. Spraying teams go into the fields with bare hands and no respirators, and I came down with malaria twice in one season while the clinic allowance was never paid. Late pay, unsafe chemicals, zero HMO.',
    NULL, NULL, NULL, 43, 0, 0, 'published', now() - interval '150 hours'
  ),
  (
    '59771c1e-c614-45d4-b627-cb391ef04b25', seed_uid, 'OredoBarber', 'Sharp Line Barbing Salon',
    'Sapele Road, opposite Ring Road junction', 'Edo', 'Oredo',
    'Senior Barber', 'paid_late', 65000, 'text',
    'Pay is commission based and the owner always forgets part of the haircut count at the end of the month. We buy our own blades and pay for clippers servicing, work from 8am till 10pm with no closing day, and there is no staff restroom so you keep using the filling station down the road. Agree your percentage in writing before you start.',
    NULL, NULL, NULL, 62, 0, 0, 'published', now() - interval '170 hours'
  )
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 3. Comments (each one bumps its post's comments_count via trigger)
  -- ---------------------------------------------------------------------------
  INSERT INTO public.comments (id, post_id, author_uid, nickname, body, created_at) VALUES
  (
    '72b414c6-4fb0-49ab-8c54-c86ba52d98e8',
    '74060929-e3b4-4399-b8d7-acb349debaf8', seed_uid, 'ZariaRoadHaul',
    'They owe my brother too from the Kano run. Never take a loading job without a written rate sheet.',
    now() - interval '38 hours'
  ),
  (
    'f95d20bc-49f6-4edd-b2ab-cd9e786e121e',
    '21f7e1d6-ae2a-49f7-b68c-2c6ae3b09f2b', seed_uid, 'OgutaRoadBoy',
    'Collecting staff phones during opening hours is wrong and they know it. Shop owners in that market do it a lot.',
    now() - interval '55 hours'
  ),
  (
    'f86e01e4-1083-4cec-95e9-fe586b46d4ec',
    'effd51bb-1077-4de6-8ddf-b87d2ef7ec59', seed_uid, 'UrattaBoy',
    'Ariaria cutting lines have no extraction fans at all. My uncle left after his eyes swelled up for a week.',
    now() - interval '88 hours'
  ),
  (
    'aa2a04a9-c490-4027-8000-e9f4ec057fc1',
    'e878df94-3011-4e80-a53a-947a158b4be9', seed_uid, 'DandaliYouth',
    'Serving two years for 5k at Christmas is slavery with a toolbox. Make this reach every apprentice on that road.',
    now() - interval '120 hours'
  ),
  (
    'fc8c4023-0457-403f-8708-c77450ec4cbc',
    '59771c1e-c614-45d4-b627-cb391ef04b25', seed_uid, 'RingRoadCuts',
    'Commission barbers in Benin get shortchanged every last Friday. Agree your percentages in writing before day one.',
    now() - interval '160 hours'
  )
  ON CONFLICT (id) DO NOTHING;

  RAISE NOTICE 'Seed complete: 10 stories and 5 comments are live on the feed.';
END $$;
