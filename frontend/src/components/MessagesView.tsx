import { useState, useEffect, Fragment } from 'react';
import {
  Send,
  Copy,
  Check,
  RefreshCw,
  ShieldAlert,
  Cpu,
  Save,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api';
import type { DraftResponse, FounderSummary, ToneType, User } from '../types';

interface MessagesViewProps {
  user: User;
  founders: FounderSummary[];
  initialFounderId: number | null;
  onOutreachCreated: () => void;
}

function renderGroundedBody(body: string, spans: string[]) {
  const validSpans = spans.filter((s) => s && s.trim().length > 4 && body.includes(s));
  if (validSpans.length === 0) {
    return <span className="whitespace-pre-wrap">{body}</span>;
  }

  let segments: Array<{ text: string; highlighted: boolean }> = [{ text: body, highlighted: false }];

  for (const span of validSpans) {
    const next: Array<{ text: string; highlighted: boolean }> = [];
    for (const seg of segments) {
      if (seg.highlighted || !seg.text.includes(span)) {
        next.push(seg);
        continue;
      }
      const parts = seg.text.split(span);
      parts.forEach((part, idx) => {
        if (part) next.push({ text: part, highlighted: false });
        if (idx < parts.length - 1) {
          next.push({ text: span, highlighted: true });
        }
      });
    }
    segments = next;
  }

  return (
    <span className="whitespace-pre-wrap">
      {segments.map((seg, i) =>
        seg.highlighted ? (
          <span key={i} className="grounded-highlight">
            {seg.text}
          </span>
        ) : (
          <Fragment key={i}>{seg.text}</Fragment>
        ),
      )}
    </span>
  );
}

export function MessagesView({
  user,
  founders,
  initialFounderId,
  onOutreachCreated,
}: MessagesViewProps) {
  const [founderId, setFounderId] = useState<number>(
    initialFounderId ?? founders[0]?.id ?? 0,
  );
  const [tone, setTone] = useState<ToneType>('builder');
  const [customAngle, setCustomAngle] = useState('');
  const [useLocalLlm, setUseLocalLlm] = useState(false);
  const [humanize, setHumanize] = useState(false);

  const [draft, setDraft] = useState<DraftResponse | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);

  const [testEmail, setTestEmail] = useState(user.is_demo ? '' : user.email);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialFounderId && initialFounderId !== founderId) {
      setFounderId(initialFounderId);
    } else if (!founderId && founders.length > 0) {
      setFounderId(founders[0].id);
    }
  }, [initialFounderId, founders]);

  async function fetchDraft(
    targetId: number,
    selectedTone: ToneType,
    llmFlag: boolean,
    humanizeFlag: boolean,
  ) {
    if (!targetId) return;
    setLoading(true);
    setError(null);
    setResultNote(null);
    setPreviewUrl(null);
    try {
      const res = await api.generateDraft({
        founder_id: targetId,
        tone: selectedTone,
        use_local_llm: llmFlag,
        humanize: humanizeFlag,
        custom_angle: customAngle || undefined,
      });
      setDraft(res);
      setSubject(res.subject);
      setBody(res.body);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate draft');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (founderId) {
      fetchDraft(founderId, tone, useLocalLlm, humanize);
    }
  }, [founderId, tone, humanize]);

  async function handleAction(mode: 'send_test' | 'save_draft') {
    if (!draft) return;
    setError(null);
    setResultNote(null);
    setPreviewUrl(null);

    const recipient = testEmail.trim() || 'self-test@example.com';
    if (mode === 'send_test' && !testEmail.trim()) {
      setError('Enter your own personal email address for the safe test send.');
      return;
    }

    setSending(true);
    try {
      const res = await api.testSend({
        founder_id: founderId,
        subject,
        body,
        tone,
        grounded_facts: draft.grounded_facts,
        rag_telemetry: draft.rag_telemetry,
        generation_engine: draft.generation_engine,
        test_recipient_email: recipient,
        mode,
      });
      setResultNote(res.delivery_note);
      setPreviewUrl(res.preview_url);
      onOutreachCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSending(false);
    }
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const activeFounder = founders.find((f) => f.id === founderId) || null;
  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Review & Test-Send Emails
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Concise outreach grounded strictly in verified shared facts. Highlighted spans show exact grounding.
          </p>
        </div>

        <select
          value={founderId}
          onChange={(e) => setFounderId(Number(e.target.value))}
          className="px-3 py-1.5 text-[13px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF] max-w-[300px]"
        >
          {founders.map((f) => (
            <option key={f.id} value={f.id}>
              #{f.rank} {f.name} — {f.company} ({f.match_score}%)
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Composer & Safe Test Send */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            {/* Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                {(['builder', 'direct', 'warm'] as ToneType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`px-2.5 py-1 text-[12px] font-medium rounded capitalize cursor-pointer ${
                      tone === t
                        ? 'bg-white text-[#0044FF] border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-[12px] text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={humanize}
                    onChange={(e) => setHumanize(e.target.checked)}
                    className="accent-[#0044FF]"
                  />
                  <span>Humanizer (Anti-AI)</span>
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useLocalLlm}
                    onChange={(e) => setUseLocalLlm(e.target.checked)}
                    className="accent-[#0044FF]"
                  />
                  <span>Local Ollama</span>
                </label>
                <button
                  type="button"
                  onClick={() => fetchDraft(founderId, tone, useLocalLlm, humanize)}
                  disabled={loading}
                  className="px-2.5 py-1 text-[12px] font-medium text-slate-700 border border-slate-300 rounded hover:border-slate-400 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>

            {/* Optional Custom Angle */}
            <div className="flex gap-2">
              <input
                type="text"
                value={customAngle}
                onChange={(e) => setCustomAngle(e.target.value)}
                placeholder="Optional angle (e.g., Built a FastAPI prototype for your API docs...)"
                className="flex-1 px-3 py-1.5 text-[12.5px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
              <button
                type="button"
                onClick={() => fetchDraft(founderId, tone, useLocalLlm, humanize)}
                className="px-3 py-1.5 text-[12px] font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                Apply
              </button>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-[11.5px] font-mono-tech text-slate-500 mb-1">Subject</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-[13.5px] font-medium text-slate-900 border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            {/* Grounded Preview Box (Mapped blue-underlined proof) */}
            {draft && (
              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-md">
                <div className="flex items-center justify-between text-[11.5px] font-mono-tech text-slate-500 mb-2">
                  <span>Grounded preview (blue underline = verified shared facts)</span>
                  <span>{wordCount} words</span>
                </div>
                <div className="text-[13px] text-slate-800 leading-relaxed">
                  {renderGroundedBody(body, draft.highlighted_spans)}
                </div>
              </div>
            )}

            {/* Editable Body */}
            <div>
              <label className="block text-[11.5px] font-mono-tech text-slate-500 mb-1">
                Edit draft body
              </label>
              <textarea
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 text-[13px] text-slate-900 border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF] leading-relaxed"
              />
            </div>

            {/* Safe Test Send Bar */}
            <div className="p-3.5 bg-blue-50/50 border border-blue-200 rounded-md space-y-3">
              <div className="flex items-start gap-2 text-[12px] text-blue-950">
                <ShieldAlert className="w-4 h-4 text-[#0044FF] shrink-0 mt-0.5" />
                <span>
                  Safe assignment mode: real founders are never emailed. Enter your own email below to
                  run a real test send (or Ethereal SMTP preview).
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="your-personal-email@gmail.com"
                  className="flex-1 px-3 py-1.5 text-[13px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
                <button
                  type="button"
                  onClick={() => handleAction('send_test')}
                  disabled={sending || !draft}
                  className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#0044FF] hover:bg-blue-700 rounded-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Send test to myself'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAction('save_draft')}
                  disabled={sending || !draft}
                  className="px-3 py-1 text-[12px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save to pipeline</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3 py-1 text-[12px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy email'}</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="p-2.5 text-[12.5px] text-red-700 bg-red-50 border border-red-200 rounded">
                {error}
              </div>
            )}

            {resultNote && (
              <div className="p-3 text-[12.5px] text-slate-800 bg-slate-50 border border-slate-200 rounded space-y-1">
                <div>{resultNote}</div>
                {previewUrl && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#0044FF] font-medium hover:underline"
                  >
                    <span>Open Ethereal inbox preview</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Founder Snapshot + Live Draft RAG Telemetry Inspector */}
        <div className="lg:col-span-5 space-y-4">
          {activeFounder && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[14.5px] font-semibold text-slate-900">
                    {activeFounder.name}
                  </div>
                  <div className="text-[12.5px] text-slate-600">
                    {activeFounder.role}, {activeFounder.company}
                  </div>
                </div>
                <span className="font-mono-tech text-[12px] font-semibold text-[#0044FF] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                  {activeFounder.match_score}% match
                </span>
              </div>
              <p className="text-[12.5px] text-slate-600">{activeFounder.company_one_liner}</p>
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="text-[11.5px] font-mono-tech text-slate-500">
                  Grounded facts injected into draft
                </div>
                {(draft?.grounded_facts || activeFounder.match_reasons).slice(0, 4).map((r, idx) => (
                  <div
                    key={idx}
                    className="text-[12px] text-slate-800 bg-blue-50/40 border border-blue-200/70 px-2.5 py-1 rounded"
                  >
                    {r.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live AI Cost & Token Optimization Inspector */}
          {draft?.rag_telemetry && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[#0044FF]" />
                  <h2 className="text-[13.5px] font-semibold text-slate-900">
                    Draft RAG & Token Telemetry
                  </h2>
                </div>
                <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                  {draft.generation_engine}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-[11px] text-slate-500">Token compression</div>
                  <div className="font-mono-tech text-[17px] font-semibold text-[#0044FF]">
                    {draft.rag_telemetry.token_compression_percent}%
                  </div>
                  <div className="font-mono-tech text-[11px] text-slate-500">
                    {draft.rag_telemetry.pruned_fact_tokens} / {draft.rag_telemetry.raw_context_tokens} tok
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                  <div className="text-[11px] text-slate-500">Hallucination guardrail</div>
                  <div className="font-mono-tech text-[17px] font-semibold text-slate-900">
                    {draft.rag_telemetry.hallucination_guardrail_score}%
                  </div>
                  <div className="font-mono-tech text-[11px] text-slate-500">
                    Fact-verified spans
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded divide-y divide-slate-200 text-[12px]">
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Vector engine</span>
                  <span className="font-mono-tech text-slate-900">
                    {draft.rag_telemetry.embedding_dimensions}d ONNX
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Vector store</span>
                  <span className="font-mono-tech text-slate-900 truncate max-w-[180px]">
                    {draft.rag_telemetry.pgvector_enabled ? 'pgvector (HNSW)' : 'PostgreSQL JSONB'}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Retrieval latency</span>
                  <span className="font-mono-tech text-slate-900">
                    {draft.rag_telemetry.retrieval_latency_ms} ms
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Actual API cost</span>
                  <span className="font-mono-tech font-semibold text-emerald-700">$0.0000</span>
                </div>
                <div className="px-3 py-1.5 flex justify-between">
                  <span className="text-slate-500">Commercial LLM equiv.</span>
                  <span className="font-mono-tech text-slate-700">
                    ${draft.rag_telemetry.cost_comparison.commercial_llm_equivalent_usd.toFixed(5)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex justify-between bg-blue-50/40">
                  <span className="text-slate-700 font-medium">1,000 founders savings</span>
                  <span className="font-mono-tech font-semibold text-[#0044FF]">
                    ${draft.rag_telemetry.cost_comparison.projected_1000_founders_commercial_usd.toFixed(2)} saved
                  </span>
                </div>
              </div>

              {/* Anti-AI Humanizer Audit */}
              {draft.anti_ai_report && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">Humanizer (Anti-AI)</span>
                    <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                      {draft.anti_ai_report.enabled
                        ? `Active · ${draft.anti_ai_report.human_naturalness_score}/100`
                        : `Off · ${draft.anti_ai_report.human_naturalness_score}/100`}
                    </span>
                  </div>
                  {draft.anti_ai_report.enabled && draft.anti_ai_report.ai_tells_removed.length > 0 ? (
                    <ul className="space-y-1 text-[11.5px] text-slate-600">
                      {draft.anti_ai_report.ai_tells_removed.map((item, idx) => (
                        <li key={idx} className="font-mono-tech">
                          - {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11.5px] text-slate-500">
                      Enable Humanizer to strip em-dashes, double dashes, and common AI phrasing.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
