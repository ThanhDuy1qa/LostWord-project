import React, { memo, useMemo } from 'react';
import { filterEffectsByContext } from '../utils/effectFilter';

const PASSIVE_TRIGGERS = [
  { value: 'WHEN_ATTACKED', label: 'When Attacked (Khi bị tấn công)' },
  { value: 'AFTER_BEING_HIT', label: 'After Being Hit (Sau khi trúng đòn)' },
  { value: 'TURN_START', label: 'At Turn Start (Đầu lượt)' },
  { value: 'START_OF_WAVE', label: 'Start of Wave (Đầu Wave)' },
  { value: 'PASSIVE', label: 'Passive (Mặc định / Ngoài trận)' },
];

const TARGET_OPTIONS = ['SELF', 'ENEMIES', 'ALLIES'];

const HP_CONDITION_PRESETS = ['<= 25%', '<= 50%', '<= 75%', '>= 50%', '>= 75%', '>= 100%'];

const DMG_SOURCE_PRESETS = [
  // Bullet types
  'Normal', 'Laser', 'Slash', 'Hard', 'Heavy', 'Energy', 'Body', 'Liquid', 'Light', 'Missile', 'Ofuda',
  // Elements
  'Sun', 'Moon', 'Fire', 'Water', 'Wood', 'Metal', 'Earth', 'Star', 'No Element',
  // Common Tags
  'Human', 'Youkai', 'God', 'Fairy', 'Magician', 'Ghost',
];

const EXTRA_PASSIVE_EFFECTS = [
  { effect_code: 'DMG_REDUCTION', effect_name: 'DMG Reduction', effect_group: 'Combat Modifier' },
  { effect_code: 'STAGE_EXP_UP', effect_name: 'Stage EXP Up (%)', effect_group: 'Stage / Misc' },
  { effect_code: 'FRIENDSHIP_UP', effect_name: 'Friendship Gain Up (%)', effect_group: 'Stage / Misc' },
];

const normalizeIconUrl = (rawUrl) => {
  if (!rawUrl) return '';
  return /\.(webp|png|jpg|jpeg|svg)$/i.test(rawUrl) ? rawUrl : `${rawUrl}.webp`;
};

const getDynamicEffectLabel = (eff, passiveItem) => {
  if (eff.effect_code === 'DMG_REDUCTION') {
    const cond = String(passiveItem?.condition_text || '').trim();
    return cond ? `DMG Reduction from ${cond}` : 'DMG Reduction from Any DMG';
  }
  return eff.effect_name;
};

