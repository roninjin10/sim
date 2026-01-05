/**
 * Types for simulator worker communication.
 */

import type { Hex, Address, Log } from 'viem';
import type { InputType, NormalizedTxParams } from './normalizeInput';
import type { EffectsAnalysis } from './effects';

/**
 * Simulation specification - everything needed to reproduce a simulation.
 */
export interface SimSpec {
  /** Chain ID */
  chainId: number;
  /** RPC URL for forking */
  rpcUrl: string;
  /** Input type */
  inputType: InputType;
  /** Transaction hash (for txHash input) */
  txHash?: Hex;
  /** Raw signed transaction (for rawTx input) */
  rawTx?: Hex;
  /** Transaction parameters (for jsonRpcParams/calldata input) */
  params?: NormalizedTxParams;
  /** Block to fork at (optional, defaults to latest or block before tx) */
  forkBlockNumber?: bigint;
  /** Whether to create trace */
  createTrace?: boolean;
}

/**
 * Simulation status updates.
 */
export type SimStatus =
  | 'fetching_tx'
  | 'forking'
  | 'executing'
  | 'deriving_effects'
  | 'complete'
  | 'error';

/**
 * Progress update from worker.
 */
export interface SimProgress {
  status: SimStatus;
  message: string;
  /** Progress percentage (0-100) */
  progress?: number;
}

/**
 * Raw call result from Tevm.
 */
export interface RawCallResult {
  /** Whether the call was successful */
  success: boolean;
  /** Return data */
  returnData?: Hex;
  /** Gas used */
  gasUsed: bigint;
  /** Logs emitted */
  logs: Log[];
  /** Error message if failed */
  error?: string;
  /** Created contract address (if any) */
  createdAddress?: Address;
  /** Execution trace (if requested) */
  trace?: unknown;
}

/**
 * Complete simulation result.
 */
export interface SimResult {
  /** Unique ID for this simulation */
  id: string;
  /** The spec that produced this result */
  spec: SimSpec;
  /** Raw call result */
  raw: RawCallResult;
  /** Derived effects */
  effects: EffectsAnalysis;
  /** Fetched transaction data (for txHash input) */
  fetchedTx?: {
    hash: Hex;
    from: Address;
    to?: Address;
    value: bigint;
    data: Hex;
    gas: bigint;
    blockNumber: bigint;
    blockHash: Hex;
  };
  /** Timestamp of simulation */
  timestamp: number;
}

/**
 * Messages sent to the worker.
 */
export type WorkerRequest =
  | {
      type: 'simulate';
      id: string;
      spec: SimSpec;
    }
  | {
      type: 'cancel';
      id: string;
    };

/**
 * Messages sent from the worker.
 */
export type WorkerResponse =
  | {
      type: 'progress';
      id: string;
      progress: SimProgress;
    }
  | {
      type: 'result';
      id: string;
      result: SimResult;
    }
  | {
      type: 'error';
      id: string;
      error: string;
    };

/**
 * Generate a unique simulation ID.
 */
export function generateSimId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `sim_${timestamp}_${random}`;
}

/**
 * Serialize a SimSpec to a URL-safe string.
 */
export function serializeSpec(spec: SimSpec): string {
  // Convert bigints to strings for JSON serialization
  const serializable = {
    ...spec,
    forkBlockNumber: spec.forkBlockNumber?.toString(),
    params: spec.params
      ? {
          ...spec.params,
          value: spec.params.value?.toString(),
          gas: spec.params.gas?.toString(),
          gasPrice: spec.params.gasPrice?.toString(),
          maxFeePerGas: spec.params.maxFeePerGas?.toString(),
          maxPriorityFeePerGas: spec.params.maxPriorityFeePerGas?.toString(),
        }
      : undefined,
  };

  const json = JSON.stringify(serializable);
  // Use base64url encoding
  return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Deserialize a SimSpec from a URL-safe string.
 */
export function deserializeSpec(encoded: string): SimSpec {
  // Restore base64 padding
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const json = atob(padded);
  const parsed = JSON.parse(json);

  // Convert string back to bigints
  return {
    ...parsed,
    forkBlockNumber: parsed.forkBlockNumber
      ? BigInt(parsed.forkBlockNumber)
      : undefined,
    params: parsed.params
      ? {
          ...parsed.params,
          value: parsed.params.value ? BigInt(parsed.params.value) : undefined,
          gas: parsed.params.gas ? BigInt(parsed.params.gas) : undefined,
          gasPrice: parsed.params.gasPrice
            ? BigInt(parsed.params.gasPrice)
            : undefined,
          maxFeePerGas: parsed.params.maxFeePerGas
            ? BigInt(parsed.params.maxFeePerGas)
            : undefined,
          maxPriorityFeePerGas: parsed.params.maxPriorityFeePerGas
            ? BigInt(parsed.params.maxPriorityFeePerGas)
            : undefined,
        }
      : undefined,
  };
}
