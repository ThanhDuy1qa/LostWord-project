/**
 * Lõi tính toán sát thương dùng chung (Damage Core)
 * Hỗ trợ:
 *  - Giới hạn buff/debuff linh hoạt (0..10 cho Optimizer, -10..10 khi bật allowNegativeBuffs cho Damage Calculator)
 *  - Công thức Buff (+) / Debuff (-) tách nhánh an toàn (không bao giờ âm)
 *  - Tách riêng Crit ATK Up (mình) và Crit DEF Down (địch)
 *  - Nhận thêm externalBuffs và enemyStats để phục vụ Damage Calculator
 */

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

// Hệ số cho ATK, DEF, AGI, Crit DEF Down, Enemy DEF Down (cấp 1 & cấp 2)
// Buff (+lv): 1 + 0.3 * lv (tối đa 4.0x ở +10)
// Debuff (-lv): 1 / (1 + 0.3 * |lv|) (giảm dần về 0.25x ở -10, không bao giờ âm)
const getStatMult = (lv) => {
  const n = clamp(lv, -10, 10);
  return n >= 0 ? 1 + 0.3 * n : 1 / (1 + 0.3 * Math.abs(n));
};

// Hệ số cho Crit ATK (cấp 1): gốc 2.0x khi không buff
const getCritAtkLv1Mult = (lv) => {
  const n = clamp(lv, -10, 10);
  return n >= 0 ? 2.0 + 0.3 * n : 2.0 / (1 + 0.3 * Math.abs(n));
};

// Hệ số cho Crit ATK II (cấp 2): 1.17^lv (tự xử lý được số âm)
const getCritAtkLv2Mult = (lv) => Math.pow(1.17, clamp(lv, -10, 10));

// Hệ số cho Accuracy (cấp 1 & cấp 2): 1.2^lv, giới hạn 1/3 đến 3.0
const getAccMult = (lv) => clamp(Math.pow(1.2, clamp(lv, -10, 10)), 1 / 3, 3.0);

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
    } else if (isEnemy && dir === 'DOWN') {
      if (code === 'YANG_DEF') pre.enemyYangDefDown += val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.enemyYinDefDown += val;
      else if (code === 'CRIT_DEF') pre.enemyCritDefDown += val;
      else if (code === 'CRIT_DEF_II') pre.enemyCritDefDownII += val;
      else if (code === 'EVA') pre.acc += val;
    }
  }
  return pre;
}

/**
 * Đánh giá sát thương cho 1 Spell Card
 * options:
 *  - mode: 'ZERO_BUFF' | 'FULL_BREAK' | 'RAW_DAMAGE'
 *  - maxBoost: mặc định 3
 *  - preEffects: danh sách pre_effects của Spell Card
 *  - allowNegativeBuffs: true cho Damage Calculator (-10..10), false cho Optimizer (0..10)
 *  - externalBuffs: { yangAtk, yangAtkII, yinAtk, yinAtkII, yangDef, yangDefII, yinDef, yinDefII, agi, agiII, critAtk, critAtkII, critDefDown, critDefDownII, acc, accII, enemyYangDefDown, enemyYangDefDownII, enemyYinDefDown, enemyYinDefDownII }
 *  - enemyStats: { yang_def, yin_def, ele_mult_override }
 */
