import React from 'react';

const BUFF_FIELDS = [
  { key: 'yangAtk', label: 'Yang ATK' },
  { key: 'yinAtk', label: 'Yin ATK' },
  { key: 'yangDef', label: 'Yang DEF (Hard)' },
  { key: 'yinDef', label: 'Yin DEF (Hard)' },
  { key: 'agi', label: 'Agility (Slice)' },
  { key: 'critAtk', label: 'Crit ATK' },
  { key: 'acc', label: 'Accuracy' },
  { key: 'enemyYangDefDown', label: 'Enemy Yang DEF Down' },
  { key: 'enemyYinDefDown', label: 'Enemy Yin DEF Down' },
  { key: 'critDefDown', label: 'Enemy Crit DEF Down' },
];

export default function BuffSelectorPanel({ buffs, onChange, onReset }) {
  const handleStep = (key, val) => {
    const num = Math.max(-10, Math.min(10, Number(val) || 0));
    onChange({ ...buffs, [key]: num });
  };

  return (
    <div className="rounded-lg border border-white/10 bg-black/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-amber-300">
          Buff / Debuff (-10 đến 10)
        </h3>
        <button
          type="button"
          onClick={onReset}
          className="rounded bg-white/10 px-2.5 py-1 text-xs hover:bg-white/20"
        >
          Reset 0
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BUFF_FIELDS.map(({ key, label }) => {
          const value = buffs[key] ?? 0;
          return (
            <div key={key} className="flex flex-col gap-1">
              <div className="flex justify-between text-xs">
                <span className="text-gray-300">{label}</span>
                <span className={value > 0 ? 'text-emerald-400' : value < 0 ? 'text-rose-400' : 'text-gray-400'}>
                  {value > 0 ? `+${value}` : value}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={-10}
                  max={10}
                  step={1}
                  value={value}
                  onChange={(e) => handleStep(key, e.target.value)}
                  className="w-full accent-amber-400"
                />
                <input
                  type="number"
                  min={-10}
                  max={10}
                  value={value}
                  onChange={(e) => handleStep(key, e.target.value)}
                  className="w-14 rounded border border-white/15 bg-black/60 px-1.5 py-0.5 text-center text-xs text-white"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}