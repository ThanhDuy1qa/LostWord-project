// src/utils/storyCardHelpers.js

export const validateStoryCardForm = ({
  formData,
  isRandomStat,
  stat1,
  stat2,
  baseEffects = [],
  luckGroups = [],
}) => {
  const errors = [];

  // 1. Tên thẻ
  if (!formData.name || !formData.name.trim()) {
    errors.push('Tên thẻ (Name) không được để trống.');
  }

  // 2. Loại thẻ (Type)
  if (!formData.type || !formData.type.trim()) {
    errors.push('Vui lòng chọn Loại thẻ (Bamboo, Orchid, Chrysanthemum hoặc Plum).');
  }

  // 3. Đường dẫn ảnh
  if (!formData.image_url || !formData.image_url.trim()) {
    errors.push('Đường dẫn ảnh (Image URL) không được để trống.');
  }

  // 4. Chỉ số bổ sung (Stat): ít nhất 1 trong 2 chỉ số phải khác 0
  const hasStat1 = isRandomStat
    ? Number(stat1.value) !== 0 || Number(stat1.max_value) !== 0
    : Number(stat1.value) !== 0;

  const hasStat2 = isRandomStat
    ? Number(stat2.value) !== 0 || Number(stat2.max_value) !== 0
    : Number(stat2.value) !== 0;

  if (!hasStat1 && !hasStat2) {
    errors.push('Vui lòng nhập ít nhất 1 chỉ số bổ sung (Stat) khác 0.');
  }

  if (isRandomStat) {
    if (Number(stat1.max_value) > 0 && Number(stat1.value) > Number(stat1.max_value)) {
      errors.push('Stat 1: Giá trị MIN không được lớn hơn MAX.');
    }
    if (Number(stat2.max_value) > 0 && Number(stat2.value) > Number(stat2.max_value)) {
      errors.push('Stat 2: Giá trị MIN không được lớn hơn MAX.');
    }
  }

  // 5. Hiệu ứng thẻ: kiểm tra có ít nhất 1 hiệu ứng hợp lệ & không bỏ dở dòng đã chọn nhóm
  const allEffects = [...baseEffects, ...luckGroups.flat()];
  const validEffects = allEffects.filter((e) => e.effect_code && e.effect_code.trim() !== '');
  const incompleteEffect = allEffects.find(
    (e) => e.ui_group && (!e.effect_code || e.effect_code.trim() === '')
  );

  if (incompleteEffect) {
    errors.push(`Bạn đã chọn nhóm "${incompleteEffect.ui_group}" nhưng chưa chọn tên hiệu ứng cụ thể.`);
  } else if (validEffects.length === 0) {
    errors.push('Vui lòng thêm ít nhất 1 hiệu ứng (Effect) cho Story Card.');
  }

  return errors;
};

const DEBUFF_ENEMY_CODES = ['CRIT_DEF', 'EVASION', 'CRIT_EVASION'];

export const applyEffectDefaults = (eff, field, value, effectDict) => {
  const updated = { ...eff };

  if (field === 'ui_group') {
    updated.ui_group = value;
    updated.effect_code = '';
    if (value === 'Status Buff') {
      updated.duration = 2;
      updated.target = 'PARTY';
    }
    return updated;
  }

  if (field === 'effect_code') {
    updated.effect_code = value;
    const dictItem = effectDict.find((d) => d.effect_code === value);
    const group = dictItem?.effect_group || updated.ui_group || '';
    const codeUpper = String(value).toUpperCase();
    const nameUpper = String(dictItem?.effect_name || '').toUpperCase();

    if (dictItem) {
      updated.ui_group = dictItem.effect_group;
    }

    // 1. Bullet / Elemental Modifier -> 50%, 1 turn
    if (group === 'Bullet Modifier' || group === 'Elemental Modifier') {
      updated.value = 50;
      updated.duration = 1;
    }

    // 2. Status Buff -> 2 turns, Toàn đội ('PARTY')
    if (group === 'Status Buff') {
      updated.duration = 2;
      updated.target = 'PARTY';
    }

    // 3. Crit DEF, Evasion, Crit Evasion -> DOWN, Toàn địch ('ENEMY')
    const isEnemyDebuff =
      DEBUFF_ENEMY_CODES.some((k) => codeUpper.includes(k)) ||
      nameUpper.includes('CRIT DEF') ||
      nameUpper.includes('EVASION');

    if (isEnemyDebuff) {
      updated.direction = 'DOWN';
      updated.target = 'ENEMY';
    }
    return updated;
  }

  updated[field] = value;
  return updated;
};