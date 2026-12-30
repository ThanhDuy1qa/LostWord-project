import React, { useState, useEffect, useRef, useMemo } from 'react';
import FriendCard from '../components/FriendCard';
import {
  useFriendSearch,
  ELEMENT_OPTIONS,
  ANOMALY_OPTIONS,
  ANOMALY_TARGET_OPTIONS,
} from '../hooks/useFriendSearch';
import { getPropertyIconUrl } from '../utils/friendDetailHelpers';
import {
  getBarrierIconUrl,
  getBulletIconUrl,
  getElementIconUrl,
  toCloudImageUrl,
} from '../utils/imageUtils';

const ITEMS_PER_BATCH = 48;

const SORT_OPTIONS = [
  { value: 'DEFAULT', label: 'Default Order' },
  { value: 'ID_DESC', label: 'Newest (ID ↓)' },
  { value: 'NAME_ASC', label: 'Name (A → Z)' },
  { value: 'NAME_DESC', label: 'Name (Z → A)' },
];

const formatCodeLabel = (code = '') =>
  String(code)
    .replace(/_/g, ' ')
    .replace(/\bII\b/g, 'II')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bDmg\b/g, 'DMG')
    .replace(/\bAtk\b/g, 'ATK')
    .replace(/\bDef\b/g, 'DEF')
    .replace(/\bCrit\b/g, 'Crit')
    .replace(/\bAgi\b/g, 'AGI')
    .replace(/\bAcc\b/g, 'ACC')
    .replace(/\bEva\b/g, 'EVA')
    .replace(/\bHp\b/g, 'HP')
    .replace(/\bCd\b/g, 'CD');

const EXCLUDED_EFFECT_CODES = new Set([
  'ALL_RESIST',
  'FRIENDSHIP_UP',
  'STAGE_EXP_UP',
  'SYSTEM_MODIFIER',
  'BARRIER_ADD',
  'FOCUS_II',
]);

const ABILITY_LABEL_MAP = {
  BARRIER_BOOST_DEF: 'DEF Anomalies',
  BARRIER_BOOST_ATK: 'ATK Anomalies',
  BARRIER_BOOST_SUPPORT: 'AGI Anomalies',
};

const BARRIER_WITH_ANOMALY_CODES = new Set([
  'BARRIER_BOOST_ATK',
  'BARRIER_BOOST_DEF',
  'BARRIER_BOOST_SUPPORT',
  'BARRIER_ANOMALY',
  'BARRIER_STATUS_HEAL',
]);

const DUPLICATED_ABILITY_CODES = new Set([
  'DMG_TO_EFFECTIVE',
  'DMG_TO_RESISTED',
]);

const RAW_ANOMALY_NAMES = new Set([
  'BURN',
  'FREEZE',
  'PARALYZE',
  'POISON',
  'BLIND',
]);

const parseSlotItem = (raw = '') => {
  const str = String(raw).trim();
  const idx = str.indexOf(':');
  if (idx === -1) return { code: str.toUpperCase(), target: 'ALL' };
  return {
    code: str.slice(0, idx).trim().toUpperCase(),
    target: str.slice(idx + 1).trim().toUpperCase() || 'ALL',
  };
};

const formatAbilityLabel = (rawKey = '') => {
  const { code, target } = parseSlotItem(rawKey);
  const baseLabel = ABILITY_LABEL_MAP[code] || formatCodeLabel(code);
  if (BARRIER_WITH_ANOMALY_CODES.has(code) && target && target !== 'ALL') {
    return `${baseLabel} (${formatCodeLabel(target)})`;
  }
  return baseLabel;
};

const PICKER_GROUP_ORDER = [
  'Quick & Charge',
  'Status Buff',
  'Status Debuff',
  'Status II Buff (Rank II)',
  'Status II Debuff (Rank II)',
  'General Status',
  'Stored Power',
  'Weakness Inflict',
  'DMG to Effective / Resisted',
  'Anomalies',
  'Anomaly Break',
  'Spell Card Inline',
  'Elements',
  'Bullets',
  'Other Properties',
  'Special Skill Effects',
];

const STORED_POWER_CODES = new Set([
  'HP_STORED_POWER',
  'P_STORED_POWER',
  'BARRIER_STORED_POWER',
]);

const QUICK_CHARGE_CODES = new Set(['QUICK', 'CHARGE']);

const SPELL_INLINE_CODES = new Set([
  'ABSORB',
  'ELASTIC',
  'EXPLOSIVE',
  'HARD',
  'IMPACT',
  'PIERCING',
  'PRECISE',
  'REBOUND',
  'SLICE',
  'SPECULAR',
  'SURE_HIT',
]);

const ANOMALY_BREAK_CODES = new Set([
  'DISCHARGE',
  'FLASH',
  'INCINERATION',
  'MELTING',
  'TOXIC',
]);

const SPECIAL_SKILL_CODES = new Set([
  'SECRET_SEAL',
  'FIELD_EFFECT',
  'SYSTEM_MODIFIER',
  'RESONANCE',
  'TEAMWORK',
  'SHOWTIME',
  'BUDDIES',
  'SKILL_CD_REDUCTION',
  'SPELL_CD_DELAY',
  'ANTIPHASE',
  'DMG_UP',
]);

const GENERAL_STATUS_CODES = new Set([
  'BARRIER_RECOVERY',
  'HP_RECOVERY',
  'SPIRIT_POWER_RATE_UP',
  'SPIRIT_POWER_UP',
  'UNBIND',
]);

