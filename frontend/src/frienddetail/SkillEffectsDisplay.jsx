import React, { useMemo } from 'react';
import { FIELD_STAT_OPTIONS } from '../hooks/useEditFriendDetail';

const FIELD_STAT_LABELS = Object.fromEntries(
  FIELD_STAT_OPTIONS.map((opt) => [opt.value, opt.label])
);

// Ánh xạ mã field_stat sang effect_code tương ứng trong DB/ảnh để lấy đúng icon
const STAT_TO_ICON_CODE = {
  YIN_ATK: 'YING_ATK',
  YIN_DEF: 'YING_DEF',
  DMG_DEALT: 'DMG_UP',
  DMG_TAKEN: 'DMG_REDUCTION',
};

const TARGET_LABELS = {
  SELF: 'Self',
  ALLIES: 'Allies',
  ENEMIES: 'Enemies',
  TARGET: 'Target',
  FIELD: 'Field',
};

const NO_DIRECTION_CODES = new Set([
  'HP_RECOVERY',
  'SPIRIT_POWER_UP',
  'BARRIER_ADD',
  'BARRIER_RECOVERY',
  'BARRIER_STATUS_HEAL',
  'UNBIND',
  'SKILL_CD_REDUCTION',
]);

// Lấy URL icon ưu tiên từ effectDict (nếu có), sau đó fallback sang /image/effect/
const resolveEffectIconUrl = (rawCode, direction = 'UP', effectDict = []) => {
  const normalizedCode = String(rawCode || '').toUpperCase().trim();
  const code = STAT_TO_ICON_CODE[normalizedCode] || normalizedCode;
  const dir = String(direction || 'UP').toUpperCase() === 'DOWN' ? 'DOWN' : 'UP';

  if (!code) return '/image/effect/DEFAULT.webp';
  if (code === 'FIELD_EFFECT') return '/image/effect/FIELD_EFFECT.webp';

  const dictMatch = Array.isArray(effectDict)
    ? effectDict.find((d) => String(d.effect_code || '').toUpperCase() === code)
    : null;

  if (dictMatch) {
    const rawUrl = dir === 'DOWN' ? dictMatch.icon_down_url : dictMatch.icon_up_url;
    if (rawUrl) {
      return rawUrl.endsWith('.webp') || rawUrl.endsWith('.png') ? rawUrl : `${rawUrl}.webp`;
    }
  }

  if (NO_DIRECTION_CODES.has(code)) {
    return `/image/effect/${code}.webp`;
  }

  return `/image/effect/${code}_${dir}.webp`;
};

