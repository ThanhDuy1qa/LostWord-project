// src/utils/characterUtils.js
import { sanitizePathString } from './pathSanitizer';
import { toCloudImageUrl } from './imageUtils';

export const getCharacterImageUrl = (universeRaw, imageUrlRaw) => {
  const universe = universeRaw ? String(universeRaw).replace(/\s+/g, '') : 'B3';
  const rawPath = imageUrlRaw ? String(imageUrlRaw).trim() : '';
  const rawFileName = rawPath.split('/').pop().trim().replace(/\.(webp|png|jpg|jpeg)$/i, '');

  // Áp dụng quy tắc an toàn đồng bộ cho cả Folder và File name
  const folderName = sanitizePathString(universe);
  const fileName = sanitizePathString(rawFileName);

  return toCloudImageUrl(`/image/friend/${folderName}/${fileName}.webp`);
};

export const getRoleIconUrl = (role) => {
  if (!role) return '';
  const normalizedRole =
    String(role).trim().charAt(0).toUpperCase() + String(role).trim().slice(1).toLowerCase();

  const roleMap = {
    Attack: 'ATK',
    Defense: 'DEF',
    Support: 'SUPP',
    Heal: 'HEAL',
    Speed: 'SPD',
    Destroy: 'DEST',
    Technical: 'TEC',
    Debuff: 'DBF',
  };
  const shortRole = roleMap[normalizedRole] || roleMap[role] || role;
  return toCloudImageUrl(`/image/role/${shortRole}_icon.png`);
};