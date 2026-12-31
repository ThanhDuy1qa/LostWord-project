import React, { memo, useMemo } from 'react';
import EffectRowItem from './EffectRowItem';
import {
  matchDictItem,
  normalizeBulletPropertyItem,
  formatBulletPropertyPreview,
} from '../utils/friendParsers';
import { getPropertyIconUrl } from '../utils/friendDetailHelpers';
import { toCloudImageUrl } from '../utils/imageUtils';

const PROPERTY_PRESETS = [
  { key: 'SLICE', label: 'Slice - Agility Scale', defaultVal: 100 },
  { key: 'HARD', label: 'Hard - DEF Scale', defaultVal: 100 },
  { key: 'REBOUND', label: 'Rebound - Consumes HP %', defaultVal: 50 },
  { key: 'ABSORB', label: 'Absorb - Recovers HP %', defaultVal: 10 },

  { key: 'STATUS_BUFF', label: 'Status Buff' },
  { key: 'BARRIER_ANOMALY', label: 'Barrier Anomaly' },
  { key: 'IMPACT', label: 'Stun / Impact - 1 turn' },
  { key: 'DELAY', label: 'Delay - 1 turn' },

  { key: 'ELASTIC', label: 'Elastic - CRIT scaling enemy ATK' },
  { key: 'EXPLOSIVE', label: 'Explosive - CRIT scaling enemy DEF' },
  { key: 'PRECISE', label: 'Precise - CRIT scaling enemy Agility' },
  { key: 'SPECULAR', label: 'Specular - Attacks opposite DEF type' },
  { key: 'PIERCING', label: 'Piercing - Ignores DEF modifiers' },
  { key: 'SURE_HIT', label: 'Sure-Hit - Always hits' },

  { key: 'INCINERATION', label: 'Incineration - Breaks Burn' },
  { key: 'DISCHARGE', label: 'Discharge - Breaks Paralyze' },
  { key: 'MELTING', label: 'Melting - Breaks Freeze' },
  { key: 'TOXIC', label: 'Toxic - Breaks Poison' },
  { key: 'FLASH', label: 'Flash - Breaks Blind' },
];

const TARGET_OPTIONS = [
  { value: 'TARGET', label: 'Target' },
  { value: 'SELF', label: 'Self' },
  { value: 'ALLIES', label: 'Allies' },
  { value: 'ENEMIES', label: 'Enemies' },
];

const ANOMALY_OPTIONS = [
  { value: 'POISON', label: 'Poisons' },
  { value: 'PARALYZE', label: 'Paralyzes' },
  { value: 'BURN', label: 'Burns' },
  { value: 'FREEZE', label: 'Freezes' },
  { value: 'BLIND', label: 'Blinds' },
];

