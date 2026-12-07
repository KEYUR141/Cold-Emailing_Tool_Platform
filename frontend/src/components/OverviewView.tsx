import { ArrowUpRight, Cpu, Database, FileText, Mail, Users } from 'lucide-react';
import type { FounderSummary, OutreachRecord, TelemetrySummary, UserProfile } from '../types';

type TabKey = 'overview' | 'profile' | 'people' | 'vectormap' | 'messages' | 'pipeline';

interface OverviewViewProps {
  profile: UserProfile | null;
  founders: FounderSummary[];
  outreach: OutreachRecord[];
  telemetry: TelemetrySummary | null;
  onNavigate: (tab: TabKey) => void;
  onSelectFounderForDraft: (founderId: number) => void;
}

export function OverviewView({
  profile,
  founders,
  outreach,
  telemetry,
  onNavigate,
  onSelectFounderForDraft,
}: OverviewViewProps) {
  const topMatches = founders.slice(0, 5);
  const sentCount = outreach.filter((o) => o.status !== 'draft').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Workspace Overview
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Local ONNX vector matching, PostgreSQL pgvector indexing, and real-time token optimization.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="px-3 py-1.5 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:border-slate-400 cursor-pointer"
          >
            Update resume
          </button>
          <button
            type="button"
            onClick={() => onNavigate('people')}
            className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#0044FF] rounded-md hover:bg-blue-700 cursor-pointer"
          >
            Browse ranked founders
          </button>
        </div>
      </div>

      {/* Top Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-slate-500 text-[12px] mb-2">
            <span>Indexed founders</span>
            <Users className="w-3.5 h-3.5 text-[#0044FF]" />
          </div>
          <div className="font-mono-tech text-[22px] font-semibold text-slate-900">
            {telemetry?.founders_indexed ?? founders.length}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">Curated Indian startups</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-slate-500 text-[12px] mb-2">
            <span>Token compression</span>
            <Cpu className="w-3.5 h-3.5 text-[#0044FF]" />
          </div>
          <div className="font-mono-tech text-[22px] font-semibold text-[#0044FF]">
            {telemetry ? `${telemetry.avg_compression_percent}%` : '94.2%'}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">Pruned RAG fact packs</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-slate-500 text-[12px] mb-2">
            <span>Actual API spend</span>
            <Database className="w-3.5 h-3.5 text-[#0044FF]" />
          </div>
          <div className="font-mono-tech text-[22px] font-semibold text-slate-900">$0.0000</div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            Saves ~${telemetry?.projected_savings_per_1000_founders_usd.toFixed(2) ?? '5.13'} / 1k founders
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between text-slate-500 text-[12px] mb-2">
            <span>Outreach logged</span>
            <Mail className="w-3.5 h-3.5 text-[#0044FF]" />
          </div>
          <div className="font-mono-tech text-[22px] font-semibold text-slate-900">
            {sentCount}
            <span className="text-[13px] font-normal text-slate-400"> / {outreach.length}</span>
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">Test sends vs total drafts</div>
        </div>
      </div>

      {/* Main Split: RAG Cost & Architecture Inspector + Top 5 Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* RAG & pgvector Telemetry Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14.5px] font-semibold text-slate-900">
                RAG & Cost Optimization Engine
              </h2>
              <span
                className={`font-mono-tech text-[11px] px-2 py-0.5 rounded border ${
                  telemetry?.pgvector_enabled
                    ? 'bg-blue-50 text-[#0044FF] border-blue-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {telemetry?.pgvector_enabled ? 'pgvector active' : 'JSONB vector mode'}
              </span>
            </div>

            <p className="text-[12.5px] text-slate-600 mb-4">
              Instead of sending full resumes and bios to commercial LLMs, FoundrMap embeds profiles
              locally in 384 dimensions and prunes context down to verified shared facts.
            </p>

            <div className="border border-slate-200 rounded-md divide-y divide-slate-200 text-[12.5px]">
              <div className="px-3 py-2 flex justify-between">
                <span className="text-slate-500">Embedding model</span>
                <span className="font-mono-tech text-slate-900">
                  {telemetry?.embedding_model ?? 'BAAI/bge-small-en-v1.5 (ONNX)'}
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-slate-500">Vector dimensions</span>
                <span className="font-mono-tech text-slate-900">
                  {telemetry?.embedding_dimensions ?? 384}d
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-slate-500">Vector store</span>
                <span className="font-mono-tech text-slate-900 text-right max-w-[220px] truncate">
                  {telemetry?.vector_store ?? 'PostgreSQL pgvector'}
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-slate-500">Raw tokens avoided</span>
                <span className="font-mono-tech text-[#0044FF] font-medium">
                  {(telemetry?.total_raw_tokens_avoided ?? 0).toLocaleString()} tokens
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between">
                <span className="text-slate-500">Commercial equiv. (1k)</span>
                <span className="font-mono-tech text-slate-900">
                  ${telemetry?.projected_savings_per_1000_founders_usd.toFixed(2) ?? '5.13'} vs $0.00
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[12px]">
            <span className="text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              {profile?.resume_filename ? `Loaded: ${profile.resume_filename}` : 'No resume uploaded yet'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-[#0044FF] hover:underline font-medium cursor-pointer"
            >
              Edit facts
            </button>
          </div>
        </div>

        {/* Top 5 Ranked Founders Preview */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-[14.5px] font-semibold text-slate-900">
                Top Ranked Founders for You
              </h2>
              <p className="text-[12px] text-slate-500">
                Ranked by 60% structured commonality + 40% dense vector similarity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('people')}
              className="text-[12.5px] font-medium text-[#0044FF] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View all {founders.length}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {topMatches.map((founder) => (
              <div
                key={founder.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-blue-50/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[11.5px] text-slate-400 w-6">
                      #{founder.rank}
                    </span>
                    <span className="font-medium text-[13.5px] text-[#0044FF] truncate">
                      {founder.name}
                    </span>
                    <span className="text-[12.5px] text-slate-500 truncate">
                      {founder.role}, {founder.company}
                    </span>
                  </div>
                  <div className="pl-8 mt-0.5 text-[12px] text-slate-600 truncate">
                    {founder.primary_connection}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-tech text-[12px] font-medium text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                    {founder.match_score}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectFounderForDraft(founder.id)}
                    className="px-2.5 py-1 text-[12px] font-medium text-[#0044FF] border border-blue-200 bg-blue-50/50 hover:bg-blue-50 rounded cursor-pointer"
                  >
                    Draft
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
