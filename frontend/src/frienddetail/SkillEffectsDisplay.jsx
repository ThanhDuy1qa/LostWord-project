// src/frienddetail/SkillEffectsDisplay.jsx
import React, { useMemo, memo } from 'react';
import { FIELD_STAT_OPTIONS } from '../utils/friendParsers';
import { resolveEffectIcon } from '../utils/iconResolver';
import { toCloudImageUrl } from '../utils/imageUtils';

const FIELD_STAT_LABELS = Object.fromEntries(
  FIELD_STAT_OPTIONS.map((opt) => [opt.value, opt.label])
);

const SYSTEM_STAT_LABELS = {
  MAX_BARRIERS: 'Max Barriers',
  MAX_SPIRIT_POWER: 'Max Spirit Power',
  MAX_HP: 'Max HP',
};

const TARGET_LABELS = {
  SELF: 'Self',
  ALLIES: 'Allies',
  ENEMIES: 'Enemies',
  TARGET: 'Target',
  FIELD: 'Field',
};

const SCALING_CODES = new Set(['RESONANCE', 'TEAMWORK', 'SHOWTIME', 'BUDDIES']);

const isBindCleanEffect = (code = '', rawName = '') => {
  const upperCode = String(code).toUpperCase();
  const upperName = String(rawName).toUpperCase();
  return (
    upperCode === 'UNBIND' ||
    upperCode === 'REMOVE_DEBUFF' ||
    upperCode === 'BIND_CLEAN' ||
    upperName.includes('UNBIND') ||
    upperName.includes('REMOVE DEBUFF')
  );
};

// Gom FIELD_EFFECT / SECRET_SEAL + SYSTEM_MODIFIER + FIELD_BREAK thành 1 nhóm
const groupSkillEffects = (effects = []) => {
  const grouped = [];
  let currentFieldGroup = null;

  effects.forEach((eff) => {
    const code = String(eff.effect_code || '').toUpperCase();
    const trigger = String(eff.trigger_type || 'NORMAL').toUpperCase();

    if (code === 'FIELD_EFFECT' || code === 'SECRET_SEAL') {
      currentFieldGroup = {
        type: 'FIELD_GROUP',
        isSecretSeal: code === 'SECRET_SEAL',
        field: eff,
        modifiers: [],
        breaks: [],
      };
      grouped.push(currentFieldGroup);
    } else if (code === 'SYSTEM_MODIFIER' && currentFieldGroup) {
      currentFieldGroup.modifiers.push(eff);
    } else if (trigger === 'FIELD_BREAK' && currentFieldGroup) {
      currentFieldGroup.breaks.push(eff);
    } else {
      currentFieldGroup = null;
      grouped.push({ type: 'SINGLE', effect: eff });
    }
  });

  return grouped;
};

const formatSigned = (num) => {
  const val = Number(num || 0);
  return val > 0 ? `+${val}` : String(val);
};

const inferEffectCode = (eff = {}) => {
  const rawCode = String(eff?.effect_code || '').toUpperCase().trim();
  if (rawCode) return rawCode;

  const text = `${eff?.effect_name || ''} ${eff?.effect_text || ''}`.toUpperCase();
  if (text.includes('BARRIER') && (text.includes('ADD') || text.includes('RESTORE'))) {
    return 'BARRIER_ADD';
  }
  if (text.includes('BARRIER') && text.includes('BREAK')) {
    return 'BARRIER_BREAK';
  }
  if (text.includes('SPIRIT POWER')) {
    return 'SPIRIT_POWER_UP';
  }
  if (text.includes('HP RECOVERY') || (text.includes('RECOVER') && text.includes('HP'))) {
    return 'HP_RECOVERY';
  }
  if (text.includes('UNBIND') || text.includes('REMOVE DEBUFF') || text.includes('BIND CLEAN')) {
    return 'UNBIND';
  }
  return '';
};

