import { toCloudImageUrl, getRebirthIconUrl } from '../utils/imageUtils';

export const REBIRTH_ICON_URL = getRebirthIconUrl();

export const DAMAGE_TYPES = ['YIN', 'YANG'];

export const ELEMENTS = [
  'NO_ELEMENT',
  'SUN',
  'MOON',
  'FIRE',
  'WATER',
  'WOOD',
  'METAL',
  'EARTH',
  'STAR',
];

export const BULLET_TYPES = [
  'NORMAL',
  'LASER',
  'RICE',
  'BOUND',
  'LIGHT',
  'HEAVY',
  'SHARP',
  'LIQUID',
  'ENERGY',
  'BODY',
  'OFUDA',
  'MISSILE',
  'SLASH',
];

export const ELEMENT_STYLES = {
  METAL: { bgHex: '#B87D14', borderHex: '#7A5008', isLightBg: false, badgeClass: 'bg-[#7A5008] text-[#FFF3D1] border-[#E8B84B]' },
  SUN: { bgHex: '#E6C453', borderHex: '#9E7F1E', isLightBg: true, badgeClass: 'bg-[#7A5E0B] text-white border-[#FFF2B2]' },
  WATER: { bgHex: '#3BA4B5', borderHex: '#216875', isLightBg: false, badgeClass: 'bg-[#19535E] text-white border-[#8CE3F2]' },
  WOOD: { bgHex: '#5AA84F', borderHex: '#356E2D', isLightBg: false, badgeClass: 'bg-[#285721] text-white border-[#A5EB9B]' },
  NO_ELEMENT: { bgHex: '#B8BEC7', borderHex: '#6E747D', isLightBg: true, badgeClass: 'bg-[#3F444D] text-white border-[#E4E7EC]' },
  STAR: { bgHex: '#A89468', borderHex: '#6E5F3E', isLightBg: true, badgeClass: 'bg-[#4D422B] text-[#FAF3E1] border-[#DFCFA8]' },
  MOON: { bgHex: '#9B7EDE', borderHex: '#5D4399', isLightBg: false, badgeClass: 'bg-[#48317D] text-white border-[#D6C4FF]' },
  FIRE: { bgHex: '#C83228', borderHex: '#7A1912', isLightBg: false, badgeClass: 'bg-[#6E140E] text-white border-[#FF9B94]' },
  EARTH: { bgHex: '#5E3A24', borderHex: '#361F11', isLightBg: false, badgeClass: 'bg-[#301B0E] text-[#F2D5C2] border-[#A87556]' },
};

export const getPCostColumnStyle = (pCost) => {
  const val = Number(pCost) || 0;
  if (val <= 0) return 'bg-[#C83228] text-white';
  if (val === 1) return 'bg-[#F2B329] text-[#1A1610]';
  if (val === 2) return 'bg-[#F26422] text-[#1A120D]';
  return 'bg-[#E62E25] text-[#1A0B0A]';
};

export const PROPERTY_ICONS = {
  SLICE: toCloudImageUrl('/image/inline/Slice.png'),
  HARD: toCloudImageUrl('/image/inline/Hard.png'),
  REBOUND: toCloudImageUrl('/image/inline/Rebound.png'),
  ABSORB: toCloudImageUrl('/image/inline/Absorb.png'),
  ELASTIC: toCloudImageUrl('/image/inline/Elastic.png'),
  EXPLOSIVE: toCloudImageUrl('/image/inline/Explosive.png'),
  PRECISE: toCloudImageUrl('/image/inline/Precise.png'),
  SPECULAR: toCloudImageUrl('/image/inline/Specular.png'),
  PIERCING: toCloudImageUrl('/image/inline/Piercing.png'),
  SURE_HIT: toCloudImageUrl('/image/inline/Sure-Hit.png'),
  INCINERATION: toCloudImageUrl('/image/inline/Incineration.png'),
  DISCHARGE: toCloudImageUrl('/image/inline/Discharge.png'),
  MELTING: toCloudImageUrl('/image/inline/Melting.png'),
  TOXIC: toCloudImageUrl('/image/inline/Toxic.png'),
  FLASH: toCloudImageUrl('/image/inline/Flash.png'),
  IMPACT: toCloudImageUrl('/image/inline/Stun.webp'),
  DELAY: toCloudImageUrl('/image/inline/Delay.webp'),
};

