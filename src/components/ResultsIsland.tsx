/**
 * Solid.js island component for displaying simulation results.
 * Decodes the spec from URL and runs the simulation using the worker.
 */

import { createSignal, createEffect, onMount, Show, For, Switch, Match } from 'solid-js';
import { deserializeSpec, type SimSpec, type SimResult, type SimProgress } from '../lib/simulator-types';
import { useSimulator } from '../lib/useSimulator';
import { formatUnits, type Address } from 'viem';
import type { EffectsAnalysis, TokenTransfer, TokenApproval, Warning } from '../lib/effects';

interface ResultsIslandProps {
  /** Base64-encoded simulation spec from URL */
  encodedSpec: string;
  /** Chain name for display */
  chainName: string;
  /** Full SimLink URL */
  simLinkUrl: string;
}

type ViewState = 'loading' | 'running' | 'success' | 'error';

export default function ResultsIsland(props: ResultsIslandProps) {
  const [viewState, setViewState] = createSignal<ViewState>('loading');
  const [spec, setSpec] = createSignal<SimSpec | null>(null);
  const [decodeError, setDecodeError] = createSignal<string | null>(null);
  const [activeTab, setActiveTab] = createSignal<'calls' | 'events' | 'raw'>('calls');
  const [copySuccess, setCopySuccess] = createSignal(false);

  // Simulation hook
  const { simulate, isRunning, progress, result, error } = useSimulator({
    onProgress: (p) => {
      console.log('Progress:', p);
    },
    onComplete: (r) => {
      console.log('Complete:', r);
      setViewState('success');
    },
    onError: (e) => {
      console.error('Error:', e);
      setViewState('error');
    },
  });

  // Decode spec on mount
  onMount(() => {
    try {
      const decoded = deserializeSpec(props.encodedSpec);
      setSpec(decoded);
    } catch (err) {
      console.error('Failed to decode spec:', err);
      setDecodeError(err instanceof Error ? err.message : 'Failed to decode simulation spec');
      setViewState('error');
    }
  });

  // Start simulation when spec is decoded
  createEffect(() => {
    const currentSpec = spec();
    if (currentSpec && viewState() === 'loading') {
      setViewState('running');
      simulate(currentSpec);
    }
  });

  // Copy SimLink handler
  const handleCopySimLink = async () => {
    try {
      await navigator.clipboard.writeText(props.simLinkUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  // Truncate address for display
  const truncateAddress = (addr: string) => {
    if (addr.length < 12) return addr;
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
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

  return (
    <Switch>
      {/* Loading / Running state */}
      <Match when={viewState() === 'loading' || viewState() === 'running'}>
        <div data-testid="loading-stepper" class="mt-6 rounded-xl bg-surface border border-border p-8">
          <div class="flex flex-col items-center justify-center">
            <svg class="w-8 h-8 text-accent animate-spin mb-4" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>

            <Show when={progress()} fallback={
              <p class="text-lg font-medium text-text-primary">
                Loading simulation...
              </p>
            }>
              {(prog) => (
                <>
                  <p class="text-lg font-medium text-text-primary mb-2">
                    {getProgressMessage(prog())}
                  </p>
                  <div class="w-64 h-2 bg-surface rounded-full overflow-hidden">
                    <div
                      class="h-full bg-accent transition-all duration-300"
                      style={{ width: `${prog().progress ?? 0}%` }}
                    />
                  </div>
                  <p class="mt-2 text-sm text-text-muted">
                    {prog().progress ?? 0}%
                  </p>
                </>
              )}
            </Show>

            <p class="mt-4 text-sm text-text-muted">
              RPC: {spec()?.rpcUrl?.includes('alchemy') ? 'Alchemy' : 'Public RPC'}
            </p>
          </div>
        </div>
      </Match>

      {/* Error state */}
      <Match when={viewState() === 'error' || decodeError() || error()}>
        <div data-testid="error-state" class="mt-6 rounded-xl bg-error/10 border border-error/30 p-8">
          <div class="flex flex-col items-center justify-center text-center">
            <svg class="w-12 h-12 text-error mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h2 class="text-xl font-semibold text-error mb-2">Simulation Failed</h2>
            <p class="text-text-secondary max-w-md">
              {decodeError() || error() || 'An unknown error occurred'}
            </p>
            <a
              href="/sim"
              class="mt-6 px-4 py-2 bg-accent hover:bg-accent-hover text-background rounded-lg font-medium transition-colors"
            >
              Try another simulation
            </a>
          </div>
        </div>
      </Match>

      {/* Success state - render results */}
      <Match when={viewState() === 'success' && result()}>
        {(res) => {
          const raw = () => res().raw;
          const effects = () => res().effects;
          const isSuccess = () => raw().success;

          // Calculate summary data
          const transfers = () => effects().effects.filter((e): e is TokenTransfer => e.type === 'token_transfer');
          const approvals = () => effects().effects.filter((e): e is TokenApproval => e.type === 'token_approval');
          const warnings = () => effects().warnings;

          return (
            <div id="main-content">
              {/* Header */}
              <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
                <div>
                  <a href="/sim" class="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-accent transition-colors mb-2">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                    </svg>
                    New simulation
                  </a>
                  <h1 class="text-2xl font-bold text-text-primary">
                    {spec()?.inputType === 'txHash' ? 'Transaction Simulation' : 'Call Simulation'}
                  </h1>
                  <p class="text-sm text-text-muted mt-1">
                    {props.chainName} &middot; Executed locally (Tevm)
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    data-testid="copy-simlink"
                    onClick={handleCopySimLink}
                    class="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-accent hover:bg-accent-hover text-background rounded-lg transition-colors"
                  >
                    <Show when={copySuccess()} fallback={
                      <>
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        Copy SimLink
                      </>
                    }>
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      Copied!
                    </Show>
                  </button>
                </div>
              </header>

              <dl data-testid="simulation-settings" class="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div class="lg:col-span-2">
                  <dt class="text-text-muted">Sender</dt>
                  <dd class="font-mono break-all">{res().spec.params?.from ?? res().fetchedTx?.from ?? 'Default sender'}</dd>
                </div>
                <div>
                  <dt class="text-text-muted">Fork block</dt>
                  <dd>{res().spec.forkBlockNumber?.toString() ?? (res().spec.inputType === 'txHash' ? 'Before transaction' : 'Latest')}</dd>
                </div>
                <div>
                  <dt class="text-text-muted">RPC source and trace</dt>
                  <dd>{res().spec.rpcUrl.includes('alchemy') ? 'Alchemy' : 'Public RPC'} &middot; {res().spec.createTrace ? 'Deep trace' : 'Quick'}</dd>
                </div>
              </dl>

              {/* Status Banner */}
              <div data-testid="status-banner" class="mt-6 rounded-xl bg-surface border border-border p-4">
                <div class="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
                  <div class="flex items-center gap-3">
                    <Show when={isSuccess()} fallback={
                      <div class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-error/10 border border-error/20">
                        <svg class="w-4 h-4 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span class="text-sm font-semibold text-error">Simulation: Reverted</span>
                      </div>
                    }>
                      <div class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-success/10 border border-success/20">
                        <svg class="w-4 h-4 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span class="text-sm font-semibold text-success">Simulation: Success</span>
                      </div>
                    </Show>
                    <span class="text-xs text-text-muted">Locally verified</span>
                  </div>

                  <div class="flex items-center gap-6 text-sm">
                    <div class="flex items-center gap-2">
                      <svg class="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                      </svg>
                      <span class="text-text-secondary">Gas used:</span>
                      <span class="font-mono text-text-primary">{raw().gasUsed.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <Show when={raw().error}>
                  <div class="mt-4 pt-4 border-t border-border-subtle">
                    <p class="text-sm text-error font-mono">{raw().error}</p>
                  </div>
                </Show>
              </div>

              {/* Summary Grid */}
              <div class="mt-6 grid lg:grid-cols-3 gap-4">
                {/* Net Effect Card */}
                <div data-testid="net-effect-card" class="lg:col-span-1 rounded-xl bg-surface border border-border p-5">
                  <h2 class="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Net Effect</h2>

                  <Show when={transfers().length > 0} fallback={
                    <p class="text-sm text-text-muted">No token transfers</p>
                  }>
                    <div class="space-y-2">
                      <For each={transfers()}>
                        {(transfer) => (
                          <div class="flex items-center justify-between text-sm">
                            <span class="text-text-muted font-mono">{truncateAddress(transfer.token)}</span>
                            <span class="font-mono text-text-primary">
                              {transfer.value.toString()}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>

                {/* Approvals Card */}
                <div data-testid="approvals-card" class="rounded-xl bg-surface border border-border p-5">
                  <h2 class="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Approvals</h2>

                  <Show when={approvals().length > 0} fallback={
                    <p class="text-sm text-text-muted">No approval changes</p>
                  }>
                    <div class="space-y-3">
                      <For each={approvals()}>
                        {(approval) => (
                          <div class="rounded-lg bg-background border border-border-subtle p-3">
                            <div class="flex items-center justify-between mb-2">
                              <span class="font-mono text-sm text-text-primary">{truncateAddress(approval.token)}</span>
                              <Show when={approval.isUnlimited}>
                                <span class="px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning border border-warning/20">
                                  Unlimited
                                </span>
                              </Show>
                            </div>
                            <div class="text-xs text-text-muted">
                              Spender: {truncateAddress(approval.spender)}
                            </div>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>

                {/* Warnings Card */}
                <div data-testid="warnings-card" class="rounded-xl bg-surface border border-border p-5">
                  <h2 class="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Warnings</h2>

                  <Show when={warnings().length > 0} fallback={
                    <p class="text-sm text-text-muted">No warnings</p>
                  }>
                    <div class="space-y-2">
                      <For each={warnings()}>
                        {(warning) => (
                          <div
                            class={`p-3 rounded-lg ${
                              warning.severity === 'critical'
                                ? 'bg-error/10 border border-error/20'
                                : warning.severity === 'warning'
                                ? 'bg-warning/10 border border-warning/20'
                                : 'bg-accent/10 border border-accent/20'
                            }`}
                          >
                            <p class={`text-sm font-medium ${
                              warning.severity === 'critical'
                                ? 'text-error'
                                : warning.severity === 'warning'
                                ? 'text-warning'
                                : 'text-accent'
                            }`}>
                              {warning.title}
                            </p>
                            <p class="text-xs text-text-muted mt-1">{warning.description}</p>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              </div>

              {/* Tabs */}
              <div class="mt-6">
                <div class="border-b border-border-subtle">
                  <nav class="flex gap-1">
                    <button
                      data-testid="tabs-calls"
                      onClick={() => setActiveTab('calls')}
                      class={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                        activeTab() === 'calls'
                          ? 'text-accent border-accent'
                          : 'text-text-secondary hover:text-text-primary border-transparent'
                      }`}
                    >
                      Calls
                    </button>
                    <button
                      data-testid="tabs-events"
                      onClick={() => setActiveTab('events')}
                      class={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                        activeTab() === 'events'
                          ? 'text-accent border-accent'
                          : 'text-text-secondary hover:text-text-primary border-transparent'
                      }`}
                    >
                      Events ({raw().logs.length})
                    </button>
                    <button
                      data-testid="tabs-raw"
                      onClick={() => setActiveTab('raw')}
                      class={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                        activeTab() === 'raw'
                          ? 'text-accent border-accent'
                          : 'text-text-secondary hover:text-text-primary border-transparent'
                      }`}
                    >
                      Raw
                    </button>
                  </nav>
                </div>

                {/* Tab Content */}
                <Show when={activeTab() === 'calls'}>
                  <div data-testid="call-tree" class="mt-4 rounded-xl bg-surface border border-border">
                    <div class="p-4 border-b border-border-subtle">
                      <h3 class="text-sm font-semibold text-text-primary">Call Details</h3>
                    </div>
                    <div class="p-4">
                      <Show when={spec()?.params?.to} fallback={
                        <Show when={spec()?.txHash} fallback={
                          <p class="text-sm text-text-muted">No call details available</p>
                        }>
                          <div class="text-sm font-mono">
                            <span class="text-text-muted">Transaction:</span>{' '}
                            <span class="text-text-primary">{spec()?.txHash}</span>
                          </div>
                        </Show>
                      }>
                        <div class="space-y-2 text-sm font-mono">
                          <div class="flex justify-between">
                            <span class="text-text-muted">To:</span>
                            <span class="text-text-primary">{spec()?.params?.to}</span>
                          </div>
                          <Show when={spec()?.params?.data}>
                            <div class="flex justify-between">
                              <span class="text-text-muted">Data:</span>
                              <span class="text-text-primary truncate max-w-xs">{spec()?.params?.data}</span>
                            </div>
                          </Show>
                          <Show when={spec()?.params?.value && spec()!.params!.value > 0n}>
                            <div class="flex justify-between">
                              <span class="text-text-muted">Value:</span>
                              <span class="text-text-primary">{formatUnits(spec()!.params!.value!, 18)} ETH</span>
                            </div>
                          </Show>
                        </div>
                      </Show>
                    </div>
                  </div>
                </Show>

                <Show when={activeTab() === 'events'}>
                  <div id="tab-events" class="mt-4 rounded-xl bg-surface border border-border">
                    <table class="w-full">
                      <thead class="border-b border-border-subtle">
                        <tr>
                          <th class="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Contract</th>
                          <th class="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Topic 0</th>
                          <th class="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Data</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-border-subtle">
                        <For each={raw().logs} fallback={
                          <tr>
                            <td colspan="3" class="px-4 py-8 text-center text-text-muted">No events emitted</td>
                          </tr>
                        }>
                          {(log) => (
                            <tr class="hover:bg-surface-elevated">
                              <td class="px-4 py-3 font-mono text-sm text-text-primary">{truncateAddress(log.address)}</td>
                              <td class="px-4 py-3 font-mono text-sm text-text-muted">{log.topics[0] ? truncateAddress(log.topics[0]) : '-'}</td>
                              <td class="px-4 py-3 font-mono text-sm text-text-muted truncate max-w-xs">{log.data || '-'}</td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                </Show>

                <Show when={activeTab() === 'raw'}>
                  <div id="tab-raw" class="mt-4 space-y-4">
                    <div data-testid="raw-artifact" class="rounded-xl bg-surface border border-border">
                      <div class="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
                        <h3 class="text-sm font-semibold text-text-primary">Simulation Spec</h3>
                      </div>
                      <pre class="p-4 text-sm font-mono text-text-secondary overflow-x-auto scrollbar-thin">
                        {JSON.stringify(spec(), (_, v) => typeof v === 'bigint' ? v.toString() : v, 2)}
                      </pre>
                    </div>

                    <div data-testid="raw-result" class="rounded-xl bg-surface border border-border">
                      <div class="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
                        <h3 class="text-sm font-semibold text-text-primary">Simulation Result</h3>
                      </div>
                      <pre class="p-4 text-sm font-mono text-text-secondary overflow-x-auto scrollbar-thin">
                        {JSON.stringify(
                          {
                            success: raw().success,
                            gasUsed: raw().gasUsed.toString(),
                            logsCount: raw().logs.length,
                            trace: raw().trace,
                            error: raw().error,
                            effects: effects(),
                          },
                          (_, v) => typeof v === 'bigint' ? v.toString() : v,
                          2
                        )}
                      </pre>
                    </div>
                  </div>
                </Show>
              </div>
            </div>
          );
        }}
      </Match>
    </Switch>
  );
}
