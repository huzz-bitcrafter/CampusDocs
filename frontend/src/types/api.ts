export interface User {
  id: string;
  email: string;
  full_name: string;
  department?: string;
  semester?: string;
  default_chat_settings_json?: Record<string, unknown> | null;
  daily_flashcard_goal?: number;
  created_at: string;
}

export interface AuthResponse {
  user: User;
  access_token: string;
}

export type WorkspaceIconKey =
  | 'scroll'
  | 'satellite'
  | 'rocket'
  | 'matrix'
  | 'clapper'
  | 'circuit'
  | 'waveform'
  | 'sigma';

export type FeaturedCoverVariant = 'networks' | 'dbms' | 'dsp' | 'os';

export interface Space {
  id: string;
  user_id: string;
  name: string;
  description: string;
  icon: string | null;
  is_open: boolean;
  is_default: boolean;
  home_workspace_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type SpacePatch = Partial<Pick<Space, 'name' | 'description' | 'icon' | 'is_open' | 'is_default' | 'home_workspace_id' | 'sort_order'>>;
export type ProfilePatch = Partial<Pick<User, 'full_name' | 'department' | 'semester' | 'default_chat_settings_json' | 'daily_flashcard_goal'>>;
export type FileFilters = Partial<Record<'source_type' | 'status' | 'from_date' | 'to_date' | 'q', string>>;
export type LibraryFile = DocumentItem & {
  workspace_name: string;
  source_type: string;
  display_name: string | null;
  source_url: string | null;
};
export type PageType = 'document' | 'video' | 'notes' | 'quiz' | 'flashcards' | 'canvas' | 'slides';
export type NewPage = Pick<Workspace, 'name' | 'subject_code'> & Partial<Pick<Workspace,
  'description' | 'space_id' | 'parent_id' | 'page_type' | 'properties_json' | 'due_at' | 'sort_order'>>;

export interface Workspace {
  space_id?: string | null;
  parent_id?: string | null;
  sort_order?: number;
  page_type?: PageType;
  visibility?: 'private' | 'space' | 'shared';
  is_starred?: boolean;
  is_locked?: boolean;
  ai_enabled?: boolean;
  due_at?: string | null;
  properties_json?: Record<string, unknown>;
  last_opened_at?: string | null;
  id: string;
  user_id: string;
  name: string;
  subject_code: string;
  description: string;
  doc_count: number;
  max_docs: number;
  updated_at: string;
  created_at: string;
  icon?: WorkspaceIconKey;
  is_featured?: boolean;
  is_archived?: boolean;
  publisher?: string;
  cover_variant?: FeaturedCoverVariant;
  linked_workspace_id?: string;
  cover_image_url?: string | null;
  use_custom_summary?: boolean;
  custom_summary?: string | null;
}

export interface HomeSummary {
  recent: Workspace[];
  counts: { pages: number; spaces: number; files: number };
}

export type DocumentStatus =
  | 'pending'
  | 'extracting'
  | 'indexing'
  | 'ready'
  | 'low_quality_warning'
  | 'failed';

export type DocumentErrorCode =
  | 'PDF_ENCRYPTED'
  | 'PDF_SCANNED_NO_TEXT'
  | 'TEXT_EMPTY'
  | 'INVALID_TEXT'
  | 'TEXT_EXTRACTION_FAILED'
  | 'PDF_EMPTY'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'FILE_TOO_LARGE'
  | 'WORKSPACE_LIMIT_REACHED';

export interface SourceRange {
  page_start?: number;
  page_end?: number;
  start_sec?: number;
  end_sec?: number;
}

export interface SourceSegment {
  id: string;
  workspace_id: string;
  document_id: string;
  segment_kind: 'transcript' | 'chapter';
  start_sec: number;
  end_sec: number;
  title: string | null;
  text: string;
  summary: string | null;
  sort_order: number;
}

export interface SourcePatch {
  display_name?: string | null;
  scope_range_json?: SourceRange | null;
}

export interface DocumentItem {
  external_id?: string | null;
  duration_seconds?: number | null;
  scope_range_json?: SourceRange | null;
  source_type?: string;
  display_name?: string | null;
  source_url?: string | null;
  id: string;
  workspace_id: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number;
  status: DocumentStatus;
  indexing_progress?: number;
  is_selected: boolean;
  error_code: DocumentErrorCode | null;
  error_message: string | null;
  chunk_count: number;
  created_at: string;
  indexed_at: string | null;
}

export interface AcademicPageParagraph {
  id: string;
  heading?: string;
  text: string;
  isCallout?: boolean;
  diagramLines?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface DocumentPageContent {
  document_id: string;
  file_name: string;
  page_number: number;
  total_pages: number;
  section_title: string;
  course_header: string;
  quality_flag: 'ok' | 'sparse';
  cleaned_text: string;
  paragraphs: AcademicPageParagraph[];
}

export type ChatMode = 'sources' | 'web' | 'hybrid' | 'general';

export type GroundingStatus =
  | 'sources_only'
  | 'web_only'
  | 'sources_and_web'
  | 'general_fallback'
  | 'web_no_results';

export interface ChatModelOption {
  id: string;
  label: string;
}

export interface ChatSettings {
  role: 'default' | 'learning_guide' | 'concise_tutor' | 'custom';
  length: 'default' | 'shorter' | 'longer';
  custom_instructions: string;
}

export interface WebCitation {
  index: number;
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

export interface ConversationUpdate {
  title?: string;
  chat_mode?: ChatMode;
  model_name?: string | null;
  chat_settings_json?: ChatSettings;
}

export interface Conversation {
  id: string;
  workspace_id: string;
  title: string;
  chat_mode?: ChatMode;
  model_name?: string | null;
  chat_settings_json?: ChatSettings;
  created_at: string;
  updated_at: string;
}

export interface Citation {
  source_type?: string | null;
  start_sec?: number | null;
  end_sec?: number | null;
  index: number;
  document_id: string;
  file_name: string;
  page_number: number;
  chunk_id: string;
  paragraph_id?: string;
  excerpt: string;
  score: number;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  input_mode: 'text' | 'voice';
  chat_mode?: ChatMode;
  grounding_status?: GroundingStatus | null;
  content: string;
  citations: Citation[];
  web_citations?: WebCitation[];
  search_queries?: string[];
  mentioned_doc_ids?: string[];
  model_name?: string | null;
  insufficient_evidence: boolean;
  cached?: boolean;
  helpful?: 'up' | 'down' | null;
  audio_overview?: AudioOverviewPayload | null;
  created_at: string;
}

export interface QuerySelectedContext {
  document_id: string;
  file_name: string;
  page_number: number;
  excerpt: string;
  action?: 'Explain' | 'Summarise' | 'Key Points';
}

export interface QueryRequest {
  question: string;
  input_mode: 'text' | 'voice';
  selected_context?: QuerySelectedContext;
  chat_mode?: ChatMode;
  model_name?: string | null;
  chat_settings?: ChatSettings;
  mentioned_document_ids?: string[];
  source_ranges?: Record<string, SourceRange>;
}

export interface QueryResponse {
  user_message: Message;
  assistant_message: Message;
  cached: boolean;
}

export interface AudioVoice {
  id: string;
  label: string;
}

export interface AudioVoices {
  voices: AudioVoice[];
  default_voice_id: string | null;
}

export interface AudioOverviewPayload {
  artifact_id: string;
  message_id: string | null;
  voice_id?: string | null;
  voice_version?: string | null;
  status?: MediaArtifactStatus;
  script_text: string;
  duration_estimate_sec: number;
  source_count: number;
  cached: boolean;
  created_at: string;
}

export type NoteKind = 'note' | 'summary' | 'study_guide' | 'briefing_doc' | 'faq';
export type SummaryLengthPreset = 'brief' | 'standard' | 'detailed' | 'custom';

export interface NoteBlock {
  id?: string;
  type:
    | 'paragraph'
    | 'h1'
    | 'h2'
    | 'h3'
    | 'bullet'
    | 'todo'
    | 'callout'
    | 'quote'
    | 'table'
    | 'divider'
    | 'accordion'
    | 'toc'
    | 'source_ref';
  text?: string;
  title?: string;
  checked?: boolean;
  rows?: string[][];
}

export interface StudyNote {
  id: string;
  workspace_id: string;
  note_kind: NoteKind;
  title: string;
  blocks_json: NoteBlock[];
  markdown_mirror: string;
  citations_json: Citation[];
  generation_config_json: Record<string, unknown>;
  version_group_id: string | null;
  version_number: number;
  status: 'generating' | 'ready' | 'failed';
  error_message: string | null;
  indexed_document_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudyNoteCreate {
  title: string;
  note_kind?: NoteKind;
  blocks_json?: NoteBlock[];
  markdown?: string;
  citations_json?: Citation[];
}

export interface StudyNoteUpdate {
  title?: string;
  blocks_json?: NoteBlock[];
  markdown?: string;
}

export interface SummaryGenerateRequest {
  title?: string;
  length_preset?: SummaryLengthPreset;
  custom_words?: number;
  focus?: string;
  source_ranges?: Record<string, SourceRange>;
  version_group_id?: string;
}

export type MediaArtifactStatus = 'pending' | 'generating' | 'ready' | 'failed';
export type VideoPipelineStep = 'storyboard' | 'slides' | 'narration' | 'ffmpeg_mp4' | 'done';

export interface StoryboardSlide {
  slide_number: number;
  title: string;
  subtitle?: string;
  bullets: string[];
  caption: string;
  narration_script: string;
  duration_sec: number;
  is_attribution_slide?: boolean;
  cited_sources: { file_name: string; page_number: number }[];
}

export interface MediaArtifact {
  id: string;
  voice_id?: string | null;
  voice_version?: string | null;
  workspace_id: string;
  message_id: string | null;
  artifact_type: 'audio_overview' | 'explainer_video';
  topic: string;
  status: MediaArtifactStatus;
  pipeline_step: VideoPipelineStep;
  duration_seconds: number;
  citations: Citation[];
  storyboard: StoryboardSlide[];
  download_url: string | null;
  error_message: string | null;
  created_at: string;
}

export interface QuotaSnapshot {
  model: string;
  tier: 'Free Tier';
  rpm_used: number;
  rpm_limit: number;
  rpd_used: number;
  rpd_limit: number;
  tpm_used: number;
  tpm_limit: number;
  cache_hit_rate: number;
  last_429_at: string | null;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  db: 'connected' | 'mock';
  chroma: 'connected' | 'mock';
  ffmpeg: 'available' | 'simulated';
  gemini_configured: boolean;
  mode: 'mock' | 'live';
}

export interface AppErrorDetail {
  code:
    | 'AUTH_UNAUTHORIZED'
    | 'WORKSPACE_FORBIDDEN'
    | 'WORKSPACE_LIMIT_REACHED'
    | 'UNSUPPORTED_FILE_TYPE'
    | 'FILE_TOO_LARGE'
    | 'PDF_ENCRYPTED'
    | 'TEXT_EMPTY'
  | 'INVALID_TEXT'
  | 'TEXT_EXTRACTION_FAILED'
  | 'PDF_EMPTY'
    | 'PDF_SCANNED_NO_TEXT'
    | 'NO_ACTIVE_SOURCES'
    | 'GEMINI_RATE_LIMITED'
    | 'GEMINI_UPSTREAM_ERROR'
    | 'VIDEO_FFMPEG_FAILED'
    | 'MEDIA_NOT_FOUND'
    | 'MEDIA_GENERATION_FAILED'
    | 'INSUFFICIENT_EVIDENCE'
    | 'SPACE_NOT_FOUND'
    | 'WORKSPACE_LOCKED'
    | 'AI_DISABLED'
    | 'VALIDATION_ERROR'
    | 'TRANSCRIPT_UNAVAILABLE'
    | 'INVALID_URL'
    | 'SOURCE_UNREACHABLE'
    | 'CONTENT_TOO_SHORT'
    | 'NETWORK_ERROR';
  message: string;
  details?: Record<string, unknown>;
}

export interface AppErrorPayload {
  error: AppErrorDetail;
}

export class CampusDocsApiError extends Error {
  public readonly code: AppErrorDetail['code'];
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(payload: AppErrorDetail, status = 400) {
    super(payload.message);
    this.name = 'CampusDocsApiError';
    this.code = payload.code;
    this.status = status;
    this.details = payload.details;
  }
}

export interface UploadRejection {
  filename: string;
  error_code: DocumentErrorCode;
  error_message: string;
}

export interface UploadResponse {
  uploaded: DocumentItem[];
  rejected: UploadRejection[];
}

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'unsupported';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}
