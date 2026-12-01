import React from 'react';
import { Check } from 'lucide-react';

export default function SubscriptionWizardNav({ currentStep = 1 }) {
  const steps = [
    { number: 1, label: 'Plan' },
    { number: 2, label: 'Meals' },
    { number: 3, label: 'Address' },
    { number: 4, label: 'Review' },
    { number: 5, label: 'Payment' },
    { number: 6, label: 'Done' }
  ];

  return (
    <div className="w-full max-w-3xl mx-auto mb-8 px-4">
      <div className="flex items-center justify-between relative">
        {/* Background track line */}
        <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-1 bg-[#E8D6BD] -z-0">
          <div 
            className="h-full bg-[#D90416] transition-all duration-300"
            style={{ width: `${Math.max(0, Math.min(100, ((currentStep - 1) / (steps.length - 1)) * 100))}%` }}
          />
        </div>

        {steps.map((s) => {
          const isDone = s.number < currentStep;
          const isCurrent = s.number === currentStep;

          return (
            <div key={s.number} className="flex flex-col items-center gap-1.5 z-10">
              <div 
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-sm ${
                  isDone 
                    ? 'bg-[#25D366] text-white' 
                    : isCurrent 
                    ? 'bg-[#D90416] text-white ring-4 ring-red-100 scale-110 shadow-brand' 
                    : 'bg-white text-zinc-400 border-2 border-[#E8D6BD]'
                }`}
              >
                {isDone ? <Check className="w-4 h-4 stroke-[3]" /> : s.number}
              </div>
              <span className={`text-[11px] font-bold tracking-tight whitespace-nowrap ${
                isCurrent ? 'text-[#D90416]' : isDone ? 'text-zinc-800' : 'text-zinc-400'
              }`}>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
