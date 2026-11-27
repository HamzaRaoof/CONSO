// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IOrgRegistry {
    function isActive(address org) external view returns (bool);
}

interface IConsentVault {
    function consentCount(uint256 requestId) external view returns (uint256);
    function getConsenters(uint256 requestId) external view returns (address[] memory);
}

/// @title Data-use requests, escrowed rewards and the usage audit trail.
/// @notice An organization funds a request up front. Rewards are released to the
/// contributors who gave permission only when the compute runner posts a result
/// covering at least `minGroup` contributors. The runner is a trusted operator in
/// this demo; in production it is replaced by an attested secure enclave.
contract RequestEscrow is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { Collecting, Completed, Cancelled }

    struct Request {
        uint256 id;
        address org;
        string purpose;
        bytes32 category;
        string fieldsWanted;
        bytes32 queryHash;        // hash of the approved computation
        uint256 rewardPerContributor;
        uint256 minGroup;
        uint256 maxContributors;
        uint64 createdAt;
        uint64 expiresAt;
        Status status;
        bool runRequested;
        uint256 funded;           // rewards + fee locked
        uint256 cohort;           // contributors included in the result
        bytes32 resultHash;
        string resultSummary;     // aggregate result only
    }

    struct Usage {
        uint256 requestId;
        address org;
        bytes32 category;
        string purpose;
        uint256 reward;
        uint64 usedAt;
    }

    uint256 public constant MIN_GROUP_FLOOR = 3; // demo value; production target is 10
    uint256 public constant FEE_BPS = 1000;      // 10% protocol fee on rewards

    IERC20 public immutable token;
    IOrgRegistry public immutable registry;
    IConsentVault public immutable vault;
    address public runner;
    address public treasury;

    Request[] private _requests;
    mapping(address => uint256[]) private _requestsOfOrg;
    mapping(address => Usage[]) private _usageOf;
    mapping(address => uint256) public totalEarned;

    event RequestCreated(uint256 indexed requestId, address indexed org, bytes32 category, uint256 rewardPerContributor);
    event ComputationRequested(uint256 indexed requestId, address indexed org);
    event RequestCompleted(uint256 indexed requestId, bytes32 resultHash, uint256 cohort);
    event DataUsed(uint256 indexed requestId, address indexed contributor, address indexed org, uint256 reward);
    event RequestCancelled(uint256 indexed requestId, uint256 refunded);

    constructor(IERC20 token_, IOrgRegistry registry_, IConsentVault vault_, address runner_) Ownable(msg.sender) {
        token = token_;
        registry = registry_;
        vault = vault_;
        runner = runner_;
        treasury = msg.sender;
    }

    function setRunner(address runner_) external onlyOwner { runner = runner_; }
    function setTreasury(address treasury_) external onlyOwner { treasury = treasury_; }

    function createRequest(
        string calldata purpose,
        bytes32 category,
        string calldata fieldsWanted,
        bytes32 queryHash,
        uint256 rewardPerContributor,
        uint256 minGroup,
        uint256 maxContributors,
        uint64 duration
    ) external nonReentrant returns (uint256 id) {
        require(registry.isActive(msg.sender), "org not verified or not staked");
        require(bytes(purpose).length > 0, "purpose required");
        require(rewardPerContributor > 0, "reward required");
        require(minGroup >= MIN_GROUP_FLOOR, "group too small");
        require(maxContributors >= minGroup && maxContributors <= 200, "bad contributor count");
        require(duration > 0, "duration required");

        uint256 rewards = rewardPerContributor * maxContributors;
        uint256 funded = rewards + (rewards * FEE_BPS) / 10_000;
        token.safeTransferFrom(msg.sender, address(this), funded);

        id = _requests.length;
        Request storage r = _requests.push();
        r.id = id;
        r.org = msg.sender;
        r.purpose = purpose;
        r.category = category;
        r.fieldsWanted = fieldsWanted;
        r.queryHash = queryHash;
        r.rewardPerContributor = rewardPerContributor;
        r.minGroup = minGroup;
        r.maxContributors = maxContributors;
        r.createdAt = uint64(block.timestamp);
        r.expiresAt = uint64(block.timestamp) + duration;
        r.funded = funded;
        _requestsOfOrg[msg.sender].push(id);
        emit RequestCreated(id, msg.sender, category, rewardPerContributor);
    }

    /// @notice The organization asks for the computation once enough contributors have given permission.
    function requestRun(uint256 requestId) external {
        Request storage r = _requests[requestId];
        require(msg.sender == r.org, "not your request");
        require(r.status == Status.Collecting, "not collecting");
        require(registry.isActive(msg.sender), "org not active");
        require(vault.consentCount(requestId) >= r.minGroup, "group too small");
        r.runRequested = true;
        emit ComputationRequested(requestId, msg.sender);
    }

    /// @notice Posted by the compute runner. Pays every contributor with an active
    /// permission, sends the fee to the treasury and refunds the rest to the organization.
    function complete(uint256 requestId, bytes32 resultHash, string calldata resultSummary) external nonReentrant {
        require(msg.sender == runner, "not runner");
        Request storage r = _requests[requestId];
        require(r.status == Status.Collecting, "not collecting");
        require(r.runRequested, "run not requested");

        address[] memory contributors = vault.getConsenters(requestId);
        uint256 n = contributors.length;
        require(n >= r.minGroup, "group too small");

        r.status = Status.Completed;
        r.cohort = n;
        r.resultHash = resultHash;
        r.resultSummary = resultSummary;

        uint256 reward = r.rewardPerContributor;
        for (uint256 i = 0; i < n; i++) {
            address c = contributors[i];
            _usageOf[c].push(Usage(requestId, r.org, r.category, r.purpose, reward, uint64(block.timestamp)));
            totalEarned[c] += reward;
            token.safeTransfer(c, reward);
            emit DataUsed(requestId, c, r.org, reward);
        }
        uint256 paid = reward * n;
        uint256 fee = (paid * FEE_BPS) / 10_000;
        token.safeTransfer(treasury, fee);
        uint256 refund = r.funded - paid - fee;
        if (refund > 0) token.safeTransfer(r.org, refund);
        emit RequestCompleted(requestId, resultHash, n);
    }

    /// @notice The organization can cancel while collecting; anyone can cancel after expiry.
    function cancel(uint256 requestId) external nonReentrant {
        Request storage r = _requests[requestId];
        require(r.status == Status.Collecting, "not collecting");
        require(msg.sender == r.org || block.timestamp > r.expiresAt, "not allowed");
        r.status = Status.Cancelled;
        token.safeTransfer(r.org, r.funded);
        emit RequestCancelled(requestId, r.funded);
    }

    // ---------- views ----------

    /// @dev Used by ConsentVault before recording a permission.
    function requestInfo(uint256 requestId) external view returns (bool open, bytes32 category, uint256 maxContributors) {
        if (requestId >= _requests.length) return (false, bytes32(0), 0);
        Request storage r = _requests[requestId];
        open = r.status == Status.Collecting && block.timestamp <= r.expiresAt && !r.runRequested;
        return (open, r.category, r.maxContributors);
    }

    function requestCount() external view returns (uint256) { return _requests.length; }

    function getRequest(uint256 requestId) external view returns (Request memory) { return _requests[requestId]; }

    function getRequests() external view returns (Request[] memory) { return _requests; }

    function requestsOfOrg(address org) external view returns (uint256[] memory) { return _requestsOfOrg[org]; }

    function usageOf(address contributor) external view returns (Usage[] memory) { return _usageOf[contributor]; }
}
