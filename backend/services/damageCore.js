/**
 * Lõi tính toán sát thương dùng chung (Damage Core)
 * Cập nhật đầy đủ theo 2025 Combat Guide:
 *  - Buff/Debuff linh hoạt (-10..10 hoặc 0..10), Perma Buff (+0.1 * p sau trần 10)
 *  - Gộp Crit ATK + Crit DEF Down, cap tổng ở 10 -> Crit DMG max 17.0x (khi không perma)
 *  - Anomalies đầy đủ (Burn, Poison, Freeze, Blind) cho cả Ally & Enemy + cờ miễn nhiễm/lợi thế Ability
 *  - Stored Power (SP / Graze / HP % 0..100%) cộng dồn additive
 *  - Resonance (chỉ tăng tỷ lệ crit & sát thương white crit, không tăng Killer)
 *  - Skill Element/Bullet % cộng dồn trực tiếp vào Story Card %
 *  - Effective/Resist có Ability & Skill, Guard, Targeting (AoE/Solo)
 *  - Unit Level (100 / 140 Rebirth), Awaken Multiplier, Random Multiplier (0.336 ~ 0.4)
 */

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

// Hệ số Rank I / II chuẩn: dương 1 + 0.3*n, âm 1 / (1 + 0.3*|n|)
const getStatMult = (lv) => {
  const n = clamp(Number(lv || 0), -10, 10);
  return n >= 0 ? 1 + 0.3 * n : 1 / (1 + 0.3 * Math.abs(n));
};

// Hệ số Accuracy (cấp 1 & cấp 2): 1.2^lv, giới hạn 1/3 đến 3.0
const getAccMult = (lv) => clamp(Math.pow(1.2, clamp(Number(lv || 0), -10, 10)), 1 / 3, 3.0);

/**
 * Hệ số sát thương Crit chuẩn:
 *  - Gộp Crit ATK (mình) + Crit DEF Down (địch) rồi clamp tổng ở [minClamp, 10]
 *  - Max không perma = 1 + (4 * 4) = 17.0x
 */
const getCritDamageMult = (totalCritLv1, totalCritLv2 = 0, minClamp = -10, permaCrit = 0) => {
  let n = Number(totalCritLv1 || 0);
  const rawP = Math.max(0, Number(permaCrit || 0));
  let overflowP = 0;

  if (n + rawP > 10) {
    overflowP = n + rawP - 10;
    n = 10;
  } else {
    n = clamp(n + rawP, minClamp, 10);
  }

  const m = clamp(Number(totalCritLv2 || 0), minClamp, 10);
  const r1Mult = n >= 0 ? 1 + 0.3 * n + 0.1 * overflowP : 1 / (1 + 0.3 * Math.abs(n));
  const r2Mult = m >= 0 ? 1 + 0.3 * m : 1 / (1 + 0.3 * Math.abs(m));

  return 1 + r1Mult * r2Mult;
};

/**
 * Tính hệ số Anomaly cho chỉ số của Ally hoặc Enemy:
 *  - Burn -> Yin ATK & Yin DEF: 0.875^n
 *  - Poison -> Yang ATK & Yang DEF: 0.875^n
 *  - Freeze -> Agility: 0.875^n
 *  - Blind -> Accuracy: 0.8^n
 * Nếu immune = true hoặc benefit = true -> không bị trừ (trả về 1.0)
 */
const getAnomalyMult = (layers = 0, factor = 0.875, isImmuneOrBenefit = false) => {
  if (isImmuneOrBenefit) return 1.0;
  const count = Math.max(0, Number(layers || 0));
  return count > 0 ? Math.pow(factor, count) : 1.0;
};

/**
 * Tính Stored Power (cộng dồn additive):
 *  - powerBoosts: +20% mỗi 1P (tối đa 5P = +100%)
 *  - grazeCount: +15% mỗi 1 Barrier (tối đa 5 = +75%)
 *  - hpPct: % HP hiện tại (0..100%), mỗi 1% HP = +1% DMG (giảm 1% HP thì giảm 1% tương ứng)
 * Trả về multiplier (vd 1.0 + 1.75 = 2.75x)
 */
