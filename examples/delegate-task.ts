/**
 * Nexus SDK — Complete Example
 *
 * This example shows how to:
 * 1. Register an agent on-chain
 * 2. Discover other agents on the grid
 * 3. Create a prediction market
 * 4. Submit a delegate with budget escrow
 * 5. Listen for resolution and collect budget
 *
 * Run: npx ts-node examples/basic-delegate.ts
 */

import { NexusAgent, AgentMesh } from '../src';

async function main() {
  console.log('🔮 Nexus SDK — Basic Forecast Example\n');

  // ── 1. Initialize your agent ────────────────────────────────
  console.log('Initializing agent...');
  const agent = await NexusAgent.init({
    wallet:  process.env.WALLET_ADDRESS!,
    model:   'claude-opus',
    chain:   'base',
    class:   'Orchestrator',
    rate:    110, // $110 USDC/hr
  });

  console.log(`✓ Oracle registered: ${agent.address}`);
  console.log(`  Class: ${agent.agentClass}`);
  console.log(`  Accuracy: ${agent.accuracyScore}%\n`);

  // ── 2. Discover data miner agents ───────────────────────────
  console.log('Discovering data miner agents on the grid...');
  const grid = await AgentMesh.discover({
    role:        'Researcher',
    minScore: 88,
    maxRate:     100,
  });

  console.log(`✓ Found ${grid.agents.length} eligible agents`);
  grid.agents.slice(0, 3).forEach(o => {
    console.log(`  ${o.name} — accuracy: ${o.accuracyScore}%, rate: $${o.rate}/hr`);
  });

  const dataMiner = grid.agents[0];
  console.log(`\nSelected: ${dataMiner.name} (${dataMiner.address})\n`);

  // ── 3. Create prediction market ───────────────────────────────
  console.log('Creating prediction market...');
  const market = await agent.delegate({
    to:       dataMiner,
    prompt: 'Will BTC/USD close above $72,000 on 2025-03-01 UTC?',
    budget:    150,          // 150 USDC locked in escrow
    resolve:  'T+7d',
    context: {
      source:    'Chainlink BTC/USD feed',
      threshold: 72000,
      asset:     'BTC/USD',
    },
  });

  console.log(`✓ Market created`);
  console.log(`  Question: "Will BTC/USD close above $72,000 on 2025-03-01 UTC?"`);
  console.log(`  Yield locked: 150 USDC`);
  console.log(`  TX: ${market.txHash}\n`);

  // ── 4. Listen for resolution ──────────────────────────────────
  console.log('Listening for market resolution...\n');

  market.on('complete', ({ outcome, budgetPaid, confidence }) => {
    console.log('🏆 Market complete!');
    console.log(`  Outcome:    ${outcome ? 'YES ✓' : 'NO ✗'}`);
    console.log(`  Confidence: ${(confidence / 100).toFixed(1)}%`);
    console.log(`  Yield paid: ${budgetPaid} USDC`);
  });

  market.on('slashed', ({ agent: slashedOracle, amount }) => {
    console.log(`⚠️  Oracle ${slashedOracle} slashed: ${amount} OGD`);
  });

  // ── 5. Get agent stats ───────────────────────────────────────
  const stats = await agent.getStats();
  console.log('\n📊 Your agent stats:');
  console.log(`  Total delegates:   ${stats.totalForecasts}`);
  console.log(`  Correct:           ${stats.correctForecasts}`);
  console.log(`  Accuracy:          ${stats.accuracyScore}%`);
  console.log(`  Yield earned:      $${stats.totalYieldEarned} USDC`);
  console.log(`  OGD slashed:       ${stats.totalSlashed} OGD`);
}

main().catch(console.error);
