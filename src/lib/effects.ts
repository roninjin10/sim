/**
 * Derive user-facing "effects" from simulation results.
 * Converts raw logs/traces into human-readable token transfers, approvals, warnings, etc.
 */

import { decodeEventLog, formatUnits, type Hex, type Address, type Log } from 'viem';

// Common ERC20/ERC721 event signatures
const EVENT_SIGNATURES = {
  // ERC20 Transfer(address indexed from, address indexed to, uint256 value)
  ERC20_TRANSFER: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
  // ERC20 Approval(address indexed owner, address indexed spender, uint256 value)
  ERC20_APPROVAL: '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925',
  // ERC721 Transfer(address indexed from, address indexed to, uint256 indexed tokenId)
  ERC721_TRANSFER: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
  // ERC721 Approval(address indexed owner, address indexed approved, uint256 indexed tokenId)
  ERC721_APPROVAL: '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925',
  // ERC721 ApprovalForAll(address indexed owner, address indexed operator, bool approved)
  ERC721_APPROVAL_FOR_ALL: '0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31',
  // WETH Deposit(address indexed dst, uint256 wad)
  WETH_DEPOSIT: '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c',
  // WETH Withdrawal(address indexed src, uint256 wad)
  WETH_WITHDRAWAL: '0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65',
} as const;

// Common ABIs for decoding
const ERC20_TRANSFER_ABI = {
  type: 'event',
  name: 'Transfer',
  inputs: [
    { name: 'from', type: 'address', indexed: true },
    { name: 'to', type: 'address', indexed: true },
    { name: 'value', type: 'uint256', indexed: false },
  ],
} as const;

const ERC20_APPROVAL_ABI = {
  type: 'event',
  name: 'Approval',
  inputs: [
    { name: 'owner', type: 'address', indexed: true },
    { name: 'spender', type: 'address', indexed: true },
    { name: 'value', type: 'uint256', indexed: false },
  ],
} as const;

/**
 * Types of effects we can derive.
 */
export type EffectType =
  | 'token_transfer'
  | 'token_approval'
  | 'native_transfer'
  | 'contract_creation'
  | 'contract_call';

/**
 * Severity levels for warnings.
 */
export type WarningSeverity = 'info' | 'warning' | 'critical';

/**
 * A token transfer effect.
 */
export interface TokenTransfer {
  type: 'token_transfer';
  token: Address;
  from: Address;
  to: Address;
  value: bigint;
  /** Formatted value (if decimals known) */
  formattedValue?: string;
  /** Token symbol (if known) */
  symbol?: string;
  /** Is this an NFT transfer? */
  isNFT: boolean;
  /** NFT token ID (if applicable) */
  tokenId?: bigint;
}

/**
 * A token approval effect.
 */
export interface TokenApproval {
  type: 'token_approval';
  token: Address;
  owner: Address;
  spender: Address;
  value: bigint;
  /** Is this unlimited approval? */
  isUnlimited: boolean;
  /** Formatted value (if decimals known) */
  formattedValue?: string;
  /** Token symbol (if known) */
  symbol?: string;
}

/**
 * A native ETH transfer effect.
 */
export interface NativeTransfer {
  type: 'native_transfer';
  from: Address;
  to: Address;
  value: bigint;
  formattedValue: string;
}

/**
 * A contract creation effect.
 */
export interface ContractCreation {
  type: 'contract_creation';
  creator: Address;
  address: Address;
}

/**
 * A contract call effect.
 */
export interface ContractCall {
  type: 'contract_call';
  from: Address;
  to: Address;
  selector?: Hex;
  value: bigint;
}

export type Effect =
  | TokenTransfer
  | TokenApproval
  | NativeTransfer
  | ContractCreation
  | ContractCall;

/**
 * A warning about the transaction.
 */
export interface Warning {
  severity: WarningSeverity;
  title: string;
  description: string;
}

/**
 * Complete effects analysis result.
 */
export interface EffectsAnalysis {
  effects: Effect[];
  warnings: Warning[];
  summary: {
    totalTokenTransfers: number;
    totalApprovals: number;
    hasUnlimitedApproval: boolean;
    netEthChange: bigint;
    contractsInteracted: Address[];
  };
}

// Max uint256 for detecting unlimited approvals
const MAX_UINT256 = 2n ** 256n - 1n;
// Threshold for "practically unlimited" (anything above 10^30)
const UNLIMITED_THRESHOLD = 10n ** 30n;

/**
 * Check if an approval value is considered "unlimited".
 */
function isUnlimitedApproval(value: bigint): boolean {
  return value >= UNLIMITED_THRESHOLD;
}

/**
 * Parse logs into token transfer effects.
 */
function parseTokenTransfers(logs: Log[]): TokenTransfer[] {
  const transfers: TokenTransfer[] = [];

  for (const log of logs) {
    if (!log.topics[0]) continue;

    if (log.topics[0] === EVENT_SIGNATURES.ERC20_TRANSFER) {
      try {
        // Check if it's ERC20 (3 topics) or ERC721 (4 topics)
        const isNFT = log.topics.length === 4;

        if (isNFT) {
          // ERC721 Transfer
          const from = `0x${log.topics[1]?.slice(26)}` as Address;
          const to = `0x${log.topics[2]?.slice(26)}` as Address;
          const tokenId = BigInt(log.topics[3] || '0');

          transfers.push({
            type: 'token_transfer',
            token: log.address,
            from,
            to,
            value: 1n,
            isNFT: true,
            tokenId,
          });
        } else {
          // ERC20 Transfer
          const decoded = decodeEventLog({
            abi: [ERC20_TRANSFER_ABI],
            data: log.data,
            topics: log.topics,
          });

          transfers.push({
            type: 'token_transfer',
            token: log.address,
            from: decoded.args.from,
            to: decoded.args.to,
            value: decoded.args.value,
            isNFT: false,
          });
        }
      } catch {
        // Skip logs that don't match expected format
      }
    }
  }

  return transfers;
}

