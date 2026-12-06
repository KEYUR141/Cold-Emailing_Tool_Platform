import { useState, useRef, type ChangeEvent, type FormEvent } from 'react';
import { Upload, CheckCircle2, FileText, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { UserProfile } from '../types';

interface ProfileViewProps {
  profile: UserProfile | null;
  onProfileUpdated: (profile: UserProfile) => void;
  onGoToPeople: () => void;
}

function listToCsv(items: string[] | undefined): string {
  return (items || []).join(', ');
}

function csvToList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProfileView({ profile, onProfileUpdated, onGoToPeople }: ProfileViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [schoolShortName, setSchoolShortName] = useState(profile?.school_short_name || '');
  const [hometown, setHometown] = useState(profile?.hometown || '');
  const [shortBio, setShortBio] = useState(profile?.short_bio || '');
  const [education, setEducation] = useState(listToCsv(profile?.education));
  const [pastCompanies, setPastCompanies] = useState(listToCsv(profile?.past_companies));
  const [skills, setSkills] = useState(listToCsv(profile?.skills));
  const [interests, setInterests] = useState(listToCsv(profile?.interests));
  const [targetRoles, setTargetRoles] = useState(listToCsv(profile?.target_roles));
  const [preferredCities, setPreferredCities] = useState(listToCsv(profile?.preferred_cities));
  const [preferredStages, setPreferredStages] = useState(listToCsv(profile?.preferred_stages));

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function syncForm(next: UserProfile) {
    setSchoolShortName(next.school_short_name || '');
    setHometown(next.hometown || '');
    setShortBio(next.short_bio || '');
    setEducation(listToCsv(next.education));
    setPastCompanies(listToCsv(next.past_companies));
    setSkills(listToCsv(next.skills));
    setInterests(listToCsv(next.interests));
    setTargetRoles(listToCsv(next.target_roles));
    setPreferredCities(listToCsv(next.preferred_cities));
    setPreferredStages(listToCsv(next.preferred_stages));
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    setUploading(true);
    try {
      const updated = await api.uploadCv(file);
      syncForm(updated);
      onProfileUpdated(updated);
      setFeedback(`Parsed "${file.name}" and updated structured facts. Founders re-ranked.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse resume');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleLoadSample() {
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const updated = await api.loadSampleProfile();
      syncForm(updated);
      onProfileUpdated(updated);
      setFeedback('Loaded sample full-stack AI student profile and re-ranked founders.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample profile');
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        school_short_name: schoolShortName || null,
        hometown: hometown || null,
        short_bio: shortBio || null,
        education: csvToList(education),
        past_companies: csvToList(pastCompanies),
        skills: csvToList(skills),
        interests: csvToList(interests),
        target_roles: csvToList(targetRoles),
        preferred_cities: csvToList(preferredCities),
        preferred_stages: csvToList(preferredStages),
      });
      syncForm(updated);
      onProfileUpdated(updated);
      setFeedback('Saved profile facts and refreshed founder rankings.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  }

  const parsedSkills = csvToList(skills);
  const parsedEdu = csvToList(education);
  const parsedCompanies = csvToList(pastCompanies);
  const parsedInterests = csvToList(interests);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Add Your Background
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Upload a PDF/TXT resume or edit facts directly. Every email is grounded strictly in these facts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={saving}
            className="px-3 py-1.5 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:border-slate-400 flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0044FF]" />
            <span>Load sample profile</span>
          </button>
          <button
            type="button"
            onClick={onGoToPeople}
            className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#0044FF] rounded-md hover:bg-blue-700 cursor-pointer"
          >
            See ranked founders
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-[13px] text-blue-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0044FF] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-[13px] text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Resume dropzone + structured form */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[14px] font-semibold text-slate-900">Resume Upload (PDF or TXT)</h2>
              <span className="font-mono-tech text-[11.5px] text-slate-500">Parsed locally via pypdf</span>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="w-full py-6 px-4 border border-dashed border-slate-300 hover:border-[#0044FF] bg-slate-50/70 hover:bg-blue-50/30 rounded-md flex flex-col items-center justify-center gap-1.5 cursor-pointer panel-transition"
            >
              <Upload className="w-5 h-5 text-[#0044FF]" />
              <span className="text-[13.5px] font-medium text-slate-900">
                {uploading ? 'Extracting structured facts...' : 'Click to upload PDF or TXT resume'}
              </span>
              <span className="text-[12px] text-slate-500">
                {profile?.resume_filename
                  ? `Current file: ${profile.resume_filename}`
                  : 'Max 5 MB — extracts education, companies, skills, and domains'}
              </span>
            </button>
          </div>

          <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-[14px] font-semibold text-slate-900">Structured Background Facts</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[12px] font-medium text-slate-700 mb-1">
                  Primary college / school
                </label>
                <input
                  value={schoolShortName}
                  onChange={(e) => setSchoolShortName(e.target.value)}
                  placeholder="IIT Bombay, G. H. Raisoni University..."
                  className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-slate-700 mb-1">Hometown</label>
                <input
                  value={hometown}
                  onChange={(e) => setHometown(e.target.value)}
                  placeholder="Pune, Bengaluru, Nagpur..."
                  className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-700 mb-1">
                Education (comma-separated)
              </label>
              <input
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="IIT Bombay, B.Tech Computer Science (2026)"
                className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-700 mb-1">
                Past companies / internships (comma-separated)
              </label>
              <input
                value={pastCompanies}
                onChange={(e) => setPastCompanies(e.target.value)}
                placeholder="Razorpay, Open Source Contributor"
                className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-700 mb-1">
                Technical skills & stack (comma-separated)
              </label>
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="React, TypeScript, Python, FastAPI, PostgreSQL, RAG, AI Agents"
                className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-700 mb-1">
                Startup sectors & interests (comma-separated)
              </label>
              <input
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                placeholder="Consumer AI, DevTools, FinTech, Open Source, CareerTech"
                className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[12px] font-medium text-slate-700 mb-1">Target roles</label>
                <input
                  value={targetRoles}
                  onChange={(e) => setTargetRoles(e.target.value)}
                  placeholder="Full-Stack Intern"
                  className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-slate-700 mb-1">
                  Preferred cities
                </label>
                <input
                  value={preferredCities}
                  onChange={(e) => setPreferredCities(e.target.value)}
                  placeholder="Bengaluru, Remote"
                  className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-slate-700 mb-1">
                  Preferred stages
                </label>
                <input
                  value={preferredStages}
                  onChange={(e) => setPreferredStages(e.target.value)}
                  placeholder="Pre-Seed, Seed, Series A"
                  className="w-full px-3 py-1.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-700 mb-1">
                Short builder bio
              </label>
              <textarea
                rows={3}
                value={shortBio}
                onChange={(e) => setShortBio(e.target.value)}
                placeholder="What have you built and shipped? Used for semantic vector matching."
                className="w-full px-3 py-2 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0044FF]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-[13px] font-medium text-white bg-[#0044FF] hover:bg-blue-700 rounded-md cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving & re-ranking...' : 'Save profile facts'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Mapped-style live "What FoundrMap read" panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 sticky top-6">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
            <h2 className="text-[14px] font-semibold text-slate-900">What FoundrMap read</h2>
            <span className="font-mono-tech text-[11px] text-[#0044FF] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
              Grounded facts
            </span>
          </div>

          <div className="space-y-4 text-[13px]">
            {profile?.resume_filename && (
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-[12.5px] text-slate-700">
                <FileText className="w-3.5 h-3.5 text-[#0044FF]" />
                <span className="truncate">{profile.resume_filename}</span>
              </div>
            )}

            <div>
              <div className="text-[11.5px] font-mono-tech text-slate-500 mb-1.5">Education</div>
              <div className="flex flex-wrap gap-1.5">
                {parsedEdu.length > 0 ? (
                  parsedEdu.map((item) => (
                    <span key={item} className="grounded-highlight text-[12.5px]">
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 text-[12.5px]">Not set</span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[11.5px] font-mono-tech text-slate-500 mb-1.5">Past organizations</div>
              <div className="flex flex-wrap gap-1.5">
                {parsedCompanies.length > 0 ? (
                  parsedCompanies.map((item) => (
                    <span key={item} className="grounded-highlight text-[12.5px]">
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 text-[12.5px]">None added</span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[11.5px] font-mono-tech text-slate-500 mb-1.5">
                Technical stack ({parsedSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {parsedSkills.length > 0 ? (
                  parsedSkills.map((item) => (
                    <span
                      key={item}
                      className="px-2 py-0.5 text-[12px] bg-slate-100 text-slate-800 border border-slate-200 rounded font-mono-tech"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 text-[12.5px]">No skills extracted</span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[11.5px] font-mono-tech text-slate-500 mb-1.5">Target sectors</div>
              <div className="flex flex-wrap gap-1.5">
                {parsedInterests.length > 0 ? (
                  parsedInterests.map((item) => (
                    <span
                      key={item}
                      className="px-2 py-0.5 text-[12px] bg-blue-50 text-[#0044FF] border border-blue-200 rounded"
                    >
                      {item}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 text-[12.5px]">None selected</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
