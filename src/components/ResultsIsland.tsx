/**
 * React island component for displaying simulation results.
 * Decodes the spec from URL and runs the simulation using the worker.
 */

import { useEffect, useState, useCallback } from 'react';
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

export default function ResultsIsland({ encodedSpec, chainName, simLinkUrl }: ResultsIslandProps) {
  const [viewState, setViewState] = useState<ViewState>('loading');
  const [spec, setSpec] = useState<SimSpec | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'calls' | 'events' | 'raw'>('calls');
  const [copySuccess, setCopySuccess] = useState(false);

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
  useEffect(() => {
    try {
      const decoded = deserializeSpec(encodedSpec);
      setSpec(decoded);
    } catch (err) {
      console.error('Failed to decode spec:', err);
      setDecodeError(err instanceof Error ? err.message : 'Failed to decode simulation spec');
      setViewState('error');
    }
  }, [encodedSpec]);

  // Start simulation when spec is decoded
  useEffect(() => {
    if (spec && viewState === 'loading') {
      setViewState('running');
      simulate(spec);
    }
  }, [spec, simulate, viewState]);

  // Copy SimLink handler
  const handleCopySimLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(simLinkUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }, [simLinkUrl]);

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

  // Loading / Running state
  if (viewState === 'loading' || viewState === 'running') {
    return (
      <div data-testid="loading-stepper" className="mt-6 rounded-xl bg-surface border border-border p-8">
        <div className="flex flex-col items-center justify-center">
          <svg className="w-8 h-8 text-accent animate-spin mb-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>

          {progress ? (
            <>
              <p className="text-lg font-medium text-text-primary mb-2">
                {getProgressMessage(progress)}
              </p>
              <div className="w-64 h-2 bg-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${progress.progress ?? 0}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-text-muted">
                {progress.progress ?? 0}%
              </p>
            </>
          ) : (
            <p className="text-lg font-medium text-text-primary">
              Loading simulation...
            </p>
          )}

          <p className="mt-4 text-sm text-text-muted">
            RPC: {spec?.rpcUrl?.includes('alchemy') ? 'Alchemy' : 'Public RPC'}
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (viewState === 'error' || decodeError || error) {
    return (
      <div data-testid="error-state" className="mt-6 rounded-xl bg-error/10 border border-error/30 p-8">
        <div className="flex flex-col items-center justify-center text-center">
          <svg className="w-12 h-12 text-error mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h2 className="text-xl font-semibold text-error mb-2">Simulation Failed</h2>
          <p className="text-text-secondary max-w-md">
            {decodeError || error || 'An unknown error occurred'}
          </p>
          <a
            href="/sim"
            className="mt-6 px-4 py-2 bg-accent hover:bg-accent-hover text-background rounded-lg font-medium transition-colors"
          >
            Try another simulation
          </a>
        </div>
      </div>
    );
  }

  // Success state - render results
  if (!result) {
    return null;
  }

  const { raw, effects } = result;
  const isSuccess = raw.success;

  // Calculate summary data
  const transfers = effects.effects.filter((e): e is TokenTransfer => e.type === 'token_transfer');
  const approvals = effects.effects.filter((e): e is TokenApproval => e.type === 'token_approval');
  const warnings = effects.warnings;

  return (
    <div id="main-content">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border-subtle">
        <div>
          <a href="/sim" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-accent transition-colors mb-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            New simulation
          </a>
          <h1 className="text-2xl font-bold text-text-primary">
            {spec?.inputType === 'txHash' ? 'Transaction Simulation' : 'Call Simulation'}
          </h1>
          <p className="text-sm text-text-muted mt-1">
            {chainName} &middot; Executed locally (Tevm)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            data-testid="copy-simlink"
            onClick={handleCopySimLink}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-accent hover:bg-accent-hover text-background rounded-lg transition-colors"
          >
            {copySuccess ? (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Copied!
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Copy SimLink
              </>
            )}
          </button>
        </div>
      </header>

      {/* Status Banner */}
      <div data-testid="status-banner" className="mt-6 rounded-xl bg-surface border border-border p-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
          <div className="flex items-center gap-3">
            {isSuccess ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-success/10 border border-success/20">
                <svg className="w-4 h-4 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-sm font-semibold text-success">Simulation: Success</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-error/10 border border-error/20">
                <svg className="w-4 h-4 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-sm font-semibold text-error">Simulation: Reverted</span>
              </div>
            )}
            <span className="text-xs text-text-muted">Locally verified</span>
          </div>

          <div className="flex items-center gap-6 text-sm">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
              </svg>
              <span className="text-text-secondary">Gas used:</span>
              <span className="font-mono text-text-primary">{raw.gasUsed.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {raw.error && (
          <div className="mt-4 pt-4 border-t border-border-subtle">
            <p className="text-sm text-error font-mono">{raw.error}</p>
          </div>
        )}
      </div>

      {/* Summary Grid */}
      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        {/* Net Effect Card */}
        <div data-testid="net-effect-card" className="lg:col-span-1 rounded-xl bg-surface border border-border p-5">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Net Effect</h2>

          {transfers.length > 0 ? (
            <div className="space-y-2">
              {transfers.map((transfer, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-text-muted font-mono">{truncateAddress(transfer.token)}</span>
                  <span className="font-mono text-text-primary">
                    {transfer.value.toString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted">No token transfers</p>
          )}
        </div>

        {/* Approvals Card */}
        <div data-testid="approvals-card" className="rounded-xl bg-surface border border-border p-5">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Approvals</h2>

          {approvals.length > 0 ? (
            <div className="space-y-3">
              {approvals.map((approval, i) => (
                <div key={i} className="rounded-lg bg-background border border-border-subtle p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-sm text-text-primary">{truncateAddress(approval.token)}</span>
                    {approval.isUnlimited && (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-warning/10 text-warning border border-warning/20">
                        Unlimited
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-text-muted">
                    Spender: {truncateAddress(approval.spender)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted">No approval changes</p>
          )}
        </div>

        {/* Warnings Card */}
        <div data-testid="warnings-card" className="rounded-xl bg-surface border border-border p-5">
          <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide mb-4">Warnings</h2>

          {warnings.length > 0 ? (
            <div className="space-y-2">
              {warnings.map((warning, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg ${
                    warning.severity === 'critical'
                      ? 'bg-error/10 border border-error/20'
                      : warning.severity === 'warning'
                      ? 'bg-warning/10 border border-warning/20'
                      : 'bg-accent/10 border border-accent/20'
                  }`}
                >
                  <p className={`text-sm font-medium ${
                    warning.severity === 'critical'
                      ? 'text-error'
                      : warning.severity === 'warning'
                      ? 'text-warning'
                      : 'text-accent'
                  }`}>
                    {warning.title}
                  </p>
                  <p className="text-xs text-text-muted mt-1">{warning.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted">No warnings</p>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6">
        <div className="border-b border-border-subtle">
          <nav className="flex gap-1">
            <button
              data-testid="tabs-calls"
              onClick={() => setActiveTab('calls')}
              className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'calls'
                  ? 'text-accent border-accent'
                  : 'text-text-secondary hover:text-text-primary border-transparent'
              }`}
            >
              Calls
            </button>
            <button
              data-testid="tabs-events"
              onClick={() => setActiveTab('events')}
              className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'events'
                  ? 'text-accent border-accent'
                  : 'text-text-secondary hover:text-text-primary border-transparent'
              }`}
            >
              Events ({raw.logs.length})
            </button>
            <button
              data-testid="tabs-raw"
              onClick={() => setActiveTab('raw')}
              className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
                activeTab === 'raw'
                  ? 'text-accent border-accent'
                  : 'text-text-secondary hover:text-text-primary border-transparent'
              }`}
            >
              Raw
            </button>
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === 'calls' && (
          <div data-testid="call-tree" className="mt-4 rounded-xl bg-surface border border-border">
            <div className="p-4 border-b border-border-subtle">
              <h3 className="text-sm font-semibold text-text-primary">Call Details</h3>
            </div>
            <div className="p-4">
              {spec?.params?.to ? (
                <div className="space-y-2 text-sm font-mono">
                  <div className="flex justify-between">
                    <span className="text-text-muted">To:</span>
                    <span className="text-text-primary">{spec.params.to}</span>
                  </div>
                  {spec.params.data && (
                    <div className="flex justify-between">
                      <span className="text-text-muted">Data:</span>
                      <span className="text-text-primary truncate max-w-xs">{spec.params.data}</span>
                    </div>
                  )}
                  {spec.params.value && spec.params.value > 0n && (
                    <div className="flex justify-between">
                      <span className="text-text-muted">Value:</span>
                      <span className="text-text-primary">{formatUnits(spec.params.value, 18)} ETH</span>
                    </div>
                  )}
                </div>
              ) : spec?.txHash ? (
                <div className="text-sm font-mono">
                  <span className="text-text-muted">Transaction:</span>{' '}
                  <span className="text-text-primary">{spec.txHash}</span>
                </div>
              ) : (
                <p className="text-sm text-text-muted">No call details available</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'events' && (
          <div id="tab-events" className="mt-4 rounded-xl bg-surface border border-border">
            <table className="w-full">
              <thead className="border-b border-border-subtle">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Contract</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Topic 0</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {raw.logs.map((log, i) => (
                  <tr key={i} className="hover:bg-surface-elevated">
                    <td className="px-4 py-3 font-mono text-sm text-text-primary">{truncateAddress(log.address)}</td>
                    <td className="px-4 py-3 font-mono text-sm text-text-muted">{log.topics[0] ? truncateAddress(log.topics[0]) : '-'}</td>
                    <td className="px-4 py-3 font-mono text-sm text-text-muted truncate max-w-xs">{log.data || '-'}</td>
                  </tr>
                ))}
                {raw.logs.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-text-muted">No events emitted</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'raw' && (
          <div id="tab-raw" className="mt-4 space-y-4">
            <div data-testid="raw-artifact" className="rounded-xl bg-surface border border-border">
              <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
                <h3 className="text-sm font-semibold text-text-primary">Simulation Spec</h3>
              </div>
              <pre className="p-4 text-sm font-mono text-text-secondary overflow-x-auto scrollbar-thin">
                {JSON.stringify(spec, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2)}
              </pre>
            </div>

            <div data-testid="raw-result" className="rounded-xl bg-surface border border-border">
              <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle">
                <h3 className="text-sm font-semibold text-text-primary">Simulation Result</h3>
              </div>
              <pre className="p-4 text-sm font-mono text-text-secondary overflow-x-auto scrollbar-thin">
                {JSON.stringify(
                  {
                    success: raw.success,
                    gasUsed: raw.gasUsed.toString(),
                    logsCount: raw.logs.length,
                    error: raw.error,
                    effects: effects,
                  },
                  (_, v) => typeof v === 'bigint' ? v.toString() : v,
                  2
                )}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