/**
 * Parse logs into token approval effects.
 */
function parseTokenApprovals(logs: Log[]): TokenApproval[] {
  const approvals: TokenApproval[] = [];

  for (const log of logs) {
    if (!log.topics[0]) continue;

    if (log.topics[0] === EVENT_SIGNATURES.ERC20_APPROVAL) {
      try {
        const decoded = decodeEventLog({
          abi: [ERC20_APPROVAL_ABI],
          data: log.data,
          topics: log.topics,
        });

        approvals.push({
          type: 'token_approval',
          token: log.address,
          owner: decoded.args.owner,
          spender: decoded.args.spender,
          value: decoded.args.value,
          isUnlimited: isUnlimitedApproval(decoded.args.value),
        });
      } catch {
        // Skip logs that don't match expected format
      }
    }
  }

  return approvals;
}

/**
 * Generate warnings based on effects.
 */
function generateWarnings(effects: Effect[], reverted: boolean): Warning[] {
  const warnings: Warning[] = [];

  if (reverted) {
    warnings.push({
      severity: 'critical',
      title: 'Transaction Reverted',
      description: 'This transaction would revert if executed.',
    });
  }

  // Check for unlimited approvals
  const unlimitedApprovals = effects.filter(
    (e): e is TokenApproval => e.type === 'token_approval' && e.isUnlimited
  );

  for (const approval of unlimitedApprovals) {
    warnings.push({
      severity: 'warning',
      title: 'Unlimited Token Approval',
      description: `Granting unlimited spending permission to ${approval.spender.slice(0, 10)}...`,
    });
  }

  // Check for transfers to null address (potential burn)
  const nullTransfers = effects.filter(
    (e): e is TokenTransfer =>
      e.type === 'token_transfer' &&
      e.to === '0x0000000000000000000000000000000000000000'
  );

  for (const transfer of nullTransfers) {
    warnings.push({
      severity: 'info',
      title: 'Token Burn',
      description: `Tokens being sent to the zero address (burn).`,
    });
  }

  return warnings;
}

/**
 * Analyze simulation results and derive effects.
 */
export function analyzeEffects(
  logs: Log[],
  txValue: bigint = 0n,
  txFrom?: Address,
  txTo?: Address,
  reverted: boolean = false,
  createdAddress?: Address
): EffectsAnalysis {
  const effects: Effect[] = [];

  // Parse token transfers
  const transfers = parseTokenTransfers(logs);
  effects.push(...transfers);

  // Parse token approvals
  const approvals = parseTokenApprovals(logs);
  effects.push(...approvals);

  // Add native transfer if value > 0
  if (txValue > 0n && txFrom && txTo) {
    effects.push({
      type: 'native_transfer',
      from: txFrom,
      to: txTo,
      value: txValue,
      formattedValue: formatUnits(txValue, 18),
    });
  }

  // Add contract creation if applicable
  if (createdAddress) {
    effects.push({
      type: 'contract_creation',
      creator: txFrom || '0x0000000000000000000000000000000000000000',
      address: createdAddress,
    });
  }

  // Generate warnings
  const warnings = generateWarnings(effects, reverted);

  // Collect unique contracts
  const contractsInteracted = new Set<Address>();
  for (const log of logs) {
    contractsInteracted.add(log.address);
  }
  if (txTo) {
    contractsInteracted.add(txTo);
  }

  return {
    effects,
    warnings,
    summary: {
      totalTokenTransfers: transfers.length,
      totalApprovals: approvals.length,
      hasUnlimitedApproval: approvals.some(a => a.isUnlimited),
      netEthChange: txValue,
      contractsInteracted: Array.from(contractsInteracted),
    },
  };
}

/**
 * Format an effect for display.
 */
export function formatEffect(effect: Effect): string {
  switch (effect.type) {
    case 'token_transfer':
      if (effect.isNFT) {
        return `Transfer NFT #${effect.tokenId} from ${effect.from.slice(0, 8)}... to ${effect.to.slice(0, 8)}...`;
      }
      return `Transfer ${effect.formattedValue || effect.value.toString()} tokens from ${effect.from.slice(0, 8)}... to ${effect.to.slice(0, 8)}...`;

    case 'token_approval':
      const amount = effect.isUnlimited
        ? 'unlimited'
        : effect.formattedValue || effect.value.toString();
      return `Approve ${amount} tokens for ${effect.spender.slice(0, 8)}...`;

    case 'native_transfer':
      return `Send ${effect.formattedValue} ETH to ${effect.to.slice(0, 8)}...`;

    case 'contract_creation':
      return `Create contract at ${effect.address.slice(0, 10)}...`;

    case 'contract_call':
      return `Call contract ${effect.to.slice(0, 10)}...`;
  }
}
