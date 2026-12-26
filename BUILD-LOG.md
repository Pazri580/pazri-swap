# Pazri Swap — build log (27 Des 2026 ~01:10 WIB)

User menyetujui builder mission dibangun 27 Des 2026 01:07 WIB
("builder mission juga bangun").

## Hasil

- **Live**: https://pazri580.github.io/pazri-swap/ (HTTPS, GitHub Pages)
- **Repo**: https://github.com/Pazri580/pazri-swap (publik, branch master)
- **Nama proyek untuk form submit**: Pazri Swap
- Work dir: ~/workspace/ammora-builder/ (git repo; src/main.js, index.html,
  bundle.js hasil esbuild 588 KB ter-commit agar Pages bisa serve langsung)

## Yang dibangun

Mini exchange ETH ⇄ tAMM di GIWA Sepolia (chain 91342):

- Quote live dari pool `quoteExactIn`, arah buy/sell bisa dibalik (flip)
- Swap exact-input via router native Ammora, proteksi slippage 1%
  (minimum received), deadline 10 menit
- Sell: approve tAMM exact-amount ke router dulu bila allowance kurang
- Connect injected wallet, auto switch/add chain GIWA Sepolia, saldo
  ETH/tAMM, status tx + link explorer
- Statistik: harga pool (quote 1 ETH), total deposited GIWA ETH Vault,
  likuiditas tAMM di pool, block height (refresh 30 dtk)
- Label jelas testnet/test assets, link ammora.org, docs, faucet, explorer,
  repo. Tanpa key/alamat wallet user di halaman (dicek: 0 kemunculan).

## Bukti pemakaian SDK (@ammora-protocol/sdk@0.4.3 + viem)

- `giwaSepoliaNativeRouters` — katalog deployment resmi SDK; alamat router
  `0x4FC91b90087288520A7bB4aA7Ab5441bb4E9C496` (entry `v5`) diambil dari SDK
  saat runtime, cocok alamat terverifikasi riset.
- `ammoraV3NativeRouterAbi` — `swapPoolExactInNative` /
  `swapPoolExactInForNative`.
- `ammPoolAbi` — `quoteExactIn` ke pool
  `0x1EF92A6a9BB4bBed2b385Dd5E688F88e7965BCf8`.
- Konstanta `TAMM_TOKEN_NAME/SYMBOL/DECIMALS` dari SDK.
- Satu-satunya ABI inline: `totalDeposited()` vault (tidak ada di SDK).
- Bundle publik terverifikasi memuat `swapPoolExactInNative` dan
  `quoteExactIn`; quote live terverifikasi read-only:
  0,0005 ETH → 0,078143 tAMM (27 Des ~01:10 WIB).

## Hosting

Cloudflare wrangler tidak terpasang dan tidak ada auth Cloudflare tersimpan
di VM (hanya log lama), jadi dipakai jalur cadangan: GitHub Pages via `gh`
(akun Pazri580 terautentikasi). Pages aktif dari master `/`, HTTPS enforced,
status built, halaman + bundle HTTP 200 terverifikasi dari URL publik.

## Belum dilakukan (bagian user)

- Post X (draft disiapkan di laporan parent)
- Submit form builder mission di UI Ammora (nama + URL website + link post X)
- Tidak ada transaksi yang dikirim selama build/verifikasi.