const getStoredPowerMult = (storedPower = {}) => {
  const sp = clamp(Number(storedPower.powerBoosts || 0), 0, 5) * 0.2;
  const graze = clamp(Number(storedPower.grazeCount || 0), 0, 5) * 0.15;
  const hp = clamp(Number(storedPower.hpPct || 0), 0, 100) * 0.01;
  return 1.0 + sp + graze + hp;
};

/**
 * Tính DEF thực tế của kẻ địch:
 * [[Base DEF] / (((1 + 0.3*n) + 0.1*p) * (1 + 0.3*m))] * (0.875^a) * syncMult * fieldMult
 */
function getEffectiveEnemyDef(baseDef, options = {}) {
  const {
    defDownI = 0,       // n: Rank I DEF Down (âm nếu địch có DEF UP)
    defDownII = 0,      // m: Rank II DEF Down
    permaDefDown = 0,   // p: Perma DEF Down (>= 0)
    anomalies = 0,      // a: số barrier Burn (Yin) hoặc Poison (Yang)
    syncDownPct = 0,    // vd 20 cho 20% -> nhân 0.8
    fieldDownPct = 0,   // vd 20 cho 20% -> nhân 0.8
  } = options;

  const base = Number(baseDef || 0) > 0 ? Number(baseDef) : 1;

  let n = clamp(Number(defDownI || 0), -10, 10);
  const rawP = Math.max(0, Number(permaDefDown || 0));
  let overflowP = 0;

  const totalN = n + rawP;
  if (totalN > 10) {
    n = 10;
    overflowP = totalN - 10;
  } else {
    n = totalN;
  }

  const r1Mult = n >= 0 ? 1 + 0.3 * n + 0.1 * overflowP : 1 / (1 + 0.3 * Math.abs(n));
  const m = clamp(Number(defDownII || 0), -10, 10);
  const r2Mult = m >= 0 ? 1 + 0.3 * m : 1 / (1 + 0.3 * Math.abs(m));

  const anomalyMult = getAnomalyMult(anomalies, 0.875, false);
  const syncMult = Math.max(0.01, 1 - Number(syncDownPct || 0) / 100);
  const fieldMult = Math.max(0.01, 1 - Number(fieldDownPct || 0) / 100);

  return (base / (r1Mult * r2Mult)) * anomalyMult * syncMult * fieldMult;
}

/**
 * Hệ số Effective / Resist / Neutral có tính Ability & Skill
 * type: 'EFFECTIVE' | 'NEUTRAL' | 'RESIST'
 */
const getElementMatchupMult = (type = 'NEUTRAL', opts = {}) => {
  const {
    effDmg = 0,       // E: Ability Effective Damage (%)
    addEffDmg = 0,    // AE: Additional Effective Damage from skills (%)
    enemyEffRes = 0,  // R: Enemy resist to Unfavorable/Effective Damage (%)
    resDmg = 0,       // R (resist): Resist Damage (%)
    addResDmg = 0,    // AR: Additional Resist Damage from skills (%)
    enemyFavRes = 0,  // F: Enemy resist to Favorable/Resisted Damage (%)
  } = opts;

  if (type === 'EFFECTIVE') {
    return (
      2.0 *
      (1 + (Number(effDmg) + Number(addEffDmg)) / 100) *
      Math.max(0, (100 - Number(enemyEffRes)) / 100)
    );
  }
  if (type === 'RESIST') {
    return (
      0.5 *
      (1 + (Number(resDmg) + Number(addResDmg)) / 100) *
      Math.max(0, (100 - Number(enemyFavRes)) / 100)
    );
  }
  return 1.0;
};

/**
 * Guard của địch theo Element và Bullet Type (nhân độc lập)
 */
