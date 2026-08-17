// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";
import {CapsuleAgentRegistry, IERC7857} from "../src/CapsuleAgentRegistry.sol";

contract CapsuleAgentRegistryTest is Test {
    ProtocolCapsuleRegistry private capsules;
    CapsuleAgentRegistry private agents;

    address private publisher = makeAddr("publisher");
    address private licensee = makeAddr("licensee");
    address private buyer = makeAddr("buyer");

    bytes32 private constant HASH = bytes32(uint256(0xc0ffee));
    uint32 private constant VERSION = 1;
    string private constant ROOT = "0g://encrypted-capsule-root";

    function setUp() public {
        capsules = new ProtocolCapsuleRegistry();
        agents = new CapsuleAgentRegistry(capsules);

        vm.prank(publisher);
        capsules.publishCapsule(HASH, ROOT, VERSION, 10000, 0);
    }

    function _attest(uint256 tokenId, address recipient, bytes memory sealedKey, uint256 pk)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = agents.attestationDigest(tokenId, keccak256(sealedKey), recipient);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function testMintsAgentForPublisher() public {
        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);
        assertEq(tokenId, 1);
        assertEq(agents.ownerOf(tokenId), publisher);
        assertEq(agents.tokenByCapsule(HASH), tokenId);

        CapsuleAgentRegistry.AgentRecord memory record = agents.agentRecord(tokenId);
        assertEq(record.capsuleHash, HASH);
        assertEq(record.version, VERSION);
        assertEq(record.sealedKeyHash, keccak256(bytes(ROOT)));
        assertEq(record.parentTokenId, 0);
    }

    function testRejectsMintForUnpublishedCapsule() public {
        vm.prank(publisher);
        vm.expectRevert(CapsuleAgentRegistry.CapsuleNotPublished.selector);
        agents.mintAgent(bytes32(uint256(0xdead)), VERSION, ROOT);
    }

    function testRejectsMintByNonPublisher() public {
        vm.prank(licensee);
        vm.expectRevert(CapsuleAgentRegistry.NotCapsulePublisher.selector);
        agents.mintAgent(HASH, VERSION, ROOT);
    }

    function testRejectsMintBelowQualityGate() public {
        // The capsule registry itself refuses accuracy below 8000 bps, so a
        // sub-threshold capsule can never exist for mintAgent to accept.
        vm.prank(publisher);
        vm.expectRevert(ProtocolCapsuleRegistry.AccuracyTooLow.selector);
        capsules.publishCapsule(bytes32(uint256(0xdead)), ROOT, 2, 7999, 0);
    }

    function testRejectsDoubleTokenization() public {
        vm.startPrank(publisher);
        agents.mintAgent(HASH, VERSION, ROOT);
        vm.expectRevert(CapsuleAgentRegistry.CapsuleAlreadyTokenized.selector);
        agents.mintAgent(HASH, VERSION, ROOT);
        vm.stopPrank();
    }

    function testAuthorizeAndRevokeUsage() public {
        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        bytes memory perms = hex"01";
        vm.prank(publisher);
        agents.authorizeUsage(tokenId, licensee, perms);
        assertEq(agents.usagePermissions(tokenId, licensee), perms);

        vm.prank(publisher);
        agents.authorizeUsage(tokenId, licensee, "");
        assertEq(agents.usagePermissions(tokenId, licensee).length, 0);
    }

    function testRejectsAuthorizeByNonOwner() public {
        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);
        vm.prank(licensee);
        vm.expectRevert(CapsuleAgentRegistry.NotTokenOwner.selector);
        agents.authorizeUsage(tokenId, buyer, hex"01");
    }

    function testTransferWithRecipientAttestation() public {
        uint256 buyerPk = uint256(keccak256("buyer-pk"));
        address buyerAddr = vm.addr(buyerPk);

        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        bytes memory newSealed = hex"deadbeef";
        bytes memory proof = _attest(tokenId, buyerAddr, newSealed, buyerPk);

        vm.prank(publisher);
        agents.transfer(publisher, buyerAddr, tokenId, newSealed, proof);

        assertEq(agents.ownerOf(tokenId), buyerAddr);
        assertEq(agents.agentRecord(tokenId).sealedKeyHash, keccak256(newSealed));
    }

    function testRejectsTransferWithWrongAttestor() public {
        uint256 buyerPk = uint256(keccak256("buyer-pk"));
        address buyerAddr = vm.addr(buyerPk);
        uint256 attackerPk = uint256(keccak256("attacker-pk"));

        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        bytes memory newSealed = hex"deadbeef";
        // Attacker signs an attestation addressed to the buyer.
        bytes memory proof = _attest(tokenId, buyerAddr, newSealed, attackerPk);

        vm.prank(publisher);
        vm.expectRevert(CapsuleAgentRegistry.RecipientAttestationInvalid.selector);
        agents.transfer(publisher, buyerAddr, tokenId, newSealed, proof);
    }

    function testCloneByOwner() public {
        uint256 licenseePk = uint256(keccak256("licensee-pk"));
        address licenseeAddr = vm.addr(licenseePk);

        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        bytes memory cloneSealed = hex"cafe";
        bytes memory proof = _attest(tokenId, licenseeAddr, cloneSealed, licenseePk);

        vm.prank(publisher);
        uint256 childId = agents.clone(licenseeAddr, tokenId, cloneSealed, proof);

        assertEq(agents.ownerOf(childId), licenseeAddr);
        assertEq(agents.agentRecord(childId).parentTokenId, tokenId);
        assertEq(agents.agentRecord(childId).capsuleHash, HASH);
    }

    function testCloneByLicensedExecutor() public {
        uint256 subPk = uint256(keccak256("sub-pk"));
        address subAddr = vm.addr(subPk);

        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        vm.prank(publisher);
        agents.authorizeUsage(tokenId, licensee, hex"01");

        bytes memory cloneSealed = hex"bead";
        bytes memory proof = _attest(tokenId, subAddr, cloneSealed, subPk);

        vm.prank(licensee);
        uint256 childId = agents.clone(subAddr, tokenId, cloneSealed, proof);
        assertEq(agents.ownerOf(childId), subAddr);
    }

    function testRejectsCloneByStranger() public {
        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);

        bytes memory cloneSealed = hex"bead";
        uint256 subPk = uint256(keccak256("sub-pk"));
        bytes memory proof = _attest(tokenId, vm.addr(subPk), cloneSealed, subPk);

        vm.prank(buyer);
        vm.expectRevert(CapsuleAgentRegistry.CloneNotAuthorized.selector);
        agents.clone(vm.addr(subPk), tokenId, cloneSealed, proof);
    }

    function testTokenUriEncodesCapsule() public {
        vm.prank(publisher);
        uint256 tokenId = agents.mintAgent(HASH, VERSION, ROOT);
        string memory uri = agents.tokenURI(tokenId);
        assertTrue(bytes(uri).length > 0);
        assertGt(bytes(uri).length, 100);
    }

    function testSupportsERC7857Interface() public view {
        assertTrue(agents.supportsInterface(type(IERC7857).interfaceId));
        assertTrue(agents.supportsInterface(0x80ac58cd)); // ERC721
    }
}
