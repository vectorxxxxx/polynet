/**
 * BSC (Binance Smart Chain) Integration Module
 * Exports all BSC-related functionality
 */

export * from './types';
export * from './wallet';
// `./types` already exports shared types (e.g. `BSCTransactionResult`).
// Avoid re-exporting `./agent-wallet` wholesale to prevent duplicate symbol exports.
export { BSCAgentWallet } from './agent-wallet';
export { BSCWallet } from './wallet';

