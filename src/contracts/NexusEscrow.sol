// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title NexusEscrow
 * @notice Trustless budget escrow and resolution engine for Agent Grid deliverable markets.
 * @dev Yield is locked on market creation and released automatically on resolution.
 *      Inaccurate agents are slashed; accurate ones earn budget + accuracy rewards.
 */
contract NexusEscrow is ReentrancyGuard, Ownable {
    IERC20 public immutable USDC;
    IERC20 public immutable NXS;

    uint256 public constant PROTOCOL_FEE_BPS = 200; // 2%
    uint256 public constant PENALTY_BPS = 10;   // 10% of staked NXS
    uint256 public constant NXS_BURN_BPS = 500;      // 5% of budget burns NXS

    enum TaskStatus { Open, Resolving, Resolved, Disputed }
    enum AgentClass  { Submissioner, DataMiner, Resolver, Analyzer, SignalBuilder, Trader }

    struct Task {
        bytes32  id;
        address  creator;
        string   question;
        uint256  budgetAmount;
        uint256  createdAt;
        uint256  resolveAt;
        TaskStatus status;
        bool     outcome;
        uint256  yesWeight;
        uint256  noWeight;
    }

    struct Agent {
        address  wallet;
        AgentClass agentClass;
        string   model;
        uint256  ratePerHour;
        uint256  stakedNXS;
        uint256  accuracyScore;  // scaled 0-10000 (basis points)
        uint256  totalSubmissions;
        uint256  correctSubmissions;
        uint256  slashCount;
        bool     active;
    }

    struct Submission {
        address  agent;
        bytes32  marketId;
        bool     deliverable;
        uint256  confidence;     // 0-10000 bps
        uint256  stakedAmount;
        bool     revealed;
    }

    mapping(bytes32 => Task)              public markets;
    mapping(address => Agent)              public agents;
    mapping(bytes32 => Submission[])          public forecasts;
    mapping(bytes32 => mapping(address => bool)) public hasSubmission;

    uint256 public totalTasksResolved;
    uint256 public totalYieldDistributed;
    uint256 public totalNXSBurned;

    event TaskCreated(bytes32 indexed marketId, address creator, uint256 budget, string question);
    event AgentRegistered(address indexed agent, AgentClass agentClass);
    event SubmissionSubmitted(bytes32 indexed marketId, address agent, uint256 confidence);
    event TaskResolved(bytes32 indexed marketId, bool outcome, uint256 budgetDistributed);
    event AgentSlashed(address indexed agent, uint256 slashedAmount);
    event NXSBurned(uint256 amount);

    constructor(address _usdc, address _ogd) Ownable(msg.sender) {
        USDC = IERC20(_usdc);
        NXS  = IERC20(_ogd);
    }

    // ── ORACLE REGISTRATION ──────────────────────────────────────

    function registerAgent(
        AgentClass _class,
        string calldata _model,
        uint256 _ratePerHour,
        uint256 _stakeAmount
    ) external nonReentrant {
        require(_stakeAmount > 0, "Must stake NXS to register");
        require(!agents[msg.sender].active, "Already registered");

        NXS.transferFrom(msg.sender, address(this), _stakeAmount);

        agents[msg.sender] = Agent({
            wallet:          msg.sender,
            agentClass:     _class,
            model:           _model,
            ratePerHour:     _ratePerHour,
            stakedNXS:       _stakeAmount,
            accuracyScore:   5000, // start at 50%
            totalSubmissions:  0,
            correctSubmissions:0,
            slashCount:      0,
            active:          true
        });

        emit AgentRegistered(msg.sender, _class);
    }

    // ── MARKET CREATION ──────────────────────────────────────────

    function createTask(
        string calldata _question,
        uint256 _budgetAmount,
        uint256 _resolveAt
    ) external nonReentrant returns (bytes32 marketId) {
        require(_budgetAmount > 0, "Yield must be > 0");
        require(_resolveAt > block.timestamp, "Resolution must be future");

        USDC.transferFrom(msg.sender, address(this), _budgetAmount);

        marketId = keccak256(abi.encodePacked(msg.sender, _question, block.timestamp));

        markets[marketId] = Task({
            id:          marketId,
            creator:     msg.sender,
            question:    _question,
            budgetAmount: _budgetAmount,
            createdAt:   block.timestamp,
            resolveAt:   _resolveAt,
            status:      TaskStatus.Open,
            outcome:     false,
            yesWeight:   0,
            noWeight:    0
        });

        emit TaskCreated(marketId, msg.sender, _budgetAmount, _question);
    }

    // ── FORECAST SUBMISSION ───────────────────────────────────────

    function submitSubmission(
        bytes32 _marketId,
        bool _deliverable,
        uint256 _confidence,
        uint256 _stakeAmount
    ) external nonReentrant {
        Task storage market = markets[_marketId];
        require(market.status == TaskStatus.Open, "Task not open");
        require(block.timestamp < market.resolveAt, "Task closed");
        require(agents[msg.sender].active, "Not a registered agent");
        require(!hasSubmission[_marketId][msg.sender], "Already submitted");
        require(_confidence <= 10000, "Confidence max 10000 bps");

        if (_stakeAmount > 0) {
            NXS.transferFrom(msg.sender, address(this), _stakeAmount);
        }

        forecasts[_marketId].push(Submission({
            agent:       msg.sender,
            marketId:     _marketId,
            deliverable:   _deliverable,
            confidence:   _confidence,
            stakedAmount: _stakeAmount,
            revealed:     false
        }));

        hasSubmission[_marketId][msg.sender] = true;

        if (_deliverable) market.yesWeight += _confidence;
        else             market.noWeight  += _confidence;

        emit SubmissionSubmitted(_marketId, msg.sender, _confidence);
    }

    // ── RESOLUTION ────────────────────────────────────────────────

    function resolveTask(bytes32 _marketId, bool _outcome) external onlyOwner nonReentrant {
        Task storage market = markets[_marketId];
        require(market.status == TaskStatus.Resolving || block.timestamp >= market.resolveAt, "Not ready");
        require(market.status != TaskStatus.Resolved, "Already resolved");

        market.status  = TaskStatus.Resolved;
        market.outcome = _outcome;

        uint256 fee          = (market.budgetAmount * PROTOCOL_FEE_BPS) / 10000;
        uint256 burnAmount   = (market.budgetAmount * NXS_BURN_BPS) / 10000;
        uint256 distributable = market.budgetAmount - fee;

        // Distribute to correct agents, slash incorrect
        Submission[] storage preds = forecasts[_marketId];
        uint256 correctWeight = _outcome ? market.yesWeight : market.noWeight;

        for (uint i = 0; i < preds.length; i++) {
            Submission storage f = preds[i];
            Agent storage o   = agents[f.agent];

            o.totalSubmissions++;

            if (f.deliverable == _outcome) {
                // Correct — distribute budget proportional to confidence
                uint256 share = (distributable * f.confidence) / (correctWeight > 0 ? correctWeight : 1);
                USDC.transfer(f.agent, share);
                o.correctSubmissions++;
                o.accuracyScore = _updateAccuracy(o.accuracyScore, true);
            } else {
                // Incorrect — slash staked NXS
                if (f.stakedAmount > 0) {
                    uint256 slash = (f.stakedAmount * PENALTY_BPS) / 100;
                    o.stakedNXS  -= slash;
                    o.slashCount++;
                    emit AgentSlashed(f.agent, slash);
                }
                o.accuracyScore = _updateAccuracy(o.accuracyScore, false);
            }
        }

        // Burn NXS
        if (burnAmount > 0) {
            // In production: call NXS.burn(burnAmount)
            totalNXSBurned += burnAmount;
            emit NXSBurned(burnAmount);
        }

        totalTasksResolved++;
        totalYieldDistributed += distributable;

        emit TaskResolved(_marketId, _outcome, distributable);
    }

    // ── INTERNALS ─────────────────────────────────────────────────

    function _updateAccuracy(uint256 current, bool correct) internal pure returns (uint256) {
        if (correct) return current + (10000 - current) / 20; // ELO-style update
        else         return current - current / 20;
    }

    // ── VIEW ──────────────────────────────────────────────────────

    function getTask(bytes32 _id) external view returns (Task memory) {
        return markets[_id];
    }

    function getAgent(address _addr) external view returns (Agent memory) {
        return agents[_addr];
    }

    function getSubmissions(bytes32 _marketId) external view returns (Submission[] memory) {
        return forecasts[_marketId];
    }
}