const SpellCardPropertiesForm = ({ bullet = {}, bIndex, effectDict = [], onChange }) => {
  const properties = Array.isArray(bullet.properties) ? bullet.properties : [];

  const effectMap = useMemo(() => {
    const map = new Map();
    for (const item of effectDict) {
      if (item?.effect_code) {
        map.set(String(item.effect_code).toUpperCase(), item);
      }
    }
    return map;
  }, [effectDict]);

  const normalizedPropsList = useMemo(() => {
    return properties.map((prop) => normalizeBulletPropertyItem(prop, effectDict));
  }, [properties, effectDict]);

  const handlePropertyChange = (pIndex, updatedObj) => {
    const updatedProps = [...normalizedPropsList];
    const nextItem = {
      ...updatedObj,
      _dirty: true,
    };
    nextItem.property_text = formatBulletPropertyPreview(nextItem, effectDict);
    updatedProps[pIndex] = nextItem;
    onChange({ ...bullet, properties: updatedProps });
  };

  const handlePresetSelect = (pIndex, newCode) => {
    const preset = PROPERTY_PRESETS.find((p) => p.key === newCode);
    if (!preset) return;

    if (newCode === 'STATUS_BUFF') {
      const defaultEff = matchDictItem('[Self] Evasion +1.0 (2 turns)', effectDict);
      handlePropertyChange(pIndex, {
        property_code: 'STATUS_BUFF',
        target: defaultEff.target,
        effect_code: defaultEff.effect_code,
        effect_name: defaultEff.effect_text,
        direction: defaultEff.direction,
        value: defaultEff.value,
        duration: defaultEff.duration,
        effObj: defaultEff,
      });
      return;
    }

    if (['SLICE', 'HARD', 'REBOUND', 'ABSORB'].includes(newCode)) {
      handlePropertyChange(pIndex, {
        property_code: newCode,
        value: preset.defaultVal,
      });
      return;
    }

    if (newCode === 'BARRIER_ANOMALY') {
      handlePropertyChange(pIndex, {
        property_code: 'BARRIER_ANOMALY',
        target: 'TARGET',
        sub_type: 'POISON',
        value: 0.3,
        duration: 3,
      });
      return;
    }

    if (newCode === 'IMPACT' || newCode === 'DELAY') {
      handlePropertyChange(pIndex, {
        property_code: newCode,
        target: 'TARGET',
        duration: 1,
      });
      return;
    }

    handlePropertyChange(pIndex, {
      property_code: newCode,
    });
  };

  const addProperty = () => {
    const defaultItem = normalizeBulletPropertyItem({ property_code: 'SURE_HIT' }, effectDict);
    onChange({
      ...bullet,
      properties: [...normalizedPropsList, defaultItem],
    });
  };

  const removeProperty = (pIndex) => {
    const updatedProps = normalizedPropsList.filter((_, i) => i !== pIndex);
    onChange({ ...bullet, properties: updatedProps });
  };

  return (
    <div className="mt-3 bg-[#141210] p-2.5 sm:p-3 rounded-lg border border-[#3B332A] flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 border-b border-[#2E2821] pb-1.5">
        <span className="text-[11px] font-bold text-[#E6C78A] uppercase tracking-wider min-w-0 truncate">
          Bullet Line {bIndex + 1} Properties
        </span>
        <button
          type="button"
          onClick={addProperty}
          className="shrink-0 whitespace-nowrap text-[10px] text-[#E6C78A] hover:text-white font-bold border border-[#6E5836] px-2.5 py-0.5 rounded bg-[#292217] hover:bg-[#382E1F] transition-all"
        >
          Add Property
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {normalizedPropsList.map((item, pIdx) => {
          const code = item.property_code || 'SURE_HIT';
          const rawIconSrc = getPropertyIconUrl(item, effectMap, effectDict);
          const iconSrc = rawIconSrc ? toCloudImageUrl(rawIconSrc) : '';
          const itemKey = `${code}-${item.sub_type || ''}-${pIdx}`;

          return (
            <div
              key={itemKey}
              className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 bg-[#1A1713] p-2.5 sm:p-2 rounded border border-[#3B332A]"
            >
              {/* HEADER: Icon + Select + Nút X (mobile luôn nằm cố định hàng đầu) */}
              <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
                <div className="w-7 h-7 rounded bg-[#101013] border border-[#3B3630] flex items-center justify-center shrink-0 overflow-hidden">
                  {iconSrc ? (
                    <img
                      key={iconSrc}
                      src={iconSrc}
                      alt={code}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-5 h-5 object-contain"
                    />
                  ) : (
                    <span className="text-[9px] text-[#7A7267] font-bold">PROP</span>
                  )}
                </div>

                <select
                  value={code}
                  onChange={(e) => handlePresetSelect(pIdx, e.target.value)}
                  className="flex-1 min-w-0 sm:flex-none sm:min-w-[170px] sm:max-w-[260px] bg-[#101013] border border-[#453E36] text-[#E6C78A] text-xs font-bold rounded p-1.5 outline-none"
                >
                  {PROPERTY_PRESETS.map((p) => (
                    <option key={p.key} value={p.key} className="bg-[#18181C] text-[#EDE6D6]">
                      {p.label}
                    </option>
                  ))}
                </select>

                {/* REMOVE BUTTON (Mobile) */}
                {code !== 'STATUS_BUFF' && (
                  <button
                    type="button"
                    onClick={() => removeProperty(pIdx)}
                    aria-label="Remove Property"
                    title="Remove Property"
                    className="sm:hidden w-7 h-7 shrink-0 flex items-center justify-center text-[#E08B96] hover:text-white font-bold text-xs bg-[#2B1717] hover:bg-[#472222] rounded border border-[#633232] transition-colors"
                  >
                    X
                  </button>
                )}
              </div>

              {/* 1. STATUS BUFF */}
              {code === 'STATUS_BUFF' && (
                <div className="w-full sm:flex-1 sm:min-w-[280px] min-w-0">
                  <EffectRowItem
                    eff={item.effObj || matchDictItem(item, effectDict)}
                    effectDict={effectDict}
                    onChange={(updatedEff) =>
                      handlePropertyChange(pIdx, {
                        property_code: 'STATUS_BUFF',
                        target: updatedEff.target,
                        effect_code: updatedEff.effect_code,
                        effect_name: updatedEff.effect_text,
                        direction: updatedEff.direction,
                        value: updatedEff.value,
                        duration: updatedEff.duration,
                        effObj: updatedEff,
                      })
                    }
                    onRemove={() => removeProperty(pIdx)}
                  />
                </div>
              )}

              {/* 2. SCALE % */}
              {['SLICE', 'HARD', 'REBOUND', 'ABSORB'].includes(code) && (
                <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-1.5 bg-[#101013] border border-[#6E5836] px-2.5 sm:px-2 py-1 rounded">
                  <span className="text-[11px] text-[#E6C78A] font-semibold">Value %:</span>
                  <input
                    type="number"
                    step="any"
                    value={item.value ?? 100}
                    onChange={(e) =>
                      handlePropertyChange(pIdx, {
                        ...item,
                        value: e.target.value === '' ? 0 : Number(e.target.value),
                      })
                    }
                    className="w-16 bg-transparent text-[#EDE6D6] font-bold text-xs outline-none text-center"
                  />
                </div>
              )}

              {/* 3. BARRIER ANOMALY */}
              {code === 'BARRIER_ANOMALY' && (
                <div className="w-full sm:w-auto flex flex-wrap items-center gap-1.5 bg-[#101013] p-1.5 sm:p-1 rounded border border-[#5E4673]">
                  <select
                    value={item.target || 'TARGET'}
                    onChange={(e) =>
                      handlePropertyChange(pIdx, { ...item, target: e.target.value })
                    }
                    className="bg-[#18181C] text-[#E6C78A] font-bold text-xs p-1 rounded outline-none"
                  >
                    {TARGET_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>

                  <select
                    value={item.sub_type || 'POISON'}
                    onChange={(e) =>
                      handlePropertyChange(pIdx, { ...item, sub_type: e.target.value })
                    }
                    className="bg-[#18181C] text-[#D4BEE6] font-bold text-xs p-1 rounded outline-none"
                  >
                    {ANOMALY_OPTIONS.map((a) => (
                      <option key={a.value} value={a.value}>{a.label}</option>
                    ))}
                  </select>

                  <div className="inline-flex items-center gap-1">
                    <input
                      type="number"
                      step="0.05"
                      value={item.value ?? 0.3}
                      onChange={(e) =>
                        handlePropertyChange(pIdx, {
                          ...item,
                          value: e.target.value === '' ? 0 : Number(e.target.value),
                        })
                      }
                      placeholder="0.30"
                      className="w-14 bg-[#18181C] text-center text-[#DFC8F7] font-bold text-xs p-1 rounded outline-none"
                    />
                    <span className="text-[#9E917A] text-xs">Barriers</span>
                  </div>

                  <div className="flex items-center gap-1 text-[#9E917A] text-xs font-semibold">
                    <span>Duration:</span>
                    <input
                      type="number"
                      value={item.duration ?? 3}
                      onChange={(e) =>
                        handlePropertyChange(pIdx, {
                          ...item,
                          duration: e.target.value === '' ? 1 : parseInt(e.target.value, 10),
                        })
                      }
                      className="w-10 bg-[#18181C] text-center text-[#EDE6D6] font-bold text-xs p-1 rounded outline-none"
                    />
                    <span>turns</span>
                  </div>
                </div>
              )}

              {/* 4. IMPACT & DELAY */}
              {(code === 'IMPACT' || code === 'DELAY') && (
                <div className="w-full sm:w-auto flex flex-wrap items-center gap-1.5 bg-[#101013] p-1.5 sm:p-1 rounded border border-[#783E46]">
                  <select
                    value={item.target || 'TARGET'}
                    onChange={(e) =>
                      handlePropertyChange(pIdx, { ...item, target: e.target.value, duration: 1 })
                    }
                    className="bg-[#18181C] text-[#E6C78A] font-bold text-xs p-1 rounded outline-none"
                  >
                    {TARGET_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>

                  <span className="text-[#E08B96] font-bold text-xs pr-1">
                    {code === 'DELAY' ? 'Delay - 1 turn' : 'Impact - 1 turn'}
                  </span>
                </div>
              )}

              {/* TEXT PREVIEW WITH EFFECT IMAGE */}
              {code !== 'STATUS_BUFF' && (
                <div className="w-full sm:w-auto sm:flex-1 flex items-center gap-1.5 bg-[#101013] px-2 py-1 rounded border border-[#2E2821] min-w-0">
                  {iconSrc && (
                    <img
                      key={`preview-${iconSrc}`}
                      src={iconSrc}
                      alt=""
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      className="w-4 h-4 object-contain shrink-0"
                    />
                  )}
                  <span className="text-[11px] text-[#DFD5C0] font-mono italic break-words sm:truncate min-w-0">
                    {item.property_text || formatBulletPropertyPreview(item, effectDict)}
                  </span>
                </div>
              )}

              {/* REMOVE BUTTON (Desktop) */}
              {code !== 'STATUS_BUFF' && (
                <button
                  type="button"
                  onClick={() => removeProperty(pIdx)}
                  aria-label="Remove Property"
                  title="Remove Property"
                  className="hidden sm:flex w-7 h-7 shrink-0 items-center justify-center text-[#E08B96] hover:text-white font-bold text-xs bg-[#2B1717] hover:bg-[#472222] rounded border border-[#633232] ml-auto transition-colors"
                >
                  X
                </button>
              )}
            </div>
          );
        })}

        {normalizedPropsList.length === 0 && (
          <span className="text-[11px] text-[#7D7260] italic py-1">No properties added for this bullet line.</span>
        )}
      </div>
    </div>
  );
};

export default memo(SpellCardPropertiesForm);