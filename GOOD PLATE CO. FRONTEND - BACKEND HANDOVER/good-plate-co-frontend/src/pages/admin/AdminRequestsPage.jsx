import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Search } from 'lucide-react';

export default function AdminRequestsPage() {
  const { requests, updateRequestStatus } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [requestStatusFilter, setRequestStatusFilter] = useState('all');

  const [resolveModal, setResolveModal] = useState(false);
  const [selectedReq, setSelectedReq] = useState(null);
  const [resolutionStatus, setResolutionStatus] = useState('Resolved');
  const [adminResolutionNote, setAdminResolutionNote] = useState('');

  const filteredRequests = (requests || []).filter(r => {
    const matchesStatus = requestStatusFilter === 'all' || r.status === requestStatusFilter;
    const matchesSearch = (r.customerName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (r.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (r.id || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handleOpenResolveReq = (req) => {
    setSelectedReq(req);
    setResolutionStatus(req.status === 'Pending' ? 'In Progress' : 'Resolved');
    setAdminResolutionNote(req.adminNotes || '');
    setResolveModal(true);
  };

  const handleSaveReqResolution = (e) => {
    e.preventDefault();
    if (!selectedReq) return;
    updateRequestStatus(selectedReq.id, resolutionStatus, adminResolutionNote);
    setResolveModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Customer Service Requests</h1>
          <p className="text-xs text-zinc-600">Review pause requests, dietary change notes, and general inquiries.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search ticket, customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white w-48 sm:w-60"
            />
          </div>

          <select
            value={requestStatusFilter}
            onChange={(e) => setRequestStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
        <div className="divide-y divide-zinc-100">
          {filteredRequests.map((req) => (
            <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-bold text-[#18181B]">{req.subject || req.category}</strong>
                  <span className="font-mono text-zinc-400">({req.id})</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-[#D90416]">
                    {req.category}
                  </span>
                </div>
                <p className="text-zinc-600">{req.description || 'Customer raised a service request.'}</p>
                <span className="text-zinc-400 block">Customer: {req.customerName || 'Priya Sharma'} • Date: {req.dateRaised || '2026-11-28'}</span>
              </div>

              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-1 rounded-full font-bold ${
                  req.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {req.status}
                </span>

                <button
                  onClick={() => handleOpenResolveReq(req)}
                  className="px-3 py-1.5 rounded-xl border border-zinc-300 hover:border-[#D90416] text-xs font-bold transition"
                >
                  Manage →
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Resolution Modal */}
      {resolveModal && selectedReq && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <form onSubmit={handleSaveReqResolution} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-[#E8D6BD]">
            <h3 className="text-lg font-bold text-[#18181B]">Manage Request: {selectedReq.id}</h3>
            <p className="text-xs text-zinc-600">{selectedReq.subject || selectedReq.category}</p>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Status</label>
              <select
                value={resolutionStatus}
                onChange={e => setResolutionStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs bg-white"
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Admin Action Notes</label>
              <textarea
                rows="3"
                value={adminResolutionNote}
                onChange={e => setAdminResolutionNote(e.target.value)}
                placeholder="Action taken to assist customer..."
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs"
              ></textarea>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResolveModal(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D90416] text-white text-xs font-bold hover:bg-[#B00312] transition shadow-brand"
              >
                Update Ticket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
