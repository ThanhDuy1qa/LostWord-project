import React from 'react';

const ENEMY_DEBUFF_FIELDS = [
  { key: 'enemyYangDefDown', label: 'Yang DEF Down' },
  { key: 'enemyYangDefDownII', label: 'Yang DEF Down II', isRankII: true },
  { key: 'enemyYinDefDown', label: 'Yin DEF Down' },
  { key: 'enemyYinDefDownII', label: 'Yin DEF Down II', isRankII: true },
  { key: 'critDefDown', label: 'Crit DEF Down' },
  { key: 'critDefDownII', label: 'Crit DEF Down II', isRankII: true },
];

const ELE_OPTIONS = [
  { label: 'Weak (2.0x)', value: 2, activeClass: 'bg-emerald-600 text-white border-emerald-400' },
  { label: 'Neutral (1.0x)', value: 1, activeClass: 'bg-amber-600 text-white border-amber-400' },
  { label: 'Resist (0.5x)', value: 0.5, activeClass: 'bg-rose-600 text-white border-rose-400' },
];

export default function EnemyStatsPanel({
  enemyStats,
  buffs,
  onEnemyChange,
  onBuffChange,
  onResetEnemyDebuffs,
}) {
  const currentEle = enemyStats.ele_mult_override ?? 1;

  const updateDebuff = (key, nextVal) => {
    const num = Math.max(-10, Math.min(10, Number(nextVal) || 0));
    onBuffChange({ ...buffs, [key]: num });
  };

  const handleMaxAllDebuffs = () => {
    const maxed = {};
    ENEMY_DEBUFF_FIELDS.forEach(({ key }) => {
      maxed[key] = 10;
    });
    onBuffChange({ ...buffs, ...maxed });
  };

  return (
    <div className="space-y-4 rounded-xl border border-rose-400/25 bg-black/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wide text-rose-300">
          Kẻ thù (Enemy)
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleMaxAllDebuffs}
            className="rounded border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/35"
          >
            MAX ALL (10)
          </button>
          <button
            type="button"
            onClick={onResetEnemyDebuffs}
            className="rounded border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-gray-200 hover:bg-white/20"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Chọn nhanh Weak / Neutral / Resist */}
      <div className="space-y-1.5">
        <span className="text-xs text-gray-300">Khắc hệ Element</span>
        <div className="grid grid-cols-3 gap-2">
          {ELE_OPTIONS.map((opt) => {
            const isActive = Number(currentEle) === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onEnemyChange({ ...enemyStats, ele_mult_override: opt.value })}
                className={`rounded-lg border px-2 py-2 text-xs font-semibold transition active:scale-95 ${
                  isActive
                    ? opt.activeClass
                    : 'border-white/15 bg-black/50 text-gray-300 hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chỉ số phòng thủ kẻ địch */}
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Enemy Yang DEF
          <input
            type="number"
            min={0}
            value={enemyStats.yang_def}
            onChange={(e) => onEnemyChange({ ...enemyStats, yang_def: Number(e.target.value) || 0 })}
            className="rounded border border-white/15 bg-black/60 px-2.5 py-2 text-white"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Enemy Yin DEF
          <input
            type="number"
            min={0}
            value={enemyStats.yin_def}
            onChange={(e) => onEnemyChange({ ...enemyStats, yin_def: Number(e.target.value) || 0 })}
            className="rounded border border-white/15 bg-black/60 px-2.5 py-2 text-white"
          />
        </label>
      </div>

      {/* Debuff áp lên kẻ địch */}
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-rose-200">
          Debuff lên kẻ địch (Rank I & II)
        </span>
        <div className="space-y-2">
          {ENEMY_DEBUFF_FIELDS.map(({ key, label, isRankII }) => {
            const val = buffs[key] ?? 0;
            return (
              <div
                key={key}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                  isRankII
                    ? 'border-fuchsia-400/25 bg-fuchsia-950/20'
                    : 'border-white/10 bg-black/40'
                }`}
              >
                <span
                  className={`truncate text-xs ${
                    isRankII ? 'font-medium text-fuchsia-200' : 'text-gray-200'
                  }`}
                >
                  {label}
                </span>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateDebuff(key, val - 1)}
                    className="h-8 w-8 rounded-md bg-rose-500/20 text-sm font-bold text-rose-300 active:scale-95 hover:bg-rose-500/35"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={-10}
                    max={10}
                    value={val}
                    onChange={(e) => updateDebuff(key, e.target.value)}
                    className={`h-8 w-11 rounded-md border border-white/15 bg-black/70 text-center text-xs font-bold outline-none ${
                      val > 0 ? 'text-emerald-400' : val < 0 ? 'text-rose-400' : 'text-gray-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => updateDebuff(key, val + 1)}
                    className="h-8 w-8 rounded-md bg-emerald-500/20 text-sm font-bold text-emerald-300 active:scale-95 hover:bg-emerald-500/35"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDebuff(key, 10)}
                    className={`h-8 rounded-md px-2 text-[11px] font-bold transition active:scale-95 ${
                      val === 10
                        ? 'bg-rose-500 text-white'
                        : 'border border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30'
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
    </div>
  );
}