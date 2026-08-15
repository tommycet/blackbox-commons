// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";

contract DeployProtocolCapsuleRegistry is Script {
    uint256 internal constant ZERO_G_MAINNET_CHAIN_ID = 16661;
    uint256 internal constant ZERO_G_GALILEO_CHAIN_ID = 16602;

    error UnexpectedChain(uint256 actual);

    function run() external returns (ProtocolCapsuleRegistry registry) {
        uint256 targetChainId = vm.envOr("ZERO_G_TARGET_CHAIN_ID", ZERO_G_MAINNET_CHAIN_ID);
        if (targetChainId != ZERO_G_MAINNET_CHAIN_ID && targetChainId != ZERO_G_GALILEO_CHAIN_ID) {
            revert UnexpectedChain(targetChainId);
        }
        if (block.chainid != targetChainId) {
            revert UnexpectedChain(block.chainid);
        }

        vm.startBroadcast();
        registry = new ProtocolCapsuleRegistry();
        vm.stopBroadcast();
    }
}
