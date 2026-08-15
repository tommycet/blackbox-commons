// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {ProtocolCapsuleRegistry} from "../src/ProtocolCapsuleRegistry.sol";

contract DeployProtocolCapsuleRegistry is Script {
    function run() external returns (ProtocolCapsuleRegistry) {
        vm.startBroadcast();

        ProtocolCapsuleRegistry registry = new ProtocolCapsuleRegistry();

        vm.stopBroadcast();

        return registry;
    }
}
