export interface User {
  id: number;
  full_name: string;
  email: string;
  is_demo: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface UserProfile {
  id: number;
  user_id: number;
  resume_filename: string | null;
  has_resume: boolean;
  school_short_name: string | null;
  hometown: string | null;
  short_bio: string | null;
  education: string[];
  past_companies: string[];
  skills: string[];
  interests: string[];
  target_roles: string[];
  preferred_cities: string[];
  preferred_stages: string[];
  updated_at: string;
}

export interface MatchReason {
  category: string;
  label: string;
  user_fact: string;
  founder_fact: string;
  weight: number;
}

export interface FounderSummary {
  id: number;
  rank: number;
  name: string;
  role: string;
  company: string;
  company_domain: string;
  sector: string;
  stage: string;
  city: string;
  company_one_liner: string;
  funding_info: string;
  match_score: number;
  semantic_score: number;
  structured_score: number;
  primary_connection: string;
  match_reasons: MatchReason[];
  outreach_status: string | null;
}

export interface FounderDetail extends FounderSummary {
  website: string;
  linkedin_url: string | null;
  education: string[];
  past_companies: string[];
  skills_and_focus: string[];
  bio: string;
  recent_signal: string;
  email_pattern_hint: string;
}

export interface EmailPatternCandidate {
  email: string;
  pattern: string;
  confidence: number;
}

export interface EmailIntel {
  founder_id: number;
  founder_name: string;
  company: string;
  domain: string;
  mx_valid: boolean;
  mx_records: string[];
  email_provider: string;
  candidates: EmailPatternCandidate[];
  verification_notes: string;
  cost_per_1000_estimate: string;
}

export interface CostComparison {
  actual_api_cost_usd: number;
  commercial_llm_equivalent_usd: number;
  savings_usd: number;
  savings_percent: number;
  projected_1000_founders_ours_usd: number;
  projected_1000_founders_commercial_usd: number;
  baseline_model_reference: string;
}

export interface RAGTelemetry {
  embedding_model: string;
  embedding_dimensions: number;
  vector_store: string;
  pgvector_enabled: boolean;
  cache_hit: boolean;
  retrieval_latency_ms: number;
  raw_context_tokens: number;
  pruned_fact_tokens: number;
  tokens_saved: number;
  token_compression_percent: number;
  hallucination_guardrail_score: number;
  cost_comparison: CostComparison;
}

export interface TelemetrySummary {
  pgvector_enabled: boolean;
  vector_store: string;
  embedding_model: string;
  embedding_dimensions: number;
  founders_indexed: number;
  total_drafts_generated: number;
  total_raw_tokens_avoided: number;
  total_pruned_tokens_used: number;
  avg_compression_percent: number;
  total_actual_cost_usd: number;
  total_commercial_equivalent_usd: number;
  projected_savings_per_1000_founders_usd: number;
}

export type ToneType = 'builder' | 'direct' | 'warm';
export type OutreachStatus = 'draft' | 'test_sent' | 'replied' | 'follow_up' | 'interview' | 'closed';

export interface AntiAIReport {
  enabled: boolean;
  ai_tells_removed: string[];
  em_dashes_removed: number;
  cliches_replaced: number;
  human_naturalness_score: number;
}

export interface DraftResponse {
  founder_id: number;
  tone: ToneType;
  subject: string;
  body: string;
  highlighted_spans: string[];
  grounded_facts: MatchReason[];
  generation_engine: string;
  word_count: number;
  rag_telemetry: RAGTelemetry;
  anti_ai_report: AntiAIReport;
}

export interface OutreachRecord {
  id: number;
  founder_id: number;
  founder_name: string;
  founder_role: string;
  company: string;
  sector: string;
  city: string;
  status: OutreachStatus;
  tone: string;
  subject: string;
  body: string;
  grounded_facts: MatchReason[];
  generation_engine: string;
  test_recipient_email: string | null;
  preview_url: string | null;
  notes: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FilterOptions {
  sectors: string[];
  stages: string[];
  cities: string[];
  total_founders: number;
}

export interface EmbeddingPoint {
  id: number;
  rank: number;
  name: string;
  role: string;
  company: string;
  sector: string;
  stage: string;
  city: string;
  match_score: number;
  semantic_score: number;
  structured_score: number;
  primary_connection: string;
  cosine_similarity: number;
  x: number;
  y: number;
  z: number;
}

export interface UserEmbeddingPoint {
  label: string;
  school: string | null;
  skills_count: number;
  x: number;
  y: number;
  z: number;
}

export interface EmbeddingMapData {
  embedding_model: string;
  embedding_dimensions: number;
  vector_store: string;
  pgvector_enabled: boolean;
  projection_method: string;
  variance_explained_percent: number[];
  user_point: UserEmbeddingPoint;
  founder_points: EmbeddingPoint[];
}
