/**
 * Hook for using the simulator worker.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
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
  isRunning: boolean;
  /** Current progress */
  progress: SimProgress | null;
  /** Last result */
  result: SimResult | null;
  /** Last error */
  error: string | null;
}

/**
 * Hook to use the simulator worker.
 */
export function useSimulator(
  options: UseSimulatorOptions = {}
): UseSimulatorReturn {
  const { onProgress, onComplete, onError } = options;

  const workerRef = useRef<Worker | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<SimProgress | null>(null);
  const [result, setResult] = useState<SimResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);

  // Initialize worker
  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/simulator.worker.ts', import.meta.url),
      { type: 'module' }
    );

    worker.onmessage = (event: MessageEvent<WorkerResponse | { type: 'ready' }>) => {
      const message = event.data;

      if (message.type === 'ready') {
        return;
      }

      // Only process messages for active simulation
      if ('id' in message && message.id !== activeIdRef.current) {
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
          activeIdRef.current = null;
          onComplete?.(message.result);
          break;

        case 'error':
          setError(message.error);
          setIsRunning(false);
          setProgress(null);
          activeIdRef.current = null;
          onError?.(message.error);
          break;
      }
    };

    worker.onerror = (event) => {
      const errorMsg = event.message || 'Worker error';
      setError(errorMsg);
      setIsRunning(false);
      onError?.(errorMsg);
    };

    workerRef.current = worker;

    return () => {
      worker.terminate();
    };
  }, [onProgress, onComplete, onError]);

  const simulate = useCallback((spec: SimSpec): string => {
    const worker = workerRef.current;
    if (!worker) {
      throw new Error('Worker not initialized');
    }

    const id = generateSimId();
    activeIdRef.current = id;

    setIsRunning(true);
    setProgress(null);
    setResult(null);
    setError(null);

    const request: WorkerRequest = {
      type: 'simulate',
      id,
      spec,
    };

    worker.postMessage(request);

    return id;
  }, []);

  const cancel = useCallback((id: string): void => {
    const worker = workerRef.current;
    if (!worker) return;

    const request: WorkerRequest = {
      type: 'cancel',
      id,
    };

    worker.postMessage(request);

    if (activeIdRef.current === id) {
      setIsRunning(false);
      setProgress(null);
      activeIdRef.current = null;
    }
  }, []);

  return {
    simulate,
    cancel,
    isRunning,
    progress,
    result,
    error,
  };
}
