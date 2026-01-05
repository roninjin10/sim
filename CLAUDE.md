# CLAUDE.md

This file provides context for Claude Code when working on this project.

## Project Overview

**Tevm SimLinks** - An Ethereum transaction simulation tool that runs locally in the browser using Tevm. Users can paste transaction hashes, JSON-RPC params, or calldata to simulate transactions and generate shareable SimLinks.

## Tech Stack

- **Framework**: Astro 5
- **Styling**: Tailwind CSS v4 (via `@tailwindcss/vite` plugin)
- **Icons**: lucide-astro
- **Design**: Dark premium UI theme (Linear/Vercel aesthetic)

## Project Structure

```
src/
├── components/
│   └── Header.astro       # Sticky header with logo, Ethereum badge, nav links
├── layouts/
│   └── BaseLayout.astro   # Base HTML layout with global styles
├── pages/
│   ├── index.astro        # Redirects to /sim
│   ├── sim.astro          # Create/paste transaction page
│   └── s/
│       └── [cid].astro    # Simulation results page
└── styles/
    └── global.css         # Tailwind config + custom theme colors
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

## Current State

This is currently a **UI mockup** with hardcoded data. No actual simulation logic is implemented yet. The mock CID `bafybeigdyr3mockcid` is used for the results page.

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
