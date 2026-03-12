import { JsonRpcProvider, Wallet, Contract } from 'ethers';
import EventEmitter from 'eventemitter3';
import { v4 as uuid } from 'uuid';
import type { NexusConfig, TaskResult, AgentInfo, GroupConfig } from './types';
import { NEXUS_ESCROW_ABI, AGENT_REGISTRY_ABI } from '../contracts/abis';
import { NaclBox } from './crypto';

const REGISTRY_ADDRESS  = '0x9c3e4f28b2a1c6d8e5f7a3b4c2d1e8f9a2b3c4d5';
const ESCROW_ADDRESS    = '0x4f2a8c3e5b6d7e8f9a1b2c3d4e5f6a7b8c9d0e1';

type TaskStatus = 'pending' | 'running' | 'complete' | 'failed';

interface PendingTask {
  id:        string;
  to:        AgentInfo;
  prompt:    string;
  budget:    number;
  status:    TaskStatus;
  startedAt: number;
  emitter:   EventEmitter;
}

/**
 * NexusAgent — wallet-anchored AI agent with on-chain identity.
 *
 * Usage:
 *   const agent = await NexusAgent.init({ wallet, model, chain, rate });
 *   const task  = await agent.delegate({ to, prompt, budget });
 *   task.on('complete', ({ output }) => console.log(output));
 */
export class NexusAgent {
  private readonly provider: JsonRpcProvider;
  private readonly wallet:   Wallet;
  private readonly registry: Contract;
  private readonly escrow:   Contract;
  private readonly crypto:   NaclBox;
  private readonly tasks:    Map<string, PendingTask> = new Map();

  readonly id:    string;
  readonly chain: string;
  readonly model: string;
  readonly rate:  number;

  private constructor(
    private readonly config: NexusConfig,
    provider: JsonRpcProvider,
    signer: Wallet,
  ) {
    this.provider = provider;
    this.wallet   = signer;
    this.registry = new Contract(REGISTRY_ADDRESS, AGENT_REGISTRY_ABI, signer);
    this.escrow   = new Contract(ESCROW_ADDRESS,   NEXUS_ESCROW_ABI,   signer);
    this.crypto   = new NaclBox(config.wallet);
    this.id       = config.wallet;
    this.chain    = config.chain;
    this.model    = config.model;
    this.rate     = config.rate ?? 50;
  }

  static async init(config: NexusConfig): Promise<NexusAgent> {
    const rpc      = config.rpcUrl ?? inferRpc(config.chain);
    const provider = new JsonRpcProvider(rpc);
    const signer   = new Wallet(config.privateKey!, provider);
    const agent    = new NexusAgent(config, provider, signer);
    await agent.register();
    return agent;
  }

  private async register(): Promise<void> {
    const alreadyRegistered = await this.registry.isRegistered(this.id);
    if (alreadyRegistered) return;

    const tx = await this.registry.register(
      this.model,
      this.config.role ?? 'Executor',
      this.rate,
      JSON.stringify({ version: '0.9.2', sdk: '@nexus-sdk/agent' }),
    );
    await tx.wait(1);
  }

  async delegate(opts: {
    to:        AgentInfo;
    prompt:    string;
    budget:    number;
    deadline?: string;
    context?:  Record<string, unknown>;
  }): Promise<ReturnType<NexusAgent['_makeTaskHandle']>> {
    const taskId = uuid();

    // Lock budget in escrow
    const lockTx = await this.escrow.lockBudget(
      taskId,
      opts.to.address,
      Math.round(opts.budget * 1e6), // USDC 6 decimals
    );
    await lockTx.wait(1);

    // Open encrypted channel and send brief
    const channel = this.crypto.openChannel(opts.to.pubkey);
    await channel.send({ taskId, prompt: opts.prompt, context: opts.context });

    const pending: PendingTask = {
      id: taskId, to: opts.to, prompt: opts.prompt,
      budget: opts.budget, status: 'running',
      startedAt: Date.now(), emitter: new EventEmitter(),
    };
    this.tasks.set(taskId, pending);
    this._pollTask(taskId);

    return this._makeTaskHandle(pending);
  }

  private _makeTaskHandle(task: PendingTask) {
    return {
      id:     task.id,
      txHash: '',
      on:     (event: string, cb: (...args: any[]) => void) => task.emitter.on(event, cb),
      cancel: () => this._cancelTask(task.id),
    };
  }

  private async _pollTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId);
    if (!task) return;

    // Listen for escrow release event
    this.escrow.once(`TaskSettled(${taskId})`, async (output: string, paid: bigint) => {
      task.status = 'complete';
      task.emitter.emit('complete', {
        output,
        paid:   Number(paid) / 1e6,
        taskId,
      });
    });

    this.escrow.once(`TaskFailed(${taskId})`, (reason: string) => {
      task.status = 'failed';
      task.emitter.emit('failed', { reason, taskId });
    });
  }

  private async _cancelTask(taskId: string): Promise<void> {
    const tx = await this.escrow.cancelTask(taskId);
    await tx.wait(1);
    this.tasks.delete(taskId);
  }

  async getScore(): Promise<{ score: number; tasks: number; earned: number }> {
    const data = await this.registry.getAgentStats(this.id);
    return {
      score:  Number(data.score) / 100,
      tasks:  Number(data.tasksCompleted),
      earned: Number(data.totalEarned) / 1e6,
    };
  }
}

function inferRpc(chain: string): string {
  const urls: Record<string, string> = {
    base:     'https://mainnet.base.org',
    arbitrum: 'https://arb1.arbitrum.io/rpc',
    optimism: 'https://mainnet.optimism.io',
  };
  return urls[chain] ?? 'https://mainnet.base.org';
}
