export const ZERO_G_MAINNET = { chainId: 16661, rpcUrl: "https://evmrpc.0g.ai", explorer: "https://chainscan.0g.ai" };
export async function submitInjectedTransaction(payload: { to: string; data: string; value?: string }): Promise<string> {
  const ethereum = (window as Window & { ethereum?: { request(args: { method: string; params?: unknown[] }): Promise<string> } }).ethereum;
  if (!ethereum) throw new Error("No injected wallet available");
  return ethereum.request({ method: "eth_sendTransaction", params: [{ to: payload.to, data: payload.data, value: payload.value ?? "0x0" }] });
}
