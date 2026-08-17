// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";
import {CapsuleAgentRegistry} from "../src/CapsuleAgentRegistry.sol";

contract DeployCapsuleAgentRegistry is Script {
    uint256 internal constant ZERO_G_MAINNET_CHAIN_ID = 16661;
    uint256 internal constant ZERO_G_GALILEO_CHAIN_ID = 16602;

    error UnexpectedChain(uint256 actual);
    error MissingRegistryAddress();

    function run() external returns (CapsuleAgentRegistry agents) {
        uint256 targetChainId = vm.envOr("ZERO_G_TARGET_CHAIN_ID", ZERO_G_MAINNET_CHAIN_ID);
        if (targetChainId != ZERO_G_MAINNET_CHAIN_ID && targetChainId != ZERO_G_GALILEO_CHAIN_ID) {
            revert UnexpectedChain(targetChainId);
        }
        if (block.chainid != targetChainId) {
            revert UnexpectedChain(block.chainid);
        }

        address registryAddress = vm.envOr("PROTOCOL_CAPSULE_REGISTRY_ADDRESS", address(0));
        if (registryAddress == address(0)) revert MissingRegistryAddress();

        vm.startBroadcast();
        agents = new CapsuleAgentRegistry(ProtocolCapsuleRegistry(registryAddress));
        vm.stopBroadcast();
    }
}
