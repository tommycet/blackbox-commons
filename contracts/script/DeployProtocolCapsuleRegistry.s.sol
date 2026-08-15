// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";

contract DeployProtocolCapsuleRegistry is Script {
    uint256 internal constant ZERO_G_MAINNET_CHAIN_ID = 16661;

    error UnexpectedChain(uint256 actual);

    function run() external returns (ProtocolCapsuleRegistry registry) {
        if (block.chainid != ZERO_G_MAINNET_CHAIN_ID) {
            revert UnexpectedChain(block.chainid);
        }

        vm.startBroadcast();
        registry = new ProtocolCapsuleRegistry();
        vm.stopBroadcast();
    }
}
