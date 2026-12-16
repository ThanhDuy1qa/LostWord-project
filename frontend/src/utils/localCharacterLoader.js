// src/utils/localCharacterLoader.js
const jsonModules = import.meta.glob('/src/data/data_characters/*.json', { eager: true });

// Hàm chuẩn hóa key để đối chiếu chính xác giữa JSON và Database
export const normalizeCharMatchKey = (universe, name, isRebirth = false) => {
  const u = String(universe || '').trim().toLowerCase();
  let n = String(name || '').trim().toLowerCase();

  // Đồng bộ hậu tố Rebirth
  const hasRebirthInName = /\(rebirth\)|\brebirth\b/i.test(n);
  n = n.replace(/\(rebirth\)|\brebirth\b/gi, '').trim();
  n = n.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  if (isRebirth || hasRebirthInName) {
    n = `${n}_rebirth`;
  }

  return `${u}_${n}`;
};

export const LOCAL_JSON_CHARACTERS = Object.entries(jsonModules).map(([path, module]) => {
  const data = module.default || module;
  const fileName = path.split('/').pop().replace(/\.json$/i, '');
  const parts = fileName.split('_');

  const fallbackCode = parts[0] || 'N/A';
  let nameParts = parts.slice(1);
  let isRebirth = Boolean(data.is_rebirth);

  if (nameParts.length > 0 && nameParts[nameParts.length - 1].toLowerCase() === 'rebirth') {
    isRebirth = true;
    nameParts.pop();
  }

  let fullParsedName = nameParts.join(' ');
  if (!fullParsedName) fullParsedName = fileName;
  if (isRebirth && !/\(rebirth\)/i.test(fullParsedName)) {
    fullParsedName += ' (Rebirth)';
  }

  const displayCode = data.code || data.universe || data.character_code || fallbackCode;
  const displayName = data.name || data.character_name || data.chara_name || fullParsedName;
  const matchKey = normalizeCharMatchKey(displayCode, displayName, isRebirth);

  return {
    ...data,
    _filePath: path,
    _fileName: fileName,
    displayCode,
    displayName,
    isRebirth,
    matchKey,
    _searchKey: `${displayCode} ${data.universe || ''} ${displayName}`.toLowerCase(),
  };
});