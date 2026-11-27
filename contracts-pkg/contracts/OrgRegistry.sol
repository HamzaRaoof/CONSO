// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title Registry of organizations allowed to request data use.
/// @notice Real-world checks (Companies House, ICO registration, ethics approval)
/// happen off-chain. The admin attests to them here; other contracts enforce the outcome.
contract OrgRegistry is Ownable {
    using SafeERC20 for IERC20;

    enum Status { None, Pending, Verified, Revoked }

    struct Org {
        address account;
        string name;
        bytes32 detailsHash; // hash of the off-chain registration documents
        Status status;
        uint256 stake;
        uint64 registeredAt;
        uint64 verifiedAt;
    }

    IERC20 public immutable token;
    uint256 public minStake;
    mapping(address => Org) private _orgs;
    address[] private _orgList;

    event OrgRegistered(address indexed org, string name, bytes32 detailsHash);
    event OrgVerified(address indexed org);
    event OrgRevoked(address indexed org, uint256 slashed);
    event Staked(address indexed org, uint256 amount);
    event Unstaked(address indexed org, uint256 amount);

    constructor(IERC20 token_, uint256 minStake_) Ownable(msg.sender) {
        token = token_;
        minStake = minStake_;
    }

    function register(string calldata name, bytes32 detailsHash) external {
        Org storage o = _orgs[msg.sender];
        require(o.status == Status.None, "already registered");
        require(bytes(name).length > 0, "name required");
        o.account = msg.sender;
        o.name = name;
        o.detailsHash = detailsHash;
        o.status = Status.Pending;
        o.registeredAt = uint64(block.timestamp);
        _orgList.push(msg.sender);
        emit OrgRegistered(msg.sender, name, detailsHash);
    }

    function verify(address org) external onlyOwner {
        Org storage o = _orgs[org];
        require(o.status == Status.Pending, "not pending");
        o.status = Status.Verified;
        o.verifiedAt = uint64(block.timestamp);
        emit OrgVerified(org);
    }

    /// @notice Revoke an organization and slash its whole stake to the admin treasury.
    function revoke(address org) external onlyOwner {
        Org storage o = _orgs[org];
        require(o.status == Status.Verified || o.status == Status.Pending, "not active");
        uint256 slashed = o.stake;
        o.stake = 0;
        o.status = Status.Revoked;
        if (slashed > 0) token.safeTransfer(owner(), slashed);
        emit OrgRevoked(org, slashed);
    }

    function stake(uint256 amount) external {
        Org storage o = _orgs[msg.sender];
        require(o.status == Status.Pending || o.status == Status.Verified, "not registered");
        token.safeTransferFrom(msg.sender, address(this), amount);
        o.stake += amount;
        emit Staked(msg.sender, amount);
    }

    /// @notice Withdrawing below the minimum makes the organization inactive.
    function unstake(uint256 amount) external {
        Org storage o = _orgs[msg.sender];
        require(o.stake >= amount, "insufficient stake");
        o.stake -= amount;
        token.safeTransfer(msg.sender, amount);
        emit Unstaked(msg.sender, amount);
    }

    function setMinStake(uint256 minStake_) external onlyOwner {
        minStake = minStake_;
    }

    /// @notice True when the organization is verified and sufficiently staked.
    function isActive(address org) public view returns (bool) {
        Org storage o = _orgs[org];
        return o.status == Status.Verified && o.stake >= minStake;
    }

    function getOrg(address org) external view returns (Org memory) {
        return _orgs[org];
    }

    function getOrgs() external view returns (Org[] memory list) {
        list = new Org[](_orgList.length);
        for (uint256 i = 0; i < _orgList.length; i++) list[i] = _orgs[_orgList[i]];
    }
}
