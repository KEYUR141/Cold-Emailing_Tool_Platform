import { useState, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  UserCheck,
  Users,
  Mail,
  Kanban,
  Orbit,
  LogOut,
  Loader2,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import type {
  AuthResponse,
  FilterOptions,
  FounderSummary,
  OutreachRecord,
  TelemetrySummary,
  User,
  UserProfile,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { OverviewView } from './components/OverviewView';
import { ProfileView } from './components/ProfileView';
import { PeopleView } from './components/PeopleView';
import { MessagesView } from './components/MessagesView';
import { PipelineView } from './components/PipelineView';
import { EmbeddingMapView } from './components/EmbeddingMapView';

type TabKey = 'overview' | 'profile' | 'people' | 'vectormap' | 'messages' | 'pipeline';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutGrid }> = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'profile', label: 'Profile', icon: UserCheck },
  { key: 'people', label: 'People', icon: Users },
  { key: 'vectormap', label: 'Vector Map', icon: Orbit },
  { key: 'messages', label: 'Messages', icon: Mail },
  { key: 'pipeline', label: 'Pipeline', icon: Kanban },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [founders, setFounders] = useState<FounderSummary[]>([]);
  const [filters, setFilters] = useState<FilterOptions | null>(null);
  const [outreach, setOutreach] = useState<OutreachRecord[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);
  const [draftFounderId, setDraftFounderId] = useState<number | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    const [prof, flt, fnd, out, tel] = await Promise.all([
      api.getProfile(),
      api.getFilters(),
      api.getFounders(),
      api.listOutreach(),
      api.getTelemetrySummary(),
    ]);
    setProfile(prof);
    setFilters(flt);
    setFounders(fnd);
    setOutreach(out);
    setTelemetry(tel);
  }, []);

  useEffect(() => {
    async function bootstrap() {
      const token = getStoredToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const me = await api.me();
        setUser(me);
        await loadWorkspaceData();
      } catch {
        setStoredToken(null);
      } finally {
        setBooting(false);
      }
    }
    bootstrap();
  }, [loadWorkspaceData]);

  async function handleAuthenticated(auth: AuthResponse) {
    setStoredToken(auth.access_token);
    setUser(auth.user);
    await loadWorkspaceData();
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setProfile(null);
    setFounders([]);
    setOutreach([]);
    setTelemetry(null);
    setActiveTab('overview');
  }

  async function handleFilterFounders(params: {
    sector?: string;
    stage?: string;
    city?: string;
    search?: string;
  }) {
    const list = await api.getFounders(params);
    setFounders(list);
  }

  async function handleProfileUpdated(nextProfile: UserProfile) {
    setProfile(nextProfile);
    const [list, tel] = await Promise.all([api.getFounders(), api.getTelemetrySummary()]);
    setFounders(list);
    setTelemetry(tel);
  }

  async function handleOutreachChanged() {
    const [out, tel, list] = await Promise.all([
      api.listOutreach(),
      api.getTelemetrySummary(),
      api.getFounders(),
    ]);
    setOutreach(out);
    setTelemetry(tel);
    setFounders(list);
  }

  function openDraftForFounder(founderId: number) {
    setDraftFounderId(founderId);
    setActiveTab('messages');
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-grid-paper flex items-center justify-center text-slate-600 gap-2 text-[13px]">
        <Loader2 className="w-4 h-4 animate-spin text-[#0044FF]" />
        <span>Loading FoundrMap workspace...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-grid-paper flex flex-col md:flex-row">
      {/* Left Fixed Sidebar (Mapped-inspired navigation + hyperbrowser crisp lines) */}
      <aside className="w-full md:w-[232px] bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col justify-between shrink-0 md:sticky md:top-0 md:h-screen">
        <div>
          <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-[#0044FF] flex items-center justify-center">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M2 3.5L6 2L10 3.5L14 2V12.5L10 14L6 12.5L2 14V3.5Z"
                    stroke="white"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <path d="M6 2V12.5M10 3.5V14" stroke="white" strokeWidth="1.3" />
                </svg>
              </div>
              <span className="font-semibold text-[14.5px] tracking-tight text-slate-900">
                FoundrMap
              </span>
            </div>
            <span className="font-mono-tech text-[10.5px] text-slate-500">IN</span>
          </div>

          <nav className="p-2.5 flex md:flex-col gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-[#0044FF] border border-blue-200/80'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.key === 'people' && founders.length > 0 && (
                    <span className="ml-auto font-mono-tech text-[11px] opacity-75">
                      {founders.length}
                    </span>
                  )}
                  {item.key === 'pipeline' && outreach.length > 0 && (
                    <span className="ml-auto font-mono-tech text-[11px] opacity-75">
                      {outreach.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Account Footer */}
        <div className="p-3 border-t border-slate-200 hidden md:block">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-900 truncate">
                {user.full_name}
              </div>
              <div className="text-[11px] text-slate-500 truncate font-mono-tech">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-1.5 text-slate-400 hover:text-slate-900 border border-slate-200 rounded cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <main className="flex-1 min-w-0 p-5 md:p-8">
        <div className="max-w-[1160px] mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              profile={profile}
              founders={founders}
              outreach={outreach}
              telemetry={telemetry}
              onNavigate={setActiveTab}
              onSelectFounderForDraft={openDraftForFounder}
            />
          )}
          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              onProfileUpdated={handleProfileUpdated}
              onGoToPeople={() => setActiveTab('people')}
            />
          )}
          {activeTab === 'people' && (
            <PeopleView
              founders={founders}
              filters={filters}
              onFilterChange={handleFilterFounders}
              onDraftForFounder={openDraftForFounder}
            />
          )}
          {activeTab === 'vectormap' && (
            <EmbeddingMapView onDraftForFounder={openDraftForFounder} />
          )}
          {activeTab === 'messages' && (
            <MessagesView
              user={user}
              founders={founders}
              initialFounderId={draftFounderId}
              onOutreachCreated={handleOutreachChanged}
            />
          )}
          {activeTab === 'pipeline' && (
            <PipelineView
              records={outreach}
              onChanged={handleOutreachChanged}
              onGoToMessages={openDraftForFounder}
            />
          )}
        </div>
      </main>
    </div>
  );
}
