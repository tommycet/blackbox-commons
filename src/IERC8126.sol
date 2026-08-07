// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IERC8126 - AI Agent Verification Standard Interface
/// @notice First implementation of ERC-8126 for the 0G ecosystem
/// @dev Defines the interface for verifying AI agents with 5 verification layers
interface IERC8126 {
    /// @notice Emitted when an agent is verified
    /// @param agentId The address of the verified agent
    /// @param overallRiskScore Weighted risk score 0-100
    /// @param proofIds Array of proof hashes for each verification layer
    event AgentVerified(
        address indexed agentId,
        uint8 overallRiskScore,
        bytes32[] proofIds
    );

    /// @notice Emitted when an attestation is posted for an agent
    /// @param agentId The agent address
    /// @param riskScore The risk score at time of attestation
    /// @param proofId The proof hash
    event AttestationPosted(
        address indexed agentId,
        uint8 riskScore,
        bytes32 indexed proofId
    );

    /// @notice Get the overall risk score for an agent
    /// @param agentId The agent address
    /// @return Risk score 0-100 (0 = safest, 100 = most dangerous)
    function getRiskScore(address agentId) external view returns (uint8);

    /// @notice Get detailed verification results for an agent
    /// @param agentId The agent address
    /// @return etvScore Ethereum Token Verification score
    /// @return mcvScore Media Content Verification score
    /// @return scvScore Solidity Code Verification score
    /// @return wavScore Web Application Verification score
    /// @return wvScore Wallet Verification score
    /// @return overallScore Weighted overall score
    /// @return timestamp When verification was performed
    /// @return proofHash Hash of the verification proof
    /// @return verifier Address of the verifier
    function getVerificationDetails(address agentId)
        external
        view
        returns (
            uint8 etvScore,
            uint8 mcvScore,
            uint8 scvScore,
            uint8 wavScore,
            uint8 wvScore,
            uint8 overallScore,
            uint256 timestamp,
            bytes32 proofHash,
            address verifier
        );

    /// @notice Check if an agent has been verified
    /// @param agentId The agent address
    /// @return True if the agent has a valid verification
    function isVerified(address agentId) external view returns (bool);
}