const ELEMENT_CODES = new Set([
  'SUN', 'MOON', 'FIRE', 'WATER', 'WOOD', 'METAL', 'EARTH', 'STAR', 'NO',
]);

const BULLET_CODES = new Set([
  'BODY',
  'ENERGY',
  'HEAVY',
  'LASER',
  'LIGHT',
  'LIQUID',
  'MISSILE',
  'NORMAL',
  'OFUDA',
  'SHARP',
  'SLASH',
]);

const BULLET_OPTIONS = Array.from(BULLET_CODES).sort();

const STATUS_BUFF_CODES = new Set([
  'ACC',
  'AGI',
  'CRIT_ACC',
  'CRIT_ATK',
  'CRIT_DEF',
  'CRIT_EVA',
  'EVA',
  'FOCUS',
  'YANG_ATK',
  'YANG_DEF',
  'YING_ATK',
  'YIN_ATK',
  'YING_DEF',
  'YIN_DEF',
  'STATUS_BUFF',
]);

const STATUS_DEBUFF_CODES = [
  'ACC',
  'AGI',
  'CRIT_ATK',
  'CRIT_DEF',
  'CRIT_EVA',
  'EVA',
  'FOCUS',
  'YANG_ATK',
  'YANG_DEF',
  'YIN_ATK',
  'YIN_DEF',
];

const STATUS_II_DEBUFF_CODES = [
  'ACC_II',
  'AGI_II',
  'CRIT_ACC_II',
  'CRIT_ATK_II',
  'CRIT_DEF_II',
  'CRIT_EVA_II',
  'EVA_II',
  'YANG_ATK_II',
  'YANG_DEF_II',
  'YIN_ATK_II',
  'YIN_DEF_II',
];

const getDebuffIconUrl = (rawCode = '') => {
  const code = String(rawCode).trim().toUpperCase();
  const baseCode = code.replace(/_II$/, '');

  const debuffIconMap = {
    YANG_ATK: 'YangAtkDown',
    YANG_DEF: 'YangDefDown',
    YING_ATK: 'YinAtkDown',
    YIN_ATK: 'YinAtkDown',
    YING_DEF: 'YinDefDown',
    YIN_DEF: 'YinDefDown',
    AGI: 'AgilityDown',
    ACC: 'AccuracyDown',
    EVA: 'EvasionDown',
    CRIT_ATK: 'CritAtkDown',
    CRIT_DEF: 'CritDefDown',
    CRIT_ACC: 'CritAccDown',
    CRIT_EVA: 'CritEvaDown',
    FOCUS: 'FocusDown',
  };

  if (debuffIconMap[baseCode]) {
    return toCloudImageUrl(`/image/effect/${debuffIconMap[baseCode]}.webp`);
  }
  return '';
};

const toPascalCase = (str = '') =>
  String(str)
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('');

const getInlineOrBreakIconUrl = (rawCode = '') => {
  const code = String(rawCode).trim().toUpperCase();
  if (!SPELL_INLINE_CODES.has(code) && !ANOMALY_BREAK_CODES.has(code)) {
    return '';
  }

  const customInlineMap = {
    SURE_HIT: 'SureHit',
    PIERCING: 'Piercing',
  };

  const fileName = customInlineMap[code] || toPascalCase(code);
  return toCloudImageUrl(`/image/inline/${fileName}.png`);
};

const getFallbackEffectIconUrl = (rawCode = '') => {
  const code = String(rawCode).trim().toUpperCase();
  if (!code) return '';

  if (ELEMENT_CODES.has(code)) {
    return toCloudImageUrl(`/image/effect/${toPascalCase(code)}Up.webp`);
  }

  if (BULLET_CODES.has(code)) {
    return toCloudImageUrl(`/image/effect/${toPascalCase(code)}BulletUp.webp`);
  }

  if (['BURN', 'FREEZE', 'PARALYZE', 'POISON', 'BLIND'].includes(code)) {
    return getBarrierIconUrl(toPascalCase(code));
  }
  if (code.startsWith('ANOMALY_')) {
    const anom = code.replace('ANOMALY_', '');
    return getBarrierIconUrl(toPascalCase(anom));
  }

  if (code.startsWith('WEAKNESS_')) {
    const elem = code.replace('WEAKNESS_', '');
    return getElementIconUrl(elem);
  }

  const inlineUrl = getInlineOrBreakIconUrl(code);
  if (inlineUrl) return inlineUrl;

  const iconMap = {
    YANG_ATK: 'YangAtkUp',
    YANG_ATK_II: 'YangAtkUp',
    YANG_DEF: 'YangDefUp',
    YANG_DEF_II: 'YangDefUp',
    YING_ATK: 'YinAtkUp',
    YIN_ATK: 'YinAtkUp',
    YING_ATK_II: 'YinAtkUp',
    YIN_ATK_II: 'YinAtkUp',
    YING_DEF: 'YinDefUp',
    YIN_DEF: 'YinDefUp',
    YING_DEF_II: 'YinDefUp',
    YIN_DEF_II: 'YinDefUp',
    AGI: 'AgilityUp',
    AGI_II: 'AgilityUp',
    ACC: 'AccuracyUp',
    ACC_II: 'AccuracyUp',
    EVA: 'EvasionUp',
    EVA_II: 'EvasionUp',
    CRIT_ATK: 'CritAtkUp',
    CRIT_ATK_II: 'CritAtkUp',
    CRIT_DEF: 'CritDefUp',
    CRIT_DEF_II: 'CritDefUp',
    CRIT_ACC: 'CritAccUp',
    CRIT_ACC_II: 'CritAccUp',
    CRIT_EVA: 'CritEvaUp',
    CRIT_EVA_II: 'CritEvaUp',
    FOCUS: 'FocusUp',
    QUICK: 'Quick',
    CHARGE: 'Charge',
    HP_RECOVERY: 'HpRecovery',
    SPIRIT_POWER_UP: 'SpiritPowerUp',
    SPIRIT_POWER_RATE_UP: 'SpiritPowerUp',
    BARRIER_RECOVERY: 'BarrierAdd',
    UNBIND: 'BindClear',
    FIELD_EFFECT: 'FieldUp',
    SECRET_SEAL: 'MembraneYinAtkUp',
    RESONANCE: 'Resonance',
    TEAMWORK: 'Teamwork',
    SHOWTIME: 'Showtime',
    BUDDIES: 'Buddies',
    ANTIPHASE: 'ReverseYangAtkToAgi',
    SKILL_CD_REDUCTION: 'SkillCdReduction',
    SPELL_CD_DELAY: 'SpellCdDelay',
    DMG_UP: 'DmgUp',
    DMG_REDUCTION: 'DmgReduction',
    DMG_EFFECTIVE: 'DmgEffective',
    DMG_TO_EFFECTIVE: 'DmgEffective',
    DMG_RES: 'DmgResist',
    DMG_TO_RESISTED: 'DmgResist',
    HP_STORED_POWER: 'HP_STORED_POWER',
    P_STORED_POWER: 'P_STORED_POWER',
    BARRIER_STORED_POWER: 'BARRIER_STORED_POWER',
  };

  if (iconMap[code]) {
    return toCloudImageUrl(`/image/effect/${iconMap[code]}.webp`);
  }

  return '';
};