const EffectIcon = memo(({ eff, effectDict = EMPTY_ARRAY, dictMatch: propDictMatch, alt = '', size = 'w-7 h-7' }) => {
    const code = useMemo(() => inferEffectCode(eff), [eff]);

  const normalizedEff = useMemo(() => {
    const cleanIconUrl =
      eff?.icon_url && !String(eff.icon_url).includes('undefined') ? eff.icon_url : '';
    return {
      ...eff,
      effect_code: code || eff?.effect_code,
      icon_url: cleanIconUrl,
    };
  }, [eff, code]);

  const dictMatch = useMemo(() => {
    if (propDictMatch !== undefined) return propDictMatch;
    if (!code || !Array.isArray(effectDict)) return null;
    return effectDict.find((d) => String(d.effect_code || '').toUpperCase() === code) || null;
  }, [propDictMatch, code, effectDict]);

  const { src, fallback } = useMemo(
    () =>
      resolveEffectIcon({
        eff: normalizedEff,
        dictMatch,
        dictList: effectDict,
        context: 'SKILL',
      }),
    [normalizedEff, dictMatch, effectDict]
  );

  const safeFallback = useMemo(() => {
    if (fallback) return toCloudImageUrl(fallback);
    if (code === 'BARRIER_ADD') return toCloudImageUrl('/image/effect/BarrierAddUp.webp');
    if (code === 'SPIRIT_POWER_UP') return toCloudImageUrl('/image/effect/SpiritPowerUp.webp');
    if (code === 'HP_RECOVERY') return toCloudImageUrl('/image/effect/HpRecoveryUp.webp');
    return '';
  }, [fallback, code]);

  const initialSrc = src || safeFallback;
  if (!initialSrc) return null;

  return (
    <img
      src={initialSrc}
      alt={alt || code || 'Effect'}
      loading="lazy"
      decoding="async"
      className={`${size} object-contain rounded-md bg-black/55 border border-white/15 p-0.5 flex-shrink-0`}
      onError={(e) => {
        if (
          safeFallback &&
          e.currentTarget.src !== new URL(safeFallback, window.location.origin).href &&
          !e.currentTarget.dataset.retriedFallback
        ) {
          e.currentTarget.dataset.retriedFallback = '1';
          e.currentTarget.src = safeFallback;
        } else if (e.currentTarget.src.endsWith('.webp') && !e.currentTarget.dataset.retriedPng) {
          e.currentTarget.dataset.retriedPng = '1';
          e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/, '.png');
        } else {
          e.currentTarget.style.display = 'none';
        }
      }}
    />
  );
});

