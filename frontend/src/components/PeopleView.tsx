import { useState, useEffect } from 'react';
import {
  Search,
  X,
  ExternalLink,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { api } from '../api';
import type { EmailIntel, FilterOptions, FounderDetail, FounderSummary } from '../types';

interface PeopleViewProps {
  founders: FounderSummary[];
  filters: FilterOptions | null;
  onFilterChange: (params: { sector?: string; stage?: string; city?: string; search?: string }) => void;
  onDraftForFounder: (founderId: number) => void;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function PeopleView({
  founders,
  filters,
  onFilterChange,
  onDraftForFounder,
}: PeopleViewProps) {
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('');
  const [stage, setStage] = useState('');
  const [city, setCity] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<FounderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [emailIntel, setEmailIntel] = useState<EmailIntel | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      onFilterChange({
        search: search || undefined,
        sector: sector || undefined,
        stage: stage || undefined,
        city: city || undefined,
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [search, sector, stage, city]);

  async function openFounder(id: number) {
    setSelectedId(id);
    setDetail(null);
    setEmailIntel(null);
    setDetailLoading(true);
    try {
      const data = await api.getFounderDetail(id);
      setDetail(data);
    } finally {
      setDetailLoading(false);
    }
  }

  async function runEmailVerification(id: number) {
    setIntelLoading(true);
    try {
      const intel = await api.getEmailIntel(id);
      setEmailIntel(intel);
    } finally {
      setIntelLoading(false);
    }
  }

  return (
    <div className="space-y-5 relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Find the Right Founders
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            <span className="font-mono-tech text-slate-900 font-medium">{founders.length}</span> Indian
            startup founders ranked by hybrid vector similarity and shared background.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search founder, startup, stack, or college..."
            className="w-full pl-9 pr-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
          />
        </div>
        <select
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="sm:col-span-3 px-2.5 py-1.5 text-[13px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
        >
          <option value="">All sectors</option>
          {(filters?.sectors || []).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="sm:col-span-2 px-2.5 py-1.5 text-[13px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
        >
          <option value="">All stages</option>
          {(filters?.stages || []).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="sm:col-span-2 px-2.5 py-1.5 text-[13px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
        >
          <option value="">All cities</option>
          {(filters?.cities || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Ranked Directory Table (Mapped-inspired precision) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[12px] font-medium text-slate-500">
                <th className="py-2.5 pl-4 pr-2 w-14">Rank</th>
                <th className="py-2.5 px-3">Founder</th>
                <th className="py-2.5 px-3">Startup</th>
                <th className="py-2.5 px-3">Stage / City</th>
                <th className="py-2.5 px-3">Match</th>
                <th className="py-2.5 px-3">Primary connection</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[13px]">
              {founders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No founders match the current filters. Clear one or more filters to view all startups.
                  </td>
                </tr>
              ) : (
                founders.map((f) => {
                  const isSelected = selectedId === f.id;
                  return (
                    <tr
                      key={f.id}
                      onClick={() => openFounder(f.id)}
                      className={`cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50/70 border-l-[3px] border-l-[#0044FF]'
                          : 'hover:bg-slate-50/80 border-l-[3px] border-l-transparent'
                      }`}
                    >
                      <td className="py-3 pl-3.5 pr-2 font-mono-tech text-[12px] text-slate-500">
                        #{f.rank}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-blue-50 border border-blue-200 text-[#0044FF] font-mono-tech text-[11px] font-semibold flex items-center justify-center shrink-0">
                            {getInitials(f.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#0044FF] truncate">{f.name}</div>
                            <div className="text-[12px] text-slate-500 truncate">{f.role}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">{f.company}</div>
                        <div className="text-[12px] text-slate-500 truncate max-w-[180px]">
                          {f.sector}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800">{f.stage}</div>
                        <div className="text-[12px] text-slate-500">{f.city}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono-tech font-semibold text-slate-900">
                          {f.match_score}%
                        </div>
                        <div className="font-mono-tech text-[11px] text-slate-400">
                          v:{f.semantic_score} r:{f.structured_score}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block text-[12px] text-slate-800 bg-blue-50/70 border border-blue-200/80 px-2 py-0.5 rounded">
                          {f.primary_connection}
                        </span>
                        {f.match_reasons.length > 1 && (
                          <span className="ml-1.5 font-mono-tech text-[11px] text-[#0044FF]">
                            +{f.match_reasons.length - 1}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDraftForFounder(f.id);
                          }}
                          className="px-2.5 py-1 text-[12px] font-medium text-[#0044FF] border border-blue-200 bg-white hover:bg-blue-50 rounded cursor-pointer"
                        >
                          Draft email
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Founder Profile & Email Intelligence Side Drawer */}
      {selectedId !== null && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/20">
          <div
            className="flex-1"
            onClick={() => setSelectedId(null)}
            aria-hidden="true"
          />
          <aside className="w-full max-w-[520px] bg-white border-l border-slate-200 h-full overflow-y-auto p-6 space-y-5 panel-transition">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              {detail ? (
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[11.5px] text-slate-500">
                      Rank #{detail.rank}
                    </span>
                    <span className="font-mono-tech text-[11.5px] text-[#0044FF] bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                      {detail.match_score}% match
                    </span>
                  </div>
                  <h2 className="text-[18px] font-semibold text-slate-900 mt-1">{detail.name}</h2>
                  <p className="text-[13px] text-slate-600">
                    {detail.role} at <span className="font-medium text-slate-900">{detail.company}</span> —{' '}
                    {detail.city}
                  </p>
                </div>
              ) : (
                <div className="text-[14px] font-medium text-slate-600">Loading founder profile...</div>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded cursor-pointer"
                aria-label="Close profile drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-16 flex items-center justify-center text-slate-500 gap-2 text-[13px]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0044FF]" />
                <span>Loading background and commonality breakdown...</span>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onDraftForFounder(detail.id)}
                    className="flex-1 py-2 px-3.5 text-[13px] font-medium text-white bg-[#0044FF] hover:bg-blue-700 rounded-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Draft personalized email</span>
                  </button>
                  <a
                    href={detail.website}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-md flex items-center gap-1.5"
                  >
                    <span>Website</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Startup Context */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-slate-900">{detail.company}</span>
                    <span className="font-mono-tech text-slate-500">{detail.stage}</span>
                  </div>
                  <p className="text-[12.5px] text-slate-700">{detail.company_one_liner}</p>
                  <div className="text-[12px] text-slate-500 pt-1">
                    Funding: <span className="text-slate-800">{detail.funding_info}</span>
                  </div>
                </div>

                {/* Why You Match (Side-by-side commonality proof) */}
                <div>
                  <h3 className="text-[13px] font-semibold text-slate-900 mb-2">
                    Why you match ({detail.match_reasons.length} verified signals)
                  </h3>
                  <div className="space-y-2">
                    {detail.match_reasons.map((reason, idx) => (
                      <div
                        key={`${reason.category}-${idx}`}
                        className="p-3 border border-blue-200/80 bg-blue-50/35 rounded-md"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12.5px] font-medium text-[#0044FF]">
                            {reason.label}
                          </span>
                          <span className="font-mono-tech text-[11px] text-slate-500">
                            +{reason.weight} pts
                          </span>
                        </div>
                        <div className="text-[12px] text-slate-600 grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-400">You: </span>
                            {reason.user_fact}
                          </div>
                          <div>
                            <span className="text-slate-400">Founder: </span>
                            {reason.founder_fact}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Background & Recent Signal */}
                <div className="space-y-3 text-[13px]">
                  <div>
                    <h3 className="text-[13px] font-semibold text-slate-900 mb-1">Founder bio</h3>
                    <p className="text-slate-600 leading-relaxed">{detail.bio}</p>
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-slate-900 mb-1">
                      Recent public signal
                    </h3>
                    <p className="text-slate-700 bg-slate-50 border border-slate-200 rounded p-2.5 text-[12.5px]">
                      {detail.recent_signal}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[12px] font-medium text-slate-500 mb-1">Education</div>
                      <div className="space-y-1 text-[12.5px] text-slate-800">
                        {detail.education.map((ed) => (
                          <div key={ed}>{ed}</div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] font-medium text-slate-500 mb-1">Past orgs</div>
                      <div className="space-y-1 text-[12.5px] text-slate-800">
                        {detail.past_companies.map((c) => (
                          <div key={c}>{c}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Email Intelligence & DNS MX Verifier */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0044FF]" />
                      <h3 className="text-[13px] font-semibold text-slate-900">
                        Founder Email Intelligence
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => runEmailVerification(detail.id)}
                      disabled={intelLoading}
                      className="px-2.5 py-1 text-[12px] font-medium text-[#0044FF] border border-blue-200 bg-blue-50/50 hover:bg-blue-50 rounded cursor-pointer"
                    >
                      {intelLoading ? 'Checking DNS MX...' : 'Run live MX check'}
                    </button>
                  </div>

                  {!emailIntel ? (
                    <p className="text-[12px] text-slate-500">
                      Generates ranked email patterns for <span className="font-mono-tech">{detail.company_domain}</span>{' '}
                      and queries live DNS MX records without sending any mail.
                    </p>
                  ) : (
                    <div className="space-y-2.5 text-[12px]">
                      <div className="flex items-center justify-between p-2 rounded bg-slate-50 border border-slate-200">
                        <span className="flex items-center gap-1.5 font-medium text-slate-800">
                          {emailIntel.mx_valid ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          )}
                          {emailIntel.mx_valid ? 'MX records valid' : 'MX unverified'}
                        </span>
                        <span className="font-mono-tech text-slate-600">
                          {emailIntel.email_provider}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {emailIntel.candidates.slice(0, 4).map((c) => (
                          <div
                            key={c.email}
                            className="flex items-center justify-between px-2.5 py-1.5 border border-slate-200 rounded font-mono-tech"
                          >
                            <span className="text-slate-900">{c.email}</span>
                            <span className="text-[11px] text-[#0044FF]">{c.confidence}% conf</span>
                          </div>
                        ))}
                      </div>

                      <p className="text-[11.5px] text-slate-500 leading-relaxed">
                        {emailIntel.verification_notes}
                      </p>
                      <div className="text-[11px] font-mono-tech text-slate-600 bg-slate-50 p-2 rounded border border-slate-200">
                        {emailIntel.cost_per_1000_estimate}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
