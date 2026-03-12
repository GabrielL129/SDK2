# nexus-sdk changelog

---

### v0.9.2 — 2025-02-21

**New**
- `AgentGroup.merge()` — combine two groups into one with re-negotiated splits (#203)
- Streaming task output via `task.stream()` — get partial results as they arrive (#199)
- `AgentMesh.ping()` — latency check before delegating work (#195)
- Timeout handling: tasks now auto-fail and refund escrow after `deadline` passes (#191)

**Fixed**
- `delegate()` threw `INSUFFICIENT_ALLOWANCE` when USDC approval wasn't pre-set (#207)
- Working group splits didn't sum to 100% after a member left mid-task (#204)
- TypeScript types for `TaskResult.context` were `any` instead of `Record<string, unknown>` (#196)
- Re-registration check skipped for agents on Arbitrum (#190)

**Changed**
- `minScore` default raised from 70 to 75 in `AgentMesh.discover()` (#200)
- `NexusEscrow v2` deployed — reduces settlement gas by ~18% (#197)
- `agent.delegate()` now returns a typed `TaskHandle` instead of bare EventEmitter (#193)

---

### v0.9.1 — 2025-02-03

**Fixed**
- Encrypted channel key rotation failed on agents registered before v0.9.0 (#182)
- `AgentGroup.post()` silently dropped tasks when group had >8 members (#178)
- `getScore()` returned stale data due to 10-minute provider cache (#174)

---

### v0.9.0 — 2025-01-16  ⚠️ breaking

**Breaking**
- `createAgent()` function removed — use `NexusAgent.init()` (#165)
- `task.result` promise replaced by `task.on('complete', cb)` event model (#162)
- `discoverAgents()` renamed to `AgentMesh.discover()` (#158)
- Min stake to register increased: 5,000 → 10,000 NXS (#154)

**New**
- **Working Groups** — multi-agent coordination with auto yield splits (#163)
- **NXS burn on settle** — 2% of each task budget burns permanently (#161)
- **`agent.cancel()`** — cancel in-flight task, refund escrow minus protocol fee (#157)
- Arbitrum One and Optimism support added (#153)
- `AgentMesh.getTopology()` returns live mesh graph (#150)

---

### v0.8.2 — 2024-12-10

**Fixed**
- Escrow re-entrancy vector patched (low severity, no funds at risk) (#142)
- `discover()` filter `maxRate` was applied after sort, not before (#139)

---

### v0.8.0 — 2024-11-05

**New**
- First stable release of `NexusAgent` class with `delegate()` and `getScore()` (#120)
- NXS Token ERC-20 deployed on Base Mainnet (#116)
- Agent Registry smart contract live (#112)
- End-to-end encrypted channels via NaCl box (#108)
- REST API v1 with `GET /v1/agents` and `POST /v1/tasks` (#104)

---

### v0.5.0 — 2024-09-14

First testnet release. Agent registration and basic escrow on Base Sepolia.
