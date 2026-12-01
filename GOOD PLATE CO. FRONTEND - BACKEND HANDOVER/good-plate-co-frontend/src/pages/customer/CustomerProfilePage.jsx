import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { User, MapPin, CheckCircle2, ShieldCheck } from 'lucide-react';

export default function CustomerProfilePage() {
  const { currentUser, userAddresses, addAddress } = useApp();

  const user = currentUser || {
    name: "Priya Sharma",
    email: "customer@thegoodplate.com",
    phone: "+91 98765 43210"
  };

  const [showAddAddress, setShowAddAddress] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newLine, setNewLine] = useState('');
  const [newPin, setNewPin] = useState('');
  const [spiceLevel, setSpiceLevel] = useState('Medium');
  const [dietaryNotes, setDietaryNotes] = useState('Low salt, no onion/garlic on Tuesdays');
  const [prefSaved, setPrefSaved] = useState(false);

  const handleAddAddress = (e) => {
    e.preventDefault();
    if (!newLine || !newPin) return;
    addAddress({
      label: newLabel || 'Home',
      line1: newLine,
      city: 'Bengaluru',
      pincode: newPin,
      isDefault: false
    });
    setNewLabel('');
    setNewLine('');
    setNewPin('');
    setShowAddAddress(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18181B]">My Profile</h2>
        <p className="text-xs text-zinc-600">Manage your contact details, delivery addresses, and dietary preferences.</p>
      </div>

      {/* Profile Info */}
      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Contact Details</h3>
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <span className="text-zinc-500 block">Full Name</span>
            <strong className="text-sm text-[#18181B] block mt-1">{user.name}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <span className="text-zinc-500 block">Email Address</span>
            <strong className="text-sm text-[#18181B] block mt-1">{user.email}</strong>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200">
            <span className="text-zinc-500 block">Phone Number</span>
            <strong className="text-sm text-[#18181B] block mt-1">{user.phone || '+91 98765 43210'}</strong>
          </div>
        </div>
      </div>

      {/* Delivery Addresses */}
      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-[#18181B]">Saved Delivery Addresses</h3>
          <button
            onClick={() => setShowAddAddress(!showAddAddress)}
            className="px-3.5 py-1.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-sm hover:bg-[#B00312] transition"
          >
            {showAddAddress ? 'Close' : '+ Add Address'}
          </button>
        </div>

        {/* Add address form */}
        {showAddAddress && (
          <form onSubmit={handleAddAddress} className="p-4 rounded-2xl bg-[#FFF9F0] border border-[#E8D6BD] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Label</label>
                <input 
                  type="text" 
                  value={newLabel} 
                  onChange={e => setNewLabel(e.target.value)}
                  placeholder="e.g. Office / Home" 
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
                />
              </div>
              <div>
                <label className="text-xs font-bold text-zinc-700 block mb-1">Pincode</label>
                <input 
                  type="text" 
                  value={newPin} 
                  onChange={e => setNewPin(e.target.value)}
                  placeholder="e.g. 560103"
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-700 block mb-1">Full Street Address</label>
              <input 
                type="text" 
                value={newLine} 
                onChange={e => setNewLine(e.target.value)}
                placeholder="Building, street, landmark..." 
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs" 
              />
            </div>
            <div className="flex justify-end gap-2">
              <button 
                type="button" 
                onClick={() => setShowAddAddress(false)}
                className="px-3 py-1.5 rounded-lg border text-xs text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="px-4 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-bold hover:bg-zinc-800"
              >
                Save Address
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {(userAddresses || []).map((addr) => (
            <div key={addr.id} className="p-3.5 rounded-xl border border-zinc-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-xs font-bold text-[#18181B]">{addr.label}</strong>
                  {addr.isDefault && (
                    <span className="text-[10px] bg-red-100 text-[#D90416] px-2 py-0.5 rounded-full font-bold">Default</span>
                  )}
                </div>
                <p className="text-xs text-zinc-600 mt-0.5">{addr.line1}, {addr.city} - {addr.pincode}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dietary Preferences */}
      <div className="p-6 rounded-3xl bg-white border border-[#E8D6BD] shadow-soft space-y-4">
        <h3 className="font-bold text-base text-[#18181B]">Dietary & Food Preferences</h3>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-zinc-700 block mb-1.5">Spice Preference</label>
            <select 
              value={spiceLevel}
              onChange={(e) => setSpiceLevel(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs bg-white"
            >
              <option value="Mild">Mild (Gentle spices, child-friendly)</option>
              <option value="Medium">Medium (Balanced traditional homestyle)</option>
              <option value="Spicy">Spicy (Authentic desi heat)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-700 block mb-1.5">Dietary Notes</label>
            <input
              type="text"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8D6BD] text-xs"
              placeholder="e.g. low salt, peanut caution"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => { setPrefSaved(true); setTimeout(() => setPrefSaved(false), 3000); }}
            className="px-5 py-2.5 rounded-xl bg-[#D90416] text-white text-xs font-bold shadow-brand hover:bg-[#B00312] transition"
          >
            Save Preferences
          </button>
          {prefSaved && (
            <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Preferences updated successfully!
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
