/**
 * Primitive for using the simulator worker (Solid.js version).
 */

import { createSignal, onMount, onCleanup } from 'solid-js';
import type {
  SimSpec,
  SimResult,
  SimProgress,
  WorkerRequest,
  WorkerResponse,
} from './simulator-types';
import { generateSimId } from './simulator-types';

export interface UseSimulatorOptions {
  /** Called when simulation progress updates */
  onProgress?: (progress: SimProgress) => void;
  /** Called when simulation completes */
  onComplete?: (result: SimResult) => void;
  /** Called when simulation errors */
  onError?: (error: string) => void;
}

export interface UseSimulatorReturn {
  /** Start a simulation */
  simulate: (spec: SimSpec) => string;
  /** Cancel an active simulation */
  cancel: (id: string) => void;
  /** Whether a simulation is running */
  isRunning: () => boolean;
  /** Current progress */
  progress: () => SimProgress | null;
  /** Last result */
  result: () => SimResult | null;
  /** Last error */
  error: () => string | null;
}

/**
 * Solid.js primitive to use the simulator worker.
 */
export function useSimulator(
  options: UseSimulatorOptions = {}
): UseSimulatorReturn {
  const { onProgress, onComplete, onError } = options;

  // Signals for reactive state
  const [isRunning, setIsRunning] = createSignal(false);
  const [progress, setProgress] = createSignal<SimProgress | null>(null);
  const [result, setResult] = createSignal<SimResult | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  // Regular variables (persist in Solid without refs)
  let worker: Worker | null = null;
  let workerReady = false;
  let pendingRequest: WorkerRequest | null = null;
  let activeId: string | null = null;

  // Initialize worker on mount
  onMount(() => {
    worker = new Worker(
      new URL('../workers/simulator.worker.ts', import.meta.url),
      { type: 'module' }
    );

    worker.onmessage = (event: MessageEvent<WorkerResponse | { type: 'ready' }>) => {
      const message = event.data;

      if (message.type === 'ready') {
        workerReady = true;

        // If there's a pending request, send it now
        if (pendingRequest && worker) {
          worker.postMessage(pendingRequest);
          pendingRequest = null;
        }
        return;
      }

      // Only process messages for active simulation
      if ('id' in message && message.id !== activeId) {
        return;
      }

      switch (message.type) {
        case 'progress':
          setProgress(message.progress);
          onProgress?.(message.progress);
          break;

        case 'result':
          setResult(message.result);
          setIsRunning(false);
          setProgress(null);
          activeId = null;
          onComplete?.(message.result);
          break;

        case 'error':
          setError(message.error);
          setIsRunning(false);
          setProgress(null);
          activeId = null;
          onError?.(message.error);
          break;
      }
    };

    worker.onerror = (event) => {
      const errorMsg = event.message || 'Worker error';
      console.error('Simulator worker error:', errorMsg);
      setError(errorMsg);
      setIsRunning(false);
      onError?.(errorMsg);
    };
  });

  // Cleanup worker on unmount
  onCleanup(() => {
    worker?.terminate();
    workerReady = false;
  });

  const simulate = (spec: SimSpec): string => {
    if (!worker) {
      throw new Error('Worker not initialized');
    }

    const id = generateSimId();
    activeId = id;

    setIsRunning(true);
    setProgress(null);
    setResult(null);
    setError(null);

    const request: WorkerRequest = {
      type: 'simulate',
      id,
      spec,
    };

    // If worker is ready, send immediately; otherwise queue
    if (workerReady) {
      worker.postMessage(request);
    } else {
      pendingRequest = request;
    }

    return id;
  };

  const cancel = (id: string): void => {
    if (!worker) return;

    const request: WorkerRequest = {
      type: 'cancel',
      id,
    };

    worker.postMessage(request);

    if (activeId === id) {
      setIsRunning(false);
      setProgress(null);
      activeId = null;
    }
  };

  return {
    simulate,
    cancel,
    isRunning,
    progress,
    result,
    error,
  };
}
