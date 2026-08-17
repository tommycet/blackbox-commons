// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {ProtocolCapsuleRegistry} from "./ProtocolCapsuleRegistry.sol";

/// @notice Minimal ERC-7857 surface, as specified by the 0G Agentic ID standard.
interface IERC7857 is IERC721 {
    function transfer(
        address from,
        address to,
        uint256 tokenId,
        bytes calldata sealedKey,
        bytes calldata proof
    ) external;

    function clone(
        address to,
        uint256 tokenId,
        bytes calldata sealedKey,
        bytes calldata proof
    ) external returns (uint256 newTokenId);

    function authorizeUsage(uint256 tokenId, address executor, bytes calldata permissions) external;
}

/// @title CapsuleAgentRegistry
/// @notice Tokenizes a published Blackbox Commons protocol capsule as an ERC-7857
///         Agentic ID. The capsule's recovered protocol IS the agent's intelligence:
///         it is AES-256-GCM encrypted in the technician's browser, stored on
///         0G Storage, and integrity-anchored on 0G Chain via ProtocolCapsuleRegistry.
///
///         Re-encryption transfers follow the ERC-7857 model with one honest
///         substitution: instead of a TEE/ZKP oracle, the RECIPIENT attests the
///         re-sealed key with an EIP-712 signature. Only the recipient could have
///         produced the attestation, and the sealed key blob is encrypted to the
///         recipient's key off-chain, so no intermediary ever holds plaintext.
contract CapsuleAgentRegistry is ERC721, EIP712, IERC7857 {
    using Strings for uint256;

    error CapsuleNotPublished();
    error NotCapsulePublisher();
    error CapsuleBelowQualityGate();
    error CapsuleAlreadyTokenized();
    error TokenNotBound();
    error NotTokenOwner();
    error RecipientAttestationInvalid();
    error CloneNotAuthorized();

    struct AgentRecord {
        bytes32 capsuleHash;
        uint32 version;
        bytes32 sealedKeyHash;
        uint256 parentTokenId;
        uint64 mintedAt;
    }

    bytes32 public constant RECIPIENT_ATTESTATION_TYPEHASH =
        keccak256("RecipientAttestation(uint256 tokenId,bytes32 sealedKeyHash,address recipient)");

    ProtocolCapsuleRegistry public immutable capsuleRegistry;

    uint256 private _nextTokenId = 1;
    mapping(uint256 => AgentRecord) private _agents;
    mapping(bytes32 => uint256) private _tokenByCapsule;
    mapping(uint256 => mapping(address => bytes)) private _usagePermissions;

    event AgentMinted(
        uint256 indexed tokenId,
        bytes32 indexed capsuleHash,
        uint32 version,
        string storageRoot,
        address indexed owner
    );
    event UsageAuthorized(uint256 indexed tokenId, address indexed executor, bytes permissions);
    event UsageRevoked(uint256 indexed tokenId, address indexed executor);
    event KeyRotated(uint256 indexed tokenId, bytes32 newSealedKeyHash, address indexed recipient);
    event AgentCloned(uint256 indexed parentId, uint256 indexed childId, address indexed to);

    constructor(
        ProtocolCapsuleRegistry registry_
    ) ERC721("Blackbox Commons Protocol Agents", "BBCP") EIP712("BlackboxCommons", "1") {
        capsuleRegistry = registry_;
    }

    /// @notice Tokenize a capsule the caller published through the quality gates.
    /// @param capsuleHash Canonical SHA-256 digest anchored in ProtocolCapsuleRegistry.
    /// @param version Capsule version anchored in ProtocolCapsuleRegistry.
    /// @param sealedKeyBlob URI/root of the sealed recovery key material for the owner
    ///        (the 0G Storage root of the encrypted envelope in practice).
    function mintAgent(bytes32 capsuleHash, uint32 version, string calldata sealedKeyBlob)
        external
        returns (uint256 tokenId)
    {
        address publisher = capsuleRegistry.publisherOf(capsuleHash, version);
        if (publisher == address(0)) revert CapsuleNotPublished();
        if (publisher != msg.sender) revert NotCapsulePublisher();
        if (capsuleRegistry.accuracyOf(capsuleHash, version) < 8000) {
            revert CapsuleBelowQualityGate();
        }
        if (_tokenByCapsule[capsuleHash] != 0) revert CapsuleAlreadyTokenized();

        tokenId = _nextTokenId++;
        _agents[tokenId] = AgentRecord({
            capsuleHash: capsuleHash,
            version: version,
            sealedKeyHash: keccak256(bytes(sealedKeyBlob)),
            parentTokenId: 0,
            mintedAt: uint64(block.timestamp)
        });
        _tokenByCapsule[capsuleHash] = tokenId;
        _mint(msg.sender, tokenId);

        emit AgentMinted(tokenId, capsuleHash, version, capsuleRegistry.rootOf(capsuleHash, version), msg.sender);
    }

    /// @notice ERC-7857 authorizeUsage: grant an executor rights to USE the recovered
    ///         protocol without owning it (Protocol-as-a-Service licensing).
    function authorizeUsage(uint256 tokenId, address executor, bytes calldata permissions) public {
        if (ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        if (permissions.length == 0) {
            delete _usagePermissions[tokenId][executor];
            emit UsageRevoked(tokenId, executor);
            return;
        }
        _usagePermissions[tokenId][executor] = permissions;
        emit UsageAuthorized(tokenId, executor, permissions);
    }

    /// @notice ERC-7857 transfer with metadata re-encryption. The recipient attests
    ///         the re-sealed key via EIP-712 signature in place of a TEE oracle.
    function transfer(
        address from,
        address to,
        uint256 tokenId,
        bytes calldata sealedKey,
        bytes calldata proof
    ) external {
        if (_agents[tokenId].capsuleHash == bytes32(0)) revert TokenNotBound();
        if (ownerOf(tokenId) != from) revert NotTokenOwner();
        if (to == address(0)) revert RecipientAttestationInvalid();
        _verifyRecipientAttestation(tokenId, to, sealedKey, proof);

        _agents[tokenId].sealedKeyHash = keccak256(sealedKey);
        emit KeyRotated(tokenId, keccak256(sealedKey), to);
        _transfer(from, to, tokenId);
    }

    /// @notice ERC-7857 clone: the owner issues a lineage-tracked copy of the agent
    ///         to a licensee with its own sealed key (scoped protocol fork).
    function clone(address to, uint256 tokenId, bytes calldata sealedKey, bytes calldata proof)
        external
        returns (uint256 newTokenId)
    {
        AgentRecord memory parent = _agents[tokenId];
        if (parent.capsuleHash == bytes32(0)) revert TokenNotBound();
        bool isOwner = ownerOf(tokenId) == msg.sender;
        bool isLicensed = _usagePermissions[tokenId][msg.sender].length > 0;
        if (!isOwner && !isLicensed) revert CloneNotAuthorized();
        if (to == address(0)) revert RecipientAttestationInvalid();
        _verifyRecipientAttestation(tokenId, to, sealedKey, proof);

        newTokenId = _nextTokenId++;
        _agents[newTokenId] = AgentRecord({
            capsuleHash: parent.capsuleHash,
            version: parent.version,
            sealedKeyHash: keccak256(sealedKey),
            parentTokenId: tokenId,
            mintedAt: uint64(block.timestamp)
        });
        _mint(to, newTokenId);
        emit AgentCloned(tokenId, newTokenId, to);
    }

    function usagePermissions(uint256 tokenId, address executor)
        external
        view
        returns (bytes memory)
    {
        return _usagePermissions[tokenId][executor];
    }

    /// @notice EIP-712 digest a recipient must sign to attest a re-sealed key.
    ///         Exposed so browser wallets can produce the attestation with ethers.
    function attestationDigest(uint256 tokenId, bytes32 sealedKeyHash, address recipient)
        public
        view
        returns (bytes32)
    {
        bytes32 structHash =
            keccak256(abi.encode(RECIPIENT_ATTESTATION_TYPEHASH, tokenId, sealedKeyHash, recipient));
        return _hashTypedDataV4(structHash);
    }

    function agentRecord(uint256 tokenId) external view returns (AgentRecord memory) {
        return _agents[tokenId];
    }

    function tokenByCapsule(bytes32 capsuleHash) external view returns (uint256) {
        return _tokenByCapsule[capsuleHash];
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        AgentRecord memory agent = _agents[tokenId];
        if (agent.capsuleHash == bytes32(0)) revert TokenNotBound();
        string memory root = capsuleRegistry.rootOf(agent.capsuleHash, agent.version);
        uint16 accuracy = capsuleRegistry.accuracyOf(agent.capsuleHash, agent.version);
        return string(
            abi.encodePacked(
                "data:application/json,",
                '{"name":"Recovered Protocol Agent #',
                tokenId.toString(),
                '","description":"Executable protocol recovered by Blackbox Commons; encrypted intelligence on 0G Storage, quality-gated on 0G Chain.","capsuleHash":"',
                _toHex(agent.capsuleHash),
                '","version":',
                uint256(agent.version).toString(),
                '","storageRoot":"',
                root,
                '","heldOutAccuracyBps":',
                uint256(accuracy).toString(),
                '","parentTokenId":',
                agent.parentTokenId.toString(),
                "}"
            )
        );
    }

    function _verifyRecipientAttestation(
        uint256 tokenId,
        address recipient,
        bytes calldata sealedKey,
        bytes calldata proof
    ) internal view {
        bytes32 digest = attestationDigest(tokenId, keccak256(sealedKey), recipient);
        address recovered = ECDSA.recover(digest, proof);
        if (recovered != recipient) revert RecipientAttestationInvalid();
    }

    function _toHex(bytes32 value) internal pure returns (string memory) {
        bytes memory alphabet = "0123456789abcdef";
        bytes memory out = new bytes(66);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < 32; i++) {
            out[2 + i * 2] = alphabet[uint8(value[i] >> 4)];
            out[3 + i * 2] = alphabet[uint8(value[i] & 0x0f)];
        }
        return string(out);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, IERC165)
        returns (bool)
    {
        return interfaceId == type(IERC7857).interfaceId || super.supportsInterface(interfaceId);
    }
}