const renderSystemModifierText = (mod) => {
  const target = TARGET_LABELS[String(mod.target || 'ALLIES').toUpperCase()] || mod.target;
  const statKey = String(mod.field_stat || '').trim().toUpperCase();
  const label =
    mod.extra_text || mod.effect_text || SYSTEM_STAT_LABELS[statKey] || mod.field_stat || 'System Stat';
  const val = Number(mod.value ?? 0);
  const isDown = mod.direction === 'DOWN';

  return (
    <>
      <span className={target === 'Enemies' ? 'text-rose-300 font-bold' : 'text-cyan-300 font-bold'}>
        [{target}]
      </span>{' '}
      <span className="text-gray-100 font-medium">{label}</span>{' '}
      <span className={isDown ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
        {val} {isDown ? 'DOWN' : 'UP'}
      </span>
    </>
  );
};

const renderEffectText = (eff, effectDict = EMPTY_ARRAY, effectMap = null) => {
    const code = String(eff.effect_code || '').toUpperCase();
  if (code === 'SYSTEM_MODIFIER') return renderSystemModifierText(eff);

  const dictMatch = effectMap
    ? effectMap.get(code) || null
    : Array.isArray(effectDict)
    ? effectDict.find((d) => String(d.effect_code || '').toUpperCase() === code)
    : null;


  const target = TARGET_LABELS[String(eff.target || 'SELF').toUpperCase()] || eff.target;
  const val = Number(eff.value ?? 0);
  const baseVal = Number(eff.base_value ?? 0);
  const sign = eff.direction === 'DOWN' ? '-' : '+';

  // Ưu tiên tên chuẩn trong từ điển và lọc bỏ chuỗi "[Self] ... (2 turns)" đã format sẵn từ DB
  const rawName = dictMatch?.effect_name || eff.effect_name || eff.effect_text || code;
  const cleanedName =
    String(rawName)
      .replace(/^\[[^\]]+\]\s*/g, '')
      .replace(/\s*[+-]?\d+(\.\d+)?%?\s*(\(\d+\s*turns?\))?$/i, '')
      .trim() || code;

  // Kiểm tra Unbind / Remove Debuff -> đổi thành Bind Clean và ẩn turn nếu <= 1
  const isBindClean = isBindCleanEffect(code, cleanedName);
  const name = isBindClean ? 'Bind Clean' : cleanedName;
  const durationNum = Number(eff.duration ?? 0);

  // Kiểm tra hồi HP để thêm đơn vị %
  const isHpRecovery =
    code.includes('HP_RECOVERY') ||
    code.includes('HP_HEAL') ||
    name.toUpperCase().includes('HP RECOVERY');
  const unitSuffix = isHpRecovery || eff.is_percent ? '%' : '';

  const turnText = eff.is_infinite
    ? ' (Permanent)'
    : isBindClean
    ? durationNum > 1
      ? ` (${durationNum} turns)`
      : ''
    : durationNum > 0
    ? ` (${durationNum} turn${durationNum > 1 ? 's' : ''})`
    : '';

  if (SCALING_CODES.has(code)) {
    const rawStat = String(eff.field_stat || 'DMG (%)');
    const isPercent = rawStat.includes('(%)');
    const cleanStat = rawStat.replace(/\s*\(%\)\s*/g, '').trim();
    const unit = isPercent ? '%' : '';
    const cond = eff.effect_text || '';
    const basePart = baseVal > 0 ? `${baseVal}${unit} + ` : '+';

    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span>{' '}
        <span className="text-amber-300 font-semibold">{cleanStat}</span>{' '}
        <span className="text-emerald-400 font-bold">
          {basePart}
          {val}
          {unit}
        </span>{' '}
        <span className="text-purple-300 font-medium">{cond}</span>
        <span className="text-gray-300">{turnText}</span>
      </>
    );
  }

  if (code === 'SPELL_CD_DELAY') {
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> Delay Spell Counter CDs by{' '}
        <span className="text-amber-300 font-bold">{val}</span>
        <span className="text-gray-300">{turnText}</span>
      </>
    );
  }

  if (code === 'ALL_RESIST') {
    const isSoloResist = eff.direction === 'DOWN';
    const resistLabel = isSoloResist ? 'SOLO Resist' : 'ALL Resist';
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> {resistLabel}{' '}
        <span className="text-emerald-400 font-bold">+{val}</span>
        <span className="text-gray-300">{turnText}</span>
      </>
    );
  }

  if (code === 'BARRIER_ADD') {
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> Adds{' '}
        <span className="text-amber-300 font-bold">{val}</span> Barrier(s)
        <span className="text-gray-300">{turnText}</span>
      </>
    );
  }

  if (eff.sync_from_stat && eff.sync_to_stat) {
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> Syncs{' '}
        <span className="text-amber-300 font-bold">{eff.sync_from_stat}</span> to{' '}
        <span className="text-amber-300 font-bold">{eff.sync_to_stat}</span>
        <span className="text-gray-300">{turnText}</span>
      </>
    );
  }

  const isNoValueEffect =
    ['QUICK', 'CHARGE', 'STUN', 'GRAZE', 'BIND', 'FREEZE', 'BURN', 'POISON', 'PARALYZE', 'BLIND'].includes(code) ||
    val === 0;

  return (
    <>
      <span className="text-cyan-300 font-semibold">[{target}]</span> {name}
      {!isNoValueEffect && (
        <>
          {' '}
          <span className={eff.direction === 'DOWN' ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
            {sign}
            {val}
            {unitSuffix}
          </span>
        </>
      )}
      <span className="text-gray-300">{turnText}</span>
    </>
  );
};

