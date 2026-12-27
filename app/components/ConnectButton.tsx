'use client'

import { useEffect, useState } from 'react'
import { addWallet, legacyWallet, restoreAddress, watchWallets, type Wallet, type WalletProvider } from '@/app/lib/wallet'

declare global {
  interface Window {
    ethereum?: WalletProvider
  }
}

const STORAGE_KEY = 'connectedWallet'

const INSTALL_OPTIONS = [
  { rdns: 'io.metamask', name: 'MetaMask', icon: '🦊', url: 'https://metamask.io/download/' },
  { rdns: 'com.coinbase.wallet', name: 'Coinbase Wallet', icon: '💰', url: 'https://www.coinbase.com/wallet' },
  { rdns: 'app.phantom', name: 'Phantom', icon: '👻', url: 'https://phantom.app/download' },
]

const truncateAddress = (addr: string) => `${addr.slice(0, 6)}...${addr.slice(-4)}`

export function ConnectButton() {
  const [address, setAddress] = useState<string | null>(null)
  const [provider, setProvider] = useState<WalletProvider | null>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [wallets, setWallets] = useState<Wallet[]>([])

  // Detectar wallets y restaurar solo la que quedó conectada
  useEffect(() => {
    const restore = (wallet: Wallet) => {
      restoreAddress(wallet, localStorage.getItem(STORAGE_KEY))
        .then((addr) => {
          // puede haberse desconectado mientras la wallet respondía
          if (!addr || localStorage.getItem(STORAGE_KEY) !== wallet.info.rdns) return
          setProvider(wallet.provider)
          setAddress(addr)
        })
        .catch(() => {})
    }
    const legacy = legacyWallet(window.ethereum)
    if (legacy) restore(legacy)
    return watchWallets(window, (wallet) => {
      setWallets((list) => addWallet(list, wallet))
      restore(wallet)
    })
  }, [])

  async function connectWallet(wallet: Wallet) {
    setShowModal(false)
    setIsConnecting(true)
    try {
      const accounts = await wallet.provider.request({ method: 'eth_requestAccounts' }) as string[]
      if (accounts?.length) {
        localStorage.setItem(STORAGE_KEY, wallet.info.rdns)
        setProvider(wallet.provider)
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
    setProvider(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  // Escuchar cambios de cuenta de la wallet conectada
  useEffect(() => {
    if (!provider) return
    const onAccountsChanged = (accounts: unknown) => {
      const accs = accounts as string[]
      setAddress(accs?.length ? accs[0] : null)
    }
    provider.on?.('accountsChanged', onAccountsChanged)
    return () => provider.removeListener?.('accountsChanged', onAccountsChanged)
  }, [provider])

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

  // El modal solo se abre en el navegador, así que aquí window siempre existe
  const legacy = showModal && !wallets.length ? legacyWallet(window.ethereum) : null
  const detected = legacy ? [legacy] : wallets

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
              {detected.map(wallet => (
                <button
                  key={wallet.info.rdns}
                  className="wallet-option"
                  onClick={() => connectWallet(wallet)}
                >
                  <span className="wallet-option-icon">
                    {wallet.info.icon ? <img src={wallet.info.icon} alt="" width={28} height={28} /> : '🔗'}
                  </span>
                  <div className="wallet-option-info">
                    <strong>{wallet.info.name}</strong>
                    <small>Detectado</small>
                  </div>
                  <span className="wallet-option-arrow">→</span>
                </button>
              ))}
              {INSTALL_OPTIONS.filter(o => !detected.some(w => w.info.rdns === o.rdns)).map(option => (
                <a
                  key={option.rdns}
                  className="wallet-option"
                  href={option.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="wallet-option-icon">{option.icon}</span>
                  <div className="wallet-option-info">
                    <strong>{option.name}</strong>
                    <small>Instalar</small>
                  </div>
                  <span className="wallet-option-arrow">→</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
