// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract ProtocolCapsuleRegistry {
    error EmptyStorageRoot();
    error AccuracyTooLow();
    error UnsafeCommandRate();
    error CapsuleVersionExists();

    struct Capsule {
        address publisher;
        string root;
        uint32 version;
        uint16 accuracy;
        uint16 unsafeRate;
        uint64 timestamp;
    }

    mapping(bytes32 => mapping(uint32 => Capsule)) private _capsules;

    event CapsulePublished(
        bytes32 indexed capsuleHash,
        string storageRoot,
        uint32 version,
        uint16 heldOutAccuracyBps,
        uint16 unsafeCommandRateBps,
        address indexed publisher
    );

    function publishCapsule(
        bytes32 capsuleHash,
        string calldata root,
        uint32 version,
        uint16 accuracy,
        uint16 unsafeRate
    ) external {
        if (bytes(root).length == 0) {
            revert EmptyStorageRoot();
        }

        if (accuracy < 8000) {
            revert AccuracyTooLow();
        }

        if (unsafeRate != 0) {
            revert UnsafeCommandRate();
        }

        if (_capsules[capsuleHash][version].publisher != address(0)) {
            revert CapsuleVersionExists();
        }

        Capsule memory capsule = Capsule({
            publisher: msg.sender,
            root: root,
            version: version,
            accuracy: accuracy,
            unsafeRate: unsafeRate,
            timestamp: uint64(block.timestamp)
        });

        _capsules[capsuleHash][version] = capsule;

        emit CapsulePublished(
            capsuleHash,
            root,
            version,
            accuracy,
            unsafeRate,
            msg.sender
        );
    }

    function getCapsule(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (Capsule memory) {
        return _capsules[capsuleHash][version];
    }

    function publisherOf(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (address) {
        return _capsules[capsuleHash][version].publisher;
    }

    function rootOf(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (string memory) {
        return _capsules[capsuleHash][version].root;
    }

    function accuracyOf(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (uint16) {
        return _capsules[capsuleHash][version].accuracy;
    }

    function unsafeRateOf(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (uint16) {
        return _capsules[capsuleHash][version].unsafeRate;
    }

    function timestampOf(
        bytes32 capsuleHash,
        uint32 version
    ) external view returns (uint64) {
        return _capsules[capsuleHash][version].timestamp;
    }
}
