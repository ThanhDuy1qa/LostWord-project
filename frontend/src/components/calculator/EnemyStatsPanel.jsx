import React from 'react';
import { getElementIconUrl, toCloudImageUrl } from '../../utils/imageUtils';

const ELEMENTS = [
  { key: 'Fire', label: 'Fire' },
  { key: 'Water', label: 'Water' },
  { key: 'Wood', label: 'Wood' },
  { key: 'Metal', label: 'Metal' },
  { key: 'Earth', label: 'Earth' },
  { key: 'Sun', label: 'Sun' },
  { key: 'Moon', label: 'Moon' },
  { key: 'Star', label: 'Star' },
];

const AFFINITY_OPTIONS = [
  { label: 'Res', value: 0.5, activeClass: 'border-[#633232] bg-[#2B1717] text-[#C9858E]' },
  { label: 'Neutral', value: 1, activeClass: 'border-[#C8A464] bg-[#2B2216] text-[#E6C78A]' },
  { label: 'Eff', value: 2, activeClass: 'border-[#4E6E54] bg-[#1E2E22] text-[#89A88E]' },
];

const ENEMY_DEBUFF_GROUPS = [
  {
    id: 'yangDefDown',
    label: 'Yang DEF Down',
    icon: '/image/effect/YangDefDown.webp',
    rankIKey: 'enemyYangDefDown',
    rankIIKey: 'enemyYangDefDownII',
  },
  {
    id: 'yinDefDown',
    label: 'Yin DEF Down',
    icon: '/image/effect/YinDefDown.webp',
    rankIKey: 'enemyYinDefDown',
    rankIIKey: 'enemyYinDefDownII',
  },
  {
    id: 'critDefDown',
    label: 'Crit DEF Down',
    icon: '/image/effect/CritDefDown.webp',
    rankIKey: 'critDefDown',
    rankIIKey: 'critDefDownII',
  },
];

const DebuffRow = ({ badge, value, onUpdate, isRankII = false }) => (
  <div className="flex items-center justify-between gap-2">
    <span
      className={`text-[11px] font-bold uppercase tracking-wider ${
        isRankII ? 'text-fuchsia-300' : 'text-[#9E917A]'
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
            ? 'border border-[#C9858E] bg-[#3A1F1F] text-[#F2D1D5]'
            : 'border border-[#4D3030] bg-[#1C1414] text-[#C9858E] hover:bg-[#2B1717]'
        }`}
      >
        MAX
      </button>
    </div>
  </div>
);

export default function EnemyStatsPanel({
  enemyStats,
  buffs = {},
  onEnemyChange,
  onBuffChange,
  onResetEnemyDebuffs,
}) {
  const eleMap = enemyStats.ele_mults || {};

  const getEleValue = (elKey) =>
    eleMap[elKey] !== undefined
      ? Number(eleMap[elKey])
      : Number(enemyStats.ele_mult_override ?? 1);

  const setEleValue = (elKey, val) => {
    onEnemyChange({
      ...enemyStats,
      ele_mults: { ...eleMap, [elKey]: val },
    });
  };

  const setAllElements = (val) => {
    const nextMap = {};
    ELEMENTS.forEach(({ key }) => {
      nextMap[key] = val;
    });
    onEnemyChange({
      ...enemyStats,
      ele_mult_override: val,
      ele_mults: nextMap,
    });
  };

  // Không cho phép DEF <= 0
  const updateDef = (field, rawVal) => {
    const parsed = Math.max(1, Number(rawVal) || 1);
    onEnemyChange({ ...enemyStats, [field]: parsed });
  };

  const updateDebuff = (key, nextVal) => {
    if (!onBuffChange) return;
    const num = Math.max(-10, Math.min(10, Number(nextVal) || 0));
    onBuffChange({ ...buffs, [key]: num });
  };

  // MAX ALL chỉ max Rank I, giữ nguyên Rank II
  const handleMaxAllDebuffs = () => {
    if (!onBuffChange) return;
    const maxed = {};
    ENEMY_DEBUFF_GROUPS.forEach(({ rankIKey }) => {
      maxed[rankIKey] = 10;
    });
    onBuffChange({ ...buffs, ...maxed });
  };

  return (
    <div className="space-y-4 rounded-xl border border-[#4D3030] bg-[#141210]/70 p-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#2E2821] pb-2">
        <h2 className="font-serif text-sm font-bold uppercase tracking-wider text-[#C9858E]">
          Enemy
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleMaxAllDebuffs}
            className="rounded border border-[#633232] bg-[#2B1717] px-2.5 py-1 text-[11px] font-bold text-[#C9858E] transition hover:bg-[#3A1F1F]"
          >
            MAX ALL
          </button>
          <button
            type="button"
            onClick={onResetEnemyDebuffs}
            className="rounded border border-[#453C31] bg-[#1C1A17] px-2.5 py-1 text-[11px] font-bold text-[#DFD5C0] transition hover:border-[#C8A464]"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Enemy Defense Stats (Min 1, Default 6000) */}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A]">
          Yang DEF
          <input
            type="number"
            min={1}
            value={enemyStats.yang_def}
            onChange={(e) => updateDef('yang_def', e.target.value)}
            className="rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#EDE6D6] outline-none focus:border-[#C8A464]"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A]">
          Yin DEF
          <input
            type="number"
            min={1}
            value={enemyStats.yin_def}
            onChange={(e) => updateDef('yin_def', e.target.value)}
            className="rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#EDE6D6] outline-none focus:border-[#C8A464]"
          />
        </label>
      </div>

      {/* Enemy Debuffs (Yang / Yin / Crit — Rank I & Rank II) */}
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#C9858E]">
          Enemy Debuffs
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-3">
          {ENEMY_DEBUFF_GROUPS.map(({ id, label, icon, rankIKey, rankIIKey }) => (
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

              <DebuffRow
                badge="Rank I"
                value={buffs[rankIKey] ?? 0}
                onUpdate={(v) => updateDebuff(rankIKey, v)}
              />
              <DebuffRow
                badge="Rank II"
                value={buffs[rankIIKey] ?? 0}
                onUpdate={(v) => updateDebuff(rankIIKey, v)}
                isRankII
              />
            </div>
          ))}
        </div>
      </div>

      {/* Element Affinity per Element */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#9E917A]">Element Affinity</span>
          <div className="flex items-center gap-1">
            {AFFINITY_OPTIONS.map((opt) => (
              <button
                key={`all-${opt.value}`}
                type="button"
                onClick={() => setAllElements(opt.value)}
                className="rounded border border-[#3B332A] bg-[#1C1A17] px-2 py-0.5 text-[10px] font-bold text-[#DFD5C0] transition hover:border-[#C8A464] hover:text-[#E6C78A]"
              >
                All {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {ELEMENTS.map(({ key, label }) => {
            const currentVal = getEleValue(key);
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#2E2821] bg-[#0D0C0B]/80 px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <img
                    src={getElementIconUrl(key)}
                    alt={label}
                    title={label}
                    className="h-5 w-5 shrink-0 object-contain"
                  />
                  <span className="text-xs font-medium text-[#EDE6D6]">{label}</span>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {AFFINITY_OPTIONS.map((opt) => {
                    const isActive = currentVal === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEleValue(key, opt.value)}
                        className={`rounded border px-2 py-1 text-[10px] font-bold transition active:scale-95 ${
                          isActive
                            ? opt.activeClass
                            : 'border-[#2E2821] bg-[#141210] text-[#9E917A] hover:text-[#EDE6D6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}