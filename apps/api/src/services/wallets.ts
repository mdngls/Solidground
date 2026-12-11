/** Read-only public wallet portfolio. Public addresses only.
 *  SECURITY: this system NEVER accepts, stores, or transmits private keys or seed phrases.
 *  Signing happens exclusively inside the user's own wallet/hardware device. */
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
export function isPublicEvmAddress(value: string): boolean { return EVM_ADDRESS.test(value); }
const RPCS: Record<string, string> = {
  ethereum: "https://cloudflare-eth.com", bsc: "https://bsc-dataseed1.binance.org",
  arbitrum: "https://arb1.arbitrum.io/rpc", base: "https://mainnet.base.org",
  optimism: "https://mainnet.optimism.io", polygon: "https://polygon-rpc.com",
};
export async function nativeBalances(address: string): Promise<Array<{ chain: string; balance: number; txCount: number }>> {
  if (!isPublicEvmAddress(address)) throw new Error("Invalid public EVM address");
  const call = async (url: string, method: string) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [address, "latest"] }) });
    const d = (await res.json()) as { result?: string };
    return d.result ? parseInt(d.result, 16) : 0;
  };
  return Promise.all(Object.entries(RPCS).map(async ([chain, url]) => {
    try {
      const [wei, txCount] = await Promise.all([call(url, "eth_getBalance"), call(url, "eth_getTransactionCount")]);
      return { chain, balance: wei / 1e18, txCount };
    } catch { return { chain, balance: 0, txCount: 0 }; }
  }));
}
