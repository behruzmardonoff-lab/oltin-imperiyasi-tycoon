import rawBalance from '@/config/balance.json';

export type BalanceConfig = typeof rawBalance;

/**
 * Typed access to the single source of truth for all game balance numbers.
 * Pure TypeScript — zero React or DOM imports.
 */
export const balance: BalanceConfig = rawBalance;
