import React from 'react';
import { toCloudImageUrl } from '../../utils/imageUtils';

const ALLY_STAT_GROUPS = [
  {
    id: 'yangAtk',
    label: 'Yang ATK',
    icon: '/image/effect/YangAtkUp.webp',
    rankIKey: 'yangAtk',
    rankIIKey: 'yangAtkII',
  },
  {
    id: 'yinAtk',
    label: 'Yin ATK',
    icon: '/image/effect/YinAtkUp.webp',
    rankIKey: 'yinAtk',
    rankIIKey: 'yinAtkII',
  },
  {
    id: 'yangDef',
    label: 'Yang DEF',
    icon: '/image/effect/YangDefUp.webp',
    rankIKey: 'yangDef',
    rankIIKey: 'yangDefII',
  },
  {
    id: 'yinDef',
    label: 'Yin DEF',
    icon: '/image/effect/YinDefUp.webp',
    rankIKey: 'yinDef',
    rankIIKey: 'yinDefII',
  },
  {
    id: 'agi',
    label: 'Agility',
    icon: '/image/effect/AgilityUp.webp',
    rankIKey: 'agi',
    rankIIKey: 'agiII',
  },
  {
    id: 'critAtk',
    label: 'Crit ATK',
    icon: '/image/effect/CritAtkUp.webp',
    rankIKey: 'critAtk',
    rankIIKey: 'critAtkII',
  },
  {
    id: 'acc',
    label: 'Accuracy',
    icon: '/image/effect/AccuracyUp.webp',
    rankIKey: 'acc',
    rankIIKey: 'accII',
  },
];

const StatRow = ({ badge, value, onUpdate, isRankII = false }) => (
  <div className="flex items-center justify-between gap-2">
    <span
      className={`text-[11px] font-bold uppercase tracking-wider ${
        isRankII ? 'text-cyan-300' : 'text-[#9E917A]'
      }`}
    >
      {badge}
    </span>

    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={() => onUpdate(value - 1)}
        className="h-7 w-7 rounded-md border border-[#633232] bg-[#2B1717] text-xs font-bold text-[#C9858E] transition active:scale-95 hover:bg-[#3A1F1F]"
      >
        −
      </button>
      <input
        type="number"
        min={-10}
        max={10}
        value={value}
        onChange={(e) => onUpdate(e.target.value)}
        className={`h-7 w-11 rounded-md border border-[#3B332A] bg-[#0D0C0B] text-center text-xs font-bold tabular-nums outline-none ${
          value > 0 ? 'text-[#89A88E]' : value < 0 ? 'text-[#C9858E]' : 'text-[#9E917A]'
        }`}
      />
      <button
        type="button"
        onClick={() => onUpdate(value + 1)}
        className="h-7 w-7 rounded-md border border-[#3E5242] bg-[#181B18] text-xs font-bold text-[#89A88E] transition active:scale-95 hover:bg-[#222B22]"
      >
        +
      </button>
      <button
        type="button"
        onClick={() => onUpdate(value === 10 ? 0 : 10)}
        className={`h-7 rounded-md px-2 text-[10px] font-bold transition active:scale-95 ${
          value === 10
            ? 'border border-[#C8A464] bg-[#2B2216] text-[#E6C78A]'
            : 'border border-[#332C24] bg-[#1C1A17] text-[#9E917A] hover:text-[#E6C78A]'
        }`}
      >
        MAX
      </button>
    </div>
  </div>
);

export default function BuffSelectorPanel({ buffs, onChange, onReset }) {
  const updateVal = (key, nextVal) => {
    const num = Math.max(-10, Math.min(10, Number(nextVal) || 0));
    onChange({ ...buffs, [key]: num });
  };

  // MAX ALL chỉ max Rank I, giữ nguyên Rank II
  const handleMaxAll = () => {
    const maxed = {};
    ALLY_STAT_GROUPS.forEach(({ rankIKey }) => {
      maxed[rankIKey] = 10;
    });
    onChange({ ...buffs, ...maxed });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-serif text-xs font-bold uppercase tracking-wider text-[#E6C78A]">
          Ally Buffs & Debuffs
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleMaxAll}
            className="rounded border border-[#3E5242] bg-[#181B18] px-2.5 py-1 text-[11px] font-bold text-[#89A88E] transition hover:bg-[#222B22]"
          >
            MAX ALL
          </button>
          <button
            type="button"
            onClick={onReset}
            className="rounded border border-[#453C31] bg-[#1C1A17] px-2.5 py-1 text-[11px] font-bold text-[#DFD5C0] transition hover:border-[#C8A464]"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {ALLY_STAT_GROUPS.map(({ id, label, icon, rankIKey, rankIIKey }) => (
          <div
            key={id}
            className="flex flex-col gap-2 rounded-lg border border-[#3B332A] bg-[#0D0C0B]/80 p-2.5"
          >
            <div className="flex items-center gap-2 border-b border-[#26211B] pb-1.5">
              <img
                src={toCloudImageUrl(icon)}
                alt={label}
                title={label}
                className="h-6 w-6 shrink-0 object-contain"
              />
              <span className="text-xs font-semibold text-[#EDE6D6]">{label}</span>
            </div>

            <StatRow
              badge="Rank I"
              value={buffs[rankIKey] ?? 0}
              onUpdate={(v) => updateVal(rankIKey, v)}
            />

            <StatRow
              badge="Rank II"
              value={buffs[rankIIKey] ?? 0}
              onUpdate={(v) => updateVal(rankIIKey, v)}
              isRankII
            />
          </div>
        ))}
      </div>
    </div>
  );
}