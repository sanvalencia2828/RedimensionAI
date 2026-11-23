import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findWallet, detectWallets, type WalletProvider } from '../app/lib/wallet.ts'

const fake = (flags: Partial<WalletProvider>): WalletProvider => ({
  request: async () => [],
  on: () => {},
  ...flags,
})

test('findWallet: only MetaMask installed, asking for Phantom returns null', () => {
  const eth = fake({ isMetaMask: true })
  assert.equal(findWallet(eth, 'phantom'), null)
  assert.equal(findWallet(eth, 'metamask'), eth)
  assert.deepEqual(detectWallets(eth), ['metamask'])
})

test('findWallet: picks the matching provider from several', () => {
  const mm = fake({ isMetaMask: true })
  const cb = fake({ isCoinbaseWallet: true })
  const eth = fake({ providers: [mm, cb] })
  assert.equal(findWallet(eth, 'coinbase'), cb)
  assert.equal(findWallet(eth, 'phantom'), null)
  assert.deepEqual(detectWallets(eth), ['metamask', 'coinbase'])
})

test('findWallet: no wallet in the browser', () => {
  assert.equal(findWallet(undefined, 'metamask'), null)
  assert.deepEqual(detectWallets(undefined), [])
})
