// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

interface IRequestEscrowView {
    /// @return open whether the request still accepts permissions
    /// @return category the data category the request asks for
    /// @return maxContributors the number of contributors wanted
    function requestInfo(uint256 requestId) external view returns (bool open, bytes32 category, uint256 maxContributors);
}

/// @title Vault of data commitments and per-request permissions.
/// @notice No personal data is stored here: only a salted hash of each data item,
/// its category, and which request the owner has permitted to use it.
contract ConsentVault is Ownable {
    struct DataItem {
        uint256 id;
        address owner;
        bytes32 commitment; // keccak256(salt, ciphertext hash); reveals nothing on its own
        bytes32 category;
        uint64 addedAt;
        bool deleted;
    }

    enum ConsentStatus { None, Active, Revoked }

    struct Consent {
        uint256 requestId;
        uint256 dataId;
        ConsentStatus status;
        uint64 grantedAt;
        uint64 revokedAt;
    }

    IRequestEscrowView public escrow;

    DataItem[] private _items;
    mapping(address => uint256[]) private _itemsOf;

    // requestId => contributor => consent
    mapping(uint256 => mapping(address => Consent)) private _consents;
    // requestId => contributors with an Active consent
    mapping(uint256 => address[]) private _consenters;
    mapping(uint256 => mapping(address => uint256)) private _consenterIndex; // index + 1
    mapping(address => uint256[]) private _requestsOf;

    event DataAdded(uint256 indexed dataId, address indexed owner, bytes32 category, bytes32 commitment);
    event DataDeleted(uint256 indexed dataId, address indexed owner);
    event ConsentGranted(uint256 indexed requestId, address indexed contributor, uint256 dataId);
    event ConsentRevoked(uint256 indexed requestId, address indexed contributor);

    constructor() Ownable(msg.sender) {}

    function setEscrow(IRequestEscrowView escrow_) external onlyOwner {
        require(address(escrow) == address(0), "escrow already set");
        escrow = escrow_;
    }

    // ---------- data ----------

    function addData(bytes32 commitment, bytes32 category) external returns (uint256 id) {
        require(commitment != bytes32(0), "empty commitment");
        id = _items.length;
        _items.push(DataItem(id, msg.sender, commitment, category, uint64(block.timestamp), false));
        _itemsOf[msg.sender].push(id);
        emit DataAdded(id, msg.sender, category, commitment);
    }

    /// @notice Marks the item deleted. The off-chain ciphertext and key are destroyed by the app.
    function deleteData(uint256 dataId) external {
        DataItem storage d = _items[dataId];
        require(d.owner == msg.sender, "not owner");
        require(!d.deleted, "already deleted");
        d.deleted = true;
        emit DataDeleted(dataId, msg.sender);
    }

    // ---------- permissions ----------

    function grantConsent(uint256 requestId, uint256 dataId) external {
        DataItem storage d = _items[dataId];
        require(d.owner == msg.sender, "not owner");
        require(!d.deleted, "data deleted");
        (bool open, bytes32 category, uint256 maxContributors) = escrow.requestInfo(requestId);
        require(open, "request closed");
        require(category == d.category, "wrong category");
        Consent storage c = _consents[requestId][msg.sender];
        require(c.status != ConsentStatus.Active, "already granted");
        require(_consenters[requestId].length < maxContributors, "request full");

        if (c.status == ConsentStatus.None) _requestsOf[msg.sender].push(requestId);
        c.requestId = requestId;
        c.dataId = dataId;
        c.status = ConsentStatus.Active;
        c.grantedAt = uint64(block.timestamp);
        c.revokedAt = 0;
        _consenters[requestId].push(msg.sender);
        _consenterIndex[requestId][msg.sender] = _consenters[requestId].length;
        emit ConsentGranted(requestId, msg.sender, dataId);
    }

    /// @notice Revoke at any time. Before the computation runs, this removes the
    /// contributor from the group; afterwards it blocks any further use.
    function revokeConsent(uint256 requestId) external {
        Consent storage c = _consents[requestId][msg.sender];
        require(c.status == ConsentStatus.Active, "not active");
        c.status = ConsentStatus.Revoked;
        c.revokedAt = uint64(block.timestamp);

        address[] storage list = _consenters[requestId];
        uint256 idx = _consenterIndex[requestId][msg.sender] - 1;
        address last = list[list.length - 1];
        list[idx] = last;
        _consenterIndex[requestId][last] = idx + 1;
        list.pop();
        _consenterIndex[requestId][msg.sender] = 0;
        emit ConsentRevoked(requestId, msg.sender);
    }

    // ---------- views ----------

    function consentCount(uint256 requestId) external view returns (uint256) {
        return _consenters[requestId].length;
    }

    function getConsenters(uint256 requestId) external view returns (address[] memory) {
        return _consenters[requestId];
    }

    function getConsent(uint256 requestId, address contributor) external view returns (Consent memory) {
        return _consents[requestId][contributor];
    }

    function getItem(uint256 dataId) external view returns (DataItem memory) {
        return _items[dataId];
    }

    function itemsOf(address owner_) external view returns (DataItem[] memory list) {
        uint256[] storage ids = _itemsOf[owner_];
        list = new DataItem[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) list[i] = _items[ids[i]];
    }

    function consentsOf(address contributor) external view returns (Consent[] memory list) {
        uint256[] storage ids = _requestsOf[contributor];
        list = new Consent[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) list[i] = _consents[ids[i]][contributor];
    }
}
