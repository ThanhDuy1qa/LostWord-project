import React from 'react';

const ALLY_BUFF_FIELDS = [
  { key: 'yangAtk', label: 'Yang ATK' },
  { key: 'yangAtkII', label: 'Yang ATK II', isRankII: true },
  { key: 'yinAtk', label: 'Yin ATK' },
  { key: 'yinAtkII', label: 'Yin ATK II', isRankII: true },
  { key: 'yangDef', label: 'Yang DEF (Hard)' },
  { key: 'yangDefII', label: 'Yang DEF II (Hard)', isRankII: true },
  { key: 'yinDef', label: 'Yin DEF (Hard)' },
  { key: 'yinDefII', label: 'Yin DEF II (Hard)', isRankII: true },
  { key: 'agi', label: 'Agility (Slice)' },
  { key: 'agiII', label: 'Agility II (Slice)', isRankII: true },
  { key: 'critAtk', label: 'Crit ATK' },
  { key: 'critAtkII', label: 'Crit ATK II', isRankII: true },
  { key: 'acc', label: 'Accuracy' },
  { key: 'accII', label: 'Accuracy II', isRankII: true },
];

export default function BuffSelectorPanel({ buffs, onChange, onReset }) {
  const updateVal = (key, nextVal) => {
    const num = Math.max(-10, Math.min(10, Number(nextVal) || 0));
    onChange({ ...buffs, [key]: num });
  };

  const handleMaxAll = () => {
    const maxed = {};
    ALLY_BUFF_FIELDS.forEach(({ key }) => {
      maxed[key] = 10;
    });
    onChange({ ...buffs, ...maxed });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
          Buff / Debuff bản thân (Rank I & II)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleMaxAll}
            className="rounded border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/35"
          >
            MAX ALL (+10)
          </button>
          <button
            type="button"
            onClick={onReset}
            className="rounded border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-gray-200 hover:bg-white/20"
          >
            Reset 0
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ALLY_BUFF_FIELDS.map(({ key, label, isRankII }) => {
          const val = buffs[key] ?? 0;
          return (
            <div
              key={key}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                isRankII
                  ? 'border-cyan-400/25 bg-cyan-950/20'
                  : 'border-white/10 bg-black/40'
              }`}
            >
              <span
                className={`truncate text-xs ${
                  isRankII ? 'font-medium text-cyan-200' : 'text-gray-200'
                }`}
              >
                {label}
              </span>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateVal(key, val - 1)}
                  className="h-8 w-8 rounded-md bg-rose-500/20 text-sm font-bold text-rose-300 active:scale-95 hover:bg-rose-500/35"
                >
                  −
                </button>
                <input
                  type="number"
                  min={-10}
                  max={10}
                  value={val}
                  onChange={(e) => updateVal(key, e.target.value)}
                  className={`h-8 w-11 rounded-md border border-white/15 bg-black/70 text-center text-xs font-bold outline-none ${
                    val > 0 ? 'text-emerald-400' : val < 0 ? 'text-rose-400' : 'text-gray-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => updateVal(key, val + 1)}
                  className="h-8 w-8 rounded-md bg-emerald-500/20 text-sm font-bold text-emerald-300 active:scale-95 hover:bg-emerald-500/35"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => updateVal(key, 10)}
                  className={`h-8 rounded-md px-2 text-[11px] font-bold transition active:scale-95 ${
                    val === 10
                      ? 'bg-emerald-500 text-black'
                      : 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30'
                  }`}
                >
                  MAX
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}