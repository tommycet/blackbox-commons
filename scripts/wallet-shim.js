// Wallet shim for the demo: delegates real signing to the local demo signer.
// Injected into the page as window.ethereum before the app loads.
(() => {
  // Same-origin relative paths: the dev server proxies /signer to the local
  // demo signer, so this works over the HTTPS tunnel without mixed content.
  const SIGNER = "/signer";
  const CHAIN_ID_HEX = "0x40ea"; // 16602 Galileo
  window.ethereum = {
    isMetaMask: true,
    async request({ method, params }) {
      if (method === "eth_requestAccounts" || method === "eth_accounts") {
        const res = await fetch(`${SIGNER}/accounts`);
        return await res.json();
      }
      if (method === "wallet_switchEthereumChain") return null;
      if (method === "eth_chainId") return CHAIN_ID_HEX;
      if (method === "eth_sendTransaction") {
        const [tx] = params;
        const res = await fetch(`${SIGNER}/sign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ to: tx.to, data: tx.data, value: tx.value ?? "0x0" }),
        });
        const body = await res.json();
        if (!body.hash) throw new Error(body.error ?? "sign failed");
        return body.hash;
      }
      if (method === "eth_getTransactionReceipt") {
        const [hash] = params;
        const res = await fetch("https://evmrpc-testnet.0g.ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", method: "eth_getTransactionReceipt", params: [hash], id: 1 }),
        });
        return (await res.json()).result;
      }
      return null;
    },
    on() {}, removeListener() {},
  };
})();
