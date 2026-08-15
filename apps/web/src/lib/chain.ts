export const ZERO_G_MAINNET = { chainId: 16661, rpcUrl: "https://evmrpc.0g.ai", explorer: "https://chainscan.0g.ai" };

export interface InjectedWallet {
  request(args: { method: string; params?: unknown[] }): Promise<string | string[]>;
}

export function injectedWallet(): InjectedWallet | undefined {
  return (window as Window & { ethereum?: InjectedWallet }).ethereum;
}

export async function submitInjectedTransaction(payload: { chainId: number; to: string; data: string; value?: string }): Promise<string> {
  const wallet = injectedWallet();
  if (!wallet) throw new Error("Connect an injected wallet to publish on 0G mainnet");
  if (payload.chainId !== ZERO_G_MAINNET.chainId) throw new Error(`Unexpected chain ID ${payload.chainId}`);
  const accounts = (await wallet.request({ method: "eth_requestAccounts" })) as string[];
  await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId: `0x${ZERO_G_MAINNET.chainId.toString(16)}` }] });
  return (await wallet.request({ method: "eth_sendTransaction", params: [{ from: accounts[0], to: payload.to, data: payload.data, value: payload.value ?? "0x0" }] })) as string;
}

export function chainscanUrl(txHash: string): string { return `${ZERO_G_MAINNET.explorer}/tx/${txHash}`; }
