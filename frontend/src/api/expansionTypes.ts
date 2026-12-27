export type JsonObject = Record<string, unknown>;
export interface CalendarEvent {
  id: string;
  owner_id: string;
  workspace_id: string | null;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  created_at: string;
  updated_at: string;
}
export interface CalendarEventCreate {
  title: string;
  description?: string;
  workspace_id?: string | null;
  starts_at: string;
  ends_at: string;
  all_day?: boolean;
  invitee_emails?: string[];
}
export type CalendarEventUpdate = Partial<Omit<CalendarEventCreate, 'workspace_id' | 'invitee_emails'>>;
export interface DueItem {
  kind: string;
  id: string;
  workspace_id: string;
  title: string;
  due_at: string;
}
export interface DueFeed {
  days: number;
  items: DueItem[];
}
export interface CalendarItems {
  events: Array<
    Pick<CalendarEvent, 'id' | 'title' | 'starts_at' | 'ends_at' | 'all_day'> & { kind: string }
  >;
  due_items: DueItem[];
}
export interface CanvasDoc {
  id: string;
  workspace_id: string;
  title: string;
  nodes_json: JsonObject[];
  edges_json: JsonObject[];
  viewport_json: JsonObject;
  version: number;
  created_at: string;
  updated_at: string;
}
export interface CanvasCreate {
  title?: string;
  nodes_json?: JsonObject[];
  edges_json?: JsonObject[];
  viewport_json?: JsonObject;
}
export type CanvasUpdate = CanvasCreate & { version: number };
export interface Channel {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  is_locked: boolean;
  created_at: string;
}
export interface ChannelMessage {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
}
export interface ShareLink {
  id: string;
  workspace_id: string;
  slug: string;
  permission: 'view' | 'comment' | 'edit';
  is_enabled: boolean;
  expires_at: string | null;
  created_at: string;
}
export interface ShareCreate {
  permission?: ShareLink['permission'];
  expires_at?: string | null;
}
export interface PublicSnapshot {
  slug: string;
  permission: ShareLink['permission'];
  title: string;
  subject_code: string;
  notes: Array<{ title: string; note_kind: string; markdown: string }>;
}
export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}
export interface SearchHit {
  kind: string;
  id: string;
  workspace_id: string;
  title: string;
  snippet: string;
  document_id?: string;
  conversation_id?: string;
  deck_id?: string;
  page_number?: number;
  start_sec?: number;
}
export interface SearchResponse {
  query: string;
  results: SearchHit[];
}
export interface Translation {
  translated_text: string;
  target_language: string;
  cached: boolean;
}
export interface HuddleStatus {
  workspace_id: string;
  webrtc_configured: boolean;
  message: string;
  active_session_id: string | null;
}
export interface FlashcardDeck {
  id: string;
  workspace_id: string;
  title: string;
  description: string;
  due_at: string | null;
  card_count: number;
  due_count: number;
  status: string;
  created_at: string;
  updated_at: string;
}
export interface Flashcard {
  id: string;
  deck_id: string;
  workspace_id: string;
  card_type: 'basic' | 'cloze';
  front: string;
  back: string;
  explanation: string;
  citations_json: JsonObject[];
  tags_json: string[];
  state: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  bucket: string;
  due_at: string;
  last_reviewed_at: string | null;
  created_at: string;
}
export interface FlashcardCreate {
  card_type?: Flashcard['card_type'];
  front: string;
  back: string;
  explanation?: string;
  tags?: string[];
}
export interface FlashcardStats {
  daily_goal: number;
  reviewed_today: number;
  streak_days: number;
  due_now: number;
  buckets: Record<string, number>;
  heatmap: Record<string, number>;
}
export interface FlashcardGenerate {
  title?: string;
  card_count?: number;
  card_type?: 'basic' | 'cloze' | 'mixed';
  difficulty?: 'easy' | 'medium' | 'hard';
  focus?: string;
}
export interface Quiz {
  id: string;
  workspace_id: string;
  title: string;
  difficulty: string;
  question_type: string;
  time_limit_sec: number | null;
  due_at: string | null;
  question_count: number;
  status: string;
  created_at: string;
  updated_at: string;
}
export interface QuizCreate {
  title: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  question_type?: 'mcq' | 'true_false' | 'both';
  time_limit_sec?: number | null;
  due_at?: string | null;
}
export interface QuizGenerate extends Omit<QuizCreate, 'title'> {
  title?: string;
  question_count?: number;
  focus?: string;
}
export interface QuizQuestion {
  id: string;
  quiz_id: string;
  sort_order: number;
  qtype: 'mcq' | 'true_false';
  prompt: string;
  options_json: string[];
  correct_index: number;
  hint: string;
  explanation: string;
  citations_json: JsonObject[];
}
export interface QuizQuestionCreate {
  qtype?: QuizQuestion['qtype'];
  prompt: string;
  options: string[];
  correct_index: number;
  hint?: string;
  explanation?: string;
}
export interface QuizAttempt {
  id: string;
  quiz_id: string;
  answers_json: Record<string, number>;
  score_correct: number;
  score_total: number;
  score_pct: number;
  missed_question_ids_json: string[];
  submitted_at: string | null;
  created_at: string;
}
export interface Slide {
  title?: string;
  bullets?: string[];
  layout_variant?: string;
  [key: string]: unknown;
}
export interface SlideDeck {
  id: string;
  workspace_id: string;
  title: string;
  theme_key: 'slate' | 'academic_light' | 'midnight' | 'editorial';
  slides_json: Slide[];
  citations_json: JsonObject[];
  media_artifact_id: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}
export interface SlideDeckCreate {
  title: string;
  theme_key?: SlideDeck['theme_key'];
  slides_json?: Slide[];
}
