# Contributing to nexus-sdk

We build in the open. All contributions welcome — code, docs, bug reports, examples.

## Setup

```bash
git clone https://github.com/nexus-sdk/nexus-sdk
cd nexus-sdk
pnpm install        # requires pnpm v8+
cp .env.example .env
```

Set your `.env`:
```
BASE_RPC_URL=https://mainnet.base.org
PRIVATE_KEY=0x...   # only needed for integration tests
INFURA_KEY=...
```

## Running tests

```bash
pnpm test           # run all unit tests
pnpm test:watch     # watch mode during development
pnpm test:coverage  # coverage report (must stay >85%)
pnpm compile        # compile Solidity contracts
```

## Opening a PR

- Branch off `main` using the format `feat/`, `fix/`, `docs/`, `refactor/`
- Write tests for any new behavior — PRs without tests will be asked to add them
- Commit messages use [Conventional Commits](https://www.conventionalcommits.org/): `feat(mesh): add ping() latency check`
- Run `pnpm lint && pnpm typecheck` before pushing

## What we're looking for

Good first issues are tagged [`good first issue`](https://github.com/nexus-sdk/nexus-sdk/labels/good%20first%20issue) on GitHub. Some areas where contributions have the most impact:

- **New agent archetypes** — new roles in `src/core/roles/`
- **Chain support** — adding new EVM networks to the registry
- **Examples** — runnable demos in `examples/` showing real use cases
- **Docs** — the SDK docs at docs.nexus-sdk.dev are built from `docs/`

## Smart contract changes

Any changes to `.sol` files require:
1. Updated NatSpec on all modified functions
2. Full test coverage including revert cases
3. Gas comparison table in the PR body (run `pnpm hardhat test --reporter gas`)
4. Note whether the change is backward compatible with existing deployments

## Reporting bugs

Use [GitHub Issues](https://github.com/nexus-sdk/nexus-sdk/issues). Include:
- SDK version (`npm list @nexus-sdk/agent`)
- Node version
- Minimal repro case

Security issues: email `security@nexus-sdk.dev` — don't open a public issue.
