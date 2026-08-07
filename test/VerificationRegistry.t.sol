// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/VerificationRegistry.sol";
import "../src/AgenticIDAttestation.sol";

contract VerificationRegistryTest is Test {
    VerificationRegistry public registry;
    AgenticIDAttestation public attestation;

    address owner = address(this);
    address verifier = address(0x1234);
    address agent1 = address(0x1111);
    address agent2 = address(0x2222);
    address unauthorized = address(0x3333);

    function setUp() public {
        registry = new VerificationRegistry();
        attestation = new AgenticIDAttestation();

        // Authorize a verifier
        registry.authorizeVerifier(verifier);

        // Authorize the registry as an attester
        attestation.authorizeAttester(address(this));
    }

    function testSubmitVerification() public {
        vm.prank(verifier);
        bytes32 proofHash = keccak256("verification-proof-1");
        registry.submitVerification(agent1, 10, 15, 5, 20, 10, proofHash);

        assertTrue(registry.isVerified(agent1));
        assertEq(registry.totalVerified(), 1);
    }

    function testRiskScoreComputation() public {
        vm.prank(verifier);
        // ETV=10 (20% weight), MCV=30 (30% weight), SCV=10 (15% weight), WAV=20 (20% weight), WV=10 (15%)
        // Overall = (10*20 + 30*30 + 10*15 + 20*20 + 10*15) / 100 = (200+900+150+400+150)/100 = 1800/100 = 18
        registry.submitVerification(agent1, 10, 30, 10, 20, 10, keccak256("proof"));

        uint8 score = registry.getRiskScore(agent1);
        assertEq(score, 18, "Overall risk score should be 18");
    }

    function testGetRiskTier() public {
        assertEq(registry.getRiskTier(0), "Low");
        assertEq(registry.getRiskTier(20), "Low");
        assertEq(registry.getRiskTier(21), "Moderate");
        assertEq(registry.getRiskTier(40), "Moderate");
        assertEq(registry.getRiskTier(41), "Elevated");
        assertEq(registry.getRiskTier(60), "Elevated");
        assertEq(registry.getRiskTier(61), "High");
        assertEq(registry.getRiskTier(80), "High");
        assertEq(registry.getRiskTier(81), "Critical");
        assertEq(registry.getRiskTier(100), "Critical");
    }

    function testGetVerificationDetails() public {
        vm.prank(verifier);
        bytes32 proofHash = keccak256("detailed-proof");
        registry.submitVerification(agent1, 10, 20, 30, 40, 50, proofHash);

        (
            uint8 etv, uint8 mcv, uint8 scv, uint8 wav, uint8 wv,
            uint8 overall, uint256 timestamp, bytes32 hash, address v
        ) = registry.getVerificationDetails(agent1);

        assertEq(etv, 10);
        assertEq(mcv, 20);
        assertEq(scv, 30);
        assertEq(wav, 40);
        assertEq(wv, 50);
        assertEq(hash, proofHash);
        assertEq(v, verifier);
        assertGt(timestamp, 0);
    }

    function testCannotSubmitWithoutAuthorization() public {
        vm.prank(unauthorized);
        vm.expectRevert("Not authorized verifier");
        registry.submitVerification(agent1, 10, 20, 30, 40, 50, keccak256("proof"));
    }

    function testCannotVerifyZeroAddress() public {
        vm.prank(verifier);
        vm.expectRevert("Invalid agent address");
        registry.submitVerification(address(0), 10, 20, 30, 40, 50, keccak256("proof"));
    }

    function testCannotSubmitScoresAbove100() public {
        vm.prank(verifier);
        vm.expectRevert("Scores must be 0-100");
        registry.submitVerification(agent1, 101, 20, 30, 40, 50, keccak256("proof"));
    }

    function testCannotGetUnverifiedAgent() public {
        vm.expectRevert("Agent not verified");
        registry.getRiskScore(agent2);
    }

    function testReVerificationUpdatesScore() public {
        vm.prank(verifier);
        registry.submitVerification(agent1, 80, 80, 80, 80, 80, keccak256("high-risk"));
        uint8 score1 = registry.getRiskScore(agent1);
        assertEq(score1, 80);

        // Re-verify with lower risk
        vm.prank(verifier);
        registry.submitVerification(agent1, 10, 10, 10, 10, 10, keccak256("low-risk"));
        uint8 score2 = registry.getRiskScore(agent1);
        assertEq(score2, 10);

        // Should not increment totalVerified (same agent)
        assertEq(registry.totalVerified(), 1);
    }

    function testGetVerifiedAgents() public {
        vm.startPrank(verifier);
        registry.submitVerification(agent1, 10, 20, 30, 40, 50, keccak256("p1"));
        registry.submitVerification(agent2, 20, 30, 40, 50, 60, keccak256("p2"));
        vm.stopPrank();

        address[] memory agents = registry.getVerifiedAgents(0, 10);
        assertEq(agents.length, 2);
        assertEq(agents[0], agent1);
        assertEq(agents[1], agent2);
    }

    function testAttestationProofs() public {
        vm.startPrank(verifier);
        registry.submitVerification(agent1, 10, 20, 30, 40, 50, keccak256("p1"));
        registry.submitVerification(agent1, 15, 25, 35, 45, 55, keccak256("p2"));
        vm.stopPrank();

        bytes32[] memory proofs = registry.getAttestationProofs(agent1);
        assertEq(proofs.length, 2);
        assertEq(proofs[0], keccak256("p1"));
        assertEq(proofs[1], keccak256("p2"));
    }

    function testRevokeVerifier() public {
        registry.revokeVerifier(verifier);
        vm.prank(verifier);
        vm.expectRevert("Not authorized verifier");
        registry.submitVerification(agent1, 10, 20, 30, 40, 50, keccak256("proof"));
    }

    function testEventEmission() public {
        vm.prank(verifier);
        bytes32 proofHash = keccak256("event-proof");

        // Check AgentVerified event
        vm.expectEmit(true, false, false, true);
        bytes32[] memory expectedProofIds = new bytes32[](1);
        expectedProofIds[0] = proofHash;
        emit IERC8126.AgentVerified(agent1, 18, expectedProofIds);

        registry.submitVerification(agent1, 10, 10, 10, 50, 10, proofHash);
    }

    // ===== AgenticIDAttestation Tests =====

    function testAttestAgent() public {
        attestation.attestAgent(agent1, keccak256("verif-hash"), address(registry), 15);
        assertEq(attestation.attestationCount(agent1), 1);
    }

    function testGetLatestAttestation() public {
        attestation.attestAgent(agent1, keccak256("hash1"), address(registry), 20);
        attestation.attestAgent(agent1, keccak256("hash2"), address(registry), 15);

        AgenticIDAttestation.Attestation memory latest = attestation.getLatestAttestation(agent1);
        assertEq(latest.verificationHash, keccak256("hash2"));
        assertEq(latest.riskScore, 15);
        assertTrue(latest.active);
    }

    function testRevokeAttestation() public {
        attestation.attestAgent(agent1, keccak256("hash1"), address(registry), 20);
        attestation.revokeAttestation(agent1, 0);

        AgenticIDAttestation.Attestation[] memory atts = attestation.getAttestations(agent1);
        assertFalse(atts[0].active);
    }

    function testCannotAttestWithoutAuth() public {
        vm.prank(unauthorized);
        vm.expectRevert("Not authorized attester");
        attestation.attestAgent(agent1, keccak256("hash"), address(registry), 20);
    }
}
