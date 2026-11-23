export interface WalletProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on: (event: string, callback: (args: unknown) => void) => void
  removeListener?: (event: string, callback: (args: unknown) => void) => void
  isMetaMask?: boolean
  isCoinbaseWallet?: boolean
  isPhantom?: boolean
  providers?: WalletProvider[]
}

export const WALLET_IDS = ['metamask', 'coinbase', 'phantom'] as const

function isWallet(p: WalletProvider, walletType: string): boolean {
  if (walletType === 'metamask') return !!p.isMetaMask
  if (walletType === 'coinbase') return !!p.isCoinbaseWallet
  if (walletType === 'phantom') return !!p.isPhantom
  return false
}

// Solo la wallet pedida; null significa "no instalada"
export function findWallet(eth: WalletProvider | undefined, walletType?: string): WalletProvider | null {
  if (!eth) return null
  if (!walletType) return eth
  const candidates = eth.providers?.length ? eth.providers : [eth]
  return candidates.find(p => isWallet(p, walletType)) ?? null
}

export function detectWallets(eth: WalletProvider | undefined): string[] {
  return WALLET_IDS.filter(id => findWallet(eth, id))
}
