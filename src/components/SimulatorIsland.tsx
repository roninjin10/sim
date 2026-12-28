/**
 * Solid.js island component for the transaction simulator.
 * Uses a Web Worker to run Tevm simulations off the main thread.
 */

import { createMemo, createSignal, onMount, Show } from 'solid-js';
import { parseInput, getInputTypeLabel, type ParsedInput } from '../lib/normalizeInput';
import { getCurrentChain, type ChainConfig } from '../lib/chains';
import { buildSimulationSpec } from '../lib/simulationSpec';
import type { SimProgress } from '../lib/simulator-types';
import { serializeSpec } from '../lib/simulator-types';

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

export default function SimulatorIsland(props: SimulatorIslandProps) {
  const mockExamples = props.mockExamples ?? {};
  const isMock = props.isMock ?? false;

  const [input, setInput] = createSignal('');
  const [parsedInput, setParsedInput] = createSignal<ParsedInput | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [chain, setChain] = createSignal<ChainConfig | null>(null);
  const [isRunning, setIsRunning] = createSignal(false);
  const [progress, setProgress] = createSignal<SimProgress | null>(null);
  const [currentExampleKey, setCurrentExampleKey] = createSignal<string | null>(null);
  const [sender, setSender] = createSignal('');
  const [pinned, setPinned] = createSignal(false);
  const [block, setBlock] = createSignal('');
  const [trace, setTrace] = createSignal(false);
  const senderLocked = () => isMock || ['txHash', 'rawTx'].includes(parsedInput()?.type ?? '');
  const traceLocked = () => isMock || parsedInput()?.type === 'rawTx';
  const [isHydrated, setIsHydrated] = createSignal(false);

  // Get chain from hostname on mount
  onMount(() => {
    setChain(getCurrentChain());
    setIsHydrated(true);
  });

  // Parse input on change
  const handleInputChange = (value: string, exampleKey?: string) => {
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
    if (parsed?.type === 'calldata' && parsed.params && !parsed.params.to) {
      setError('Target address required. Provide a "to" address to simulate calldata.');
    }
  };

  // Handle simulate button click
  const handleSimulate = () => {
    if (!input().trim()) {
      setError('Input required. Paste a transaction hash, JSON-RPC params, or calldata.');
      return;
    }

    const parsed = parsedInput();
    if (!parsed) {
      setError('Invalid input. Enter a transaction hash, valid JSON transaction parameters, or a target address and calldata.');
      return;
    }

    if (parsed.type === 'calldata' && parsed.params && !parsed.params.to) {
      setError('Target address required. Provide a "to" address to simulate calldata.');
      return;
    }

    const currentChain = chain();
    if (!currentChain) {
      setError('Chain not detected.');
      return;
    }

    // In mock mode, redirect to mock results
    if (isMock) {
      let targetCid = 'mockcid_swap';

      // If we have a current example, use its cid
      const exampleKey = currentExampleKey();
      if (exampleKey && mockExamples[exampleKey]) {
        targetCid = mockExamples[exampleKey].cid;
      } else {
        // Fallback detection
        const value = input().trim();
        if (value.includes('approve') || value.includes('095ea7b3')) {
          targetCid = 'mockcid_approve';
        }
      }

      window.location.href = `/s/${targetCid}`;
      return;
    }

    const result = buildSimulationSpec(parsed, currentChain, {
      sender: sender(),
      pinned: pinned(),
      block: block(),
      trace: trace(),
    });
    if ('error' in result) {
      setError(result.error);
      return;
    }
    window.location.href = `/s/${serializeSpec(result.spec)}`;
  };

  // Handle paste button
  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      handleInputChange(text);
    } catch (err) {
      console.error('Failed to read clipboard:', err);
    }
  };

  // Handle clear button
  const handleClear = () => {
    setInput('');
    setParsedInput(null);
    setError(null);
    setCurrentExampleKey(null);
    setSender('');
    setPinned(false);
    setBlock('');
    setTrace(false);
  };

  // Handle example chip click
  const handleExampleClick = (exampleKey: string) => {
    const example = mockExamples[exampleKey];
    if (example) {
      handleInputChange(example.input, exampleKey);
    }
  };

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
  const display = createMemo(() => {
    const exampleKey = currentExampleKey();
    if (exampleKey && mockExamples[exampleKey]) {
      const example = mockExamples[exampleKey];
      return {
        to: truncateAddress(example.parsed.to),
        data: truncateAddress(example.parsed.data),
        value: example.parsed.value || '0.00 ETH',
        from: example.parsed.from || 'unknown',
      };
    }

    const parsed = parsedInput();
    // Default parsed display
    return {
      to: parsed?.params?.to ? truncateAddress(parsed.params.to) : '-',
      data: parsed?.params?.data ? truncateAddress(parsed.params.data) :
            parsed?.txHash ? truncateAddress(parsed.txHash) : '-',
      value: parsed?.params?.value ? `${parsed.params.value.toString()} wei` : '0.00 ETH',
      from: parsed?.params?.from ? truncateAddress(parsed.params.from) : 'unknown',
    };
  });

  return (
    <>
      <div class="rounded-xl bg-surface border border-border p-6" data-testid="simulator-island" data-hydrated={isHydrated() ? 'true' : 'false'}>
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-semibold text-text-primary">New simulation</h2>
          <Show when={chain()}>
            <span class="text-xs text-text-muted">
              {chain()!.name}
            </span>
          </Show>
        </div>

        {/* Input Header */}
        <div class="flex items-center justify-between mb-2">
          <label for="tx-input" class="text-sm font-medium text-text-secondary">
            Paste transaction input
          </label>
          <button
            id="paste-btn"
            onClick={handlePaste}
            class="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-text-secondary hover:text-text-primary bg-surface-elevated border border-border-subtle rounded-md hover:border-border transition-colors"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span>Paste</span>
            <kbd class="hidden sm:inline ml-1 px-1 py-0.5 text-[10px] rounded bg-background border border-border-subtle">V</kbd>
          </button>
        </div>

        {/* Textarea */}
        <textarea
          id="tx-input"
          data-testid="tx-input"
          value={input()}
          onInput={(e) => handleInputChange(e.currentTarget.value)}
          class="w-full h-32 px-4 py-3 text-sm font-mono bg-background border border-border-subtle rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent resize-none scrollbar-thin"
          placeholder={'0x... tx hash\n{ "to": "0x...", "data": "0x...", "value": "0x0" }\neth_sendTransaction params'}
          disabled={isRunning()}
        />

        {/* Example Chips */}
        <div class="flex flex-wrap gap-2 mt-3">
          <button
            data-testid="example-chip-swap"
            onClick={() => handleExampleClick('swap')}
            disabled={isRunning()}
            class="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Swap (tx hash)</span>
          </button>
          <button
            data-testid="example-chip-approve"
            onClick={() => handleExampleClick('approve')}
            disabled={isRunning()}
            class="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Approve + swap (RPC params)</span>
          </button>
          <button
            data-testid="example-chip-calldata"
            onClick={() => handleExampleClick('calldata')}
            disabled={isRunning()}
            class="example-chip flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-text-secondary bg-background border border-border-subtle rounded-md hover:border-border hover:text-text-primary transition-colors disabled:opacity-50"
          >
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
            </svg>
            <span>Calldata + to</span>
          </button>
        </div>

        {/* Parsed Panel */}
        <Show when={parsedInput()?.type === 'calldata' && !parsedInput()?.params?.to ? null : parsedInput()}>
          {(parsed) => {
            return (
              <div id="parsed-panel" data-testid="parsed-panel" class="mt-6 rounded-lg bg-background border border-border-subtle">
                <div class="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
                  <span class="text-sm font-medium text-text-secondary">
                    {getInputTypeLabel(parsed().type)}
                  </span>
                  <span id="parsed-status" class="flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-full bg-accent/10 text-accent">
                    <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    Ready
                  </span>
                </div>
                <div class="p-4 space-y-3 text-sm font-mono">
                  <div class="flex items-center justify-between">
                    <span class="text-text-muted">to</span>
                    <span id="parsed-to" class="text-text-secondary">{display().to}</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-text-muted">data</span>
                    <span id="parsed-data" class="text-text-secondary">{display().data}</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-text-muted">value</span>
                    <span id="parsed-value" class="text-text-secondary">{display().value}</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-text-muted">from</span>
                    <span id="parsed-from" class="text-text-muted italic">{!senderLocked() && sender().trim() ? truncateAddress(sender().trim()) : display().from}</span>
                  </div>
                </div>
                <div class="px-4 py-3 border-t border-border-subtle bg-surface/50 rounded-b-lg">
                  <p class="text-xs text-text-muted flex items-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                    Runs locally (Tevm). We never send your private keys anywhere.
                  </p>
                </div>
              </div>
            );
          }}
        </Show>

        {/* Advanced Settings Accordion */}
        <details class="mt-4 group" data-testid="advanced-accordion">
          <summary class="flex items-center gap-2 px-4 py-3 cursor-pointer text-sm font-medium text-text-secondary hover:text-text-primary transition-colors rounded-lg border border-border-subtle hover:border-border bg-background">
            <svg class="w-4 h-4 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
            <span>Advanced settings</span>
          </summary>
          <div class="mt-2 p-4 rounded-lg border border-border-subtle bg-background space-y-4">
            <Show when={isMock}>
              <p class="text-sm text-text-secondary">Example reports use fixed settings. Overrides are unavailable in mock mode.</p>
            </Show>
            <div class="space-y-2">
              <label for="sender" class="text-xs font-medium text-text-secondary uppercase tracking-wide">Sender</label>
              <input
                id="sender"
                data-testid="custom-sender"
                type="text"
                placeholder="Custom sender address"
                value={senderLocked() ? '' : sender()}
                disabled={senderLocked()}
                onInput={(e) => { setSender(e.currentTarget.value); setError(null); }}
                class="w-full px-3 py-2 text-sm font-mono bg-surface border border-border-subtle rounded-md text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
              />
              <p class="text-xs text-text-muted">Only JSON transactions and calldata support a sender override.</p>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  data-testid="pin-block"
                  disabled={isMock}
                  checked={pinned()}
                  onChange={(e) => { setPinned(e.currentTarget.checked); setError(null); }}
                  class="w-4 h-4 accent-accent"
                />
                <span class="text-sm text-text-secondary">Pin to block</span>
              </label>
              <input
                type="text"
                inputmode="numeric"
                aria-label="Block number"
                data-testid="block-number"
                placeholder="19,845,233"
                disabled={isMock || !pinned()}
                value={block()}
                onInput={(e) => { setBlock(e.currentTarget.value); setError(null); }}
                class="w-36 px-3 py-1.5 text-sm font-mono bg-surface border border-border-subtle rounded-md text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
              />
            </div>

            <div class="flex justify-between text-sm text-text-secondary">
              <span>RPC source</span>
              <span>{isMock ? 'Example data' : chain()?.rpcUrl.includes('alchemy') ? 'Alchemy' : 'Public RPC'}</span>
            </div>
            <label class="flex items-center gap-2 text-sm text-text-secondary">
              <input
                type="checkbox"
                data-testid="deep-trace"
                disabled={traceLocked()}
                checked={!traceLocked() && trace()}
                onChange={(e) => setTrace(e.currentTarget.checked)}
                class="w-4 h-4 accent-accent"
              />
              Deep trace
            </label>
            <Show when={parsedInput()?.type === 'rawTx'}>
              <p class="text-xs text-text-muted">Deep traces are unavailable for signed transactions.</p>
            </Show>
          </div>
        </details>

        {/* Progress Bar */}
        <Show when={isRunning() && progress()}>
          {(prog) => (
            <div class="mt-6 rounded-lg bg-background border border-border-subtle p-4">
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-medium text-text-secondary">
                  {getProgressMessage(prog())}
                </span>
                <span class="text-xs text-text-muted">
                  {prog().progress ?? 0}%
                </span>
              </div>
              <div class="w-full h-2 bg-surface rounded-full overflow-hidden">
                <div
                  class="h-full bg-accent transition-all duration-300"
                  style={{ width: `${prog().progress ?? 0}%` }}
                />
              </div>
            </div>
          )}
        </Show>

        {/* Primary Actions */}
        <div class="mt-6 flex items-center gap-3">
          <button
            id="simulate-btn"
            data-testid="simulate-btn"
            onClick={handleSimulate}
            disabled={isRunning()}
            class="flex-1 flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold bg-accent hover:bg-accent-hover text-background rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Show when={isRunning()} fallback={
              <>
                <span>Simulate locally</span>
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </>
            }>
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Simulating...</span>
            </Show>
          </button>
          <button
            id="clear-btn"
            data-testid="clear-btn"
            onClick={handleClear}
            disabled={isRunning()}
            class="px-4 py-3 text-sm font-medium text-text-secondary hover:text-text-primary border border-border-subtle hover:border-border rounded-lg transition-colors disabled:opacity-50"
          >
            Clear
          </button>
        </div>
        <p class="mt-3 text-xs text-center text-text-muted">
          Creates a shareable SimLink after simulation.
        </p>
      </div>

      {/* Error Callout - Outside main card for visibility */}
      <Show when={error()}>
        {(err) => (
          <div id="error-callout" role="alert" data-testid="error-callout" class="mt-4 rounded-lg bg-error-muted/20 border border-error/30 p-4">
            <div class="flex items-start gap-3">
              <svg class="w-5 h-5 text-error flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p id="error-title" class="text-sm font-medium text-error">
                  {err().includes('Target address') ? 'Target address required' :
                   err().includes('Input required') ? 'Input required' : 'Error'}
                </p>
                <p id="error-message" class="text-xs text-text-secondary mt-1">{err()}</p>
              </div>
            </div>
          </div>
        )}
      </Show>
    </>
  );
}