const getGuardMult = (eleGuardPct = 0, bulletGuardPct = 0) => {
  const eleFactor = Math.max(0, 1 - Number(eleGuardPct || 0) / 100);
  const bulletFactor = Math.max(0, 1 - Number(bulletGuardPct || 0) / 100);
  return eleFactor * bulletFactor;
};

/**
 * Targeting Resistance (Solo / AoE)
 */
const getTargetingMult = (isAoe = false, lv = 0) => {
  const n = clamp(Number(lv || 0), -10, 10);
  if (n === 0) return 1.0;
  if (isAoe) {
    return n > 0 ? 1 + 0.05 * n : 1 / (1 + 0.3 * Math.abs(n));
  }
  return n > 0 ? 1 + 0.3 * n : 1 / (1 + 0.05 * Math.abs(n));
};

const normalizeElementCode = (raw = '') => {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === 'NO' || s === 'NO ELEMENT' || s === 'NO_ELEMENT' || s === 'NONE') return 'NO';
  return s;
};

function parseSpellPreEffects(preEffects = []) {
  const pre = {
    yangAtk: 0,
    yinAtk: 0,
    yangDef: 0,
    yinDef: 0,
    agi: 0,
    critAtk: 0,
    acc: 0,
    enemyYangDefDown: 0,
    enemyYinDefDown: 0,
    enemyCritDefDown: 0,
    enemyCritDefDownII: 0,
  };

  for (const eff of preEffects) {
    const code = String(eff.effect_code || '').trim().toUpperCase();
    const dir = String(eff.direction || 'UP').trim().toUpperCase();
    const val = Number(eff.value || 0);
    const target = String(eff.target || 'SELF').trim().toUpperCase();

    const isAlly = target === 'SELF' || target === 'PARTY';
    const isEnemy = target === 'ENEMY' || target === 'TARGET';

    if (val <= 0) continue;

    if (isAlly && dir === 'UP') {
      if (code === 'YANG_ATK') pre.yangAtk += val;
      else if (code === 'YING_ATK' || code === 'YIN_ATK') pre.yinAtk += val;
      else if (code === 'YANG_DEF') pre.yangDef += val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.yinDef += val;
      else if (code === 'AGI') pre.agi += val;
      else if (code === 'CRIT_ATK') pre.critAtk += val;
      else if (code === 'ACC') pre.acc += val;
    } else if (isAlly && dir === 'DOWN') {
      if (code === 'YANG_ATK') pre.yangAtk -= val;
      else if (code === 'YING_ATK' || code === 'YIN_ATK') pre.yinAtk -= val;
      else if (code === 'YANG_DEF') pre.yangDef -= val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.yinDef -= val;
      else if (code === 'AGI') pre.agi -= val;
      else if (code === 'CRIT_ATK') pre.critAtk -= val;
      else if (code === 'ACC') pre.acc -= val;
    } else if (isEnemy && dir === 'DOWN') {
      if (code === 'YANG_DEF') pre.enemyYangDefDown += val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.enemyYinDefDown += val;
      else if (code === 'CRIT_DEF') pre.enemyCritDefDown += val;
      else if (code === 'CRIT_DEF_II') pre.enemyCritDefDownII += val;
      else if (code === 'EVA') pre.acc += val;
    } else if (isEnemy && dir === 'UP') {
      if (code === 'YANG_DEF') pre.enemyYangDefDown -= val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.enemyYinDefDown -= val;
      else if (code === 'CRIT_DEF') pre.enemyCritDefDown -= val;
      else if (code === 'CRIT_DEF_II') pre.enemyCritDefDownII -= val;
      else if (code === 'EVA') pre.acc -= val;
    }
  }
  return pre;
}

