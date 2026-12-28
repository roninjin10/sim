/**
 * Normalize various transaction input formats into a standardized simulation spec.
 */

import type { Hex, Address } from 'viem';

/**
 * Types of inputs we can handle.
 */
export type InputType = 'txHash' | 'rawTx' | 'jsonRpcParams' | 'calldata';

/**
 * Normalized transaction parameters for simulation.
 */
export interface NormalizedTxParams {
  from?: Address;
  to?: Address;
  data?: Hex;
  value?: bigint;
  gas?: bigint;
  gasPrice?: bigint;
  maxFeePerGas?: bigint;
  maxPriorityFeePerGas?: bigint;
  nonce?: number;
}

/**
 * Result of parsing input.
 */
export interface ParsedInput {
  type: InputType;
  /** For txHash type, the hash to fetch */
  txHash?: Hex;
  /** For rawTx type, the serialized transaction */
  rawTx?: Hex;
  /** For jsonRpcParams and calldata types, normalized params */
  params?: NormalizedTxParams;
  /** Original input string */
  original: string;
}

/**
 * Check if a string is a valid hex string.
 */
function isHex(value: unknown): value is Hex {
  return typeof value === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(value);
}

/**
 * Check if a string is a valid transaction hash (32 bytes = 64 hex chars + 0x).
 */
function isTxHash(value: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(value);
}

/**
 * Check if a string is a valid address (20 bytes = 40 hex chars + 0x).
 */
export function isAddress(value: unknown): value is Address {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
}

/**
 * Check if a hex string looks like a raw signed transaction.
 * RLP-encoded transactions are typically longer than 64 hex chars
 * and start with specific bytes for different tx types.
 */
function isRawTransaction(value: string): boolean {
  if (!isHex(value)) return false;
  // Must be longer than a tx hash
  if (value.length <= 66) return false;

  // Check for common transaction type prefixes:
  // - Legacy: starts with 0xf8, 0xf9 (RLP list)
  // - EIP-2930 (type 1): starts with 0x01
  // - EIP-1559 (type 2): starts with 0x02
  // - EIP-4844 (type 3): starts with 0x03
  const prefix = value.slice(0, 4).toLowerCase();
  const typePrefix = value.slice(2, 4).toLowerCase();

  return (
    prefix === '0xf8' ||
    prefix === '0xf9' ||
    prefix === '0xfa' ||
    prefix === '0xfb' ||
    typePrefix === '01' ||
    typePrefix === '02' ||
    typePrefix === '03'
  );
}

/**
 * Try to parse input as JSON-RPC params.
 */
function tryParseJsonRpcParams(input: string): NormalizedTxParams | null {
  try {
    const parsed = JSON.parse(input);

    // Check if it's a valid object with transaction-like fields
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    // Handle array format (eth_sendTransaction params)
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;

    if (typeof obj !== 'object' || obj === null) {
      return null;
    }

    if (obj.to === undefined && !obj.data && !obj.input) return null;
    const params: NormalizedTxParams = {};
    for (const key of ['to', 'from'] as const) {
      const address = obj[key];
      if (address === undefined) continue;
      if (!isAddress(address)) return null;
      params[key] = address;
    }
    for (const key of ['data', 'input'] as const) {
      const data = obj[key];
      if (data === undefined) continue;
      if (!isHex(data) || (params.data && params.data !== data)) return null;
      params.data = data;
    }
    for (const key of ['value', 'gas', 'gasPrice', 'maxFeePerGas', 'maxPriorityFeePerGas', 'nonce'] as const) {
      const quantity = obj[key];
      if (quantity === undefined) continue;
      if (typeof quantity === 'number') {
        if (!Number.isSafeInteger(quantity) || quantity < 0) return null;
      } else if (typeof quantity !== 'string' || !/^(?:[0-9]+|0x[0-9a-fA-F]+)$/.test(quantity)) {
        return null;
      }
      if (key === 'nonce') {
        if (!Number.isSafeInteger(Number(quantity))) return null;
        params.nonce = Number(quantity);
      } else {
        params[key] = BigInt(quantity);
      }
    }

    return params;
  } catch {
    return null;
  }
}

/**
 * Parse and normalize user input into a simulation spec.
 */
export function parseInput(input: string): ParsedInput | null {
  const trimmed = input.trim();

  // 1. Check for transaction hash
  if (isTxHash(trimmed)) {
    return {
      type: 'txHash',
      txHash: trimmed as Hex,
      original: trimmed,
    };
  }

  // 2. Check for raw signed transaction
  if (isRawTransaction(trimmed)) {
    return {
      type: 'rawTx',
      rawTx: trimmed as Hex,
      original: trimmed,
    };
  }

  // 3. Try to parse as JSON-RPC params
  const jsonParams = tryParseJsonRpcParams(trimmed);
  if (jsonParams) {
    return {
      type: 'jsonRpcParams',
      params: jsonParams,
      original: trimmed,
    };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return null;

  // 4. Check for calldata format: "to:0x... data:0x..." or just hex calldata
  // Format: "0xAddress 0xCalldata" or "to=0x... data=0x..."
  const calldataMatch = trimmed.match(
    /^(?:to[=:]?\s*)?(0x[0-9a-fA-F]{40})\s+(?:data[=:]?\s*)?(0x(?:[0-9a-fA-F]{2})*)$/i
  );
  if (calldataMatch) {
    return {
      type: 'calldata',
      params: {
        to: calldataMatch[1] as Address,
        data: calldataMatch[2] as Hex,
      },
      original: trimmed,
    };
  }

  // 5. If it's just hex data (calldata without address), treat as calldata
  if (isHex(trimmed) && trimmed.length > 2) {
    return {
      type: 'calldata',
      params: {
        data: trimmed as Hex,
      },
      original: trimmed,
    };
  }

  return null;
}

/**
 * Get a human-readable description of the input type.
 */
export function getInputTypeLabel(type: InputType): string {
  switch (type) {
    case 'txHash':
      return 'Transaction Hash';
    case 'rawTx':
      return 'Signed Transaction';
    case 'jsonRpcParams':
      return 'Transaction Parameters';
    case 'calldata':
      return 'Calldata';
  }
}
