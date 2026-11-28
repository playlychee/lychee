/**
 * A minimal EIP-1193 test wallet injected into the page. It announces itself via
 * EIP-6963 and forwards every request to a local Anvil node, whose default account
 * is unlocked — so `eth_sendTransaction` is signed by Anvil. Local testing only.
 */
export function injectedWalletScript(rpcUrl: string, account: string) {
  return `
(() => {
  const RPC = ${JSON.stringify(rpcUrl)};
  const ACCOUNT = ${JSON.stringify(account)};
  let id = 0;
  let authorized = false; // like a real wallet: no accounts until the user connects
  const listeners = {};
  const rpc = async (method, params) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: params ?? [] }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; throw e; }
    return j.result;
  };
  const provider = {
    isLycheeTestWallet: true,
    async request({ method, params }) {
      switch (method) {
        case "eth_requestAccounts":
          authorized = true;
          return [ACCOUNT];
        case "eth_accounts":
          return authorized ? [ACCOUNT] : [];
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain":
          return null;
        case "wallet_requestPermissions":
        case "wallet_getPermissions":
          return [{ parentCapability: "eth_accounts" }];
        default:
          return rpc(method, params);
      }
    },
    on(ev, fn) { (listeners[ev] ??= []).push(fn); return provider; },
    removeListener(ev, fn) { listeners[ev] = (listeners[ev] ?? []).filter((f) => f !== fn); return provider; },
  };
  const info = { uuid: "7b1f6c3e-0000-4000-8000-000000000001", name: "Lychee Test Wallet", icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Ccircle cx='4' cy='4' r='4' fill='%23b84651'/%3E%3C/svg%3E", rdns: "xyz.lychee.testwallet" };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
})();`;
}