const getDmgResistFallbackUrls = () => [
  toCloudImageUrl('/image/effect/DmgResist.webp'),
  toCloudImageUrl('/image/effect/DmgResist.png'),
  toCloudImageUrl('/image/effect/DmgRes.webp'),
  toCloudImageUrl('/image/effect/DmgRes.png'),
];

const resolveSearchIconUrl = (rawKey, effectMapFromDb) => {
  const { code, target } = parseSlotItem(rawKey);
  if (target === 'DEBUFF' || target === 'ENEMY') {
    const debuffUrl = getDebuffIconUrl(code);
    if (debuffUrl) return debuffUrl;
  }

  if (SPELL_INLINE_CODES.has(code) || ANOMALY_BREAK_CODES.has(code)) {
    const fromHelper = getPropertyIconUrl(
      { property_code: code },
      effectMapFromDb,
      []
    );
    if (fromHelper) return fromHelper;

    const inlineFallback = getInlineOrBreakIconUrl(code);
    if (inlineFallback) return inlineFallback;
  }

  if (effectMapFromDb) {
    if (typeof effectMapFromDb.get === 'function') {
      const direct = effectMapFromDb.get(code);
      if (direct?.icon) return direct.icon;
      for (const val of effectMapFromDb.values()) {
        if (String(val?.code || '').toUpperCase() === code && val?.icon) {
          return val.icon;
        }
      }
    } else if (effectMapFromDb[code]?.icon) {
      return effectMapFromDb[code].icon;
    }
  }
  return getFallbackEffectIconUrl(code);
};

const EffectIcon = ({ code, iconUrl, className = 'w-4 h-4 object-contain shrink-0' }) => {
  const upper = String(code || '').trim().toUpperCase();
  const [fallbackIdx, setFallbackIdx] = useState(0);

  const candidates = useMemo(() => {
    const list = [];
    if (iconUrl) {
      list.push(iconUrl);
      if (/\.png$/i.test(iconUrl)) {
        list.push(iconUrl.replace(/\.png$/i, '.webp'));
      } else if (/\.webp$/i.test(iconUrl)) {
        list.push(iconUrl.replace(/\.webp$/i, '.png'));
      }
    }
    if (upper === 'DMG_RES' || upper === 'DMG_TO_RESISTED') {
      for (const u of getDmgResistFallbackUrls()) {
        if (!list.includes(u)) list.push(u);
      }
    }
    return list;
  }, [iconUrl, upper]);

  const src = candidates[fallbackIdx];
  if (!src) return null;

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={className}
      onError={() => setFallbackIdx((prev) => prev + 1)}
    />
  );
};

const classifyEffectCode = (rawCode = '') => {
  const code = String(rawCode).trim().toUpperCase();

  if (EXCLUDED_EFFECT_CODES.has(code)) return null;

  if (QUICK_CHARGE_CODES.has(code)) return 'Quick & Charge';
  if (STORED_POWER_CODES.has(code)) return 'Stored Power';
  if (SPELL_INLINE_CODES.has(code)) return 'Spell Card Inline';
  if (ANOMALY_BREAK_CODES.has(code)) return 'Anomaly Break';
  if (GENERAL_STATUS_CODES.has(code)) return 'General Status';
  if (SPECIAL_SKILL_CODES.has(code)) return 'Special Skill Effects';

  if (
    BARRIER_WITH_ANOMALY_CODES.has(code) ||
    code === 'BARRIER_CONVERT_HP' ||
    code === 'BARRIER_CONVERT_P' ||
    code === 'BARRIER_REFLECT' ||
    code === 'BARRIER_VOID'
  ) {
    return null;
  }

  if (code.startsWith('ANOMALY_')) return 'Anomalies';
  if (code.startsWith('WEAKNESS_')) return 'Weakness Inflict';
  if (code === 'DMG_TO_EFFECTIVE' || code === 'DMG_TO_RESISTED') {
    return 'DMG to Effective / Resisted';
  }
  if (code.endsWith('_II')) return 'Status II Buff (Rank II)';
  if (STATUS_BUFF_CODES.has(code)) return 'Status Buff';
  if (ELEMENT_CODES.has(code)) return 'Elements';
  if (BULLET_CODES.has(code)) return 'Bullets';

  return 'Other Properties';
};