const SkillEffectsDisplay = ({ effects = EMPTY_ARRAY, effectDict = EMPTY_ARRAY, effectMap: externalEffectMap = null }) => {
    const groupedItems = useMemo(() => groupSkillEffects(effects), [effects]);

  const effectMap = useMemo(() => {
    if (externalEffectMap) return externalEffectMap;
    const map = new Map();
    if (Array.isArray(effectDict)) {
      for (const d of effectDict) {
        if (d?.effect_code) map.set(String(d.effect_code).toUpperCase(), d);
      }
    }
    return map;
  }, [externalEffectMap, effectDict]);

  const getDictMatch = (effObj) => {
    const code = inferEffectCode(effObj);
    return code ? effectMap.get(code) || null : null;
  };

  if (!groupedItems.length) return null;

  return (
    <div className="flex flex-col gap-3 w-full">
      {groupedItems.map((item, idx) => {
        if (item.type === 'FIELD_GROUP') {
          const { field, modifiers, breaks, isSecretSeal } = item;
          const statCode = String(field.field_stat || (isSecretSeal ? 'YIN_ATK' : 'YANG_ATK')).toUpperCase();
          const statLabel = FIELD_STAT_LABELS[statCode] || statCode;

          const alliesVal = Number(field.value ?? 0);
          const enemiesVal = Number(field.base_value ?? 0);

          const subLines = [];

          if (isSecretSeal) {
            const sealTarget = TARGET_LABELS[String(field.target || 'ALLIES').toUpperCase()] || 'Allies';
            const isDown = field.direction === 'DOWN';
            subLines.push({
              key: 'seal-main',
              effObj: { effect_code: statCode, direction: isDown ? 'DOWN' : 'UP' },
              content: (
                <>
                  <span className={sealTarget === 'Enemies' ? 'text-rose-300 font-bold' : 'text-cyan-300 font-bold'}>
                    [{sealTarget}]
                  </span>{' '}
                  {statLabel}{' '}
                  <span className={isDown ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {Math.abs(alliesVal)}% {isDown ? 'DOWN' : 'UP'}
                  </span>
                </>
              ),
            });
          } else {
            subLines.push({
              key: 'allies',
              effObj: { effect_code: statCode, direction: alliesVal >= 0 ? 'UP' : 'DOWN' },
              content: (
                <>
                  <span className="text-cyan-300 font-bold">Allies:</span> {statLabel}{' '}
                  <span className={alliesVal >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {formatSigned(alliesVal)}%
                  </span>
                </>
              ),
            });

            subLines.push({
              key: 'enemies',
              effObj: { effect_code: statCode, direction: enemiesVal >= 0 ? 'UP' : 'DOWN' },
              content: (
                <>
                  <span className="text-rose-300 font-bold">Enemies:</span> {statLabel}{' '}
                  <span className={enemiesVal >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {formatSigned(enemiesVal)}%
                  </span>
                </>
              ),
            });
          }

          modifiers.forEach((mod, mIdx) => {
            subLines.push({
              key: `mod-${mIdx}`,
              effObj: mod,
              content: renderSystemModifierText(mod),
            });
          });

          breaks.forEach((br, bIdx) => {
            subLines.push({
              key: `break-${bIdx}`,
              effObj: br,
              content: (
                <>
                  <span className="text-amber-300 font-bold">Break:</span>{' '}
                  {renderEffectText(br, effectDict, effectMap)}
                </>
              ),
            });
          });

          return (
            <div
              key={`field-group-${idx}`}
              className={`rounded-xl border p-3.5 sm:p-4 ${
                isSecretSeal
                  ? 'border-purple-500/60 bg-gradient-to-r from-purple-950/55 via-rose-950/35 to-[#161822]/65'
                  : 'border-cyan-500/50 bg-gradient-to-r from-cyan-950/50 to-[#161822]/65'
              }`}
            >
              <div
                className={`flex items-center gap-2.5 pb-2.5 mb-2.5 border-b ${
                  isSecretSeal ? 'border-purple-500/30' : 'border-cyan-500/25'
                }`}
              >
                <EffectIcon
                  eff={field}
                  effectDict={effectDict}
                  dictMatch={getDictMatch(field)}
                  size="w-8 h-8"
                  alt={isSecretSeal ? 'Secret Seal' : 'Field Effect'}
                />
                <span
                  className={`text-sm sm:text-base font-bold ${
                    isSecretSeal ? 'text-purple-300' : 'text-cyan-300'
                  }`}
                >
                  {isSecretSeal ? `[Secret Seal] ${statLabel}` : `[Field] ${statLabel}`}
                </span>
                {Number(field.duration) > 0 && (
                  <span className="ml-auto text-xs sm:text-sm font-semibold text-gray-200 bg-black/50 px-2.5 py-1 rounded-md">
                    {field.duration} turn{Number(field.duration) > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 pl-2">
                {subLines.map((line, lIdx) => {
                  const isLast = lIdx === subLines.length - 1;
                  return (
                    <div
                      key={line.key}
                      className="flex items-center gap-2.5 text-sm sm:text-base text-gray-100"
                    >
                      <span
                        className={`font-mono select-none ${
                          isSecretSeal ? 'text-purple-400/80' : 'text-cyan-400/80'
                        }`}
                      >
                        {isLast ? '└─' : '├─'}
                      </span>
                      <EffectIcon
                        eff={line.effObj}
                        effectDict={effectDict}
                        dictMatch={getDictMatch(line.effObj)}
                        size="w-7 h-7"
                      />
                      <div>{line.content}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        const eff = item.effect;
        return (
          <div
            key={`single-eff-${idx}`}
            className="w-full flex items-center gap-3 bg-[#12131a]/60 hover:bg-[#181a24]/75 border border-gray-700/85 rounded-lg px-4 py-3 text-sm sm:text-base text-gray-100 transition-colors"
          >
            <EffectIcon
              eff={eff}
              effectDict={effectDict}
              dictMatch={getDictMatch(eff)}
              size="w-7 h-7"
            />
            <div className="leading-snug">{renderEffectText(eff, effectDict)}</div>
          </div>
        );
      })}
    </div>
  );
};

export default memo(SkillEffectsDisplay);