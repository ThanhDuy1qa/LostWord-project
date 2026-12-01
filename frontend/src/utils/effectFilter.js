// src/utils/effectFilter.js

// Fallback phòng trường hợp DB chưa thêm cột `contexts`
const GROUP_CONTEXT_FALLBACK = {
  'Bullet Modifier': ['SKILL', 'STORYCARD'],
  'General Status': ['SKILL', 'STORYCARD'],
  'Status Buff': ['SKILL', 'STORYCARD'],
  'Tag Modifier': ['SKILL', 'STORYCARD'],
  'Elemental Modifier': ['STORYCARD'],
  'Combat Modifier': ['SKILL'],
  'Field Effect': ['SKILL'],
  'Turn Order': ['SKILL'],
  'Barrier Anomaly': ['SKILL', 'PASSIVE'],
  'Elemental DMG Modifier': ['PASSIVE'],
  'Stage / Misc': ['PASSIVE'],
  'Passive Barrier': ['PASSIVE'],
};

export const filterEffectsByContext = (effectDict = [], targetContext = 'SKILL') => {
  const upperCtx = String(targetContext).toUpperCase().trim();

  return (Array.isArray(effectDict) ? effectDict : []).filter((item) => {
    const group = String(item.effect_group || item.ui_group || '').trim();

    // 1. Ưu tiên đọc từ cột `contexts` trong DB nếu có
    if (item.contexts && typeof item.contexts === 'string') {
      const allowedList = item.contexts
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      return allowedList.includes(upperCtx);
    }

    // 2. Fallback theo map nhóm
    const allowedGroups = GROUP_CONTEXT_FALLBACK[group];
    return allowedGroups ? allowedGroups.includes(upperCtx) : upperCtx === 'SKILL';
  });
};