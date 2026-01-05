# CLAUDE.md

This file provides context for Claude Code when working on this project.

## Project Overview

**Tevm SimLinks** - An Ethereum transaction simulation tool that runs locally in the browser using Tevm. Users can paste transaction hashes, JSON-RPC params, or calldata to simulate transactions and generate shareable SimLinks.

## Tech Stack

- **Framework**: Astro 5
- **Styling**: Tailwind CSS v4 (via `@tailwindcss/vite` plugin)
- **Icons**: lucide-astro
- **Testing**: Playwright E2E
- **Design**: Dark premium UI theme (Linear/Vercel aesthetic)

## Project Structure

```
src/
├── components/
│   └── Header.astro           # Sticky header with logo, chain badge, nav links
├── fixtures/
│   └── mock-simulations.ts    # Mock data for deterministic testing
├── layouts/
│   └── BaseLayout.astro       # Base HTML layout with global styles
├── lib/
│   └── env.ts                 # Environment utilities (mock mode detection)
├── pages/
│   ├── index.astro            # Redirects to /sim
│   ├── sim.astro              # Create/paste transaction page
│   └── s/
│       └── [cid].astro        # Simulation results page
└── styles/
    └── global.css             # Tailwind config + custom theme colors

tests/
└── e2e/
    ├── sim.spec.ts            # Tests for /sim page
    └── results.spec.ts        # Tests for /s/[cid] page
```

## Pages

### `/sim` - Create/Paste Page
- Two-column layout: value props (left), action card (right)
- Transaction input with auto-detection
- Advanced settings accordion (sender, block pinning, RPC source, performance)
- Recent simulations list

### `/s/[cid]` - Results Page
- Status strip with simulation outcome
- Summary grid: Net Effect, Approvals, Warnings
- Tabbed details: Calls (call tree), Events, Raw JSON
- Loading and error state mockups

## Development

```bash
pnpm dev      # Start dev server
pnpm build    # Build for production
pnpm preview  # Preview production build
```

## Testing

### E2E Tests with Playwright

Tests run in mock mode for deterministic, fast execution without real RPC calls.

```bash
pnpm test:e2e          # Run all E2E tests
pnpm test:e2e:ui       # Run with Playwright UI
pnpm test:e2e:headed   # Run with visible browser
pnpm test:e2e:debug    # Run in debug mode
```

### Mock Mode

Set `PUBLIC_SIMLINKS_MOCK=1` to enable mock mode (automatically set in tests):
- Mock fixtures provide deterministic simulation data
- No real RPC calls or Tevm execution
- Fast loading with simulated delays

### Chain Detection

Chain is detected from hostname subdomain:
- `eth.localhost:4321` → Ethereum Mainnet
- `base.localhost:4321` → Base

### Test IDs

All interactive elements have `data-testid` attributes for stable test selectors:
- `/sim`: `tx-input`, `simulate-btn`, `clear-btn`, `example-chip-*`, `parsed-panel`, `error-callout`, `advanced-accordion`, `chain-badge`
- `/s/[cid]`: `loading-stepper`, `status-banner`, `copy-simlink`, `net-effect-card`, `approvals-card`, `warnings-card`, `tabs-*`, `call-tree`, `raw-*`

## Current State

This is currently a **UI mockup** with hardcoded data. No actual simulation logic is implemented yet. Mock CIDs available: `mockcid_swap`, `mockcid_approve`, `mockcid_failed`.

---

## Git Workflow Requirements

**IMPORTANT: Always commit and add a git note for any code change.**

### After making code changes:

1. **Stage and commit** with a descriptive message:
   ```bash
   git add -A && git commit -m "$(cat <<'EOF'
   <Short summary of changes>

   <Detailed description if needed>

   🤖 Generated with [Claude Code](https://claude.com/claude-code)

   Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>
   EOF
   )"
   ```

2. **Add a git note** with the original prompt or context that led to the changes:
   ```bash
   git notes add -m "<Original prompt or detailed context>"
   ```

3. **View git notes** on any commit:
   ```bash
   git notes show HEAD           # Current commit
   git notes show <commit-hash>  # Specific commit
   git log --show-notes          # Show notes in log
   ```

### Why git notes?

Git notes preserve the original prompts and context that led to code changes without cluttering the commit message. This makes it easy to understand the intent behind changes and reproduce or modify them later.

### Note: Pushing git notes

Git notes are stored in a separate ref and need to be pushed explicitly:
```bash
git push origin refs/notes/commits
```
