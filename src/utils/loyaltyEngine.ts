import {
  LoyaltyConfig,
  LoyaltyTierId,
  Order,
} from '../types/pharmacy';

export interface LoyaltySnapshot {
  earnedFromOrders: number;
  bonusPoints: number;
  redeemedPoints: number;
  balance: number;
  tier: LoyaltyTierId;
  tierLabelAr: string;
  tierLabelEn: string;
  nextTierLabelAr: string | null;
  pointsToNextTier: number;
  progressToNextReward: number;
  pointsToNextReward: number;
  maxRedeemableValueLyd: number;
  validOrderCount: number;
  qualifiesForRepeatReward: boolean;
}

export const TIER_META: Record<LoyaltyTierId, {labelAr: string; labelEn: string; colorClass: string; bgClass: string}> = {
  bronze: {
    labelAr: 'برونزي',
    labelEn: 'Bronze',
    colorClass: 'text-[#8C5B12]',
    bgClass: 'bg-[#FDF4E6]',
  },
  silver: {
    labelAr: 'فضي',
    labelEn: 'Silver',
    colorClass: 'text-[#435D70]',
    bgClass: 'bg-[#EDF5F9]',
  },
  gold: {
    labelAr: 'ذهبي',
    labelEn: 'Gold',
    colorClass: 'text-[#1E6652]',
    bgClass: 'bg-[#E6F4EF]',
  },
};

export function calculatePointsForAmount(amountLyd: number, config: LoyaltyConfig): number {
  if (!config.enabled || config.amountUnitLyd <= 0 || config.pointsPerAmount <= 0) return 0;
  return Math.floor((Math.max(0, amountLyd) / config.amountUnitLyd) * config.pointsPerAmount);
}

export function calculateRedemptionValue(points: number, config: LoyaltyConfig): number {
  if (!config.enabled || config.redeemPointsUnit <= 0 || points < config.minRedeemPoints) return 0;
  return Number(((points / config.redeemPointsUnit) * config.redeemValueLyd).toFixed(2));
}

export function computeLoyaltySnapshot(
  orders: Order[],
  config: LoyaltyConfig,
  bonusPoints = 0,
  redeemedPoints = 0,
): LoyaltySnapshot {
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const earnedFromOrders = validOrders.reduce(
    (sum, o) => sum + (typeof o.loyaltyPointsEarned === 'number' ? o.loyaltyPointsEarned : calculatePointsForAmount(o.total, config)),
    0,
  );
  const totalLifetime = earnedFromOrders + Math.max(0, bonusPoints);
  const balance = Math.max(0, totalLifetime - Math.max(0, redeemedPoints));

  let tier: LoyaltyTierId = 'bronze';
  let nextTierLabelAr: string | null = TIER_META.silver.labelAr;
  let pointsToNextTier = Math.max(0, config.silverThresholdPts - totalLifetime);

  if (totalLifetime >= config.goldThresholdPts) {
    tier = 'gold';
    nextTierLabelAr = null;
    pointsToNextTier = 0;
  } else if (totalLifetime >= config.silverThresholdPts) {
    tier = 'silver';
    nextTierLabelAr = TIER_META.gold.labelAr;
    pointsToNextTier = Math.max(0, config.goldThresholdPts - totalLifetime);
  }

  const rewardUnit = Math.max(1, config.minRedeemPoints);
  const pointsToNextReward = Math.max(0, rewardUnit - (balance % rewardUnit === 0 && balance > 0 ? rewardUnit : balance % rewardUnit));
  const progressToNextReward = Math.min(100, Math.round((balance / rewardUnit) * 100));

  return {
    earnedFromOrders,
    bonusPoints,
    redeemedPoints,
    balance,
    tier,
    tierLabelAr: TIER_META[tier].labelAr,
    tierLabelEn: TIER_META[tier].labelEn,
    nextTierLabelAr,
    pointsToNextTier,
    progressToNextReward,
    pointsToNextReward: balance >= rewardUnit ? 0 : rewardUnit - balance,
    maxRedeemableValueLyd: calculateRedemptionValue(balance, config),
    validOrderCount: validOrders.length,
    qualifiesForRepeatReward: validOrders.length + 1 >= config.repeatOrderMinCount,
  };
}
