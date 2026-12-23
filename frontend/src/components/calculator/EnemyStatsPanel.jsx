import React from 'react';

export default function EnemyStatsPanel({ enemyStats, mode, maxBoost, onEnemyChange, onModeChange, onMaxBoostChange }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/40 p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-sky-300">
        Kẻ địch & Kịch bản
      </h3>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Enemy Yang DEF
          <input
            type="number"
            min={0}
            value={enemyStats.yang_def}
            onChange={(e) => onEnemyChange({ ...enemyStats, yang_def: Number(e.target.value) || 0 })}
            className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Enemy Yin DEF
          <input
            type="number"
            min={0}
            value={enemyStats.yin_def}
            onChange={(e) => onEnemyChange({ ...enemyStats, yin_def: Number(e.target.value) || 0 })}
            className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Max Boost (P)
          <select
            value={maxBoost}
            onChange={(e) => onMaxBoostChange(Number(e.target.value))}
            className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
          >
            <option value={0}>0P</option>
            <option value={1}>1P</option>
            <option value={2}>2P</option>
            <option value={3}>3P</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300 sm:col-span-2">
          Trạng thái
          <select
            value={mode}
            onChange={(e) => onModeChange(e.target.value)}
            className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
          >
            <option value="ZERO_BUFF">Normal (Có tính buff/debuff)</option>
            <option value="FULL_BREAK">Full Break</option>
            <option value="RAW_DAMAGE">Raw Damage (Chỉ Element / Bullet Type)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Hệ số Element
          <select
            value={enemyStats.ele_mult_override ?? ''}
            onChange={(e) =>
              onEnemyChange({
                ...enemyStats,
                ele_mult_override: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
          >
            <option value="">Tự động</option>
            <option value="2">Weak (2.0x)</option>
            <option value="1">Neutral (1.0x)</option>
            <option value="0.5">Resist (0.5x)</option>
          </select>
        </label>
      </div>
    </div>
  );
}