const FriendPassivesForm = ({ passives = [], effectDict = [], onChangePassives }) => {
  const mergedDict = useMemo(() => {
    const map = new Map();
    const passiveDict = filterEffectsByContext(effectDict, 'PASSIVE');
    passiveDict.forEach((item) => map.set(item.effect_code, item));
    EXTRA_PASSIVE_EFFECTS.forEach((item) => {
      const existing = map.get(item.effect_code);
      map.set(
        item.effect_code,
        existing ? { ...existing, effect_name: item.effect_name, effect_group: item.effect_group } : item
      );
    });
    return Array.from(map.values());
  }, [effectDict]);

  const effectGroups = useMemo(() => {
    const groups = new Set();
    mergedDict.forEach((item) => {
      if (item.effect_group) groups.add(item.effect_group);
    });
    return Array.from(groups);
  }, [mergedDict]);

  const handleAddPassive = () => {
    onChangePassives([
      ...passives,
      {
        trigger_type: 'WHEN_ATTACKED',
        target: 'SELF',
        ui_group: 'Combat Modifier',
        effect_code: 'DMG_REDUCTION',
        direction: 'DOWN',
        value: 35,
        duration: 0,
        chance: 100,
        condition_text: '',
        hp_condition: '',
      },
    ]);
  };

  const handleRemovePassive = (idx) => {
    onChangePassives(passives.filter((_, i) => i !== idx));
  };

  const handleFieldChange = (idx, field, val) => {
    const updated = [...passives];
    const current = { ...updated[idx], [field]: val };

    if (field === 'trigger_type') {
      if (val === 'START_OF_WAVE') {
        current.target = 'ENEMIES';
        current.ui_group = 'Barrier Anomaly';
        const firstAnomaly = mergedDict.find((d) => String(d.effect_code).startsWith('ANOMALY_'));
        if (firstAnomaly) current.effect_code = firstAnomaly.effect_code;
        current.direction = 'UP';
        current.duration = current.duration || 3;
      } else if (val === 'WHEN_ATTACKED') {
        current.target = 'SELF';
        current.effect_code = 'DMG_REDUCTION';
        const dmgItem = mergedDict.find((d) => d.effect_code === 'DMG_REDUCTION');
        current.ui_group = dmgItem?.effect_group || 'Combat Modifier';
        current.direction = 'DOWN';
        current.duration = 0;
      } else if (val === 'AFTER_BEING_HIT') {
        current.target = 'SELF';
        current.ui_group = 'Status Buff';
        const firstBuff = mergedDict.find((d) => d.effect_group === 'Status Buff');
        if (firstBuff) current.effect_code = firstBuff.effect_code;
        current.direction = 'UP';
        current.duration = current.duration || 3;
      } else if (val === 'TURN_START') {
        current.target = 'SELF';
        current.direction = 'UP';
        current.duration = 0;
      }
    }

    if (field === 'ui_group') {
      const firstInGroup = mergedDict.find((d) => d.effect_group === val);
      if (firstInGroup) {
        current.effect_code = firstInGroup.effect_code;
        current.direction = firstInGroup.effect_code === 'DMG_REDUCTION' ? 'DOWN' : 'UP';
      }
    }

    if (field === 'effect_code') {
      current.direction = val === 'DMG_REDUCTION' ? 'DOWN' : 'UP';
    }

    updated[idx] = current;
    onChangePassives(updated);
  };

  return (
    <div className="bg-[#1d1d24] p-4 rounded-lg border border-gray-700 flex flex-col gap-3">
      <datalist id="passive-hp-cond-presets">
        {HP_CONDITION_PRESETS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      <datalist id="passive-dmg-source-presets">
        {DMG_SOURCE_PRESETS.map((src) => (
          <option key={src} value={src} />
        ))}
      </datalist>

      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <h3 className="text-sm font-bold text-[#e1c16e] uppercase tracking-wider flex items-center gap-2">
          🛡️ Kỹ Năng Bị Động (Passives) ({passives.length})
        </h3>
        <button
          type="button"
          onClick={handleAddPassive}
          className="bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700 text-xs font-bold px-3 py-1.5 rounded transition-colors"
        >
          + Thêm Passive
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {passives.map((item, idx) => {
          const filteredEffects = mergedDict.filter(
            (d) => !item.ui_group || d.effect_group === item.ui_group
          );
          const displayEffects = filteredEffects.length > 0 ? filteredEffects : mergedDict;

          const matchedEffect = mergedDict.find(
            (d) => String(d.effect_code).toUpperCase() === String(item.effect_code).toUpperCase()
          );
          const rawIcon =
            item.direction === 'DOWN' && matchedEffect?.icon_down_url
              ? matchedEffect.icon_down_url
              : matchedEffect?.icon_up_url;
          const iconUrl = normalizeIconUrl(rawIcon);

          const isDmgReduction = item.effect_code === 'DMG_REDUCTION';

          return (
            <div key={idx} className="bg-[#121216] p-3.5 rounded-lg border border-gray-800 flex flex-col gap-3">
              {/* Hàng 1: Passive # + Icon + Trigger + Target + Xóa */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-cyan-400 mr-1">Passive {idx + 1}</span>

                  {iconUrl && (
                    <img
                      key={iconUrl}
                      src={iconUrl}
                      alt={item.effect_code}
                      className="w-5 h-5 object-contain"
                      onLoad={(e) => {
                        e.currentTarget.style.display = '';
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}

                  <select
                    value={item.trigger_type || 'PASSIVE'}
                    onChange={(e) => handleFieldChange(idx, 'trigger_type', e.target.value)}
                    className="bg-[#1a1a22] border border-amber-500/60 text-amber-300 text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                  >
                    {PASSIVE_TRIGGERS.map((t) => (
                      <option key={t.value} value={t.value} className="bg-[#18181c]">
                        {t.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={item.target || 'SELF'}
                    onChange={(e) => handleFieldChange(idx, 'target', e.target.value)}
                    className="bg-[#1a1a22] border border-emerald-500/60 text-emerald-300 text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                  >
                    {TARGET_OPTIONS.map((tg) => (
                      <option key={tg} value={tg} className="bg-[#18181c]">
                        [{tg}]
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemovePassive(idx)}
                  className="bg-red-950/60 hover:bg-red-900 text-red-400 border border-red-800/80 px-2.5 py-1 rounded text-xs font-bold"
                  title="Xóa Passive này"
                >
                  ✕
                </button>
              </div>

              {/* Hàng 2: Nhóm + Effect Code + Chiều + Trị số + Nguồn DMG + ĐK % HP + Lượt + Chance */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                <div className="col-span-2 sm:col-span-2">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Nhóm Effect</label>
                  <select
                    value={item.ui_group || ''}
                    onChange={(e) => handleFieldChange(idx, 'ui_group', e.target.value)}
                    className="w-full bg-[#0f0f12] border border-gray-700 text-gray-200 text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {effectGroups.map((g) => (
                      <option key={g} value={g} className="bg-[#18181c]">
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-3">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Hiệu ứng (Effect Code)</label>
                  <select
                    value={item.effect_code || ''}
                    onChange={(e) => handleFieldChange(idx, 'effect_code', e.target.value)}
                    className="w-full bg-[#0f0f12] border border-cyan-700/70 text-cyan-300 font-bold text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {!displayEffects.some((d) => d.effect_code === item.effect_code) && item.effect_code && (
                      <option value={item.effect_code}>{item.effect_code}</option>
                    )}
                    {displayEffects.map((eff) => (
                      <option key={eff.effect_code} value={eff.effect_code} className="bg-[#18181c] text-white">
                        {getDynamicEffectLabel(eff, item)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-1">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Chiều</label>
                  <select
                    value={item.direction || 'UP'}
                    onChange={(e) => handleFieldChange(idx, 'direction', e.target.value)}
                    className={`w-full bg-[#0f0f12] border border-gray-700 text-xs font-bold rounded px-1.5 py-1.5 outline-none ${
                      item.direction === 'DOWN' ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    <option value="UP">+</option>
                    <option value="DOWN">-</option>
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-1">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Trị số</label>
                  <input
                    type="number"
                    step="0.05"
                    value={item.value ?? 0}
                    onChange={(e) => handleFieldChange(idx, 'value', parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#0f0f12] border border-gray-700 text-amber-300 font-bold text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2">
                  <label className="block text-[10px] text-gray-400 mb-0.5">
                    {isDmgReduction ? 'Giảm từ (Bullet / Ele / Tag)' : 'Điều kiện (tùy chọn)'}
                  </label>
                  <input
                    type="text"
                    list={isDmgReduction ? 'passive-dmg-source-presets' : undefined}
                    value={item.condition_text || ''}
                    onChange={(e) => handleFieldChange(idx, 'condition_text', e.target.value)}
                    placeholder={isDmgReduction ? 'Trống = Any DMG' : 'VD: Youkai, Slash...'}
                    className="w-full bg-[#0f0f12] border border-gray-700 text-purple-300 font-semibold text-xs rounded px-2 py-1.5 outline-none focus:border-purple-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[10px] text-gray-400 mb-0.5">ĐK % HP</label>
                  <input
                    type="text"
                    list="passive-hp-cond-presets"
                    value={item.hp_condition || ''}
                    onChange={(e) => handleFieldChange(idx, 'hp_condition', e.target.value)}
                    placeholder="<= 25%"
                    title="Điều kiện HP kích hoạt (VD: <= 25%, >= 100%)"
                    className="w-full bg-[#0f0f12] border border-rose-800/70 text-rose-300 font-bold text-center text-xs rounded px-1.5 py-1.5 outline-none focus:border-rose-500"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Lượt</label>
                  <input
                    type="number"
                    min="0"
                    value={item.duration ?? 0}
                    onChange={(e) => handleFieldChange(idx, 'duration', parseInt(e.target.value, 10) || 0)}
                    title="0 = Tức thì / Vĩnh viễn"
                    className="w-full bg-[#0f0f12] border border-gray-700 text-white text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Tỉ lệ (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={item.chance ?? 100}
                    onChange={(e) => handleFieldChange(idx, 'chance', parseInt(e.target.value, 10) || 100)}
                    className="w-full bg-[#0f0f12] border border-cyan-800/70 text-cyan-300 font-bold text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>
              </div>
            </div>
          );
        })}

        {passives.length === 0 && (
          <p className="text-xs text-gray-500 italic text-center py-3">
            Chưa có Passive nào. Nhấn "+ Thêm Passive" hoặc nạp từ JSON.
          </p>
        )}
      </div>
    </div>
  );
};

export default memo(FriendPassivesForm);