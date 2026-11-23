'use client'

import { useEffect, useState } from 'react'
import { findWallet, detectWallets, type WalletProvider } from '@/app/lib/wallet'

declare global {
  interface Window {
    ethereum?: WalletProvider
  }
}

const INSTALL_URLS: Record<string, string> = {
  metamask: 'https://metamask.io/download/',
  coinbase: 'https://www.coinbase.com/wallet',
  phantom: 'https://phantom.app/download',
}

const walletOptions = [
  { id: 'metamask', name: 'MetaMask', icon: '🦊', color: '#E2761B' },
  { id: 'coinbase', name: 'Coinbase Wallet', icon: '💰', color: '#0052FF' },
  { id: 'phantom', name: 'Phantom', icon: '👻', color: '#AB9FF2' },
]

const truncateAddress = (addr: string) => `${addr.slice(0, 6)}...${addr.slice(-4)}`

export function ConnectButton() {
  const [address, setAddress] = useState<string | null>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [showModal, setShowModal] = useState(false)
  // En estado (no en render) para no romper la hidratación: window no existe en el servidor
  const [availableWallets, setAvailableWallets] = useState<string[]>([])

  useEffect(() => {
    setAvailableWallets(detectWallets(window.ethereum))
  }, [])

  async function connectWallet(walletType: string) {
    setShowModal(false)
    const provider = findWallet(window.ethereum, walletType)
    if (!provider) {
      window.open(INSTALL_URLS[walletType], '_blank')
      return
    }

    setIsConnecting(true)
    try {
      const accounts = await provider.request({ method: 'eth_requestAccounts' }) as string[]
      if (accounts?.length) {
        localStorage.setItem('connectedWallet', walletType)
        setAddress(accounts[0])
      }
    } catch (error) {
      console.error('Error connecting:', error)
    } finally {
      setIsConnecting(false)
    }
  }

  function disconnect() {
    setAddress(null)
    localStorage.removeItem('connectedWallet')
  }

  // Restaurar la conexión guardada
  useEffect(() => {
    const savedWallet = localStorage.getItem('connectedWallet')
    if (!savedWallet) return
    const provider = findWallet(window.ethereum, savedWallet)
    if (!provider) return

    provider.request({ method: 'eth_accounts' })
      .then((accounts) => {
        const accs = accounts as string[]
        if (accs?.length) setAddress(accs[0])
      })
      .catch(() => {})
  }, [])

  // Escuchar cambios de cuenta mientras haya una conectada (también tras el primer connect)
  useEffect(() => {
    if (!address) return
    const provider = findWallet(window.ethereum, localStorage.getItem('connectedWallet') ?? undefined)
    if (!provider) return

    const onAccountsChanged = (accounts: unknown) => {
      const accs = accounts as string[]
      setAddress(accs?.length ? accs[0] : null)
    }
    provider.on('accountsChanged', onAccountsChanged)
    return () => provider.removeListener?.('accountsChanged', onAccountsChanged)
  }, [address])

  // Cerrar el modal con Escape
  useEffect(() => {
    if (!showModal) return
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowModal(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showModal])

  if (address) {
    return (
      <div className="wallet-info connected">
        <button
          onClick={() => navigator.clipboard.writeText(address)}
          className="wallet-address"
          title={`${address} (click para copiar)`}
        >
          {truncateAddress(address)}
        </button>
        <button
          onClick={disconnect}
          className="btn-disconnect"
          title="Desconectar"
          aria-label="Desconectar"
        >
          ✕
        </button>
      </div>
    )
  }

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="btn-wallet"
        disabled={isConnecting}
      >
        <span className="wallet-icon">{isConnecting ? '⏳' : '🔗'}</span>
        <span className="wallet-text">
          {isConnecting ? 'Conectando...' : 'Conectar Wallet'}
        </span>
      </button>

      {/* Modal de selección de wallet */}
      {showModal && (
        <div className="wallet-modal" onClick={() => setShowModal(false)}>
          <div
            className="wallet-modal-content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-modal-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="wallet-modal-header">
              <h3 id="wallet-modal-title">Conecta tu Wallet</h3>
              <button
                className="wallet-modal-close"
                aria-label="Cerrar"
                autoFocus
                onClick={() => setShowModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="wallet-modal-body">
              {walletOptions.map(wallet => (
                <button
                  key={wallet.id}
                  className="wallet-option"
                  onClick={() => connectWallet(wallet.id)}
                  style={{ '--wallet-color': wallet.color } as React.CSSProperties}
                >
                  <span className="wallet-option-icon">{wallet.icon}</span>
                  <div className="wallet-option-info">
                    <strong>{wallet.name}</strong>
                    <small>{availableWallets.includes(wallet.id) ? 'Detectado' : 'Instalar'}</small>
                  </div>
                  <span className="wallet-option-arrow">→</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