const normalizeAbilityList = (rawList = []) => {
  const resultSet = new Set();

  for (const raw of rawList) {
    if (!raw) continue;
    const parts = String(raw)
      .split(',')
      .map((s) => s.trim().toUpperCase().replace(/\s+/g, '_'))
      .filter(Boolean);

    for (const part of parts) {
      if (EXCLUDED_EFFECT_CODES.has(part)) continue;
      if (STATUS_BUFF_CODES.has(part)) continue;
      if (part.startsWith('ANOMALY_')) continue;
      if (RAW_ANOMALY_NAMES.has(part)) continue;
      if (DUPLICATED_ABILITY_CODES.has(part)) continue;
      resultSet.add(part);
    }
  }

  return Array.from(resultSet).sort();
};

const IconOnlyBadge = ({ code, iconUrl, label, active, onClick }) => {
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-all ${
        active
          ? 'bg-[#2E2417] border-[#E6C78A] ring-2 ring-[#C8A464]/50 scale-105'
          : 'bg-[#1C1A17] border-[#3B332A] hover:border-[#8C734B] opacity-85 hover:opacity-100'
      }`}
    >
      {iconUrl && !failed ? (
        <img
          src={iconUrl}
          alt={label}
          loading="lazy"
          className="w-6 h-6 object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="text-[10px] font-bold uppercase text-[#E6C78A]">
          {String(code).slice(0, 2)}
        </span>
      )}
    </button>
  );
};

const FriendSearch = () => {
  const {
    filteredFriends,
    totalCount,
    searchTerm,
    setSearchTerm,
    selectedRarity,
    setSelectedRarity,
    selectedRole,
    setSelectedRole,
    rebirthFilter,
    setRebirthFilter,
    elementScope,
    setElementScope,
    selectedElements,
    toggleElement,
    selectedAnomalies,
    toggleAnomaly,
    removeAnomaly,
    effectSlots,
    toggleEffectInSlot,
    clearSlot,
    sortBy,
    setSortBy,
    resetFilters,
    activeFilterCount,
    filterOptions,
    loading,
    error,
  } = useFriendSearch();

  const [anomalyTarget, setAnomalyTarget] = useState('ENEMIES');
  const [activeSlotPicker, setActiveSlotPicker] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [activeBarrierBoostSub, setActiveBarrierBoostSub] = useState(null);
  const [selectedSpellBullets, setSelectedSpellBullets] = useState([]);
  const [spellTargetType, setSpellTargetType] = useState('ANY'); // ANY | SOLO | ALL
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_BATCH);
  const loadMoreRef = useRef(null);

  const effectMapFromDb = filterOptions?.effectMap || null;

  const handleToggleQuickBullet = (bulletCode) => {
    setSelectedSpellBullets((prev) =>
      prev.includes(bulletCode)
        ? prev.filter((b) => b !== bulletCode)
        : [...prev, bulletCode]
    );
  };

  const finalFilteredFriends = useMemo(() => {
    const isLW = elementScope === 'LW';
    const hasBulletFilter = selectedSpellBullets.length > 0;
    const hasTargetFilter = spellTargetType !== 'ANY';

    if (!hasBulletFilter && !hasTargetFilter && !isLW) {
      return filteredFriends;
    }

    return filteredFriends.filter((friend) => {
      let targetElements = friend.elements_all || [];
      let targetBullets = friend.bullet_types || [];

      if (isLW && spellTargetType === 'SOLO') {
        targetElements = friend.elements_lw_solo || [];
        targetBullets = friend.bullets_lw_solo || [];
      } else if (isLW && spellTargetType === 'ALL') {
        targetElements = friend.elements_lw_all_target || [];
        targetBullets = friend.bullets_lw_all_target || [];
      } else if (isLW) {
        targetElements = friend.elements_lw || [];
        targetBullets = friend.bullets_lw || [];
      } else if (spellTargetType === 'SOLO') {
        targetElements = friend.elements_solo || [];
        targetBullets = friend.bullets_solo || [];
      } else if (spellTargetType === 'ALL') {
        targetElements = friend.elements_all_target || [];
        targetBullets = friend.bullets_all_target || [];
      }

      if (hasTargetFilter && selectedElements.length === 0 && !hasBulletFilter) {
        if (targetElements.length === 0 && targetBullets.length === 0) {
          return false;
        }
      }

      if (selectedElements.length > 0) {
        const hasAllElements = selectedElements.every((el) =>
          targetElements.includes(String(el).toUpperCase())
        );
        if (!hasAllElements) return false;
      }

      if (hasBulletFilter) {
        const hasAllBullets = selectedSpellBullets.every((bt) =>
          targetBullets.includes(String(bt).toUpperCase())
        );
        if (!hasAllBullets) return false;
      }

      return true;
    });
  }, [
    filteredFriends,
    elementScope,
    spellTargetType,
    selectedElements,
    selectedSpellBullets,
  ]);

  const totalActiveFilterCount =
    activeFilterCount +
    selectedSpellBullets.length +
    (spellTargetType !== 'ANY' ? 1 : 0);

  useEffect(() => {
    setVisibleCount(ITEMS_PER_BATCH);
  }, [
    searchTerm,
    selectedRarity,
    selectedRole,
    rebirthFilter,
    elementScope,
    spellTargetType,
    selectedElements,
    selectedAnomalies,
    effectSlots,
    selectedSpellBullets,
    sortBy,
  ]);

  useEffect(() => {
    if (loading || visibleCount >= finalFilteredFriends.length) return;

    const loadMore = () => {
      setVisibleCount((prev) =>
        prev < finalFilteredFriends.length ? prev + ITEMS_PER_BATCH : prev
      );
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: '900px' }
    );

    const target = loadMoreRef.current;
    if (target) observer.observe(target);

    return () => {
      if (target) observer.unobserve(target);
      observer.disconnect();
    };
  }, [loading, visibleCount, finalFilteredFriends.length]);

  const groupedPickerEffects = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const list = (filterOptions.effectCodes || []).filter(
      (code) => !EXCLUDED_EFFECT_CODES.has(String(code).trim().toUpperCase())
    );

    const mergedSet = new Set(list.map((c) => String(c).trim().toUpperCase()));
    for (const b of BULLET_CODES) {
      mergedSet.add(b);
    }
    const mergedList = Array.from(mergedSet);

    const filtered = q
      ? mergedList.filter(
          (code) =>
            code.toLowerCase().includes(q) ||
            formatCodeLabel(code).toLowerCase().includes(q)
        )
      : mergedList;

    const buckets = {};
    for (const grp of PICKER_GROUP_ORDER) buckets[grp] = [];

    for (const code of filtered) {
      const grp = classifyEffectCode(code);
      if (!grp) continue;
      if (!buckets[grp]) buckets[grp] = [];
      buckets[grp].push(code);
    }

    const debuffItems = STATUS_DEBUFF_CODES
      .filter((code) => {
        if (!q) return true;
        return (
          code.toLowerCase().includes(q) ||
          formatCodeLabel(code).toLowerCase().includes(q) ||
          'debuff'.includes(q)
        );
      })
      .map((code) => `${code}:DEBUFF`);

    const debuffIIItems = STATUS_II_DEBUFF_CODES
      .filter((code) => {
        if (!q) return true;
        return (
          code.toLowerCase().includes(q) ||
          formatCodeLabel(code).toLowerCase().includes(q) ||
          'debuff'.includes(q) ||
          'ii'.includes(q)
        );
      })
      .map((code) => `${code}:DEBUFF`);

    buckets['Status Debuff'] = debuffItems;
    buckets['Status II Debuff (Rank II)'] = debuffIIItems;

    if (buckets['Status Buff']) buckets['Status Buff'].sort();
    if (buckets['Status II Buff (Rank II)']) buckets['Status II Buff (Rank II)'].sort();
    if (buckets.Bullets) buckets.Bullets.sort();

    return PICKER_GROUP_ORDER
      .filter((grp) => buckets[grp] && buckets[grp].length > 0)
      .map((grp) => ({ groupName: grp, items: buckets[grp] }));
  }, [filterOptions.effectCodes, pickerSearch]);

  const filteredPickerAbilities = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const cleaned = normalizeAbilityList(filterOptions.abilityCodes || []);
    if (!q) return cleaned;
    return cleaned.filter(
      (code) =>
        code.toLowerCase().includes(q) ||
        formatCodeLabel(code).toLowerCase().includes(q) ||
        formatAbilityLabel(code).toLowerCase().includes(q)
    );
  }, [filterOptions.abilityCodes, pickerSearch]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Loading Character Search Index...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#D49A6A] flex justify-center items-center font-serif">
        {error}
      </div>
    );
  }

  const displayedFriends = finalFilteredFriends.slice(0, visibleCount);
  const hasMore = visibleCount < finalFilteredFriends.length;

  return (
    <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-4 sm:p-6">
      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#E6C78A] font-serif uppercase tracking-widest">
            Advanced Character Search
          </h1>
          <p className="text-xs text-[#9E917A] font-sans tabular-nums">
            Showing {displayedFriends.length} / {finalFilteredFriends.length} matched (Total {totalCount})
          </p>
        </div>

        {/* Toolbar */}
        <div className="bg-[#141210] border border-[#453C31] rounded-xl p-3.5 sm:p-4 space-y-4 shadow-xl">
          {/* Row 1: Search text + Sort + Reset */}
          <div className="flex flex-wrap gap-2.5 items-center justify-between">
            <div className="relative flex-1 min-w-[240px]">
              <svg
                className="w-4 h-4 text-[#9E917A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                />
              </svg>
              <input
                type="text"
                placeholder="Search name, universe, tag, spell title, killer, skill text..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#1C1A17] border border-[#4D4337] focus:border-[#C8A464] text-[#EDE6D6] placeholder-[#8A7E6B] text-sm rounded-lg pl-10 pr-9 py-2 outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#9E917A] hover:text-[#EDE6D6]"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort characters"
                className="bg-[#1C1A17] border border-[#4D4337] focus:border-[#C8A464] text-[#DFD5C0] text-xs rounded-lg px-3 py-2 outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#181512]">
                    {opt.label}
                  </option>
                ))}
              </select>

              {(totalActiveFilterCount > 0 || searchTerm) && (
                <button
                  type="button"
                  onClick={() => {
                    resetFilters();
                    setSelectedSpellBullets([]);
                    setSpellTargetType('ANY');
                    setActiveSlotPicker(null);
                    setActiveBarrierBoostSub(null);
                    setPickerSearch('');
                  }}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-[#DFD5C0] bg-[#1C1A17] hover:bg-[#29241E] border border-[#4D4337] hover:border-[#8C734B] transition-colors flex items-center gap-1.5"
                >
                  Reset ({totalActiveFilterCount})
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Rarity, Role, Rebirth */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#29231C] text-xs">
            <select
              value={selectedRarity}
              onChange={(e) => setSelectedRarity(e.target.value)}
              className={`rounded-lg border px-2.5 py-1.5 outline-none cursor-pointer transition-colors ${
                selectedRarity !== 'ALL'
                  ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-semibold'
                  : 'bg-[#1C1A17] text-[#DFD5C0] border-[#453C31]'
              }`}
            >
              <option value="ALL" className="bg-[#181512]">Rarity: All</option>
              {filterOptions.rarities.map((r) => (
                <option key={r} value={r} className="bg-[#181512]">
                  {formatCodeLabel(r)}
                </option>
              ))}
            </select>

            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className={`rounded-lg border px-2.5 py-1.5 outline-none cursor-pointer transition-colors ${
                selectedRole !== 'ALL'
                  ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-semibold'
                  : 'bg-[#1C1A17] text-[#DFD5C0] border-[#453C31]'
              }`}
            >
              <option value="ALL" className="bg-[#181512]">Role: All</option>
              {filterOptions.roles.map((role) => (
                <option key={role} value={role} className="bg-[#181512]">
                  {role}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-lg overflow-hidden border border-[#453C31] bg-[#1C1A17]">
              {[
                { value: 'ALL', label: 'All Units' },
                { value: 'NORMAL', label: 'Standard' },
                { value: 'REBIRTH', label: 'Rebirth' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRebirthFilter(opt.value)}
                  className={`px-2.5 py-1.5 transition-colors ${
                    rebirthFilter === opt.value
                      ? 'bg-[#C8A464] text-[#0D0C0B] font-bold'
                      : 'text-[#DFD5C0] hover:bg-[#29241E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3: Elements & Bullets */}
          <div className="space-y-3 pt-2 border-t border-[#29231C]">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A]">
                  Elements
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Nhóm 1: Phạm vi Spell (All Spells / LW) */}
                  <div className="flex items-center rounded-md overflow-hidden border border-[#453C31] bg-[#1C1A17] text-[11px]">
                    {[
                      { value: 'ALL', label: 'All Spells' },
                      { value: 'LW', label: 'LW' },
                    ].map((opt, idx) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setElementScope(opt.value)}
                        className={`px-2.5 py-1 transition-colors ${
                          idx > 0 ? 'border-l border-[#453C31]' : ''
                        } ${
                          elementScope === opt.value
                            ? 'bg-[#2E261A] text-[#E6C78A] font-semibold'
                            : 'text-[#8A7E6B] hover:text-[#DFD5C0]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {/* Nhóm 2: Mục tiêu (Any Target / Solo / All) */}
                  <div className="flex items-center rounded-md overflow-hidden border border-[#453C31] bg-[#1C1A17] text-[11px]">
                    {[
                      { value: 'ANY', label: 'Any Target' },
                      { value: 'SOLO', label: 'Solo' },
                      { value: 'ALL', label: 'All' },
                    ].map((opt, idx) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSpellTargetType(opt.value)}
                        className={`px-2.5 py-1 transition-colors ${
                          idx > 0 ? 'border-l border-[#453C31]' : ''
                        } ${
                          spellTargetType === opt.value
                            ? 'bg-[#2E261A] text-[#E6C78A] font-semibold'
                            : 'text-[#8A7E6B] hover:text-[#DFD5C0]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ELEMENT_OPTIONS.map((el) => (
                  <IconOnlyBadge
                    key={el}
                    code={el}
                    iconUrl={getElementIconUrl(el)}
                    label={el}
                    active={selectedElements.includes(el)}
                    onClick={() => toggleElement(el)}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A] block">
                Bullets (Spell Card)
              </span>
              <div className="flex flex-wrap gap-2">
                {BULLET_OPTIONS.map((bullet) => {
                  const active = selectedSpellBullets.includes(bullet);
                  return (
                    <IconOnlyBadge
                      key={bullet}
                      code={bullet}
                      iconUrl={getBulletIconUrl(bullet)}
                      label={formatCodeLabel(bullet)}
                      active={active}
                      onClick={() => handleToggleQuickBullet(bullet)}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: Barrier Anomalies */}
          <div className="space-y-2 pt-2 border-t border-[#29231C]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A]">
                Barrier Anomalies
              </span>
              <select
                value={anomalyTarget}
                onChange={(e) => setAnomalyTarget(e.target.value)}
                className="bg-[#1C1A17] border border-[#453C31] text-[#DFD5C0] text-[11px] rounded-md px-2 py-1 outline-none cursor-pointer"
              >
                {ANOMALY_TARGET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#181512]">
                    Target: {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ANOMALY_OPTIONS.map((anom) => {
                const key = `${anom}:${anomalyTarget}`;
                const active = selectedAnomalies.includes(key);
                const iconUrl = getBarrierIconUrl(anom);
                return (
                  <button
                    key={anom}
                    type="button"
                    onClick={() => toggleAnomaly(anom, anomalyTarget)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A]'
                        : 'bg-[#1C1A17] text-[#DFD5C0] border-[#3B332A] hover:border-[#8C734B]'
                    }`}
                  >
                    {iconUrl && (
                      <img
                        src={iconUrl}
                        alt=""
                        loading="lazy"
                        className="w-4 h-4 object-contain shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                    <span>{anom}</span>
                  </button>
                );
              })}
            </div>

            {selectedAnomalies.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedAnomalies.map((key) => {
                  const [type, tgt] = key.split(':');
                  const iconUrl = getBarrierIconUrl(type);
                  return (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#30271B] text-[#F2DFB6] border border-[#C8A464] text-xs font-semibold"
                    >
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt=""
                          className="w-3.5 h-3.5 object-contain shrink-0"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                      <span>
                        {type} ({tgt})
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAnomaly(key)}
                        className="text-[#C8A464] hover:text-white"
                      >
                        ✕
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Row 5: 3 Slots Effect / Ability */}
          <div className="bg-[#1A1611] border border-[#6E5836] rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A]">
                Skills / Effects / Abilities
              </span>
              <span className="text-[11px] text-[#B5A58A]">
                Slots combine with <strong className="text-[#E6C78A]">AND</strong> • Items inside match <strong className="text-[#E6C78A]">OR</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {effectSlots.map((slotItems, idx) => {
                const isPicking = activeSlotPicker === idx;
                return (
                  <div
                    key={idx}
                    className={`min-h-[48px] p-2.5 rounded-lg border flex flex-col gap-2 text-xs transition-all ${
                      isPicking
                        ? 'bg-[#2E2417] border-[#E6C78A] ring-2 ring-[#C8A464]/40'
                        : slotItems.length > 0
                        ? 'bg-[#231D14] border-[#C8A464]'
                        : 'bg-[#141210] border-[#594932] border-dashed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-serif font-bold uppercase tracking-wider text-[11px] text-[#E6C78A]">
                        Condition {idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSlotPicker((prev) => (prev === idx ? null : idx));
                            setActiveBarrierBoostSub(null);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                            isPicking
                              ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A]'
                              : 'bg-[#2E261A] text-[#E6C78A] border-[#8C734B]'
                          }`}
                        >
                          {isPicking ? 'Done' : '+ Select'}
                        </button>
                        {slotItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              clearSlot(idx);
                              if (isPicking) {
                                setActiveSlotPicker(null);
                                setActiveBarrierBoostSub(null);
                              }
                            }}
                            className="text-[#B5A58A] hover:text-white px-1 font-bold"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>

                    {slotItems.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {slotItems.map((fullKey, i) => {
                          const { code, target } = parseSlotItem(fullKey);
                          const isDebuff = target === 'DEBUFF' || target === 'ENEMY';
                          const iconUrl = resolveSearchIconUrl(fullKey, effectMapFromDb);

                          return (
                            <React.Fragment key={fullKey}>
                              {i > 0 && (
                                <span className="text-[10px] font-bold text-[#C8A464] uppercase self-center">
                                  OR
                                </span>
                              )}
                              <div className="bg-[#30271B] text-[#F2DFB6] border border-[#E6C78A]/80 pl-2 pr-1 py-0.5 rounded flex items-center gap-1 text-[11px] font-semibold shadow-sm">
                                <EffectIcon
                                  code={code}
                                  iconUrl={iconUrl}
                                  className="w-3.5 h-3.5 object-contain shrink-0"
                                />
                                <span>
                                  {formatAbilityLabel(fullKey)}
                                  {isDebuff && !BARRIER_WITH_ANOMALY_CODES.has(code)
                                    ? ' (Debuff)'
                                    : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleEffectInSlot(idx, fullKey)}
                                  title="Remove effect"
                                  className="text-[#C8A464] hover:text-white px-1 text-[11px]"
                                >
                                  ✕
                                </button>
                              </div>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Picker Grid */}
            {activeSlotPicker !== null && (
              <div className="bg-[#141210] border border-[#C8A464] rounded-xl p-3 space-y-3 mt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="Filter effect or ability (e.g. UNBIND, YANG_ATK_II, DEBUFF, ATK Anomalies)..."
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    className="flex-1 min-w-[200px] bg-[#1C1A17] border border-[#4D4337] focus:border-[#C8A464] text-[#EDE6D6] text-xs rounded-lg px-3 py-1.5 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSlotPicker(null);
                      setActiveBarrierBoostSub(null);
                    }}
                    className="px-3 py-1.5 rounded bg-[#C8A464] text-[#0D0C0B] text-xs font-bold"
                  >
                    Done ✓
                  </button>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {groupedPickerEffects.map(({ groupName, items }) => (
                    <div key={groupName} className="space-y-1.5">
                      <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#C8A464] flex items-center gap-2">
                        <span>{groupName}</span>
                        <span className="text-[10px] text-[#8A7E6B] font-sans font-normal">
                          ({items.length})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {items.map((fullKey) => {
                          const { code } = parseSlotItem(fullKey);
                          const active = (effectSlots[activeSlotPicker] || []).includes(fullKey);
                          const iconUrl = resolveSearchIconUrl(fullKey, effectMapFromDb);
                          const isIconOnly = ELEMENT_CODES.has(code) || BULLET_CODES.has(code);

                          if (isIconOnly) {
                            return (
                              <IconOnlyBadge
                                key={fullKey}
                                code={code}
                                iconUrl={iconUrl}
                                label={formatCodeLabel(code)}
                                active={active}
                                onClick={() => toggleEffectInSlot(activeSlotPicker, fullKey)}
                              />
                            );
                          }

                          return (
                            <button
                              key={fullKey}
                              type="button"
                              onClick={() => toggleEffectInSlot(activeSlotPicker, fullKey)}
                              title={formatCodeLabel(code)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] border transition-colors ${
                                active
                                  ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] font-bold'
                                  : 'bg-[#1C1A17] text-[#DFD5C0] border-[#3B332A] hover:border-[#8C734B]'
                              }`}
                            >
                              <EffectIcon
                                code={code}
                                iconUrl={iconUrl}
                                className="w-4 h-4 object-contain shrink-0"
                              />
                              <span>{formatCodeLabel(code)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {filteredPickerAbilities.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#2E271F]">
                      <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#C8A464] flex items-center gap-2">
                        <span>Ability Effects & Barrier Passive</span>
                        <span className="text-[10px] text-[#8A7E6B] font-sans font-normal">
                          ({filteredPickerAbilities.length})
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {filteredPickerAbilities.map((code) => {
                          const isBarrierAnom = BARRIER_WITH_ANOMALY_CODES.has(code);
                          const slotList = effectSlots[activeSlotPicker] || [];
                          const active = isBarrierAnom
                            ? slotList.some((item) => parseSlotItem(item).code === code)
                            : slotList.includes(code);
                          const iconUrl = resolveSearchIconUrl(code, effectMapFromDb);

                          return (
                            <button
                              key={`ab-${code}`}
                              type="button"
                              onClick={() => {
                                if (isBarrierAnom) {
                                  setActiveBarrierBoostSub((prev) =>
                                    prev === code ? null : code
                                  );
                                  const hasSpecific = slotList.some(
                                    (item) =>
                                      parseSlotItem(item).code === code &&
                                      parseSlotItem(item).target !== 'ALL'
                                  );
                                  if (!hasSpecific) {
                                    toggleEffectInSlot(activeSlotPicker, code);
                                  }
                                } else {
                                  toggleEffectInSlot(activeSlotPicker, code);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] border transition-colors ${
                                active
                                  ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] font-bold'
                                  : 'bg-[#1C1A17] text-[#DFD5C0] border-[#3B332A] hover:border-[#8C734B]'
                              }`}
                            >
                              <EffectIcon
                                code={code}
                                iconUrl={iconUrl}
                                className="w-4 h-4 object-contain shrink-0"
                              />
                              <span>{formatAbilityLabel(code)}</span>
                              {isBarrierAnom && (
                                <span className="text-[9px] opacity-75">
                                  {activeBarrierBoostSub === code ? '▲' : '▼'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Sub-picker for Barrier Anomaly Types (English only, clean layout) */}
                      {activeBarrierBoostSub && (
                        <div className="bg-[#1C1A17] border border-[#C8A464]/70 rounded-lg p-2.5 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#E6C78A] font-semibold">
                              {ABILITY_LABEL_MAP[activeBarrierBoostSub] ||
                                formatCodeLabel(activeBarrierBoostSub)}{' '}
                              — Select Anomalies (leave empty for All)
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveBarrierBoostSub(null)}
                              aria-label="Close anomaly selector"
                              className="text-[#9E917A] hover:text-white px-1 font-bold"
                            >
                              ✕
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {ANOMALY_OPTIONS.map((anom) => {
                              const subKey = `${activeBarrierBoostSub}:${anom.toUpperCase()}`;
                              const active = (effectSlots[activeSlotPicker] || []).includes(subKey);
                              const iconUrl = getBarrierIconUrl(anom);

                              return (
                                <button
                                  key={subKey}
                                  type="button"
                                  onClick={() => toggleEffectInSlot(activeSlotPicker, subKey)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-all ${
                                    active
                                      ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] ring-1 ring-[#E6C78A]/60'
                                      : 'bg-[#141210] text-[#DFD5C0] border-[#3B332A] hover:border-[#8C734B]'
                                  }`}
                                >
                                  {iconUrl && (
                                    <img
                                      src={iconUrl}
                                      alt=""
                                      className="w-4 h-4 object-contain shrink-0"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <span>{anom}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Results Grid */}
        {displayedFriends.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3 sm:gap-4">
            {displayedFriends.map((friend, idx) => (
              <FriendCard
                key={friend.friend_id}
                friend={friend}
                eager={idx < 16}
              />
            ))}
          </div>
        ) : (
          <div className="text-center text-[#9E917A] py-12 font-serif text-base">
            No characters match your current filters.
          </div>
        )}

        {/* Load more trigger */}
        {hasMore && (
          <div
            ref={loadMoreRef}
            className="h-16 flex justify-center items-center text-xs text-[#9E917A] font-sans tabular-nums"
          >
            Loading more ({displayedFriends.length}/{finalFilteredFriends.length})...
          </div>
        )}
      </div>
    </div>
  );
};

export default FriendSearch;