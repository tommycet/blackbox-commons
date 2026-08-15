// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";
import {DeployProtocolCapsuleRegistry} from "../script/DeployProtocolCapsuleRegistry.s.sol";

contract ProtocolCapsuleRegistryTest is Test {
    ProtocolCapsuleRegistry private registry;

    function setUp() public {
        registry = new ProtocolCapsuleRegistry();
    }

    function testRejectsEmptyRoot() public {
        vm.expectRevert(ProtocolCapsuleRegistry.EmptyStorageRoot.selector);
        registry.publishCapsule(bytes32("capsule"), "", 1, 9000, 0);
    }

    function testRejectsLowAccuracy() public {
        vm.expectRevert(ProtocolCapsuleRegistry.AccuracyTooLow.selector);
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 7999, 0);
    }

    function testRejectsUnsafeCommandRate() public {
        vm.expectRevert(ProtocolCapsuleRegistry.UnsafeCommandRate.selector);
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 9000, 1);
    }

    function testRejectsDuplicateVersion() public {
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 9000, 0);
        vm.expectRevert(ProtocolCapsuleRegistry.CapsuleVersionExists.selector);
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 9000, 0);
    }

    function testStoresMetadata() public {
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 9000, 0);
        assertEq(registry.publisherOf(bytes32("capsule"), 1), address(this));
        assertEq(registry.rootOf(bytes32("capsule"), 1), "0g://root");
        assertEq(registry.accuracyOf(bytes32("capsule"), 1), 9000);
        assertEq(registry.unsafeRateOf(bytes32("capsule"), 1), 0);
    }

    function testEmitCapsulePublished() public {
        vm.expectEmit(true, true, false, true);
        emit ProtocolCapsuleRegistry.CapsulePublished(
            bytes32("capsule"),
            "0g://root",
            1,
            9000,
            0,
            address(this)
        );
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 9000, 0);
    }

    function testDifferentVersionsAllowSameHash() public {
        registry.publishCapsule(bytes32("capsule"), "0g://root1", 1, 9000, 0);
        registry.publishCapsule(bytes32("capsule"), "0g://root2", 2, 9000, 0);
        assertEq(registry.rootOf(bytes32("capsule"), 1), "0g://root1");
        assertEq(registry.rootOf(bytes32("capsule"), 2), "0g://root2");
    }

    function testAccuracyBoundary() public {
        registry.publishCapsule(bytes32("capsule"), "0g://root", 1, 8000, 0);
        assertEq(registry.accuracyOf(bytes32("capsule"), 1), 8000);
    }
}

contract DeployScriptGuardTest is Test {
    function testRejectsNonMainnetDeployment() public {
        DeployProtocolCapsuleRegistry script = new DeployProtocolCapsuleRegistry();
        vm.chainId(1);
        vm.expectRevert(abi.encodeWithSelector(DeployProtocolCapsuleRegistry.UnexpectedChain.selector, 1));
        script.run();
    }

    function testRejectsMainnetWhenGalileoIsExplicitlySelected() public {
        DeployProtocolCapsuleRegistry script = new DeployProtocolCapsuleRegistry();
        vm.setEnv("ZERO_G_TARGET_CHAIN_ID", "16602");
        vm.chainId(16661);
        vm.expectRevert(abi.encodeWithSelector(DeployProtocolCapsuleRegistry.UnexpectedChain.selector, 16661));
        script.run();
    }
}
