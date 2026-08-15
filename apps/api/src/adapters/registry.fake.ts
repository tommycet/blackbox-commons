import type { ProtocolCapsule } from "@blackbox/protocol-core";
import type { PublishPayload, RegistryAdapter } from "./registry.js";

export class FakeRegistryAdapter implements RegistryAdapter {
  constructor(private readonly to = "0x0000000000000000000000000000000000001666") {}
  async buildPublishPayload(_capsule: ProtocolCapsule, _capsuleDigest: string, _storageRoot: string, _version = 1): Promise<PublishPayload> {
    return { chainId: 16661, to: this.to, data: "0xfake", value: "0x0" };
  }
}