// Gom FIELD_EFFECT + các dòng FIELD_BREAK liền sau thành 1 nhóm
const groupSkillEffects = (effects = []) => {
  const grouped = [];
  let currentFieldGroup = null;

  effects.forEach((eff) => {
    const code = String(eff.effect_code || '').toUpperCase();
    const trigger = String(eff.trigger_type || 'NORMAL').toUpperCase();

    if (code === 'FIELD_EFFECT') {
      currentFieldGroup = { type: 'FIELD_GROUP', field: eff, breaks: [] };
      grouped.push(currentFieldGroup);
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

const EffectIcon = ({ code, direction = 'UP', effectDict = [], alt = '', size = 'w-6 h-6' }) => {
  const src = resolveEffectIconUrl(code, direction, effectDict);

  return (
    <img
      src={src}
      alt={alt || code}
      loading="lazy"
      decoding="async"
      className={`${size} object-contain rounded bg-black/50 border border-white/10 p-0.5 flex-shrink-0`}
      onError={(e) => {
        // Thử fallback sang .png nếu file .webp chưa tồn tại, sau đó ẩn nếu vẫn lỗi
        if (e.currentTarget.src.endsWith('.webp') && !e.currentTarget.dataset.retriedPng) {
          e.currentTarget.dataset.retriedPng = '1';
          e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/, '.png');
        } else {
          e.currentTarget.style.opacity = '0.3';
        }
      }}
    />
  );
};

const renderEffectText = (eff) => {
  const code = String(eff.effect_code || '').toUpperCase();
  const target = TARGET_LABELS[String(eff.target || 'SELF').toUpperCase()] || eff.target;
  const val = Number(eff.value ?? 0);
  const sign = eff.direction === 'DOWN' ? '-' : '+';
  const name = eff.effect_name || eff.effect_text || code;

  const turnText = eff.is_infinite
    ? ' (Permanent)'
    : Number(eff.duration) > 0
    ? ` (${eff.duration} turn${Number(eff.duration) > 1 ? 's' : ''})`
    : '';

  if (code === 'BARRIER_ADD') {
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> Adds{' '}
        <span className="text-amber-300 font-bold">{val}</span> Barrier(s)
        <span className="text-gray-400">{turnText}</span>
      </>
    );
  }

  if (eff.sync_from_stat && eff.sync_to_stat) {
    return (
      <>
        <span className="text-cyan-300 font-semibold">[{target}]</span> Syncs{' '}
        <span className="text-amber-300 font-bold">{eff.sync_from_stat}</span> to{' '}
        <span className="text-amber-300 font-bold">{eff.sync_to_stat}</span>
        <span className="text-gray-400">{turnText}</span>
      </>
    );
  }

  return (
    <>
      <span className="text-cyan-300 font-semibold">[{target}]</span> {name}{' '}
      <span className={eff.direction === 'DOWN' ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
        {sign}
        {val}
      </span>
      <span className="text-gray-400">{turnText}</span>
    </>
  );
};

const SkillEffectsDisplay = ({ effects = [], effectDict = [] }) => {
  const groupedItems = useMemo(() => groupSkillEffects(effects), [effects]);

  if (!groupedItems.length) return null;

  return (
    <div className="flex flex-col gap-2">
      {groupedItems.map((item, idx) => {
        if (item.type === 'FIELD_GROUP') {
          const { field, breaks } = item;
          const statCode = String(field.field_stat || 'YANG_ATK').toUpperCase();
          const statLabel = FIELD_STAT_LABELS[statCode] || statCode;

          const alliesVal = Number(field.value ?? 0);
          const enemiesVal = Number(field.base_value ?? 0);
          const alliesDir = alliesVal >= 0 ? 'UP' : 'DOWN';
          const enemiesDir = enemiesVal >= 0 ? 'UP' : 'DOWN';

          const subLines = [
            {
              key: 'allies',
              iconCode: statCode,
              iconDir: alliesDir,
              content: (
                <>
                  <span className="text-cyan-300 font-bold">Allies:</span> {statLabel}{' '}
                  <span className={alliesVal >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {formatSigned(alliesVal)}%
                  </span>
                </>
              ),
            },
            {
              key: 'enemies',
              iconCode: statCode,
              iconDir: enemiesDir,
              content: (
                <>
                  <span className="text-rose-300 font-bold">Enemies:</span> {statLabel}{' '}
                  <span className={enemiesVal >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {formatSigned(enemiesVal)}%
                  </span>
                </>
              ),
            },
            ...breaks.map((br, bIdx) => ({
              key: `break-${bIdx}`,
              iconCode: br.effect_code,
              iconDir: br.direction || 'UP',
              content: (
                <>
                  <span className="text-amber-300 font-bold">Break:</span>{' '}
                  {renderEffectText(br)}
                </>
              ),
            })),
          ];

          return (
            <div
              key={`field-group-${idx}`}
              className="rounded-lg border border-cyan-500/40 bg-gradient-to-r from-cyan-950/35 to-[#161822] p-2.5"
            >
              {/* Header: Chỉ icon Field đứng trước + Tên Field + Số lượt */}
              <div className="flex items-center gap-2 pb-2 mb-2 border-b border-cyan-500/20">
                <EffectIcon
                  code="FIELD_EFFECT"
                  effectDict={effectDict}
                  size="w-7 h-7"
                  alt="Field Effect"
                />
                <span className="text-xs sm:text-sm font-bold text-cyan-300">
                  [Field] {statLabel}
                </span>
                {Number(field.duration) > 0 && (
                  <span className="ml-auto text-xs font-semibold text-gray-300 bg-black/40 px-2 py-0.5 rounded">
                    {field.duration} turn{Number(field.duration) > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* 3 nhánh con bên trong: Allies / Enemies / Break */}
              <div className="flex flex-col gap-1.5 pl-2">
                {subLines.map((line, lIdx) => {
                  const isLast = lIdx === subLines.length - 1;
                  return (
                    <div key={line.key} className="flex items-center gap-2 text-xs sm:text-sm text-gray-200">
                      <span className="text-cyan-500/70 font-mono select-none">
                        {isLast ? '└─' : '├─'}
                      </span>
                      <EffectIcon
                        code={line.iconCode}
                        direction={line.iconDir}
                        effectDict={effectDict}
                        size="w-6 h-6"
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
            className="flex items-center gap-2.5 bg-[#12131a] border border-gray-800/90 rounded-lg px-3 py-2 text-xs sm:text-sm text-gray-200"
          >
            <EffectIcon
              code={eff.effect_code}
              direction={eff.direction || 'UP'}
              effectDict={effectDict}
              size="w-6 h-6"
            />
            <div>{renderEffectText(eff)}</div>
          </div>
        );
      })}
    </div>
  );
};

export default SkillEffectsDisplay;