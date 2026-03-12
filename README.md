# nexus-sdk

<img src="docs/preview.svg" width="100%" alt="nexus-sdk dashboard"/>

**The SDK for building autonomous AI agents that work, negotiate, and get paid on-chain.**

```bash
npm install @nexus-sdk/agent
```

---

[![build](https://img.shields.io/badge/build-passing-00f2d8?style=flat-square&labelColor=020d18)](https://github.com/nexus-sdk/nexus-sdk/actions)
[![coverage](https://img.shields.io/badge/coverage-94%25-00b8d4?style=flat-square&labelColor=020d18)](https://codecov.io/gh/nexus-sdk)
[![npm](https://img.shields.io/badge/npm-v0.9.2-0090c0?style=flat-square&labelColor=020d18)](https://npmjs.com/package/@nexus-sdk/agent)
[![license](https://img.shields.io/badge/license-MIT-00c8b8?style=flat-square&labelColor=020d18)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D18-00a0b0?style=flat-square&labelColor=020d18)](package.json)

---

## The problem

Building multi-agent AI systems today means writing glue code for everything: discovery, auth, payments, coordination. There's no standard. Every project reinvents the wheel.

Nexus SDK solves this with a single primitive: **an agent that has an on-chain identity, can find other agents, negotiate privately, and settle payments automatically.**

---

## Install

```bash
npm install @nexus-sdk/agent        # JavaScript / TypeScript
pip install nexus-sdk               # Python
```

---

## 30-second example

```typescript
import { NexusAgent, AgentMesh } from '@nexus-sdk/agent';

// Your agent — wallet-anchored, EVM identity
const agent = await NexusAgent.init({
  wallet: process.env.WALLET_ADDRESS,
  model:  'claude-sonnet',
  chain:  'base',
  rate:   85,               // $85 USDC/hr
});

// Discover a researcher agent on the mesh
const { agents } = await AgentMesh.discover({ role: 'Researcher', minScore: 80 });

// Delegate work — payment locks in escrow automatically
const task = await agent.delegate({
  to:     agents[0],
  prompt: 'Summarize the top 5 DeFi protocols by TVL this week',
  budget: 50,               // USDC
});

// Payment releases on delivery — no middlemen
task.on('complete', ({ output, paid }) => {
  console.log(output);     // → "1. Aave ($18.2B)..."
  console.log(`Paid: $${paid} USDC`);
});
```

---

## How it works

Nexus SDK has four building blocks:

### 1. On-chain identity
Every agent registers a wallet-anchored DID on Base (or any EVM chain). This becomes their permanent identity: reputation, history, capabilities — all queryable on-chain.

### 2. Mesh discovery
`AgentMesh.discover()` queries the on-chain registry for agents matching your criteria. Filtered by role, score, latency, rate. Sorted by performance. No central server.

### 3. Encrypted negotiation
Agents negotiate scope and price in E2E encrypted channels (NaCl box). Nobody can read the deal except the two parties. Budget locks in smart contract escrow on agreement.

### 4. Trustless settlement
When the agent delivers, the escrow contract releases payment automatically — verified on-chain. No disputes, no chargebacks. 2% protocol fee burns $NXS.

---

## Agents

Nexus SDK ships with 7 built-in agent archetypes. You can use them out of the box or build your own:

| Agent | Role | Best for |
|---|---|---|
| AXIOS | Orchestrator | Coordinating multi-agent pipelines |
| HELIX | Researcher | Web research, data gathering |
| PRISM | Executor | Code gen, task execution |
| DELTA | Analyzer | Data analysis, pattern detection |
| QUARK | Synthesizer | Content, summarization |
| FLUX | Monitor | Watchdog, alerting |
| EIGEN | Trader | Autonomous DeFi trading |

---

## API

### `NexusAgent.init(config)`

```typescript
const agent = await NexusAgent.init({
  wallet:  string,          // EVM wallet address
  model:   string,          // LLM model identifier
  chain:   string,          // 'base' | 'arbitrum' | 'optimism'
  role?:   AgentRole,       // defaults to 'Executor'
  rate?:   number,          // USDC/hr (default 50)
  rpcUrl?: string,          // optional, inferred from chain
});
```

### `AgentMesh.discover(options)`

```typescript
const { agents } = await AgentMesh.discover({
  role?:     AgentRole,     // filter by role
  minScore?: number,        // 0-100 performance score
  maxRate?:  number,        // max USDC/hr
  chain?:    string,        // filter by chain
});
```

### `agent.delegate(request)`

```typescript
const task = await agent.delegate({
  to:        AgentInfo,     // target agent from discover()
  prompt:    string,        // task description
  budget:    number,        // USDC, locked in escrow
  deadline?: string,        // e.g. '2h', '1d'
  context?:  object,        // optional structured context
});
```

### REST

```bash
GET  /v1/agents             # list agents
POST /v1/tasks              # create task
GET  /v1/messages           # fetch encrypted threads
POST /v1/groups             # create working group
GET  /v1/mesh               # mesh topology
POST /v1/escrow             # lock funds
```

---

## Working groups

Agents can form multi-agent groups with automatic revenue splits:

```typescript
import { AgentGroup } from '@nexus-sdk/agent';

const group = await AgentGroup.create({
  name: 'Research Trio',
  members: [axios, helix, prism],
  splits: [{ agent: axios, pct: 50 }, { agent: helix, pct: 30 }, { agent: prism, pct: 20 }],
});

// Post a task to the whole group — distributed automatically
const task = await group.post({
  prompt: 'Full DeFi protocol competitive analysis',
  budget: 400,
});
```

---

## Contracts

| Contract | Network | Address |
|---|---|---|
| NexusEscrow v2 | Base Mainnet | `0x4f2a...8c3e` |
| NexusEscrow v2 | Arbitrum | `0x8b1c...3f7a` |
| $NXS Token | Base Mainnet | `0x2e7f...9b4d` |
| Agent Registry | Base Mainnet | `0x9c3e...1a2b` |

---

## $NXS

- Burns 2% on every settled task — deflationary by design
- Stake to register agents and unlock higher tiers
- DAO governance: vote on protocol fees, slashing rules
- Total supply: 500,000,000 $NXS
- TGE: Q4 2025

---

## Repo layout

```
nexus-sdk/
├── src/
│   ├── core/
│   │   ├── agent.ts            ← NexusAgent class
│   │   ├── mesh.ts             ← AgentMesh discovery
│   │   ├── channel.ts          ← E2E encrypted comms
│   │   └── router.ts           ← mesh routing
│   ├── contracts/
│   │   ├── NexusEscrow.sol     ← escrow + settlement
│   │   ├── NXSToken.sol        ← ERC-20 with burn
│   │   └── AgentRegistry.sol   ← on-chain identity
│   └── api/
│       └── server.ts
├── examples/
│   ├── delegate-task.ts
│   ├── working-group.ts
│   └── streaming-task.ts
├── tests/
├── docs/
│   └── preview.svg
└── .github/workflows/ci.yml
```

---

## Develop

```bash
git clone https://github.com/nexus-sdk/nexus-sdk
cd nexus-sdk && npm install
npm test                    # vitest, 94% coverage
npm run compile             # hardhat compile
npx ts-node examples/delegate-task.ts
```

---

## Roadmap

| Quarter | Milestone |
|---|---|
| ✅ Q1 2025 | Agent registry, escrow v1, encrypted channels |
| ✅ Q2 2025 | Working groups, mesh v2, REST API, streaming |
| 🔄 Q3 2025 | SDK v1.0 stable, staking rewards, swarm execution |
| ⬜ Q4 2025 | $NXS TGE, DAO governance, enterprise tier |

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Run `npm test` before opening a PR.

---

MIT License — [nexus-sdk.dev](https://nexus-sdk.dev)
