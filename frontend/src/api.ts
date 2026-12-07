import type {
  AuthResponse,
  DraftResponse,
  EmailIntel,
  EmbeddingMapData,
  FilterOptions,
  FounderDetail,
  FounderSummary,
  OutreachRecord,
  OutreachStatus,
  TelemetrySummary,
  ToneType,
  User,
  UserProfile,
} from './types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const TOKEN_KEY = 'foundrmap_jwt_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // keep fallback detail
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  demoLogin: () => request<AuthResponse>('/api/auth/demo', { method: 'POST' }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (full_name: string, email: string, password: string) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password }),
    }),
  me: () => request<User>('/api/auth/me'),

  // Profile
  getProfile: () => request<UserProfile>('/api/profile'),
  updateProfile: (payload: Partial<UserProfile>) =>
    request<UserProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  loadSampleProfile: () => request<UserProfile>('/api/profile/load-sample', { method: 'POST' }),
  uploadCv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<UserProfile>('/api/profile/upload-cv', {
      method: 'POST',
      body: form,
    });
  },

  // Founders & Email Intel
  getFilters: () => request<FilterOptions>('/api/founders/filters'),
  getFounders: (params: { sector?: string; stage?: string; city?: string; search?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.sector) qs.set('sector', params.sector);
    if (params.stage) qs.set('stage', params.stage);
    if (params.city) qs.set('city', params.city);
    if (params.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<FounderSummary[]>(`/api/founders${suffix}`);
  },
  getFounderDetail: (id: number) => request<FounderDetail>(`/api/founders/${id}`),
  getEmbeddingMap: () => request<EmbeddingMapData>('/api/founders/embedding-map'),
  getEmailIntel: (id: number) => request<EmailIntel>(`/api/founders/${id}/email-intel`),

  // Outreach & RAG Telemetry
  getTelemetrySummary: () => request<TelemetrySummary>('/api/outreach/telemetry-summary'),
  generateDraft: (payload: {
    founder_id: number;
    tone: ToneType;
    use_local_llm?: boolean;
    humanize?: boolean;
    custom_angle?: string;
  }) =>
    request<DraftResponse>('/api/outreach/draft', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  testSend: (payload: {
    founder_id: number;
    subject: string;
    body: string;
    tone: ToneType;
    grounded_facts: unknown[];
    rag_telemetry: unknown;
    generation_engine: string;
    test_recipient_email: string;
    mode: 'send_test' | 'save_draft';
    notes?: string;
  }) =>
    request<{ record: OutreachRecord; delivery_note: string; preview_url: string | null }>(
      '/api/outreach/test-send',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  listOutreach: (status?: string) =>
    request<OutreachRecord[]>(status ? `/api/outreach?status=${encodeURIComponent(status)}` : '/api/outreach'),
  updateOutreach: (id: number, payload: { status?: OutreachStatus; notes?: string }) =>
    request<OutreachRecord>(`/api/outreach/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteOutreach: (id: number) => request<void>(`/api/outreach/${id}`, { method: 'DELETE' }),
};