function evaluateSpellCardDamage(unitStats, lines, cardProfile = null, options = {}) {
  const mode = options.mode || 'ZERO_BUFF';
  const maxBoost = options.maxBoost ?? 3;
  const isFullBreak = mode === 'FULL_BREAK';
  const isRawDamage = mode === 'RAW_DAMAGE';
  const minClamp = options.allowNegativeBuffs ? -10 : 0;

  const ext = options.externalBuffs || {};
  const enemy = options.enemyStats || {};

  // Chế độ RAW_DAMAGE bỏ qua toàn bộ buff/debuff chỉ số và pre_effects, chỉ tính Element / Bullet Type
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

    // Quét các TAG inline trên dòng đạn: SPECULAR, PIERCING, SURE_HIT
    let isSpecular = false;
    let isPiercing = false;
    let isSureHit = false;
    for (const prop of (line.properties || [])) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      if (pCode === 'SPECULAR') isSpecular = true;
      else if (pCode === 'PIERCING') isPiercing = true;
      else if (pCode === 'SURE_HIT') isSureHit = true;
    }

    const isYin = String(line.damage_type || 'YANG').toUpperCase() === 'YIN';
    // Specular: Đánh vào loại DEF đối nghịch (YIN đánh Yang DEF, YANG đánh Yin DEF)
    const targetYinDef = isSpecular ? !isYin : isYin;

    const baseAtk = isYin ? totalUnitYinAtk : totalUnitYangAtk;
    const baseDef = isYin ? totalUnitYinDef : totalUnitYangDef;
    const baseAgi = totalUnitAgi;

    const preAtk = isYin ? pre.yinAtk : pre.yangAtk;
    const preDef = isYin ? pre.yinDef : pre.yangDef;
    const preEnemyDefDown = targetYinDef ? pre.enemyYinDefDown : pre.enemyYangDefDown;

    // 1. Clamp từ minClamp (-10 hoặc 0) đến 10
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

    const critLv1 = isRawDamage
      ? 0
      : clamp(pre.critAtk + (cardProfile ? cardProfile.critAtkUp : 0) + Number(ext.critAtk || 0), minClamp, 10);
    const critLv2 = isRawDamage
      ? 0
      : clamp((cardProfile ? cardProfile.critAtkUpII : 0) + Number(ext.critAtkII || 0), minClamp, 10);

    const critDefDownLv1 = isRawDamage
      ? 0
      : clamp(
          pre.enemyCritDefDown + (cardProfile ? cardProfile.critDefDown : 0) + Number(ext.critDefDown || 0),
          minClamp,
          10
        );
    const critDefDownLv2 = isRawDamage
      ? 0
      : clamp(
          pre.enemyCritDefDownII + (cardProfile ? cardProfile.critDefDownII : 0) + Number(ext.critDefDownII || 0),
          minClamp,
          10
        );

    const accLv1 = isRawDamage
      ? 0
      : clamp(pre.acc + (cardProfile ? cardProfile.accUp : 0) + Number(ext.acc || 0), minClamp, 10);
    const accLv2 = isRawDamage
      ? 0
      : clamp((cardProfile ? cardProfile.accUpII : 0) + Number(ext.accII || 0), minClamp, 10);

    const ignoreEnemyDefDown = isPiercing || isFullBreak || isRawDamage;
    const enemyDefDownLv1 = ignoreEnemyDefDown
      ? 0
      : clamp(
          preEnemyDefDown +
            (cardProfile ? (targetYinDef ? cardProfile.yinDefDown : cardProfile.yangDefDown) : 0) +
            (targetYinDef ? Number(ext.enemyYinDefDown || 0) : Number(ext.enemyYangDefDown || 0)),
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

    // 2. Tính hệ số ATK & Scaling (HARD / SLICE)
    const effAtk = baseAtk * getStatMult(atkLv1) * getStatMult(atkLv2);
    let effScale = 0;
    const inlineScales = [];

    for (const prop of (line.properties || [])) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      const pRatio = Number(prop.value || 0) / 100;
      if (pRatio <= 0) continue;

      if (pCode === 'HARD') {
        effScale += baseDef * getStatMult(defLv1) * getStatMult(defLv2) * pRatio;
        inlineScales.push({ type: 'HARD', percent: Number(prop.value) });
      } else if (pCode === 'SLICE') {
        effScale += baseAgi * getStatMult(agiLv1) * getStatMult(agiLv2) * pRatio;
        inlineScales.push({ type: 'SLICE', percent: Number(prop.value) });
      }
    }

    const eleCode = normalizeElementCode(line.element);
    const bulletCode = String(line.bullet_type || '').toUpperCase();
    const eleMult =
      enemy.ele_mult_override !== undefined
        ? Number(enemy.ele_mult_override)
        : isFullBreak && eleCode !== 'NO'
        ? 2.0
        : 1.0;

    // Hệ số % Element + % Bullet Type của Story Card được áp dụng ở mọi chế độ
    const elePct = cardProfile ? (cardProfile.eleBonus[eleCode] || 0) : 0;
    const bulletPct = cardProfile ? (cardProfile.bulletBonus[bulletCode] || 0) : 0;
    const cardTypeMult = 1 + (elePct + bulletPct) / 100;

    const hasKiller = Array.isArray(line.killers) && line.killers.length > 0;
    const critRate = hasKiller ? 1.0 : clamp(Number(line.cri || 5) / 100, 0, 1);
    const critAtkMult = getCritAtkLv1Mult(critLv1) * getCritAtkLv2Mult(critLv2);
    const critDefDebuffMult = getStatMult(critDefDownLv1) * getStatMult(critDefDownLv2);
    const critDamageMult = critAtkMult * critDefDebuffMult;
    const expectedCritMult = (1 - critRate) * 1.0 + critRate * critDamageMult;

    const baseAcc = Number(line.acc || 100) / 100;
    const accMult = getAccMult(accLv1) * getAccMult(accLv2);
    const hitChance = isSureHit ? 1.0 : clamp(baseAcc * accMult, 0, 1);

    const enemyDefDebuffMult = getStatMult(enemyDefDownLv1) * getStatMult(enemyDefDownLv2);

    // Nếu người dùng truyền enemy.yang_def / enemy.yin_def (từ Damage Calculator) thì chia theo DEF địch
    const enemyBaseDef = targetYinDef ? Number(enemy.yin_def || 0) : Number(enemy.yang_def || 0);
    const enemyDefDivisor = enemyBaseDef > 0 ? enemyBaseDef : 1;

    const pwr = Number(line.pwr || 0);
    const count = Number(line.bullet_count || 1);

    const rawLineDmg =
      ((effAtk + effScale) / enemyDefDivisor) *
      expectedCritMult *
      eleMult *
      cardTypeMult *
      enemyDefDebuffMult *
      breakDefFactor *
      hitChance *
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
  getCritAtkLv1Mult,
  getCritAtkLv2Mult,
  getAccMult,
  normalizeElementCode,
  parseSpellPreEffects,
  evaluateSpellCardDamage,
};