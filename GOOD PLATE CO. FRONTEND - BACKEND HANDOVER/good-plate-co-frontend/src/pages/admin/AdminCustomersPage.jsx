import React, { useState } from 'react';
import { Search } from 'lucide-react';

export default function AdminCustomersPage() {
  const [searchQuery, setSearchQuery] = useState('');

  const mockCustomers = [
    { id: "usr-cust-001", name: "Priya Sharma", email: "priya@gmail.com", phone: "+91 98765 43210", plan: "Monthly Ghar (26 Days)", zone: "Bellandur", status: "Active" },
    { id: "usr-cust-002", name: "Rahul Deshmukh", email: "rahul.d@yahoo.com", phone: "+91 98111 22334", plan: "Weekly Fresh (7 Days)", zone: "HSR Layout", status: "Active" },
    { id: "usr-cust-003", name: "Ananya Iyer", email: "ananya.iyer@gmail.com", phone: "+91 99000 11223", plan: "Executive Wellness (High Protein)", zone: "Whitefield", status: "Active" },
    { id: "usr-cust-004", name: "Kunal Mehra", email: "kunal.m@outlook.com", phone: "+91 98450 99887", plan: "Trial Dabba (3 Days)", zone: "Indiranagar", status: "Active" }
  ];

  const filtered = mockCustomers.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.zone.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#18181B]">Customer Directory</h1>
          <p className="text-xs text-zinc-600">Manage subscriber profiles, plans, delivery zones, and contact details.</p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search customer, email, zone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-2 rounded-xl border border-[#E8D6BD] text-xs bg-white w-full sm:w-64"
          />
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[#E8D6BD] shadow-soft overflow-hidden">
        <div className="divide-y divide-zinc-100">
          {filtered.map((cust) => (
            <div key={cust.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F0]/40 transition text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <strong className="text-sm font-bold text-[#18181B]">{cust.name}</strong>
                  <span className="font-mono text-zinc-400">({cust.id})</span>
                </div>
                <p className="text-zinc-600">Email: {cust.email} • Phone: {cust.phone}</p>
                <span className="text-zinc-500 block">Delivery Zone: <strong>{cust.zone}</strong></span>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <span className="font-bold text-[#D90416] block">{cust.plan}</span>
                  <span className="text-emerald-700 font-semibold">{cust.status}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
