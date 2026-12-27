import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addWallet, legacyWallet, restoreAddress, watchWallets, type Wallet } from '../app/lib/wallet.ts'

const fake = (rdns: string): Wallet => ({
  info: { rdns, name: rdns },
  provider: { request: async () => ['0xabc'] },
})

// Página con wallets que responden a eip6963:requestProvider, como las extensiones reales
function page(...wallets: Wallet[]) {
  const target = new EventTarget()
  const announce = () => wallets.forEach(detail =>
    target.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail })))
  target.addEventListener('eip6963:requestProvider', announce)
  return { target, announce }
}

test('watchWallets: lists Brave, MetaMask and Phantom together, without duplicates', () => {
  const { target, announce } = page(fake('com.brave.wallet'), fake('io.metamask'), fake('app.phantom'))
  let list: Wallet[] = []
  const stop = watchWallets(target, w => { list = addWallet(list, w) })
  announce()
  assert.deepEqual(list.map(w => w.info.rdns), ['com.brave.wallet', 'io.metamask', 'app.phantom'])
  stop()
  list = []
  announce()
  assert.equal(list.length, 0)
})

test('restoreAddress: only the saved wallet reconnects, none after disconnecting', async () => {
  assert.equal(await restoreAddress(fake('io.metamask'), 'io.metamask'), '0xabc')
  assert.equal(await restoreAddress(fake('app.phantom'), 'io.metamask'), null)
  assert.equal(await restoreAddress(fake('io.metamask'), null), null)
})

test('legacyWallet: null when there is no window.ethereum', () => {
  assert.equal(legacyWallet(undefined), null)
})
