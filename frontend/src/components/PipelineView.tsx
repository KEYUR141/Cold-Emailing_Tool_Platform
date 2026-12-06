import { useState } from 'react';
import { Trash2, ExternalLink } from 'lucide-react';
import { api } from '../api';
import type { OutreachRecord, OutreachStatus } from '../types';

interface PipelineViewProps {
  records: OutreachRecord[];
  onChanged: () => void;
  onGoToMessages: (founderId: number) => void;
}

const STATUSES: Array<{ key: OutreachStatus | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'test_sent', label: 'Test sent' },
  { key: 'replied', label: 'Replied' },
  { key: 'follow_up', label: 'Follow-up' },
  { key: 'interview', label: 'Interview' },
  { key: 'closed', label: 'Closed' },
];

export function PipelineView({ records, onChanged, onGoToMessages }: PipelineViewProps) {
  const [filter, setFilter] = useState<OutreachStatus | 'all'>('all');
  const [editingNotesId, setEditingNotesId] = useState<number | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const visible = filter === 'all' ? records : records.filter((r) => r.status === filter);

  async function handleStatusChange(id: number, status: OutreachStatus) {
    await api.updateOutreach(id, { status });
    onChanged();
  }

  async function handleSaveNotes(id: number) {
    await api.updateOutreach(id, { notes: notesDraft });
    setEditingNotesId(null);
    onChanged();
  }

  async function handleDelete(id: number) {
    await api.deleteOutreach(id);
    onChanged();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-slate-900">
            Outreach Pipeline
          </h1>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Track who was contacted, test-send receipts, replies, and next follow-up steps.
          </p>
        </div>
        <div className="font-mono-tech text-[12px] text-slate-600">
          Total records: <span className="font-semibold text-slate-900">{records.length}</span>
        </div>
      </div>

      {/* Status Filter Strip */}
      <div className="flex flex-wrap gap-1.5">
        {STATUSES.map((s) => {
          const count =
            s.key === 'all' ? records.length : records.filter((r) => r.status === s.key).length;
          const active = filter === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setFilter(s.key)}
              className={`px-3 py-1 text-[12.5px] rounded-md border cursor-pointer ${
                active
                  ? 'bg-[#0044FF] text-white border-[#0044FF]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {s.label} <span className="font-mono-tech ml-1 opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Pipeline Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[12px] font-medium text-slate-500">
                <th className="py-2.5 pl-4 pr-3">Founder / Startup</th>
                <th className="py-2.5 px-3">Subject & Test Recipient</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Notes</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[13px]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No outreach entries yet in this status. Draft and test-send an email from Messages to start tracking.
                  </td>
                </tr>
              ) : (
                visible.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/60 align-top">
                    <td className="py-3 pl-4 pr-3">
                      <button
                        type="button"
                        onClick={() => onGoToMessages(rec.founder_id)}
                        className="font-medium text-[#0044FF] hover:underline text-left cursor-pointer"
                      >
                        {rec.founder_name}
                      </button>
                      <div className="text-[12px] text-slate-500">
                        {rec.founder_role}, {rec.company}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[300px]">
                      <div className="font-medium text-slate-900 truncate">{rec.subject}</div>
                      <div className="text-[11.5px] font-mono-tech text-slate-500 mt-0.5">
                        {rec.test_recipient_email
                          ? `Test to: ${rec.test_recipient_email}`
                          : 'Saved draft'}
                      </div>
                      {rec.preview_url && (
                        <a
                          href={rec.preview_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11.5px] text-[#0044FF] hover:underline mt-0.5"
                        >
                          <span>Preview receipt</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={rec.status}
                        onChange={(e) =>
                          handleStatusChange(rec.id, e.target.value as OutreachStatus)
                        }
                        className="px-2 py-1 text-[12px] font-mono-tech bg-white border border-slate-300 rounded focus:outline-none focus:border-[#0044FF]"
                      >
                        {STATUSES.filter((s) => s.key !== 'all').map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <div className="text-[11px] font-mono-tech text-slate-400 mt-1">
                        {new Date(rec.updated_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]">
                      {editingNotesId === rec.id ? (
                        <div className="space-y-1.5">
                          <textarea
                            rows={2}
                            value={notesDraft}
                            onChange={(e) => setNotesDraft(e.target.value)}
                            className="w-full px-2 py-1 text-[12px] border border-slate-300 rounded focus:outline-none focus:border-[#0044FF]"
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveNotes(rec.id)}
                              className="px-2 py-0.5 text-[11.5px] bg-[#0044FF] text-white rounded cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNotesId(null)}
                              className="px-2 py-0.5 text-[11.5px] border border-slate-300 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNotesId(rec.id);
                            setNotesDraft(rec.notes || '');
                          }}
                          className="text-left text-[12px] text-slate-600 hover:text-slate-900 line-clamp-2 cursor-pointer"
                        >
                          {rec.notes || 'Click to add follow-up note...'}
                        </button>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(rec.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        aria-label="Delete outreach record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