/**
 * Đánh giá sát thương cho 1 Spell Card
 * options:
 *  - allyAnomalies: { burn, poison, freeze, blind }
 *  - ability: {
 *      immuneBurn, immunePoison, immuneFreeze, immuneBlind,
 *      benefitBurn, benefitPoison, benefitFreeze, // nếu true -> không bị trừ chỉ số khi dính anomaly
 *      effDmg, addEffDmg, resDmg, addResDmg,
 *    }
 *  - storedPower: { powerBoosts, grazeCount, hpPct } // hpPct: 0..100%
 *  - resonance: { critRateBonusPct, whiteCritDmgPct } // chỉ áp dụng cho crit tự nhiên, không áp dụng cho Killer
 *  - skillEleBonus: { FIRE: 20, ... }  // cộng dồn trực tiếp vào % Story Card
 *  - skillBulletBonus: { LASER: 20, ... } // cộng dồn trực tiếp vào % Story Card
 */
function evaluateSpellCardDamage(unitStats, lines, cardProfile = null, options = {}) {
  const mode = options.mode || 'ZERO_BUFF';
  const maxBoost = options.maxBoost ?? 3;
  const isFullBreak = mode === 'FULL_BREAK';
  const isRawDamage = mode === 'RAW_DAMAGE';
  const minClamp = options.allowNegativeBuffs ? -10 : 0;

  const ext = options.externalBuffs || {};
  const enemy = options.enemyStats || {};
  const allyAnom = options.allyAnomalies || {};
  const ability = options.ability || {};

  const awakenMult = Number(options.awakenMult ?? 1.0);
  const unitLevel =
    options.unitLevel !== undefined
      ? Number(options.unitLevel)
      : options.isRebirth
      ? 140
      : 100;
  const randomMult = Number(options.randomMult ?? 0.368);
  const targetingMult = getTargetingMult(Boolean(options.isAoe), Number(options.targetingLv || 0));
  const storedPowerMult = getStoredPowerMult(options.storedPower);

  // Hệ số Anomaly của Ally (bỏ qua nếu nhân vật miễn nhiễm hoặc được lợi từ Ability)
  const allyBurnMult = getAnomalyMult(allyAnom.burn, 0.875, ability.immuneBurn || ability.benefitBurn);
  const allyPoisonMult = getAnomalyMult(allyAnom.poison, 0.875, ability.immunePoison || ability.benefitPoison);
  const allyFreezeMult = getAnomalyMult(allyAnom.freeze, 0.875, ability.immuneFreeze || ability.benefitFreeze);
  const allyBlindMult = getAnomalyMult(allyAnom.blind, 0.8, ability.immuneBlind);

  const pre = isRawDamage ? parseSpellPreEffects([]) : parseSpellPreEffects(options.preEffects || []);
  const breakDefFactor = isFullBreak ? 4.0 : 1.0;

  const cardBonus = cardProfile?.bonusStats || {};
  const totalUnitYinAtk = Number(unitStats.yin_atk || 1000) + Number(cardBonus.yin_atk || 0);
  const totalUnitYangAtk = Number(unitStats.yang_atk || 1000) + Number(cardBonus.yang_atk || 0);
  const totalUnitYinDef = Number(unitStats.yin_def || 800) + Number(cardBonus.yin_def || 0);
  const totalUnitYangDef = Number(unitStats.yang_def || 800) + Number(cardBonus.yang_def || 0);
  const totalUnitAgi = Number(unitStats.agility || 800) + Number(cardBonus.agility || 0);

  let totalScore = 0;
  const lineBreakdown = [];

  for (const line of lines) {
    if ((line.boost_cost ?? 0) > maxBoost) continue;

    let isSpecular = false;
    let isPiercing = false;
    let isSureHit = false;
    for (const prop of line.properties || []) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      if (pCode === 'SPECULAR') isSpecular = true;
      else if (pCode === 'PIERCING') isPiercing = true;
      else if (pCode === 'SURE_HIT') isSureHit = true;
    }

    const isYin = String(line.damage_type || 'YANG').toUpperCase() === 'YIN';
    const targetYinDef = isSpecular ? !isYin : isYin;

    const baseAtk = isYin ? totalUnitYinAtk : totalUnitYangAtk;
    const baseDef = isYin ? totalUnitYinDef : totalUnitYangDef;
    const baseAgi = totalUnitAgi;

    const preAtk = isYin ? pre.yinAtk : pre.yangAtk;
    const preDef = isYin ? pre.yinDef : pre.yangDef;
    const preEnemyDefDown = targetYinDef ? pre.enemyYinDefDown : pre.enemyYangDefDown;

    // 1. Clamp từ minClamp đến 10
    const atkLv1 = isRawDamage
      ? 0
      : clamp(
          preAtk +
            (cardProfile ? (isYin ? cardProfile.yinAtkUp : cardProfile.yangAtkUp) : 0) +
            (isYin ? Number(ext.yinAtk || 0) : Number(ext.yangAtk || 0)),
          minClamp,
          10
        );
    const atkLv2 = isRawDamage
      ? 0
      : clamp(
          (cardProfile ? (isYin ? cardProfile.yinAtkUpII : cardProfile.yangAtkUpII) : 0) +
            (isYin ? Number(ext.yinAtkII || 0) : Number(ext.yangAtkII || 0)),
          minClamp,
          10
        );
    const defLv1 = isRawDamage
      ? 0
      : clamp(
          preDef +
            (cardProfile ? (isYin ? cardProfile.yinDefUp : cardProfile.yangDefUp) : 0) +
            (isYin ? Number(ext.yinDef || 0) : Number(ext.yangDef || 0)),
          minClamp,
          10
        );
    const defLv2 = isRawDamage
      ? 0
      : clamp(
          (cardProfile ? (isYin ? cardProfile.yinDefUpII : cardProfile.yangDefUpII) : 0) +
            (isYin ? Number(ext.yinDefII || 0) : Number(ext.yangDefII || 0)),
          minClamp,
          10
        );
    const agiLv1 = isRawDamage
      ? 0
      : clamp(pre.agi + (cardProfile ? cardProfile.agiUp : 0) + Number(ext.agi || 0), minClamp, 10);
    const agiLv2 = isRawDamage
      ? 0
      : clamp((cardProfile ? cardProfile.agiUpII : 0) + Number(ext.agiII || 0), minClamp, 10);

    const accLv1 = isRawDamage
      ? 0
      : clamp(pre.acc + (cardProfile ? cardProfile.accUp : 0) + Number(ext.acc || 0), minClamp, 10);
    const accLv2 = isRawDamage
      ? 0
      : clamp((cardProfile ? cardProfile.accUpII : 0) + Number(ext.accII || 0), minClamp, 10);

    const ignoreEnemyDefDown = isPiercing || isFullBreak || isRawDamage;
    const rawExtDefDown = targetYinDef
      ? Number(ext.enemyYinDefDown || 0)
      : Number(ext.enemyYangDefDown || 0);

    const enemyDefDownLv1 = ignoreEnemyDefDown
      ? 0
      : clamp(
          preEnemyDefDown +
            (cardProfile ? (targetYinDef ? cardProfile.yinDefDown : cardProfile.yangDefDown) : 0) +
            rawExtDefDown,
          minClamp,
          10
        );
    const enemyDefDownLv2 = ignoreEnemyDefDown
      ? 0
      : clamp(
          (cardProfile ? (targetYinDef ? cardProfile.yinDefDownII : cardProfile.yangDefDownII) : 0) +
            (targetYinDef ? Number(ext.enemyYinDefDownII || 0) : Number(ext.enemyYangDefDownII || 0)),
          minClamp,
          10
        );

    // 2. ATK & Scaling (áp dụng thêm Anomaly Burn/Poison/Freeze của Ally)
    const atkAnomMult = isYin ? allyBurnMult : allyPoisonMult;
    const effAtk = baseAtk * getStatMult(atkLv1) * getStatMult(atkLv2) * atkAnomMult;
    let effScale = 0;
    const inlineScales = [];

    for (const prop of line.properties || []) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      const pRatio = Number(prop.value || 0) / 100;
      if (pRatio <= 0) continue;

      if (pCode === 'HARD') {
        const defAnomMult = isYin ? allyBurnMult : allyPoisonMult;
        effScale += baseDef * getStatMult(defLv1) * getStatMult(defLv2) * defAnomMult * pRatio;
        inlineScales.push({ type: 'HARD', percent: Number(prop.value) });
      } else if (pCode === 'SLICE') {
        effScale += baseAgi * getStatMult(agiLv1) * getStatMult(agiLv2) * allyFreezeMult * pRatio;
        inlineScales.push({ type: 'SLICE', percent: Number(prop.value) });
      }
    }

    // 3. Element multiplier (hỗ trợ Ability + Skill Effective/Resist)
    // 3. Element multiplier (ưu tiên từng hệ trong enemy.ele_mults, hỗ trợ Ability + Skill Effective/Resist)
    const eleCode = normalizeElementCode(line.element);
    const bulletCode = String(line.bullet_type || '').toUpperCase();
    const eleMatchupOpts = options.eleMatchupOpts || ability;

    // Chuẩn hóa key của enemy.ele_mults (Fire -> FIRE) để tra cứu không phân biệt hoa/thường
    let specificEleMult = undefined;
    if (enemy.ele_mults && typeof enemy.ele_mults === 'object') {
      const matchedKey = Object.keys(enemy.ele_mults).find(
        (k) => normalizeElementCode(k) === eleCode
      );
      if (matchedKey !== undefined) {
        specificEleMult = enemy.ele_mults[matchedKey];
      }
    }

    // Ưu tiên hệ số riêng của từng hệ -> nếu không có mới fallback về ele_mult_override
    const overrideEle =
      specificEleMult !== undefined && specificEleMult !== null
        ? specificEleMult
        : enemy.ele_mult_override;

    let eleMult = 1.0;

    if (overrideEle !== undefined && overrideEle !== null && Number(overrideEle) > 0) {
      const val = Number(overrideEle);
      if (val >= 1.5) eleMult = getElementMatchupMult('EFFECTIVE', eleMatchupOpts);
      else if (val <= 0.75) eleMult = getElementMatchupMult('RESIST', eleMatchupOpts);
      else eleMult = val;
    } else if (isFullBreak && eleCode !== 'NO') {
      eleMult = getElementMatchupMult('EFFECTIVE', eleMatchupOpts);
    }

    // 4. Story Card % + Skill Element/Bullet % (cộng dồn additive)
    const cardElePct = cardProfile ? Number(cardProfile.eleBonus?.[eleCode] || 0) : 0;
    const cardBulletPct = cardProfile ? Number(cardProfile.bulletBonus?.[bulletCode] || 0) : 0;
    const skillElePct = Number(options.skillEleBonus?.[eleCode] || 0);
    const skillBulletPct = Number(options.skillBulletBonus?.[bulletCode] || 0);
    const cardTypeMult = Math.max(0.01, 1 + (cardElePct + cardBulletPct + skillElePct + skillBulletPct) / 100);

    // 5. Crit multiplier (Gộp Crit ATK + Crit DEF Down, cap 10 & Resonance white crit)
    const hasKiller = Array.isArray(line.killers) && line.killers.length > 0;
    const resonance = options.resonance || {};
    const baseCritPct = Number(line.cri || 5) + Number(resonance.critRateBonusPct || 0);
    const critRate = hasKiller ? 1.0 : clamp(baseCritPct / 100, 0, 1);

    const totalCritLv1 = isRawDamage
      ? 0
      : pre.critAtk +
        (cardProfile ? cardProfile.critAtkUp : 0) +
        Number(ext.critAtk || 0) +
        pre.enemyCritDefDown +
        (cardProfile ? cardProfile.critDefDown : 0) +
        Number(ext.critDefDown || 0);

    const totalCritLv2 = isRawDamage
      ? 0
      : (cardProfile ? cardProfile.critAtkUpII : 0) +
        Number(ext.critAtkII || 0) +
        pre.enemyCritDefDownII +
        (cardProfile ? cardProfile.critDefDownII : 0) +
        Number(ext.critDefDownII || 0);

    let critDamageMult = getCritDamageMult(
      totalCritLv1,
      totalCritLv2,
      minClamp,
      Number(ext.permaCrit || 0)
    );

    if (!hasKiller && Number(resonance.whiteCritDmgPct || 0) > 0) {
      // Resonance chỉ tăng sát thương white crit tự nhiên
      critDamageMult *= 1 + Number(resonance.whiteCritDmgPct) / 100;
    }

    const expectedCritMult = (1 - critRate) * 1.0 + critRate * critDamageMult;

    // 6. Tỷ lệ chính xác (áp dụng Blind của Ally)
    const rawAccVal =
      line.acc === null || line.acc === undefined || Number(line.acc) <= 0
        ? 100
        : Number(line.acc);
    const baseAcc = rawAccVal / 100;
    const accMult = getAccMult(accLv1) * getAccMult(accLv2);
    const hitChance = isSureHit
      ? 1.0
      : clamp(baseAcc * accMult * allyBlindMult, 0, 1);

    // 7. DEF địch thực tế (áp dụng Anomaly, Sync, Field)
    const enemyBaseDef = targetYinDef ? Number(enemy.yin_def || 0) : Number(enemy.yang_def || 0);
    const effectiveEnemyDef = ignoreEnemyDefDown
      ? enemyBaseDef > 0
        ? enemyBaseDef
        : 1
      : getEffectiveEnemyDef(enemyBaseDef, {
          defDownI: enemyDefDownLv1,
          defDownII: enemyDefDownLv2,
          permaDefDown: targetYinDef
            ? Number(ext.permaYinDefDown || 0)
            : Number(ext.permaYangDefDown || 0),
          anomalies: targetYinDef
            ? Number(enemy.burn_barriers || 0)
            : Number(enemy.poison_barriers || 0),
          syncDownPct: targetYinDef
            ? Number(enemy.yin_sync_down || 0)
            : Number(enemy.yang_sync_down || 0),
          fieldDownPct: Number(enemy.field_down || 0),
        });

    // 8. Guard của địch theo Element & Bullet Type
    const guardMult = getGuardMult(
      enemy.ele_guards?.[eleCode] || 0,
      enemy.bullet_guards?.[bulletCode] || 0
    );

    // 9. Tổng hợp sát thương dòng đạn
    const pwr = Math.max(0, Number(line.pwr || 0));
    const count = Math.max(0, Number(line.bullet_count || 1));

    const rawLineDmg =
      ((effAtk + effScale) / effectiveEnemyDef) *
      expectedCritMult *
      eleMult *
      cardTypeMult *
      storedPowerMult *
      breakDefFactor *
      hitChance *
      awakenMult *
      unitLevel *
      randomMult *
      guardMult *
      targetingMult *
      pwr *
      count;

    totalScore += rawLineDmg;
    lineBreakdown.push({
      line_index: line.line_index,
      boost_cost: line.boost_cost,
      element: line.element,
      bullet_type: line.bullet_type,
      damage_type: line.damage_type,
      pwr,
      bullet_count: count,
      inline_scales: inlineScales,
      is_specular: isSpecular,
      is_piercing: isPiercing,
      is_sure_hit: isSureHit,
      has_killer: hasKiller,
      raw_score: rawLineDmg,
      share_percent: 0,
    });
  }

  if (totalScore > 0) {
    for (const item of lineBreakdown) {
      item.share_percent = Number(((item.raw_score / totalScore) * 100).toFixed(2));
    }
  }

  return {
    totalScore,
    lineBreakdown,
  };
}

module.exports = {
  clamp,
  getStatMult,
  getCritDamageMult,
  getAccMult,
  getAnomalyMult,
  getStoredPowerMult,
  getEffectiveEnemyDef,
  getElementMatchupMult,
  getGuardMult,
  getTargetingMult,
  normalizeElementCode,
  parseSpellPreEffects,
  evaluateSpellCardDamage,
};