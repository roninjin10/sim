/**
 * Tevm simulation worker.
 * Runs simulations off the main thread for responsive UI.
 */

import { createMemoryClient, http } from 'tevm';
import { createPublicClient, type Hex, type Address, type Log } from 'viem';
import { mainnet, base } from 'tevm/common';
import type {
  WorkerRequest,
  WorkerResponse,
  SimSpec,
  SimResult,
  SimProgress,
  RawCallResult,
} from '../lib/simulator-types';
import { analyzeEffects } from '../lib/effects';

// Track active simulations for cancellation
const activeSimulations = new Map<string, AbortController>();

/**
 * Send a message to the main thread.
 */
function send(message: WorkerResponse): void {
  self.postMessage(message);
}

/**
 * Send a progress update.
 */
function sendProgress(id: string, progress: SimProgress): void {
  send({ type: 'progress', id, progress });
}

/**
 * Get Common config for a chain.
 */
function getCommon(chainId: number) {
  switch (chainId) {
    case 8453:
      return base;
    case 1:
    default:
      return mainnet;
  }
}

/**
 * Run a simulation with a transaction hash input.
 */
async function simulateTxHash(
  id: string,
  spec: SimSpec,
  signal: AbortSignal
): Promise<SimResult> {
  const { chainId, rpcUrl, txHash, createTrace } = spec;

  if (!txHash) {
    throw new Error('Transaction hash is required');
  }

  // Step 1: Fetch transaction from remote RPC
  sendProgress(id, {
    status: 'fetching_tx',
    message: 'Fetching transaction...',
    progress: 10,
  });

  const remoteClient = createPublicClient({
    transport: http(rpcUrl),
  });

  const [tx, receipt] = await Promise.all([
    remoteClient.getTransaction({ hash: txHash }),
    remoteClient.getTransactionReceipt({ hash: txHash }),
  ]);

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 2: Create forked client at block before transaction
  sendProgress(id, {
    status: 'forking',
    message: `Forking at block ${receipt.blockNumber - 1n}...`,
    progress: 30,
  });

  const forkBlockNumber = spec.forkBlockNumber ?? receipt.blockNumber - 1n;

  const client = createMemoryClient({
    common: getCommon(chainId),
    fork: {
      transport: http(rpcUrl),
      blockTag: forkBlockNumber,
    },
  });

  // Wait for client to be ready
  await client.tevmReady();

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 3: Execute simulation
  sendProgress(id, {
    status: 'executing',
    message: 'Executing simulation...',
    progress: 50,
  });

  const callResult = await client.tevmCall({
    from: tx.from,
    to: tx.to ?? undefined,
    data: tx.input,
    value: tx.value,
    gas: tx.gas,
    createTransaction: 'on-success',
    createTrace: createTrace ?? false,
  });

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 4: Derive effects
  sendProgress(id, {
    status: 'deriving_effects',
    message: 'Analyzing effects...',
    progress: 80,
  });

  const logs: Log[] = (callResult.logs ?? []).map(log => ({
    address: log.address as Address,
    topics: log.topics as Hex[],
    data: log.data as Hex,
    blockNumber: forkBlockNumber + 1n,
    blockHash: '0x0' as Hex,
    transactionHash: txHash,
    transactionIndex: 0,
    logIndex: 0,
    removed: false,
  }));

  const rawResult: RawCallResult = {
    success: !callResult.errors?.length,
    returnData: callResult.rawData as Hex | undefined,
    gasUsed: callResult.executionGasUsed ?? 0n,
    logs,
    error: callResult.errors?.[0]?.message,
    createdAddress: callResult.createdAddress as Address | undefined,
    trace: createTrace ? callResult.trace : undefined,
  };

  const effects = analyzeEffects(
    logs,
    tx.value,
    tx.from,
    tx.to ?? undefined,
    !rawResult.success,
    rawResult.createdAddress
  );

  sendProgress(id, {
    status: 'complete',
    message: 'Simulation complete',
    progress: 100,
  });

  return {
    id,
    spec,
    raw: rawResult,
    effects,
    fetchedTx: {
      hash: txHash,
      from: tx.from,
      to: tx.to ?? undefined,
      value: tx.value,
      data: tx.input,
      gas: tx.gas,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
    },
    timestamp: Date.now(),
  };
}

/**
 * Run a simulation with raw signed transaction input.
 */
