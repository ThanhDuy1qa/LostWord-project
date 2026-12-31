import React, { memo, useMemo } from 'react';
import { filterEffectsByContext } from '../utils/effectFilter';
import { ensureWebp } from '../utils/iconResolver';
import {
  PASSIVE_TRIGGER_OPTIONS,
  HP_CONDITION_PRESETS,
  DMG_SOURCE_PRESETS,
  EXTRA_PASSIVE_EFFECTS,
} from '../constants/friendDetailConfig';

const PASSIVE_TARGETS = ['SELF', 'ENEMIES', 'ALLIES'];

const getDynamicEffectLabel = (eff, passiveItem) => {
  if (eff.effect_code === 'DMG_REDUCTION') {
    const cond = String(passiveItem?.condition_text || '').trim();
    return cond ? `DMG Reduction from ${cond}` : 'DMG Reduction from Any DMG';
  }
  return eff.effect_name;
};

const FriendPassivesForm = ({ passives = [], effectDict = [], onChangePassives }) => {
  const { mergedDict, mergedMap, effectGroups } = useMemo(() => {
    const map = new Map();
    filterEffectsByContext(effectDict, 'PASSIVE').forEach((item) => map.set(String(item.effect_code).toUpperCase(), item));
    EXTRA_PASSIVE_EFFECTS.forEach((item) => {
      const existing = map.get(item.effect_code);
      map.set(item.effect_code, existing ? { ...existing, effect_name: item.effect_name, effect_group: item.effect_group } : item);
    });

    const list = Array.from(map.values());
    const groups = Array.from(new Set(list.map((i) => i.effect_group).filter(Boolean)));
    return { mergedDict: list, mergedMap: map, effectGroups: groups };
  }, [effectDict]);

  const handleFieldChange = (idx, field, val) => {
    const updated = [...passives];
    const current = { ...updated[idx], [field]: val };

    if (field === 'trigger_type') {
      const presets = {
        START_OF_WAVE: () => ({
          target: 'ENEMIES',
          ui_group: 'Barrier Anomaly',
          effect_code: mergedDict.find((d) => String(d.effect_code).startsWith('ANOMALY_'))?.effect_code || current.effect_code,
          direction: 'UP',
          duration: current.duration || 3,
        }),
        WHEN_ATTACKED: () => ({
          target: 'SELF',
          effect_code: 'DMG_REDUCTION',
          ui_group: mergedMap.get('DMG_REDUCTION')?.effect_group || 'Combat Modifier',
          direction: 'DOWN',
          duration: 0,
        }),
        AFTER_BEING_HIT: () => ({
          target: 'SELF',
          ui_group: 'Status Buff',
          effect_code: mergedDict.find((d) => d.effect_group === 'Status Buff')?.effect_code || current.effect_code,
          direction: 'UP',
          duration: current.duration || 3,
        }),
        TURN_START: () => ({
          target: 'SELF',
          ui_group: 'Status Buff',
          effect_code: 'SPIRIT_POWER_UP',
          direction: 'UP',
          duration: 0,
        }),
      };
      if (presets[val]) Object.assign(current, presets[val]());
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
    <div className="bg-[#1C1A17] p-3 sm:p-4 rounded-xl border border-[#3B332A] flex flex-col gap-3 shadow-lg">
      <datalist id="passive-hp-cond-presets">
        {HP_CONDITION_PRESETS.map((p) => <option key={p} value={p} />)}
      </datalist>
      <datalist id="passive-dmg-source-presets">
        {DMG_SOURCE_PRESETS.map((s) => <option key={s} value={s} />)}
      </datalist>

      <div className="flex items-center justify-between gap-2 border-b border-[#2E2821] pb-2">
        <h3 className="text-sm font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
          Passives ({passives.length})
        </h3>
        <button
          type="button"
          onClick={() =>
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
            ])
          }
          className="shrink-0 whitespace-nowrap bg-[#292217] hover:bg-[#382E1F] text-[#E6C78A] border border-[#6E5836] text-xs font-bold px-3 py-1.5 rounded-lg"
        >
          Add Passive
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {passives.map((item, idx) => {
          const upperCode = String(item.effect_code || '').toUpperCase();
          const matchedEffect = mergedMap.get(upperCode);
          const activeGroup = matchedEffect?.effect_group || item.ui_group || '';
          const filteredEffects = mergedDict.filter((d) => !activeGroup || d.effect_group === activeGroup);
          const displayEffects = filteredEffects.length > 0 ? filteredEffects : mergedDict;

          const rawIcon = item.direction === 'DOWN' && matchedEffect?.icon_down_url
            ? matchedEffect.icon_down_url
            : matchedEffect?.icon_up_url;
          const iconUrl = ensureWebp(rawIcon);
          const isDmgReduction = upperCode === 'DMG_REDUCTION';

          return (
            <div key={item.id || `passive-${idx}`} className="bg-[#141210] p-3 sm:p-3.5 rounded-lg border border-[#332C24] flex flex-col gap-3">
              {/* Header: giữ nút X luôn ở góc phải trên mobile */}
              <div className="flex items-start sm:items-center justify-between gap-2">
                <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-extrabold text-[#C8A464]">Passive {idx + 1}</span>
                    {iconUrl && (
                      <img
                        key={iconUrl}
                        src={iconUrl}
                        alt={upperCode}
                        className="w-5 h-5 object-contain shrink-0"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                    <select
                      value={item.trigger_type || 'PASSIVE'}
                      onChange={(e) => handleFieldChange(idx, 'trigger_type', e.target.value)}
                      className="flex-1 sm:flex-none min-w-0 max-w-full bg-[#1C1A17] border border-[#6E5836] text-[#E6C78A] text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                    >
                      {PASSIVE_TRIGGER_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                    <select
                      value={item.target || 'SELF'}
                      onChange={(e) => handleFieldChange(idx, 'target', e.target.value)}
                      className="shrink-0 max-w-full bg-[#1C1A17] border border-[#3B664E] text-[#84C7A0] text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                    >
                      {PASSIVE_TARGETS.map((tg) => <option key={tg} value={tg}>[{tg}]</option>)}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onChangePassives(passives.filter((_, i) => i !== idx))}
                  aria-label="Remove Passive"
                  className="w-7 h-7 shrink-0 flex items-center justify-center bg-[#2B1717] hover:bg-[#472222] text-[#E08B96] hover:text-white border border-[#633232] rounded text-xs font-bold"
                >
                  X
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2 items-end">
                <div className="col-span-2 sm:col-span-2 lg:col-span-2 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 truncate">Effect Group</label>
                  <select
                    value={activeGroup}
                    onChange={(e) => handleFieldChange(idx, 'ui_group', e.target.value)}
                    className="w-full min-w-0 bg-[#0D0C0B] border border-[#453C31] text-[#DFD5C0] text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {effectGroups.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-3 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 truncate">Effect Code</label>
                  <select
                    value={item.effect_code || ''}
                    onChange={(e) => handleFieldChange(idx, 'effect_code', e.target.value)}
                    className="w-full min-w-0 bg-[#0D0C0B] border border-[#453C31] text-[#E6C78A] font-bold text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {!displayEffects.some((d) => d.effect_code === item.effect_code) && item.effect_code && (
                      <option value={item.effect_code}>{item.effect_code}</option>
                    )}
                    {displayEffects.map((eff) => (
                      <option key={eff.effect_code} value={eff.effect_code}>{getDynamicEffectLabel(eff, item)}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-1 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 whitespace-nowrap">Dir</label>
                  <select
                    value={item.direction || 'UP'}
                    onChange={(e) => handleFieldChange(idx, 'direction', e.target.value)}
                    className={`w-full bg-[#0D0C0B] border border-[#453C31] text-xs font-bold rounded px-1.5 py-1.5 outline-none ${
                      item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
                    }`}
                  >
                    <option value="UP">+</option>
                    <option value="DOWN">-</option>
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-1 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 whitespace-nowrap">Val</label>
                  <input
                    type="number"
                    step="0.05"
                    value={item.value ?? 0}
                    onChange={(e) => handleFieldChange(idx, 'value', parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#EDE6D6] font-bold text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-2 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 truncate">
                    {isDmgReduction ? 'From (Bullet / Ele / Tag)' : 'Condition (Optional)'}
                  </label>
                  <input
                    type="text"
                    list={isDmgReduction ? 'passive-dmg-source-presets' : undefined}
                    value={item.condition_text || ''}
                    onChange={(e) => handleFieldChange(idx, 'condition_text', e.target.value)}
                    placeholder={isDmgReduction ? 'Empty = Any DMG' : 'e.g. Youkai, Slash...'}
                    className="w-full min-w-0 bg-[#0D0C0B] border border-[#453C31] text-[#D4BEE6] font-semibold text-xs rounded px-2 py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-1 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 whitespace-nowrap">HP Cond</label>
                  <input
                    type="text"
                    list="passive-hp-cond-presets"
                    value={item.hp_condition || ''}
                    onChange={(e) => handleFieldChange(idx, 'hp_condition', e.target.value)}
                    placeholder="<= 25%"
                    className="w-full min-w-0 bg-[#0D0C0B] border border-[#633232] text-[#F0A8B1] font-bold text-center text-xs rounded px-1.5 py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-1 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 whitespace-nowrap">Turn</label>
                  <input
                    type="number"
                    min="0"
                    value={item.duration ?? 0}
                    onChange={(e) => handleFieldChange(idx, 'duration', parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#EDE6D6] text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>

                <div className="col-span-1 sm:col-span-1 lg:col-span-1 min-w-0">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5 whitespace-nowrap">Chance %</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={item.chance ?? 100}
                    onChange={(e) => handleFieldChange(idx, 'chance', parseInt(e.target.value, 10) || 100)}
                    className="w-full bg-[#0D0C0B] border border-[#436D7D] text-[#8EC5DB] font-bold text-center text-xs rounded py-1.5 outline-none"
                  />
                </div>
              </div>
            </div>
          );
        })}

        {passives.length === 0 && (
          <p className="text-xs text-[#7D7260] italic text-center py-3">
            No passives added yet. Click "Add Passive" or load from JSON.
          </p>
        )}
      </div>
    </div>
  );
};

export default memo(FriendPassivesForm);