import { useState, type FormEvent } from 'react';
import { ArrowRight, ShieldCheck, Cpu, Database } from 'lucide-react';
import { api } from '../api';
import type { AuthResponse } from '../types';

interface AuthScreenProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDemo() {
    setError(null);
    setDemoLoading(true);
    try {
      const auth = await api.demoLogin();
      onAuthenticated(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth =
        mode === 'register'
          ? await api.register(fullName, email, password)
          : await api.login(email, password);
      onAuthenticated(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-grid-paper flex items-center justify-center p-6">
      <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-12 bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Left column: Architectural product summary */}
        <div className="md:col-span-6 p-8 md:p-10 bg-grid-paper-dense border-b md:border-b-0 md:border-r border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-8">
              <div className="w-7 h-7 rounded bg-[#0044FF] flex items-center justify-center">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M2 3.5L6 2L10 3.5L14 2V12.5L10 14L6 12.5L2 14V3.5Z"
                    stroke="white"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path d="M6 2V12.5M10 3.5V14" stroke="white" strokeWidth="1.3" />
                </svg>
              </div>
              <span className="font-semibold text-[15px] tracking-tight text-slate-900">
                FoundrMap
              </span>
              <span className="font-mono-tech text-[11px] text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                v1.0 / India
              </span>
            </div>

            <h1 className="text-[22px] font-semibold tracking-tight text-slate-900 leading-snug mb-3">
              Grounded cold outreach for Indian startups.
            </h1>
            <p className="text-[13.5px] text-slate-600 leading-relaxed mb-8">
              Upload your resume, rank 45 Indian startup founders by verifiable commonalities, verify
              company MX records, and draft concise outreach with zero paid API keys.
            </p>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Database className="w-4 h-4 text-[#0044FF] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-medium text-slate-900">
                    PostgreSQL + pgvector RAG
                  </div>
                  <div className="text-[12.5px] text-slate-500">
                    384-dim open-source ONNX embeddings paired with deterministic commonality rules.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Cpu className="w-4 h-4 text-[#0044FF] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-medium text-slate-900">
                    Token & cost telemetry
                  </div>
                  <div className="text-[12.5px] text-slate-500">
                    Live context compression metrics comparing $0.00 local retrieval vs commercial LLMs.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#0044FF] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[13px] font-medium text-slate-900">
                    Safe test-send sandbox
                  </div>
                  <div className="text-[12.5px] text-slate-500">
                    Hard domain guard blocks sending to real founders; test sends go only to your inbox.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between text-[11.5px] font-mono-tech text-slate-500">
            <span>BAAI/bge-small-en-v1.5</span>
            <span>API Cost: $0.0000</span>
          </div>
        </div>

        {/* Right column: Auth form + 1-click evaluator demo */}
        <div className="md:col-span-6 p-8 md:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <h2 className="text-[17px] font-semibold text-slate-900 mb-1">
              Access your workspace
            </h2>
            <p className="text-[13px] text-slate-500">
              Start immediately with the pre-loaded demo profile or create your own account.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading}
            className="w-full mb-5 py-2.5 px-4 rounded-md bg-[#0044FF] hover:bg-blue-700 text-white text-[13.5px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 panel-transition"
          >
            <span>{demoLoading ? 'Loading demo workspace...' : 'Continue with Demo Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="relative flex items-center my-4">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-[11.5px] text-slate-400 font-mono-tech">or email login</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div className="flex gap-1 p-1 bg-slate-100 rounded-md mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-[12.5px] font-medium rounded cursor-pointer ${
                mode === 'login' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-[12.5px] font-medium rounded cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Keyur Sherke"
                  className="w-full px-3 py-2 text-[13.5px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
            )}

            <div>
              <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full px-3 py-2 text-[13.5px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 text-[13.5px] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            {error && (
              <div className="p-2.5 text-[12.5px] text-red-700 bg-red-50 border border-red-200 rounded-md">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[13.5px] font-medium cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Authenticating...'
                : mode === 'register'
                  ? 'Create account'
                  : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
