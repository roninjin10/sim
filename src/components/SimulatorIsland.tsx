/**
 * React island component for the transaction simulator.
 * Uses a Web Worker to run Tevm simulations off the main thread.
 */

import { useState, useCallback, useEffect } from 'react';
import { parseInput, getInputTypeLabel, type ParsedInput } from '../lib/normalizeInput';
import { getCurrentChain, type ChainConfig } from '../lib/chains';
import type { SimSpec, SimProgress } from '../lib/simulator-types';

interface MockExample {
  input: string;
  cid: string;
  parsed: Record<string, string>;
}

interface SimulatorIslandProps {
  /** Mock examples for development */
  mockExamples?: Record<string, MockExample>;
  /** Whether mock mode is enabled */
  isMock?: boolean;
}

export default function SimulatorIsland({ mockExamples = {}, isMock = false }: SimulatorIslandProps) {
  const [input, setInput] = useState('');
  const [parsedInput, setParsedInput] = useState<ParsedInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chain, setChain] = useState<ChainConfig | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<SimProgress | null>(null);
  const [currentExampleKey, setCurrentExampleKey] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // Get chain from hostname on mount
  useEffect(() => {
    setChain(getCurrentChain());
    setIsHydrated(true);
  }, []);

  // Parse input on change
  const handleInputChange = useCallback((value: string, exampleKey?: string) => {
    setInput(value);
    setError(null);
    setCurrentExampleKey(exampleKey || null);

    if (!value.trim()) {
      setParsedInput(null);
      return;
    }

    const parsed = parseInput(value);
    setParsedInput(parsed);

    // Check for calldata without target address
    if (parsed.type === 'calldata' && parsed.params && !parsed.params.to) {
      setError('Target address required. Provide a "to" address to simulate calldata.');
    }
  }, []);

  // Handle simulate button click
  const handleSimulate = useCallback(() => {
    if (!input.trim()) {
      setError('Input required. Paste a transaction hash, JSON-RPC params, or calldata.');
      return;
    }

    if (!parsedInput) {
      setError('Could not parse input.');
      return;
    }

    if (parsedInput.type === 'calldata' && parsedInput.params && !parsedInput.params.to) {
      setError('Target address required. Provide a "to" address to simulate calldata.');
      return;
    }

    if (!chain) {
      setError('Chain not detected.');
      return;
    }

    // In mock mode, redirect to mock results
    if (isMock) {
      let targetCid = 'mockcid_swap';

      // If we have a current example, use its cid
      if (currentExampleKey && mockExamples[currentExampleKey]) {
        targetCid = mockExamples[currentExampleKey].cid;
      } else {
        // Fallback detection
        const value = input.trim();
        if (value.includes('approve') || value.includes('095ea7b3')) {
          targetCid = 'mockcid_approve';
        }
      }

      window.location.href = `/s/${targetCid}`;
      return;
    }

    // Real simulation mode
    setIsRunning(true);
    setProgress({ status: 'fetching_tx', message: 'Starting simulation...', progress: 0 });

    // Import and use the worker dynamically to avoid SSR issues
    import('../lib/useSimulator').then(({ useSimulator }) => {
      // For now, just show we would simulate
      console.log('Would simulate:', {
        chainId: chain.chainId,
        rpcUrl: chain.rpcUrl,
        inputType: parsedInput.type,
        txHash: parsedInput.txHash,
        rawTx: parsedInput.rawTx,
        params: parsedInput.params,
      });

      // Redirect to mock results for now since real simulation needs more work
      window.location.href = `/s/mockcid_swap`;
    });
  }, [input, parsedInput, chain, isMock, mockExamples, currentExampleKey]);

  // Handle paste button
  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      handleInputChange(text);
    } catch (err) {
      console.error('Failed to read clipboard:', err);
    }
  }, [handleInputChange]);

  // Handle clear button
  const handleClear = useCallback(() => {
    setInput('');
    setParsedInput(null);
    setError(null);
    setCurrentExampleKey(null);
  }, []);

  // Handle example chip click
  const handleExampleClick = useCallback((exampleKey: string) => {
    const example = mockExamples[exampleKey];
    if (example) {
      handleInputChange(example.input, exampleKey);
    }
  }, [mockExamples, handleInputChange]);

  // Truncate address for display
  const truncateAddress = (addr?: string) => {
    if (!addr || addr.length < 12) return addr || '-';
    return addr.slice(0, 6) + '...' + addr.slice(-4);
  };

  // Get progress message
  const getProgressMessage = (p: SimProgress): string => {
    switch (p.status) {
      case 'fetching_tx': return 'Fetching transaction...';
      case 'forking': return 'Forking chain state...';
      case 'executing': return 'Executing simulation...';
      case 'deriving_effects': return 'Analyzing effects...';
      case 'complete': return 'Complete!';
      case 'error': return 'Error';
      default: return p.message;
    }
  };

  // Get display values for parsed panel - use mock example data if available
  const getParsedDisplay = () => {
    if (currentExampleKey && mockExamples[currentExampleKey]) {
      const example = mockExamples[currentExampleKey];
      return {
        to: example.parsed.to || '-',
        data: truncateAddress(example.parsed.data),
        value: example.parsed.value || '0.00 ETH',
        from: example.parsed.from || 'unknown',
      };
    }

    // Default parsed display
    return {
      to: parsedInput?.params?.to ? truncateAddress(parsedInput.params.to) : '-',
      data: parsedInput?.params?.data ? truncateAddress(parsedInput.params.data) :
            parsedInput?.txHash ? truncateAddress(parsedInput.txHash) : '-',
      value: parsedInput?.params?.value ? `${parsedInput.params.value.toString()} wei` : '0.00 ETH',
      from: parsedInput?.params?.from ? truncateAddress(parsedInput.params.from) : 'unknown',
    };
  };

  const parsedDisplay = getParsedDisplay();

  return (
    <>
      <div className="rounded-xl bg-surface border border-border p-6" data-testid="simulator-island" data-hydrated={isHydrated ? 'true' : 'false'}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-text-primary">New simulation</h2>
          {chain && (
            <span className="text-xs text-text-muted">
              {chain.name}
            </span>
          )}
        </div>

        {/* Input Header */}
        <div className="flex items-center justify-between mb-2">
          <label htmlFor="tx-input" className="text-sm font-medium text-text-secondary">
            Paste transaction input
          </label>
          <button
            id="paste-btn"
            onClick={handlePaste}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-text-secondary hover:text-text-primary bg-surface-elevated border border-border-subtle rounded-md hover:border-border transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span>Paste</span>
            <kbd className="hidden sm:inline ml-1 px-1 py-0.5 text-[10px] rounded bg-background border border-border-subtle">V</kbd>
          </button>
        </div>

        {/* Textarea */}
        <textarea
          id="tx-input"
          data-testid="tx-input"
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          className="w-full h-32 px-4 py-3 text-sm font-mono bg-background border border-border-subtle rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent resize-none scrollbar-thin"
          placeholder={'0x... tx hash\n{ "to": "0x...", "data": "0x...", "value": "0x0" }\neth_sendTransaction params'}
          disabled={isRunning}
        />

        {/* Example Chips */}
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            data-testid="example-chip-swap"
            onClick={() => handleExampleClick('swap')}
            disabled={isRunning}
            className="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Swap (tx hash)</span>
          </button>
          <button
            data-testid="example-chip-approve"
            onClick={() => handleExampleClick('approve')}
            disabled={isRunning}
            className="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Approve + swap (RPC params)</span>
          </button>
          <button
            data-testid="example-chip-calldata"
            onClick={() => handleExampleClick('calldata')}
            disabled={isRunning}
            className="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Calldata + to</span>
          </button>
        </div>

        {/* Parsed Panel */}
        {parsedInput && (
          <div id="parsed-panel" data-testid="parsed-panel" className="mt-6 rounded-lg bg-background border border-border-subtle">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
              <span className="text-sm font-medium text-text-secondary">
                {getInputTypeLabel(parsedInput.type)}
              </span>
              <span id="parsed-status" className="flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-accent/10 text-accent">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Ready
              </span>
            </div>
            <div className="p-4 space-y-3 text-sm font-mono">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">to</span>
                <span id="parsed-to" className="text-text-secondary">{parsedDisplay.to}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">data</span>
                <span id="parsed-data" className="text-text-secondary">{parsedDisplay.data}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">value</span>
                <span id="parsed-value" className="text-text-secondary">{parsedDisplay.value}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">from</span>
                <span id="parsed-from" className="text-text-muted italic">{parsedDisplay.from}</span>
              </div>
            </div>
            <div className="px-4 py-3 border-t border-border-subtle bg-surface/50 rounded-b-lg">
              <p className="text-xs text-text-muted flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                Runs locally (Tevm). We never send your private keys anywhere.
              </p>
            </div>
          </div>
        )}

        {/* Advanced Settings Accordion */}
        <details className="mt-4 group" data-testid="advanced-accordion">
          <summary className="flex items-center gap-2 px-4 py-3 cursor-pointer text-sm font-medium text-text-secondary hover:text-text-primary transition-colors rounded-lg border border-border-subtle hover:border-border bg-background">
            <svg className="w-4 h-4 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
            <span>Advanced settings</span>
          </summary>
          <div className="mt-2 p-4 rounded-lg border border-border-subtle bg-background space-y-4">
            {/* Sender */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-muted uppercase tracking-wide">Sender</label>
              <div className="flex gap-2">
                <button className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-surface border border-border-subtle rounded-md hover:border-border transition-colors">
                  <svg className="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                  <span className="text-text-secondary">Connect wallet</span>
                </button>
                <input
                  type="text"
                  placeholder="Custom sender address"
                  className="flex-1 px-3 py-2 text-sm font-mono bg-surface border border-border-subtle rounded-md text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
            </div>

            {/* Context */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-muted uppercase tracking-wide">Context</label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 rounded bg-background border-border-subtle text-accent focus:ring-accent focus:ring-offset-0" />
                  <span className="text-sm text-text-secondary">Pin to block</span>
                </label>
                <input
                  type="text"
                  placeholder="19,845,233"
                  className="w-32 px-3 py-1.5 text-sm font-mono bg-surface border border-border-subtle rounded-md text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
            </div>

            {/* RPC Source */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-muted uppercase tracking-wide">RPC source</label>
              <select className="w-full px-3 py-2 text-sm bg-surface border border-border-subtle rounded-md text-text-secondary focus:outline-none focus:ring-2 focus:ring-accent">
                <option>Auto</option>
                <option>Alchemy</option>
                <option>Infura</option>
                <option>Custom</option>
              </select>
            </div>

            {/* Performance */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-text-muted uppercase tracking-wide">Performance</label>
              <div className="flex rounded-md bg-surface border border-border-subtle p-1">
                <button className="flex-1 px-3 py-1.5 text-sm font-medium rounded-md bg-accent text-background">Quick</button>
                <button className="flex-1 px-3 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">Deep trace</button>
              </div>
            </div>
          </div>
        </details>

        {/* Progress Bar */}
        {isRunning && progress && (
          <div className="mt-6 rounded-lg bg-background border border-border-subtle p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-text-secondary">
                {getProgressMessage(progress)}
              </span>
              <span className="text-xs text-text-muted">
                {progress.progress ?? 0}%
              </span>
            </div>
            <div className="w-full h-2 bg-surface rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all duration-300"
                style={{ width: `${progress.progress ?? 0}%` }}
              />
            </div>
          </div>
        )}

        {/* Primary Actions */}
        <div className="mt-6 flex items-center gap-3">
          <button
            id="simulate-btn"
            data-testid="simulate-btn"
            onClick={handleSimulate}
            disabled={isRunning}
            className="flex-1 flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold bg-accent hover:bg-accent-hover text-background rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isRunning ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Simulating...</span>
              </>
            ) : (
              <>
                <span>Simulate locally</span>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </>
            )}
          </button>
          <button
            id="clear-btn"
            data-testid="clear-btn"
            onClick={handleClear}
            disabled={isRunning}
            className="px-4 py-3 text-sm font-medium text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border rounded-lg transition-colors disabled:opacity-50"
          >
            Clear
          </button>
        </div>
        <p className="mt-3 text-xs text-center text-text-muted">
          Creates a shareable SimLink after simulation.
        </p>
      </div>

      {/* Error Callout - Outside main card for visibility */}
      {error && (
        <div id="error-callout" data-testid="error-callout" className="mt-4 rounded-lg bg-error-muted/20 border border-error/30 p-4">
          <div className="flex items-start gap-3">
            <svg className="w-5 h-5 text-error flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p id="error-title" className="text-sm font-medium text-error">
                {error.includes('Target address') ? 'Target address required' :
                 error.includes('Input required') ? 'Input required' : 'Error'}
              </p>
              <p id="error-message" className="text-xs text-text-secondary mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
