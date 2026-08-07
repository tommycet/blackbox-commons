// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC8126} from "./IERC8126.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title VerificationRegistry
/// @notice First implementation of ERC-8126 AI Agent Verification on 0G Chain
/// @dev Stores and manages verification results for AI agents with 5-layer risk scoring
contract VerificationRegistry is IERC8126, Ownable {
    /// @notice Verification layer weights (must sum to 100)
    uint256 public constant ETV_WEIGHT = 20; // Ethereum Token Verification
    uint256 public constant MCV_WEIGHT = 30; // Media Content Verification (deepfake detection)
    uint256 public constant SCV_WEIGHT = 15; // Solidity Code Verification
    uint256 public constant WAV_WEIGHT = 20; // Web Application Verification
    uint256 public constant WV_WEIGHT = 15;  // Wallet Verification

    /// @notice Risk tier thresholds
    uint8 public constant TIER_LOW = 20;
    uint8 public constant TIER_MODERATE = 40;
    uint8 public constant TIER_ELEVATED = 60;
    uint8 public constant TIER_HIGH = 80;

    struct VerificationResult {
        uint8 etvScore;      // 0-100
        uint8 mcvScore;      // 0-100
        uint8 scvScore;      // 0-100
        uint8 wavScore;      // 0-100
        uint8 wvScore;       // 0-100
        uint8 overallScore;  // Weighted average 0-100
        uint256 timestamp;   // Verification time
        bytes32 proofHash;   // Hash of detailed proof (stored on 0G Storage)
        address verifier;    // Who verified this agent
        bool exists;
    }

    /// @dev agentId => verification result
    mapping(address => VerificationResult) private _verifications;

    /// @dev agentId => array of attestation proof IDs
    mapping(address => bytes32[]) private _attestationProofs;

    /// @dev Authorized verifier addresses
    mapping(address => bool) public authorizedVerifiers;

    /// @notice Total number of agents verified
    uint256 public totalVerified;

    /// @notice Array of all verified agent addresses (for iteration)
    address[] public verifiedAgents;

    modifier onlyAuthorizedVerifier() {
        require(
            authorizedVerifiers[msg.sender] || msg.sender == owner(),
            "Not authorized verifier"
        );
        _;
    }

    constructor() Ownable(msg.sender) {}

    /// @notice Authorize a verifier address
    /// @param verifier The address to authorize
    function authorizeVerifier(address verifier) external onlyOwner {
        authorizedVerifiers[verifier] = true;
    }

    /// @notice Revoke verifier authorization
    /// @param verifier The address to revoke
    function revokeVerifier(address verifier) external onlyOwner {
        authorizedVerifiers[verifier] = false;
    }

    /// @notice Submit verification results for an agent
    /// @param agentId The agent address being verified
    /// @param etvScore Ethereum Token Verification score (0-100)
    /// @param mcvScore Media Content Verification score (0-100)
    /// @param scvScore Solidity Code Verification score (0-100)
    /// @param wavScore Web Application Verification score (0-100)
    /// @param wvScore Wallet Verification score (0-100)
    /// @param proofHash Hash of the detailed verification proof
    function submitVerification(
        address agentId,
        uint8 etvScore,
        uint8 mcvScore,
        uint8 scvScore,
        uint8 wavScore,
        uint8 wvScore,
        bytes32 proofHash
    ) external onlyAuthorizedVerifier {
        require(agentId != address(0), "Invalid agent address");
        require(etvScore <= 100 && mcvScore <= 100 && scvScore <= 100 && wavScore <= 100 && wvScore <= 100, "Scores must be 0-100");

        uint8 overallScore = _computeOverallScore(etvScore, mcvScore, scvScore, wavScore, wvScore);

        bool isNew = !_verifications[agentId].exists;

        _verifications[agentId] = VerificationResult({
            etvScore: etvScore,
            mcvScore: mcvScore,
            scvScore: scvScore,
            wavScore: wavScore,
            wvScore: wvScore,
            overallScore: overallScore,
            timestamp: block.timestamp,
            proofHash: proofHash,
            verifier: msg.sender,
            exists: true
        });

        _attestationProofs[agentId].push(proofHash);

        if (isNew) {
            verifiedAgents.push(agentId);
            totalVerified++;
        }

        bytes32[] memory proofIds = new bytes32[](1);
        proofIds[0] = proofHash;

        emit AgentVerified(agentId, overallScore, proofIds);
        emit AttestationPosted(agentId, overallScore, proofHash);
    }

    /// @notice Get the overall risk score for an agent
    function getRiskScore(address agentId) external view returns (uint8) {
        require(_verifications[agentId].exists, "Agent not verified");
        return _verifications[agentId].overallScore;
    }

    /// @notice Get detailed verification results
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
        )
    {
        require(_verifications[agentId].exists, "Agent not verified");
        VerificationResult memory v = _verifications[agentId];
        return (
            v.etvScore, v.mcvScore, v.scvScore, v.wavScore, v.wvScore,
            v.overallScore, v.timestamp, v.proofHash, v.verifier
        );
    }

    /// @notice Check if an agent has been verified
    function isVerified(address agentId) external view returns (bool) {
        return _verifications[agentId].exists;
    }

    /// @notice Get the risk tier name for a score
    /// @param score The risk score (0-100)
    /// @return tier name string
    function getRiskTier(uint8 score) external pure returns (string memory) {
        if (score <= TIER_LOW) return "Low";
        if (score <= TIER_MODERATE) return "Moderate";
        if (score <= TIER_ELEVATED) return "Elevated";
        if (score <= TIER_HIGH) return "High";
        return "Critical";
    }

    /// @notice Get all verified agent addresses (paginated)
    /// @param offset Starting index
    /// @param limit Max number of agents to return
    /// @return Array of agent addresses
    function getVerifiedAgents(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory)
    {
        require(offset < verifiedAgents.length, "Offset exceeds array length");
        uint256 end = offset + limit;
        if (end > verifiedAgents.length) end = verifiedAgents.length;
        uint256 count = end - offset;
        address[] memory result = new address[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = verifiedAgents[offset + i];
        }
        return result;
    }

    /// @notice Get all attestation proofs for an agent
    function getAttestationProofs(address agentId) external view returns (bytes32[] memory) {
        return _attestationProofs[agentId];
    }

    /// @dev Compute weighted overall risk score
    function _computeOverallScore(
        uint8 etv, uint8 mcv, uint8 scv, uint8 wav, uint8 wv
    ) internal pure returns (uint8) {
        uint256 weighted = (
            uint256(etv) * ETV_WEIGHT +
            uint256(mcv) * MCV_WEIGHT +
            uint256(scv) * SCV_WEIGHT +
            uint256(wav) * WAV_WEIGHT +
            uint256(wv) * WV_WEIGHT
        ) / 100;
        return uint8(weighted);
    }
}