export const STAT_ITEMS_TWO_COLS = [
  { key: 'hp', label: 'HP' },
  { key: 'agility', label: 'Agility' },
  { key: 'yang_atk', label: 'Yang ATK' },
  { key: 'yin_atk', label: 'Yin ATK' },
  { key: 'yang_def', label: 'Yang DEF' },
  { key: 'yin_def', label: 'Yin DEF' },
];

export const ABILITY_TRIGGER_LABELS = {
  PASSIVE: 'Passive',
  ON_BOOST: 'When Boosting',
  ON_GRAZE: 'When Grazing',
  ON_SWITCH: 'On Switch In',
};

export const PASSIVE_TRIGGER_LABELS = {
  PASSIVE: 'Always Active',
  TURN_START: 'Turn Start',
  WAVE_START: 'Wave Start',
  AFTER_ATTACK: 'After Attack',
  ON_HIT: 'When Attacked',
};

export const BARRIER_STAT_MAP = {
  BARRIER_BOOST_ATK: {
    label: 'Per Anomaly Barrier:',
    color: 'bg-[#2B1717] border-[#783E46] text-[#F0A8B1]',
    stats: [
      { label: 'Yang ATK UP', codes: ['YANG_ATK_UP', 'YANG_ATK'], fallbackIcon: 'YangAtkUp' },
      { label: 'Yin ATK UP', codes: ['YIN_ATK_UP', 'YING_ATK', 'YIN_ATK'], fallbackIcon: 'YinAtkUp' },
      { label: 'CRI ATK UP', codes: ['CRIT_ATK_UP', 'CRIT_ATK'], fallbackIcon: 'CritAtkUp' },
      { label: 'CRI Accuracy UP', codes: ['CRIT_ACC_UP', 'CRIT_ACC'], fallbackIcon: 'CritAccUp' },
    ],
  },
  BARRIER_BOOST_DEF: {
    label: 'Per Anomaly Barrier:',
    color: 'bg-[#17212B] border-[#3E5E78] text-[#A8D1F0]',
    stats: [
      { label: 'Yang DEF UP', codes: ['YANG_DEF_UP', 'YANG_DEF'], fallbackIcon: 'YangDefUp' },
      { label: 'Yin DEF UP', codes: ['YIN_DEF_UP', 'YING_DEF', 'YIN_DEF'], fallbackIcon: 'YinDefUp' },
      { label: 'CRI DEF UP', codes: ['CRIT_DEF_UP', 'CRIT_DEF'], fallbackIcon: 'CritDefUp' },
      { label: 'CRI Evasion UP', codes: ['CRIT_EVA_UP', 'CRIT_EVA', 'CRIT_EVASION'], fallbackIcon: 'CritEvaUp' },
    ],
  },
  BARRIER_BOOST_SUPPORT: {
    label: 'Per Anomaly Barrier:',
    color: 'bg-[#16241B] border-[#3B664E] text-[#84C7A0]',
    stats: [
      { label: 'Agility UP', codes: ['AGILITY_UP', 'AGI'], fallbackIcon: 'AgilityUp' },
      { label: 'Accuracy UP', codes: ['ACCURACY_UP', 'ACC'], fallbackIcon: 'AccuracyUp' },
      { label: 'Evasion UP', codes: ['EVASION_UP', 'EVA'], fallbackIcon: 'EvasionUp' },
    ],
  },
  BARRIER_CONVERT_P: {
    label: 'Restores Spirit Power (P) from:',
    color: 'bg-[#292217] border-[#7A6038] text-[#F2D49B]',
    stats: [{ label: 'Spirit Power UP', codes: ['SPIRIT_POWER_UP'], fallbackIcon: 'SpiritPowerUp' }],
  },
  BARRIER_CONVERT_HP: {
    label: 'Recovers HP (%) from:',
    color: 'bg-[#16241B] border-[#3B664E] text-[#84C7A0]',
    stats: [{ label: 'HP Recovery', codes: ['HP_RECOVERY'], fallbackIcon: 'HpUp' }],
  },
  BARRIER_VOID: {
    label: 'Effect:',
    color: 'text-[#D4BEE6] border-[#5E4673] bg-[#281E30]',
    stats: [{ label: 'Immune to anomaly (Void)', codes: [], fallbackIcon: '' }],
  },
  BARRIER_REFLECT: {
    label: 'Effect:',
    color: 'text-[#8EC5DB] border-[#436D7D] bg-[#172126]',
    stats: [{ label: 'Reflects anomaly back to attacker', codes: [], fallbackIcon: '' }],
  },
};

