export interface WalletProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, callback: (args: unknown) => void) => void
  removeListener?: (event: string, callback: (args: unknown) => void) => void
}

// EIP-6963: cada wallet anuncia su nombre, icono e identificador (rdns)
export interface Wallet {
  info: { rdns: string; name: string; icon?: string }
  provider: WalletProvider
}

// Avisa de cada wallet instalada; devuelve la función de limpieza
export function watchWallets(target: EventTarget, onWallet: (wallet: Wallet) => void) {
  const onAnnounce = (e: Event) => onWallet((e as CustomEvent<Wallet>).detail)
  target.addEventListener('eip6963:announceProvider', onAnnounce)
  target.dispatchEvent(new Event('eip6963:requestProvider'))
  return () => target.removeEventListener('eip6963:announceProvider', onAnnounce)
}

export function addWallet(list: Wallet[], wallet: Wallet): Wallet[] {
  return list.some(w => w.info.rdns === wallet.info.rdns) ? list : [...list, wallet]
}

// Wallets antiguas sin EIP-6963: solo están en window.ethereum y no dicen su nombre
export function legacyWallet(eth: WalletProvider | undefined): Wallet | null {
  return eth ? { info: { rdns: 'injected', name: 'Wallet del navegador' }, provider: eth } : null
}

// Cuenta ya autorizada, solo si es la wallet que el usuario dejó conectada
export async function restoreAddress(wallet: Wallet, savedRdns: string | null): Promise<string | null> {
  if (!savedRdns || wallet.info.rdns !== savedRdns) return null
  const accounts = await wallet.provider.request({ method: 'eth_accounts' }) as string[]
  return accounts?.[0] ?? null
}
