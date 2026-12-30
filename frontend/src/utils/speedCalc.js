/**
 * Tính nhanh biểu thức cộng/nhân cho Card AGI (VD: "56*3 + 90 + 120" hoặc "170x4 + 80")
 */
export function parseCardAgiExpression(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw || '')
    .toLowerCase()
    .replaceAll('x', '*')
    .replaceAll('×', '*')
    .replace(/[^0-9+\-*/().\s]/g, '')
    .trim();

  if (!cleaned) return 0;

  try {
    const result = Function(`"use strict"; return (${cleaned});`)();
    return Number.isFinite(result) ? Math.max(0, result) : 0;
  } catch {
    return 0;
  }
}

/**
 * Tính tổng hệ số nhân AGI (tách ra để dùng chung cho Net AGI và quy đổi ngược Base AGI)
 */
export function calcAgiMultiplier({
  agiRank1 = 0,
  agiRank2 = 0,
  freezeBarriers = 0,
} = {}) {
  const r1 = Math.max(-10, Math.min(10, Number(agiRank1) || 0));
  const r2 = Math.max(-10, Math.min(10, Number(agiRank2) || 0));
  const freeze = Math.max(0, Math.min(5, Number(freezeBarriers) || 0));

  const mult1 = Math.max(0.1, 1 + 0.3 * r1);
  const mult2 = Math.max(0.1, 1 + 0.3 * r2);
  const freezeMult = 0.875 ** freeze;

  return mult1 * mult2 * freezeMult;
}

/**
 * Tính Net AGI:
 * - Rank I:  1 + 0.3 * agiRank1 (nhân độc lập)
 * - Rank II: 1 + 0.3 * agiRank2 (nhân độc lập)
 * - Freeze Barrier (0..5): nhân 0.875^n
 * - specialBuff: tạm chưa tính vào công thức
 */
export function calcNetAgility({
  baseAgi = 0,
  cardAgi = 0,
  agiRank1 = 0,
  agiRank2 = 0,
  freezeBarriers = 0,
  specialBuff = 0, // tạm chưa tính
}) {
  const totalBase = Math.max(0, (Number(baseAgi) || 0) + (Number(cardAgi) || 0));
  const mult = calcAgiMultiplier({ agiRank1, agiRank2, freezeBarriers });

  return totalBase * mult;
}

/**
 * Quy đổi lượng Net AGI cần thêm để outspeed 100% (ngưỡng 1.2x) về Base/Card AGI gốc
 */
export function calcBaseAgiNeededToGuarantee(myNetAgi, targetNetAgi, myMult = 1) {
  const netNeeded = Math.max(0, (Number(targetNetAgi) || 0) * 1.2 - (Number(myNetAgi) || 0));
  const safeMult = Number(myMult) > 0 ? Number(myMult) : 1;
  const baseNeeded = netNeeded > 0 ? Math.ceil(netNeeded / safeMult) : 0;

  return { netNeeded, baseNeeded };
}

/**
 * Tính tỉ lệ bị dính Delay (bị đẩy lùi 2 hành động) do Freeze: ~15% / tầng
 */
export function calcFreezeDelayChance(freezeBarriers = 0) {
  const n = Math.max(0, Math.min(5, Number(freezeBarriers) || 0));
  return n * 15;
}

/**
 * Tính xác suất outspeed khi CHƯA xét Freeze Delay (chỉ so sánh AGI check 1.2x):
 * - Nếu high >= 1.2 * low  => high thắng 100%, low thắng 0%
 * - Nếu high <  1.2 * low  => P(low outspeed high) = (1.2 * low - high)^2 / (0.08 * high * low)
 */
export function calcOutspeedChance(agiA, agiB) {
  const a = Number(agiA) || 0;
  const b = Number(agiB) || 0;

  if (a <= 0 && b <= 0) {
    return { chanceA: 50, chanceB: 50, status: 'TIE', ratio: 1 };
  }
  if (a <= 0) return { chanceA: 0, chanceB: 100, status: 'B_GUARANTEED', ratio: Infinity };
  if (b <= 0) return { chanceA: 100, chanceB: 0, status: 'A_GUARANTEED', ratio: 0 };

  if (a === b) {
    return { chanceA: 50, chanceB: 50, status: 'TIE', ratio: 1 };
  }

  const aIsFaster = a > b;
  const high = aIsFaster ? a : b;
  const low = aIsFaster ? b : a;
  const ratio = high / low;

  if (high >= 1.2 * low) {
    return {
      chanceA: aIsFaster ? 100 : 0,
      chanceB: aIsFaster ? 0 : 100,
      status: aIsFaster ? 'A_GUARANTEED' : 'B_GUARANTEED',
      ratio,
    };
  }

  const upsetChance = ((1.2 * low - high) ** 2 / (0.08 * high * low)) * 100;
  const clampedUpset = Math.max(0, Math.min(100, upsetChance));

  return {
    chanceA: aIsFaster ? 100 - clampedUpset : clampedUpset,
    chanceB: aIsFaster ? clampedUpset : 100 - clampedUpset,
    status: 'RNG',
    ratio,
  };
}

/**
 * Tính xác suất outspeed TỔNG HỢP (kết hợp cả AGI check 1.2x VÀ tỉ lệ Delay 15%/tầng của Freeze)
 * - Nếu chỉ A bị Delay -> B đi trước
 * - Nếu chỉ B bị Delay -> A đi trước
 * - Nếu cả 2 cùng Delay hoặc cùng không Delay -> so sánh AGI check 1.2x
 */
export function calcEffectiveOutspeed(agiA, agiB, freezeA = 0, freezeB = 0) {
  const agiRes = calcOutspeedChance(agiA, agiB);
  const delayA = calcFreezeDelayChance(freezeA) / 100;
  const delayB = calcFreezeDelayChance(freezeB) / 100;

  const pANoDelay = 1 - delayA;
  const pBNoDelay = 1 - delayB;

  const pSameBracket = pANoDelay * pBNoDelay + delayA * delayB;
  const pOnlyBDelayed = pANoDelay * delayB;
  const pOnlyADelayed = delayA * pBNoDelay;

  const finalA = pOnlyBDelayed * 100 + pSameBracket * agiRes.chanceA;
  const finalB = pOnlyADelayed * 100 + pSameBracket * agiRes.chanceB;

  return {
    ...agiRes,
    delayChanceA: delayA * 100,
    delayChanceB: delayB * 100,
    finalChanceA: finalA,
    finalChanceB: finalB,
  };
}

/**
 * Tính lượng AGI cần thêm để bắt đầu có tỉ lệ outspeed > 0% (vượt ngưỡng low > high / 1.2)
 */
export function calcBaseAgiNeededToHaveChance(myNetAgi, targetNetAgi, myMult = 1) {
  const minNetToContest = (Number(targetNetAgi) || 0) / 1.2;
  const current = Number(myNetAgi) || 0;
  // +0.1 để vượt hẳn khỏi đúng mốc 0%
  const netNeeded = current <= minNetToContest ? minNetToContest - current + 0.1 : 0;
  const safeMult = Number(myMult) > 0 ? Number(myMult) : 1;
  const baseNeeded = netNeeded > 0 ? Math.ceil(netNeeded / safeMult) : 0;

  return { netNeeded, baseNeeded };
}