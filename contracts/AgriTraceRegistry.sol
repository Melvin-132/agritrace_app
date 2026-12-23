// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract AgriTraceRegistry {
    address public immutable owner;

    mapping(bytes32 lotKey => mapping(bytes32 proofHash => bool)) public hasProof;
    mapping(bytes32 lotKey => uint256) public proofCount;

    event ProofAnchored(
        bytes32 indexed lotKey,
        bytes32 indexed proofHash,
        uint256 indexed index,
        uint256 recordedAt
    );

    error Unauthorized();
    error EmptyHash();

    constructor() {
        owner = msg.sender;
    }

    function anchorProof(bytes32 lotKey, bytes32 proofHash) external {
        if (msg.sender != owner) revert Unauthorized();
        if (lotKey == bytes32(0) || proofHash == bytes32(0)) revert EmptyHash();
        if (hasProof[lotKey][proofHash]) return;

        uint256 index = proofCount[lotKey]++;
        hasProof[lotKey][proofHash] = true;
        emit ProofAnchored(lotKey, proofHash, index, block.timestamp);
    }
}