export const AURA_BY_ELEMENT = {
  FIRE: { glow: 'rgba(200, 50, 40, 0.22)', grid: 'rgba(200, 50, 40, 0.06)', stroke: '#C83228' },
  WATER: { glow: 'rgba(59, 164, 181, 0.22)', grid: 'rgba(59, 164, 181, 0.06)', stroke: '#3BA4B5' },
  WOOD: { glow: 'rgba(90, 168, 79, 0.22)', grid: 'rgba(90, 168, 79, 0.06)', stroke: '#5AA84F' },
  METAL: { glow: 'rgba(184, 125, 20, 0.22)', grid: 'rgba(184, 125, 20, 0.06)', stroke: '#B87D14' },
  EARTH: { glow: 'rgba(140, 88, 55, 0.22)', grid: 'rgba(140, 88, 55, 0.06)', stroke: '#A87556' },
  SUN: { glow: 'rgba(230, 196, 83, 0.22)', grid: 'rgba(230, 196, 83, 0.06)', stroke: '#E6C453' },
  MOON: { glow: 'rgba(155, 126, 222, 0.22)', grid: 'rgba(155, 126, 222, 0.06)', stroke: '#9B7EDE' },
  STAR: { glow: 'rgba(168, 148, 104, 0.22)', grid: 'rgba(168, 148, 104, 0.06)', stroke: '#C8A464' },
};

export const AURA_BY_ROLE = {
  ATTACK: { glow: 'rgba(200, 50, 40, 0.2)', grid: 'rgba(200, 50, 40, 0.05)', stroke: '#C83228' },
  DEFENSE: { glow: 'rgba(59, 164, 181, 0.2)', grid: 'rgba(59, 164, 181, 0.05)', stroke: '#3BA4B5' },
  SUPPORT: { glow: 'rgba(90, 168, 79, 0.2)', grid: 'rgba(90, 168, 79, 0.05)', stroke: '#5AA84F' },
  HEAL: { glow: 'rgba(90, 168, 79, 0.2)', grid: 'rgba(90, 168, 79, 0.05)', stroke: '#5AA84F' },
  SPEED: { glow: 'rgba(59, 164, 181, 0.2)', grid: 'rgba(59, 164, 181, 0.05)', stroke: '#3BA4B5' },
  TECHNICAL: { glow: 'rgba(155, 126, 222, 0.2)', grid: 'rgba(155, 126, 222, 0.05)', stroke: '#9B7EDE' },
  DESTROY: { glow: 'rgba(230, 196, 83, 0.2)', grid: 'rgba(230, 196, 83, 0.05)', stroke: '#E6C453' },
  DEBUFF: { glow: 'rgba(155, 126, 222, 0.2)', grid: 'rgba(155, 126, 222, 0.05)', stroke: '#9B7EDE' },
};

export const DEFAULT_AURA = {
  glow: 'rgba(200, 164, 100, 0.16)',
  grid: 'rgba(200, 164, 100, 0.05)',
  stroke: '#C8A464',
};

export const EFFECT_TARGETS = ['SELF', 'TARGET', 'ALLIES', 'ENEMIES'];

export const SYNC_STAT_OPTIONS = ['Agility', 'Yin ATK', 'Yang ATK', 'Yin DEF', 'Yang DEF'];

export const SCALING_CODES = new Set(['RESONANCE', 'TEAMWORK', 'SHOWTIME', 'BUDDIES', 'CONCERT']);
export const SCALING_STAT_OPTIONS = [
  'DMG (%)',
  'Crit DMG (%)',
  'Crit Chance (%)',
  'Spirit Power',
  'Yang ATK (%)',
  'Yin ATK (%)',
  'Yang DEF (%)',
  'Yin DEF (%)',
  'Crit ATK (%)',
  'Crit DEF (%)',
  'Crit Accuracy (%)',
  'Crit Evasion (%)',
  'Agility (%)',
  'Accuracy (%)',
  'Evasion (%)',
  'Yang ATK',
  'Yin ATK',
  'Yang DEF',
  'Yin DEF',
  'Crit ATK',
  'Crit DEF',
  'Agility',
];

