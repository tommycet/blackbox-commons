export const ZERO_G_MAINNET = { chainId: 16661, rpcUrl: "https://evmrpc.0g.ai", explorer: "https://chainscan.0g.ai" };
export const ZERO_G_GALILEO = { chainId: 16602, rpcUrl: "https://evmrpc-testnet.0g.ai", explorer: "https://chainscan-galileo.0g.ai" };

export function networkForChain(chainId: number) {
  if (chainId === ZERO_G_MAINNET.chainId) return ZERO_G_MAINNET;
  if (chainId === ZERO_G_GALILEO.chainId) return ZERO_G_GALILEO;
  throw new Error(`Unsupported 0G chain ID ${chainId}`);
}

export interface InjectedWallet {
  request(args: { method: string; params?: unknown[] }): Promise<string | string[]>;
}

export function injectedWallet(): InjectedWallet | undefined {
  return (window as Window & { ethereum?: InjectedWallet }).ethereum;
}

export async function submitInjectedTransaction(payload: { chainId: number; to: string; data: string; value?: string }): Promise<string> {
  const wallet = injectedWallet();
  if (!wallet) throw new Error("Connect an injected wallet to publish on 0G");
  const network = networkForChain(payload.chainId);
  const accounts = (await wallet.request({ method: "eth_requestAccounts" })) as string[];
  await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId: `0x${network.chainId.toString(16)}` }] });
  return (await wallet.request({ method: "eth_sendTransaction", params: [{ from: accounts[0], to: payload.to, data: payload.data, value: payload.value ?? "0x0" }] })) as string;
}

export function chainscanUrl(txHash: string, chainId = ZERO_G_MAINNET.chainId): string { return `${networkForChain(chainId).explorer}/tx/${txHash}`; }
