export type Language = 'en' | 'pcm';

export type SalaryStatus = 'paid' | 'not_paid' | 'paid_late' | 'paid_less';

export type PostStatus = 'pending' | 'published' | 'hidden';

export type StoryType = 'text' | 'voice';

export type FeedSort = 'trending' | 'latest';

export type ReportReason =
  | 'personal_info'
  | 'defamation'
  | 'hate_or_abuse'
  | 'spam'
  | 'false_report'
  | 'other';

export interface Post {
  id: string;
  author_uid: string;
  nickname: string;
  company_name: string | null;
  location_address: string;
  state: string;
  lga: string;
  job_role: string;
  salary_status: SalaryStatus;
  monthly_salary_ngn: number | null;
  story_type: StoryType;
  story_text: string | null;
  audio_path: string | null;
  audio_url?: string | null;
  audio_duration_sec: number | null;
  image_path: string | null;
  image_url?: string | null;
  reactions_count: number;
  comments_count: number;
  reports_count: number;
  status: PostStatus;
  created_at: string;
  edited_at?: string | null;
  trending_score?: number;
  user_has_reacted?: boolean;
}

export interface Comment {
  id: string;
  post_id: string;
  author_uid: string;
  nickname: string;
  body: string;
  reports_count: number;
  status: 'published' | 'hidden';
  created_at: string;
}

export interface ReportPayload {
  target_type: 'post' | 'comment';
  target_id: string;
  reason: ReportReason;
  details?: string;
}

export interface TakedownRequest {
  id: string;
  post_reference: string | null;
  requester_name: string;
  contact_email: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  created_at: string;
}

export interface PostDraft {
  step: 1 | 2 | 3;
  company_name: string;
  location_address: string;
  state: string;
  lga: string;
  job_role: string;
  salary_status: SalaryStatus | '';
  monthly_salary_ngn: string;
  story_type: StoryType;
  story_text: string;
  consent_checked: boolean;
}

export interface FeedFilters {
  sort: FeedSort;
  state: string;
  lga: string;
  salary_status: SalaryStatus | '';
  search: string;
}

export interface FeedCursor {
  score?: number;
  created_at: string;
  id: string;
  offset?: number;
}

export type AppRoute =
  | 'landing'
  | 'language'
  | 'nickname'
  | 'feed'
  | 'wizard'
  | 'post'
  | 'terms'
  | 'privacy'
  | 'contact'
  | 'takedown'
  | 'admin';

export interface DailyVisitStat {
  visit_date: string; // YYYY-MM-DD
  unique_visitors: number;
  page_views: number;
}

export interface UserPostCountStat {
  author_uid: string;
  nickname: string;
  post_count: number;
  latest_post_at: string;
}

export interface StateCountStat {
  state: string;
  count: number;
}

export interface AdminCustomStat {
  id: string;
  label: string;
  value: string;
  note?: string;
  created_at: string;
}

export interface AdminDashboardStats {
  total_visitors: number;
  today_visitors: number;
  yesterday_visitors: number;
  total_page_views: number;
  daily_visits: DailyVisitStat[];
  total_users: number;
  total_posts: number;
  published_posts: number;
  hidden_posts: number;
  pending_posts: number;
  posts_today: number;
  posts_last_7_days: number;
  total_comments: number;
  total_reactions: number;
  total_reports: number;
  voice_posts_count: number;
  text_posts_count: number;
  photo_posts_count: number;
  auto_hidden_posts_count: number;
  avg_monthly_salary_ngn: number | null;
  open_takedowns: number;
  resolved_takedowns: number;
  salary_breakdown: Record<SalaryStatus, number>;
  top_states: StateCountStat[];
  user_post_counts: UserPostCountStat[];
  rpc_available: boolean;
}
