-- =============================================================================
-- No Go Area X — Sample Seed Data for Supabase (Optional Development Seed)
-- =============================================================================
-- Run this after creating at least one anonymous user in auth.users, or replace
-- the seed_uid variable with a real auth.users.id from your Supabase dashboard.

DO $$
DECLARE
  seed_uid uuid;
  post_lagos uuid := gen_random_uuid();
  post_abuja uuid := gen_random_uuid();
  post_ph uuid := gen_random_uuid();
  post_ibadan uuid := gen_random_uuid();
BEGIN
  SELECT id INTO seed_uid FROM auth.users LIMIT 1;
  IF seed_uid IS NULL THEN
    RAISE NOTICE 'No auth.users found yet. Sign in anonymously once in the app, then re-run seed.sql.';
    RETURN;
  END IF;

  INSERT INTO public.posts (
    id, author_uid, nickname, company_name, location_address, state, lga,
    job_role, salary_status, monthly_salary_ngn, story_type, story_text,
    reactions_count, comments_count, status, created_at
  ) VALUES
  (
    post_lagos, seed_uid, 'IkejaHustler', 'FastTrack Logistics Yard',
    'Oba Akran Avenue, near Guinness bus stop', 'Lagos', 'Ikeja',
    'Dispatch Rider & Warehouse Clerk', 'not_paid', 85000, 'text',
    'Three months straight with zero alert. Every Friday they promise Monday morning, and if you ask for transport money they deduct from the salary they have not even paid. The loading bay has no proper ventilation and two riders fainted from generator fumes last month.',
    34, 2, 'published', now() - interval '3 hours'
  ),
  (
    post_abuja, seed_uid, 'WuseSurvivor', 'Crown Crest Hospitality',
    'Aminu Kano Crescent, Wuse II', 'FCT - Abuja', 'Abuja Municipal Area Council',
    'Front Desk & Night Auditor', 'paid_less', 120000, 'text',
    'Offer letter clearly stated 120k monthly plus night shift allowance. First month they paid 78k claiming "training deduction", second month 82k with arbitrary lateness fines even when Abuja traffic was locked down. Zero HMO and 12-hour shifts six days a week.',
    27, 1, 'published', now() - interval '7 hours'
  ),
  (
    post_ph, seed_uid, 'GardenCityTech', NULL,
    'Trans-Amadi Industrial Layout, Plot 14', 'Rivers', 'Port Harcourt',
    'Electrical Maintenance Technician', 'paid_late', 150000, 'text',
    'Salary comes on the 18th of the following month if you are lucky. Worse still, they force technicians to climb wet scaffolding and work on live panels without insulated boots or harnesses. When we asked for safety gear, management told us plenty graduates are waiting outside.',
    41, 1, 'published', now() - interval '14 hours'
  ),
  (
    post_ibadan, seed_uid, 'BodijaCoder', 'Apex Digital Print Hub',
    'Ring Road, opposite Challenge junction', 'Oyo', 'Ibadan South-West',
    'Graphic Designer & Machine Operator', 'paid', 95000, 'text',
    'They actually pay on the 28th, which is why I marked Paid. However, the solvent ink room has zero exhaust fans and management locked the side door during peak print runs. Everyone leaves with splitting headaches every evening. Please inspect the room before accepting.',
    19, 1, 'published', now() - interval '22 hours'
  );

  INSERT INTO public.comments (post_id, author_uid, nickname, body, created_at) VALUES
  (post_lagos, seed_uid, 'AgegeMotor', 'Worked in that same Oba Akran yard in 2024. They still owe me 6 weeks pay. Run if they call you for interview.', now() - interval '2 hours'),
  (post_lagos, seed_uid, 'MainlandVoice', 'The generator exhaust next to the packing table is no joke. Glad someone finally put this on the board.', now() - interval '50 minutes'),
  (post_abuja, seed_uid, 'GwarinpaGirl', 'Same story at their Wuse II branch! Those fake lateness deductions eat half the salary before month end.', now() - interval '4 hours'),
  (post_ph, seed_uid, 'ElemeWelder', 'Trans-Amadi contractors treat PPE like luxury. No insulated gloves, no safety harness—pure no go area.', now() - interval '9 hours'),
  (post_ibadan, seed_uid, 'DugbePrinter', 'Paying on time does not cancel lung damage. Industrial solvent fumes need proper extraction.', now() - interval '11 hours');
END $$;