async function simulateRawTx(
  id: string,
  spec: SimSpec,
  signal: AbortSignal
): Promise<SimResult> {
  const { chainId, rpcUrl, rawTx, forkBlockNumber } = spec;

  if (!rawTx) {
    throw new Error('Raw transaction is required');
  }

  // Step 1: Create forked client
  sendProgress(id, {
    status: 'forking',
    message: 'Forking chain...',
    progress: 20,
  });

  const client = createMemoryClient({
    common: getCommon(chainId),
    fork: {
      transport: http(rpcUrl),
      blockTag: forkBlockNumber ?? 'latest',
    },
  });

  await client.tevmReady();

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 2: Send raw transaction
  sendProgress(id, {
    status: 'executing',
    message: 'Executing transaction...',
    progress: 50,
  });

  const txHash = await client.sendRawTransaction({
    serializedTransaction: rawTx,
  });

  // Step 3: Mine the transaction
  await client.tevmMine({ blockCount: 1 });

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 4: Get receipt
  const receipt = await client.getTransactionReceipt({ hash: txHash });
  const tx = await client.getTransaction({ hash: txHash });

  // Step 5: Derive effects
  sendProgress(id, {
    status: 'deriving_effects',
    message: 'Analyzing effects...',
    progress: 80,
  });

  const rawResult: RawCallResult = {
    success: receipt.status === 'success',
    gasUsed: receipt.gasUsed,
    logs: receipt.logs,
    error: receipt.status === 'reverted' ? 'Transaction reverted' : undefined,
    createdAddress: receipt.contractAddress ?? undefined,
  };

  const effects = analyzeEffects(
    receipt.logs,
    tx.value,
    tx.from,
    tx.to ?? undefined,
    !rawResult.success,
    rawResult.createdAddress
  );

  sendProgress(id, {
    status: 'complete',
    message: 'Simulation complete',
    progress: 100,
  });

  return {
    id,
    spec,
    raw: rawResult,
    effects,
    fetchedTx: {
      hash: txHash,
      from: tx.from,
      to: tx.to ?? undefined,
      value: tx.value,
      data: tx.input,
      gas: tx.gas,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
    },
    timestamp: Date.now(),
  };
}

/**
 * Run a simulation with transaction parameters.
 */
async function simulateParams(
  id: string,
  spec: SimSpec,
  signal: AbortSignal
): Promise<SimResult> {
  const { chainId, rpcUrl, params, forkBlockNumber, createTrace } = spec;

  if (!params) {
    throw new Error('Transaction parameters are required');
  }

  // Step 1: Create forked client
  sendProgress(id, {
    status: 'forking',
    message: 'Forking chain...',
    progress: 20,
  });

  const client = createMemoryClient({
    common: getCommon(chainId),
    fork: {
      transport: http(rpcUrl),
      blockTag: forkBlockNumber ?? 'latest',
    },
  });

  await client.tevmReady();

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 2: Execute call
  sendProgress(id, {
    status: 'executing',
    message: 'Executing simulation...',
    progress: 50,
  });

  const callResult = await client.tevmCall({
    from: params.from,
    to: params.to,
    data: params.data,
    value: params.value,
    gas: params.gas,
    createTransaction: 'on-success',
    createTrace: createTrace ?? false,
  });

  if (signal.aborted) throw new Error('Simulation cancelled');

  // Step 3: Derive effects
  sendProgress(id, {
    status: 'deriving_effects',
    message: 'Analyzing effects...',
    progress: 80,
  });

  const currentBlock = await client.getBlockNumber();

  const logs: Log[] = (callResult.logs ?? []).map((log, i) => ({
    address: log.address as Address,
    topics: log.topics as Hex[],
    data: log.data as Hex,
    blockNumber: currentBlock,
    blockHash: '0x0' as Hex,
    transactionHash: '0x0' as Hex,
    transactionIndex: 0,
    logIndex: i,
    removed: false,
  }));

  const rawResult: RawCallResult = {
    success: !callResult.errors?.length,
    returnData: callResult.rawData as Hex | undefined,
    gasUsed: callResult.executionGasUsed ?? 0n,
    logs,
    error: callResult.errors?.[0]?.message,
    createdAddress: callResult.createdAddress as Address | undefined,
    trace: createTrace ? callResult.trace : undefined,
  };

  const effects = analyzeEffects(
    logs,
    params.value ?? 0n,
    params.from,
    params.to,
    !rawResult.success,
    rawResult.createdAddress
  );

  sendProgress(id, {
    status: 'complete',
    message: 'Simulation complete',
    progress: 100,
  });

  return {
    id,
    spec,
    raw: rawResult,
    effects,
    timestamp: Date.now(),
  };
}

/**
 * Run a simulation based on the spec.
 */
async function runSimulation(
  id: string,
  spec: SimSpec,
  signal: AbortSignal
): Promise<SimResult> {
  switch (spec.inputType) {
    case 'txHash':
      return simulateTxHash(id, spec, signal);
    case 'rawTx':
      return simulateRawTx(id, spec, signal);
    case 'jsonRpcParams':
    case 'calldata':
      return simulateParams(id, spec, signal);
    default:
      throw new Error(`Unknown input type: ${spec.inputType}`);
  }
}

/**
 * Handle incoming messages.
 */
self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;

  switch (message.type) {
    case 'simulate': {
      const { id, spec } = message;
      const controller = new AbortController();
      activeSimulations.set(id, controller);

      try {
        const result = await runSimulation(id, spec, controller.signal);
        send({ type: 'result', id, result });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        send({ type: 'error', id, error: errorMessage });
      } finally {
        activeSimulations.delete(id);
      }
      break;
    }

    case 'cancel': {
      const controller = activeSimulations.get(message.id);
      if (controller) {
        controller.abort();
        activeSimulations.delete(message.id);
      }
      break;
    }
  }
};

// Signal that worker is ready
self.postMessage({ type: 'ready' });
