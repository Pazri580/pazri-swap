# Pazri Swap

Mini exchange built with the Ammora SDK on GIWA Sepolia testnet — a builder
project for the Ammora Season 2 builder mission ("Ship an exchange or
launchpad with the Ammora SDK").

Live: https://pazri580.github.io/pazri-swap/

## What it does

- Live ETH ⇄ tAMM quotes from the Ammora pool (`quoteExactIn`)
- Exact-input swaps through the official Ammora native router, with 1%
  slippage protection (minimum-received) and a 10-minute deadline
- Connect injected wallet (MetaMask etc.), auto-switch/add GIWA Sepolia
  (chain 91342), balances, transaction links to the GIWA explorer
- Pool price, GIWA ETH Vault total deposited, pool liquidity, block height

Test assets only. GIWA Sepolia is a testnet; ETH and tAMM there have no
monetary value. Visitors connect and sign with their own wallet — this page
contains no keys.

## SDK usage

Built with [`@ammora-protocol/sdk@0.4.3`](https://docs.ammora.org) + viem:

- `giwaSepoliaNativeRouters` — official deployment catalog; the native router
  address (`0x4FC91b90087288520A7bB4aA7Ab5441bb4E9C496`, entry `v5`) is
  resolved from the SDK at runtime
- `ammoraV3NativeRouterAbi` — `swapPoolExactInNative` (buy) and
  `swapPoolExactInForNative` (sell, exact-amount approval first)
- `ammPoolAbi` — `quoteExactIn` against pool
  `0x1EF92A6a9BB4bBed2b385Dd5E688F88e7965BCf8`
- `TAMM_TOKEN_NAME` / `TAMM_TOKEN_SYMBOL` / `TAMM_TOKEN_DECIMALS` constants

tAMM token: `0x10B3Cc2fc981277Ada576891CF649D0ABA768B06` ·
GIWA ETH Vault: `0x016e6B1c6e73152eA8C33CDA7D960D08608f7c4b`

## Develop

```sh
npm install
npm run build   # esbuild -> bundle.js
npm run serve   # local static server
```

Source: `src/main.js`, page: `index.html`, built bundle: `bundle.js`
(committed so GitHub Pages can serve it directly).

## Links

- Ammora: https://ammora.org · Season 2 missions: https://ammora.org/waitlist
- Ammora docs / SDK: https://docs.ammora.org
- GIWA Sepolia explorer: https://sepolia-explorer.giwa.io
- GIWA faucet: https://faucet.giwa.io

Independent builder project; not affiliated with Ammora or GIWA.
