# Tevm SimLinks - Product Requirements Document

## Overview

**Tevm SimLinks** is an Ethereum transaction simulation tool that runs entirely in the browser using [Tevm](https://tevm.sh). Users can simulate any transaction before signing, understand its effects, and share simulation results via shareable URLs called "SimLinks".

### Key Value Propositions

1. **Local Execution** - Simulations run in-browser via Web Workers, never sending private keys to any server
2. **Shareable Results** - Generate SimLinks that anyone can use to replay and verify simulations
3. **Human-Readable Effects** - Transform raw EVM execution into understandable token transfers, approvals, and warnings
4. **Multi-Chain Support** - Supports Ethereum Mainnet and Base (chain detection via hostname subdomain)

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Astro 5 (SSR via Cloudflare adapter) |
| UI Components | Solid.js islands |
| Styling | Tailwind CSS v4 |
| Simulation Engine | Tevm (in-browser EVM) |
| RPC Provider | Alchemy (key available via `PUBLIC_ALCHEMY_KEY`) |
| Deployment | Cloudflare Pages + Workers |
| Testing | Playwright E2E |
| Infrastructure | Terraform |

---

## Development Philosophy

### Mock-First Development

Features may be developed with mock data for rapid iteration, but **a feature is not considered complete until the mock is replaced with real implementation**.

**Current Status:**
- `/sim` page: Real simulation flow implemented
- `/s/[cid]` results page:
  - Mock CIDs (`mockcid_swap`, `mockcid_approve`, `mockcid_failed`) render static HTML for testing
  - Real encoded specs render via Solid.js island with live Tevm simulation

**Mock Mode:**
- Enable with `PUBLIC_SIMLINKS_MOCK=1` environment variable
- Used by Playwright tests for deterministic, fast execution
- Mock fixtures in `src/fixtures/mock-simulations.ts`

### RPC Configuration

An **Alchemy API key** is available for RPC calls:
- Environment variable: `PUBLIC_ALCHEMY_KEY`
- Configured in `.env` file
- Falls back to public RPC endpoints (llamarpc.com) if not set
- Used for forking chain state during simulations

---

## Pages & Routes

### `/sim` - Create Simulation Page

**Purpose:** Entry point for creating new simulations

**Features:**
- Transaction input textarea with auto-detection
- Supported input formats:
  - Transaction hash (0x...)
  - JSON-RPC params (`{ "to": "0x...", "data": "0x...", "value": "0x0" }`)
  - Raw calldata (requires separate "to" address)
- Parsed input preview panel showing detected parameters
- Example chips for quick testing
- Advanced settings accordion:
  - Custom sender address / wallet connection
  - Block pinning
  - RPC source selection
  - Performance mode (Quick vs Deep trace)
- Chain badge showing current network (from hostname)

**User Flow:**
1. User pastes transaction input
2. App parses and validates input
3. User clicks "Simulate locally"
4. App serializes spec to URL-safe format
5. User redirected to `/s/{encodedSpec}`

### `/s/[cid]` - Simulation Results Page

**Purpose:** Display simulation results and enable sharing

**Features:**
- Status banner (Success/Reverted)
- Gas usage display
- Summary cards:
  - **Net Effect** - Token transfers in/out
  - **Approvals** - Token approval changes with unlimited warnings
  - **Warnings** - Risk flags (unlimited approvals, delegatecalls, etc.)
- Tabbed details:
  - **Calls** - Internal call tree visualization
  - **Events** - Emitted log events
  - **Raw** - JSON artifacts for debugging
- Copy SimLink button
- Download/export options

**URL Schema:**
- Mock mode: `/s/mockcid_swap`, `/s/mockcid_approve`, `/s/mockcid_failed`
- Real mode: `/s/{base64-encoded-SimSpec}`

---

## Core Data Types

### SimSpec (Simulation Specification)

```typescript
interface SimSpec {
  chainId: number;           // 1 = Ethereum, 8453 = Base
  rpcUrl: string;            // RPC endpoint for forking
  inputType: 'txHash' | 'rawTx' | 'jsonRpcParams' | 'calldata';
  txHash?: string;           // For replaying existing transactions
  rawTx?: string;            // Signed transaction hex
  params?: {                 // For direct calls
    from?: Address;
    to?: Address;
    data?: Hex;
    value?: bigint;
    gas?: bigint;
  };
  forkBlockNumber?: bigint;  // Pin to specific block
  createTrace?: boolean;     // Enable deep tracing
}
```

### SimResult (Simulation Result)

```typescript
interface SimResult {
  id: string;
  spec: SimSpec;
  raw: {
    success: boolean;
    returnData?: Hex;
    gasUsed: bigint;
    logs: Log[];
    error?: string;
    createdAddress?: Address;
    trace?: CallTrace;
  };
  effects: {
    effects: Array<TokenTransfer | TokenApproval | NativeTransfer>;
    warnings: Array<Warning>;
    summary: string;
  };
  fetchedTx?: TransactionData;  // If input was txHash
  timestamp: number;
}
```

---

## Architecture

### Web Worker Simulation

Simulations run in a dedicated Web Worker (`src/workers/simulator.worker.ts`) to keep the UI responsive:

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────┐
│   Solid.js UI   │────▶│  useSimulator()  │────▶│   Worker    │
│   (main thread) │◀────│     (hook)       │◀────│   (Tevm)    │
└─────────────────┘     └──────────────────┘     └─────────────┘
                              │                        │
                              │   postMessage()        │   fetch()
                              ▼                        ▼
                        ┌──────────┐            ┌──────────┐
                        │ Progress │            │   RPC    │
                        │ Updates  │            │ (Alchemy)│
                        └──────────┘            └──────────┘
```

### Chain Detection

Chain is determined by hostname subdomain (no UI picker):
- `eth.tevm.sh`, `tevm.sh`, `localhost` → Ethereum Mainnet
- `base.tevm.sh`, `base.localhost` → Base

### URL Encoding

SimSpecs are serialized for URL sharing:
1. Convert to JSON (with bigint handling)
2. Compress with pako (gzip)
3. Encode as base64url

---

## Testing Strategy

### E2E Tests (Playwright)

**Mock Tests** (`pnpm test:e2e`):
- Run with `PUBLIC_SIMLINKS_MOCK=1`
- Use deterministic fixtures
- Fast execution, no RPC calls
- Config: `playwright.config.ts`

**Real Tests** (`pnpm test:e2e:real`):
- Run actual Tevm simulations
- Require `PUBLIC_ALCHEMY_KEY` in `.env`
- Longer timeouts (2 min per test)
- Config: `playwright.real.config.ts`

### Test IDs

All interactive elements have `data-testid` attributes:
- `/sim`: `tx-input`, `simulate-btn`, `parsed-panel`, `error-callout`, etc.
- `/s/[cid]`: `loading-stepper`, `status-banner`, `copy-simlink`, `net-effect-card`, etc.

---

## Deployment

### Infrastructure

- **Hosting:** Cloudflare Pages
- **Runtime:** Cloudflare Workers (SSR)
- **IaC:** Terraform (`infra/` directory)

### Deploy Commands

```bash
pnpm build                    # Build for production
cd infra && terraform apply   # Deploy to Cloudflare
```

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PUBLIC_ALCHEMY_KEY` | Yes (prod) | Alchemy API key for RPC |
| `PUBLIC_SIMLINKS_MOCK` | No | Set to "1" for mock mode |
| `CLOUDFLARE_API_TOKEN` | Deploy | Terraform deployment |
| `CLOUDFLARE_ACCOUNT_ID` | Deploy | Terraform deployment |

---

## Roadmap / Future Features

### Not Yet Implemented

1. **Wallet Connection** - Connect wallet as custom sender
2. **Block Pinning UI** - Pin simulation to specific block
3. **Deep Trace Mode** - Full call trace visualization
4. **Transaction Broadcast** - Sign and submit after simulation
5. **Historical Comparison** - Compare simulation vs actual execution
6. **Batch Simulations** - Simulate multiple transactions in sequence
7. **API Access** - Programmatic simulation API

### Known Limitations

- No support for custom RPC URLs (UI exists but not wired)
- Trace visualization is basic (no flame graph)
- Limited event decoding (raw topics only)
- No persistent storage for simulation history

---

## File Structure

```
src/
├── components/
│   ├── Header.astro           # Sticky header with nav
│   ├── SimulatorIsland.tsx    # Solid.js - simulation input form
│   └── ResultsIsland.tsx      # Solid.js - results display
├── fixtures/
│   └── mock-simulations.ts    # Mock data for testing
├── layouts/
│   └── BaseLayout.astro       # Base HTML layout
├── lib/
│   ├── chains.ts              # Chain configs (Ethereum, Base)
│   ├── effects.ts             # Log analysis & effect derivation
│   ├── env.ts                 # Environment utilities
│   ├── normalizeInput.ts      # Input parsing & detection
│   ├── simulator-types.ts     # Type definitions & serialization
│   └── useSimulator.ts        # Solid.js hook for worker communication
├── pages/
│   ├── index.astro            # Redirects to /sim
│   ├── sim.astro              # Create simulation page
│   └── s/[cid].astro          # Results page (dynamic)
├── styles/
│   └── global.css             # Tailwind + custom theme
└── workers/
    └── simulator.worker.ts    # Tevm simulation worker

infra/
├── main.tf                    # Terraform config
└── variables.tf               # Terraform variables

tests/e2e/
├── sim.spec.ts                # /sim page tests
├── results.spec.ts            # /s/[cid] page tests
└── real-simulation.spec.ts    # Real Tevm simulation tests
```

---

## Contributing

1. Features should be developed mock-first for rapid iteration
2. Replace mocks with real implementation before marking complete
3. All interactive elements need `data-testid` for E2E testing
4. Run both mock and real tests before submitting PRs
5. Follow existing code patterns (Solid.js for islands, Astro for pages)
