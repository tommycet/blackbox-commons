// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgenticIDAttestation
/// @notice Links ERC-8126 verification results to ERC-7857 Agentic IDs
/// @dev Stores on-chain attestations that bind verification scores to agent NFTs
contract AgenticIDAttestation {
    /// @notice Emitted when an attestation is created for an agent
    event AgentAttested(
        address indexed agentId,
        bytes32 indexed verificationHash,
        address indexed verificationRegistry,
        uint256 timestamp
    );

    /// @notice Emitted when an attestation is revoked
    event AttestationRevoked(address indexed agentId, bytes32 indexed verificationHash);

    struct Attestation {
        bytes32 verificationHash;     // Hash of the verification proof
        address verificationRegistry; // Address of the VerificationRegistry contract
        uint256 riskScore;            // Risk score at time of attestation
        uint256 timestamp;            // When attestation was created
        address attester;             // Who created the attestation
        bool active;                  // Whether the attestation is active
    }

    /// @dev agentId => attestations
    mapping(address => Attestation[]) private _attestations;

    /// @dev agentId => count of attestations
    mapping(address => uint256) public attestationCount;

    /// @notice The owner of this contract
    address public owner;

    /// @notice Authorized attesters (typically the verification registry contract)
    mapping(address => bool) public authorizedAttesters;

    modifier onlyAuthorizedAttester() {
        require(authorizedAttesters[msg.sender] || msg.sender == owner, "Not authorized attester");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Authorize an address to create attestations
    function authorizeAttester(address attester) external {
        require(msg.sender == owner, "Not owner");
        authorizedAttesters[attester] = true;
    }

    /// @notice Attest an agent with a verification hash
    /// @param agentId The agent's address
    /// @param verificationHash Hash of the verification proof
    /// @param verificationRegistry Address of the VerificationRegistry
    /// @param riskScore The risk score from the verification
    function attestAgent(
        address agentId,
        bytes32 verificationHash,
        address verificationRegistry,
        uint256 riskScore
    ) external onlyAuthorizedAttester {
        require(agentId != address(0), "Invalid agent");
        require(verificationHash != bytes32(0), "Invalid verification hash");

        Attestation memory attestation = Attestation({
            verificationHash: verificationHash,
            verificationRegistry: verificationRegistry,
            riskScore: riskScore,
            timestamp: block.timestamp,
            attester: msg.sender,
            active: true
        });

        _attestations[agentId].push(attestation);
        attestationCount[agentId]++;

        emit AgentAttested(agentId, verificationHash, verificationRegistry, block.timestamp);
    }

    /// @notice Revoke an attestation for an agent
    /// @param agentId The agent's address
    /// @param index The index of the attestation to revoke
    function revokeAttestation(address agentId, uint256 index) external onlyAuthorizedAttester {
        require(index < _attestations[agentId].length, "Index out of bounds");
        require(_attestations[agentId][index].active, "Attestation not active");

        _attestations[agentId][index].active = false;

        emit AttestationRevoked(agentId, _attestations[agentId][index].verificationHash);
    }

    /// @notice Get all attestations for an agent
    function getAttestations(address agentId) external view returns (Attestation[] memory) {
        return _attestations[agentId];
    }

    /// @notice Get the latest active attestation for an agent
    function getLatestAttestation(address agentId) external view returns (Attestation memory) {
        require(_attestations[agentId].length > 0, "No attestations");
        Attestation[] memory atts = _attestations[agentId];
        for (uint256 i = atts.length; i > 0; i--) {
            if (atts[i - 1].active) {
                return atts[i - 1];
            }
        }
        revert("No active attestation");
    }
}
