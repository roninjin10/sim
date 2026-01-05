/**
 * Chain configuration based on hostname.
 * Chain is determined by subdomain/hostname rather than UI picker.
 */

import { mainnet, base } from 'tevm/common';
import type { Common } from 'tevm/common';

export interface ChainConfig {
  chainId: number;
  name: string;
  common: Common;
  rpcUrl: string;
  blockExplorerUrl: string;
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
  };
}

// Get Alchemy key from environment (PUBLIC_ prefix for Astro client-side access)
const ALCHEMY_KEY = import.meta.env.PUBLIC_ALCHEMY_KEY || '';

// RPC URLs - using Alchemy if key available, otherwise public endpoints
const RPC_URLS = {
  ethereum: ALCHEMY_KEY
    ? `https://eth-mainnet.g.alchemy.com/v2/${ALCHEMY_KEY}`
    : 'https://eth.llamarpc.com',
  base: ALCHEMY_KEY
    ? `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_KEY}`
    : 'https://base.llamarpc.com',
} as const;

export const CHAINS: Record<string, ChainConfig> = {
  ethereum: {
    chainId: 1,
    name: 'Ethereum',
    common: mainnet,
    rpcUrl: RPC_URLS.ethereum,
    blockExplorerUrl: 'https://etherscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
  base: {
    chainId: 8453,
    name: 'Base',
    common: base,
    rpcUrl: RPC_URLS.base,
    blockExplorerUrl: 'https://basescan.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
    },
  },
};

/**
 * Detect chain from hostname.
 *
 * Production:
 * - tevm.sh, eth.tevm.sh, simlinks.pages.dev → Ethereum
 * - base.tevm.sh → Base
 *
 * Development:
 * - localhost, eth.localhost → Ethereum
 * - base.localhost → Base
 */
export function getChainFromHostname(hostname: string): ChainConfig {
  const lowerHostname = hostname.toLowerCase();

  // Check for Base subdomain
  if (lowerHostname.startsWith('base.')) {
    return CHAINS.base;
  }

  // Default to Ethereum for all other cases
  return CHAINS.ethereum;
}

/**
 * Get chain config by chainId.
 */
export function getChainById(chainId: number): ChainConfig | undefined {
  return Object.values(CHAINS).find(chain => chain.chainId === chainId);
}

/**
 * Get current chain config (client-side only).
 */
export function getCurrentChain(): ChainConfig {
  if (typeof window === 'undefined') {
    // SSR fallback to Ethereum
    return CHAINS.ethereum;
  }
  return getChainFromHostname(window.location.hostname);
}