export const RECURRING_CODES = new Set([
  'BARRIER_ADD',
  'HP_RECOVERY',
  'SPIRIT_POWER_UP',
  'UNBIND',
]);

export const NO_VALUE_CODES = new Set([
  'QUICK',
  'CHARGE',
  'WEAKNESS_EARTH',
  'WEAKNESS_FIRE',
  'WEAKNESS_METAL',
  'WEAKNESS_MOON',
  'WEAKNESS_STAR',
  'WEAKNESS_SUN',
  'WEAKNESS_WATER',
  'WEAKNESS_WOOD',
]);

export const BARRIER_ANOMALY_LIST = ['Burn', 'Freeze', 'Paralyze', 'Poison', 'Blind'];

export const HP_CONDITION_PRESETS = ['<= 25%', '<= 50%', '<= 75%', '>= 50%', '>= 75%', '>= 100%'];

export const DMG_SOURCE_PRESETS = [
  'Normal', 'Laser', 'Slash', 'Hard', 'Heavy', 'Energy', 'Body', 'Liquid', 'Light', 'Missile', 'Ofuda',
  'Sun', 'Moon', 'Fire', 'Water', 'Wood', 'Metal', 'Earth', 'Star', 'No Element',
  'Human', 'Youkai', 'God', 'Fairy', 'Magician', 'Ghost',
];

export const ABILITY_TRIGGER_OPTIONS = [
  { value: 'PASSIVE', label: 'Passive (Default)' },
  { value: 'ON_BOOST', label: 'On Boost' },
  { value: 'ON_GRAZE', label: 'On Graze' },
];

export const PASSIVE_TRIGGER_OPTIONS = [
  { value: 'WHEN_ATTACKED', label: 'When Attacked' },
  { value: 'AFTER_BEING_HIT', label: 'After Being Hit' },
  { value: 'TURN_START', label: 'At Turn Start' },
  { value: 'START_OF_WAVE', label: 'Start of Wave' },
  { value: 'PASSIVE', label: 'Passive (Default / Out of Battle)' },
];

export const FALLBACK_ABILITY_EFFECTS = [
  { effect_code: 'DMG_TO_EFFECTIVE', effect_name: 'DMG to effective elements', effect_group: 'Elemental DMG Modifier' },
  { effect_code: 'DMG_TO_RESISTED', effect_name: 'DMG to resisted elements', effect_group: 'Elemental DMG Modifier' },
  { effect_code: 'DMG_FROM_FAVOURABLE', effect_name: 'DMG from favourable elements', effect_group: 'Elemental DMG Modifier' },
  { effect_code: 'DMG_FROM_UNFAVOURABLE', effect_name: 'DMG from unfavourable elements', effect_group: 'Elemental DMG Modifier' },
  { effect_code: 'BARRIER_BOOST_ATK', effect_name: 'Each layer boosts ATK (Yang/Yin ATK, Crit ATK, Crit ACC)', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_BOOST_DEF', effect_name: 'Each layer boosts DEF (Yang/Yin DEF, Crit DEF, Crit EVA)', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_BOOST_SUPPORT', effect_name: 'Each layer boosts Support (Agility, Accuracy, Evasion)', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_CONVERT_P', effect_name: 'Converts barrier anomaly into Spirit Power', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_CONVERT_HP', effect_name: 'Converts barrier anomaly into HP', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_VOID', effect_name: 'Void (Immune to barrier anomaly)', effect_group: 'Passive Barrier' },
  { effect_code: 'BARRIER_REFLECT', effect_name: 'Reflects barrier anomaly', effect_group: 'Passive Barrier' },
];

export const EXTRA_PASSIVE_EFFECTS = [
  { effect_code: 'DMG_REDUCTION', effect_name: 'DMG Reduction', effect_group: 'Combat Modifier' },
  { effect_code: 'SPIRIT_POWER_UP', effect_name: 'Spirit Power', effect_group: 'Status Buff' },
  { effect_code: 'HP_RECOVERY', effect_name: 'HP Recovery', effect_group: 'Status Buff' },
  { effect_code: 'BARRIER_ADD', effect_name: 'Barrier Add', effect_group: 'Status Buff' },
  { effect_code: 'STAGE_EXP_UP', effect_name: 'Stage EXP Up (%)', effect_group: 'Stage / Misc' },
  { effect_code: 'FRIENDSHIP_UP', effect_name: 'Friendship Gain Up (%)', effect_group: 'Stage / Misc' },
];

