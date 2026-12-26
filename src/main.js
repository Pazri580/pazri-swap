// Pazri Swap — mini exchange built with the Ammora SDK on GIWA Sepolia testnet.
// SDK usage (@ammora-protocol/sdk@0.4.3):
//   - giwaSepoliaNativeRouters: official deployment catalog -> native router address
//   - ammoraV3NativeRouterAbi: swapPoolExactInNative / swapPoolExactInForNative
//   - ammPoolAbi: pool quoteExactIn for live quotes
//   - TAMM_TOKEN_* constants for token metadata
import {
  giwaSepoliaNativeRouters,
  ammoraV3NativeRouterAbi,
  ammPoolAbi,
  TAMM_TOKEN_NAME,
  TAMM_TOKEN_SYMBOL,
  TAMM_TOKEN_DECIMALS,
} from '@ammora-protocol/sdk';
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseEther,
  parseUnits,
  formatEther,
  formatUnits,
  erc20Abi,
  zeroAddress,
} from 'viem';

const CHAIN_ID = 91342;
const CHAIN_HEX = '0x164ce';
const RPC_URL = 'https://sepolia-rpc.giwa.io';
const EXPLORER = 'https://sepolia-explorer.giwa.io';
const POOL = '0x1EF92A6a9BB4bBed2b385Dd5E688F88e7965BCf8';
const TAMM = '0x10B3Cc2fc981277Ada576891CF649D0ABA768B06';
const WETH = '0x4200000000000000000000000000000000000006';
const VAULT = '0x016e6B1c6e73152eA8C33CDA7D960D08608f7c4b';
const SLIPPAGE_BPS = 100n; // 1%

// Router address comes from the SDK's official GIWA Sepolia deployment catalog.
const routerEntry = giwaSepoliaNativeRouters.find((e) => e.id === 'v5');
const ROUTER = routerEntry.router.address;

// Vault totalDeposited is not part of the SDK ABIs; one-function read ABI.
const vaultAbi = [
  {
    type: 'function',
    name: 'totalDeposited',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
];

const publicClient = createPublicClient({ transport: http(RPC_URL) });

const $ = (id) => document.getElementById(id);
const els = {
  connectBtn: $('connectBtn'),
  accountLabel: $('accountLabel'),
  dirLabelIn: $('dirLabelIn'),
  dirLabelOut: $('dirLabelOut'),
  amountIn: $('amountIn'),
  amountOut: $('amountOut'),
  flipBtn: $('flipBtn'),
  rateLine: $('rateLine'),
  minLine: $('minLine'),
  balIn: $('balIn'),
  balOut: $('balOut'),
  swapBtn: $('swapBtn'),
  status: $('status'),
  statPrice: $('statPrice'),
  statVault: $('statVault'),
  statPool: $('statPool'),
  statBlock: $('statBlock'),
};

let account = null;
let direction = 'buy'; // buy: ETH -> tAMM, sell: tAMM -> ETH
let quoteOut = null; // bigint raw
let quoteTimer = null;

const inDecimals = () => (direction === 'buy' ? 18 : TAMM_TOKEN_DECIMALS);
const outDecimals = () => (direction === 'buy' ? TAMM_TOKEN_DECIMALS : 18);
const inSymbol = () => (direction === 'buy' ? 'ETH' : TAMM_TOKEN_SYMBOL);
const outSymbol = () => (direction === 'buy' ? TAMM_TOKEN_SYMBOL : 'ETH');

function fmt(raw, decimals, maxFrac = 6) {
  const s = formatUnits(raw, decimals);
  const [whole, frac = ''] = s.split('.');
  const trimmed = frac.slice(0, maxFrac).replace(/0+$/, '');
  return trimmed ? `${whole}.${trimmed}` : whole;
}

function setStatus(html, kind = '') {
  els.status.innerHTML = html;
  els.status.className = `status ${kind}`;
}

async function refreshStats() {
  try {
    const [quote1Eth, vaultTotal, poolTamm, block] = await Promise.all([
      publicClient.readContract({
        address: POOL,
        abi: ammPoolAbi,
        functionName: 'quoteExactIn',
        args: [WETH, parseEther('1')],
      }),
      publicClient.readContract({
        address: VAULT,
        abi: vaultAbi,
        functionName: 'totalDeposited',
      }),
      publicClient.readContract({
        address: TAMM,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [POOL],
      }),
      publicClient.getBlockNumber(),
    ]);
    els.statPrice.textContent = `${fmt(quote1Eth, TAMM_TOKEN_DECIMALS, 2)} ${TAMM_TOKEN_SYMBOL} / ETH`;
    els.statVault.textContent = `${Number(formatEther(vaultTotal)).toLocaleString('en-US', { maximumFractionDigits: 1 })} ETH`;
    els.statPool.textContent = `${Number(formatUnits(poolTamm, TAMM_TOKEN_DECIMALS)).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${TAMM_TOKEN_SYMBOL}`;
    els.statBlock.textContent = `#${block.toLocaleString('en-US')}`;
  } catch (e) {
    els.statPrice.textContent = 'unavailable';
  }
}

async function refreshBalances() {
  if (!account) {
    els.balIn.textContent = '';
    els.balOut.textContent = '';
    return;
  }
  try {
    const [ethBal, tammBal] = await Promise.all([
      publicClient.getBalance({ address: account }),
      publicClient.readContract({
        address: TAMM,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
      }),
    ]);
    const inBal = direction === 'buy' ? ethBal : tammBal;
    const outBal = direction === 'buy' ? tammBal : ethBal;
    els.balIn.textContent = `Balance: ${fmt(inBal, inDecimals())} ${inSymbol()}`;
    els.balOut.textContent = `Balance: ${fmt(outBal, outDecimals())} ${outSymbol()}`;
  } catch {
    /* balances are best-effort */
  }
}

function parseAmountIn() {
  const v = els.amountIn.value.trim();
  if (!v || Number(v) <= 0) return null;
  try {
    return direction === 'buy' ? parseEther(v) : parseUnits(v, TAMM_TOKEN_DECIMALS);
  } catch {
    return null;
  }
}

async function refreshQuote() {
  const amountIn = parseAmountIn();
  quoteOut = null;
  if (!amountIn) {
    els.amountOut.value = '';
    els.rateLine.textContent = 'Enter an amount to see a live pool quote.';
    els.minLine.textContent = '';
    updateSwapBtn();
    return;
  }
  els.rateLine.textContent = 'Fetching quote from pool…';
  try {
    const tokenIn = direction === 'buy' ? WETH : TAMM;
    quoteOut = await publicClient.readContract({
      address: POOL,
      abi: ammPoolAbi,
      functionName: 'quoteExactIn',
      args: [tokenIn, amountIn],
    });
    els.amountOut.value = fmt(quoteOut, outDecimals());
    const rate = Number(formatUnits(quoteOut, outDecimals())) / Number(els.amountIn.value);
    els.rateLine.textContent = `1 ${inSymbol()} ≈ ${rate.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${outSymbol()} · via Ammora pool quoteExactIn`;
    const minOut = (quoteOut * (10000n - SLIPPAGE_BPS)) / 10000n;
    els.minLine.textContent = `Minimum received (1% slippage): ${fmt(minOut, outDecimals())} ${outSymbol()}`;
  } catch (e) {
    els.amountOut.value = '';
    els.rateLine.textContent = 'Quote unavailable for this amount.';
  }
  updateSwapBtn();
}

function updateSwapBtn() {
  if (!account) {
    els.swapBtn.textContent = 'Connect wallet';
  } else if (!parseAmountIn() || quoteOut === null) {
    els.swapBtn.textContent = 'Enter an amount';
  } else {
    els.swapBtn.textContent = direction === 'buy' ? `Buy ${TAMM_TOKEN_SYMBOL}` : `Sell ${TAMM_TOKEN_SYMBOL}`;
  }
}

async function ensureChain() {
  const chainId = await window.ethereum.request({ method: 'eth_chainId' });
  if (chainId === CHAIN_HEX) return true;
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: CHAIN_HEX }],
    });
    return true;
  } catch (e) {
    if (e.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: CHAIN_HEX,
            chainName: 'GIWA Sepolia',
            nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
            rpcUrls: [RPC_URL],
            blockExplorerUrls: [EXPLORER],
          },
        ],
      });
      return true;
    }
    return false;
  }
}

async function connect() {
  if (!window.ethereum) {
    setStatus('No injected wallet found. Install MetaMask (or open this page in a wallet browser), then connect.', 'err');
    return;
  }
  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    account = accounts[0];
    await ensureChain();
    els.accountLabel.textContent = `${account.slice(0, 6)}…${account.slice(-4)}`;
    els.connectBtn.textContent = 'Connected';
    setStatus(`Connected on GIWA Sepolia testnet. Test assets only — no real funds.`, 'ok');
    await refreshBalances();
    updateSwapBtn();
  } catch (e) {
    setStatus(`Connection rejected: ${e.message}`, 'err');
  }
}

async function swap() {
  if (!account) return connect();
  const amountIn = parseAmountIn();
  if (!amountIn || quoteOut === null) return;
  if (!(await ensureChain())) {
    setStatus('Please switch your wallet to GIWA Sepolia (chain 91342).', 'err');
    return;
  }
  const walletClient = createWalletClient({ transport: custom(window.ethereum) });
  const minOut = (quoteOut * (10000n - SLIPPAGE_BPS)) / 10000n;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
  els.swapBtn.disabled = true;
  try {
    let hash;
    if (direction === 'buy') {
      setStatus('Confirm the swap in your wallet…');
      hash = await walletClient.writeContract({
        account,
        address: ROUTER,
        abi: ammoraV3NativeRouterAbi,
        functionName: 'swapPoolExactInNative',
        args: [POOL, minOut, account, deadline, zeroAddress],
        value: amountIn,
      });
    } else {
      const allowance = await publicClient.readContract({
        address: TAMM,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, ROUTER],
      });
      if (allowance < amountIn) {
        setStatus(`Approving exact ${TAMM_TOKEN_SYMBOL} amount for the router…`);
        const approveHash = await walletClient.writeContract({
          account,
          address: TAMM,
          abi: erc20Abi,
          functionName: 'approve',
          args: [ROUTER, amountIn],
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });
      }
      setStatus('Confirm the swap in your wallet…');
      hash = await walletClient.writeContract({
        account,
        address: ROUTER,
        abi: ammoraV3NativeRouterAbi,
        functionName: 'swapPoolExactInForNative',
        args: [POOL, TAMM, amountIn, minOut, account, deadline, zeroAddress],
      });
    }
    setStatus(
      `Swap sent: <a href="${EXPLORER}/tx/${hash}" target="_blank" rel="noopener">${hash.slice(0, 10)}…</a> waiting for confirmation…`,
    );
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status === 'success') {
      setStatus(
        `Swap confirmed. <a href="${EXPLORER}/tx/${hash}" target="_blank" rel="noopener">View on GIWA explorer</a>`,
        'ok',
      );
    } else {
      setStatus(`Swap reverted on-chain. <a href="${EXPLORER}/tx/${hash}" target="_blank" rel="noopener">View transaction</a>`, 'err');
    }
    await Promise.all([refreshBalances(), refreshStats(), refreshQuote()]);
  } catch (e) {
    setStatus(`Swap failed: ${e.shortMessage || e.message}`, 'err');
  } finally {
    els.swapBtn.disabled = false;
    updateSwapBtn();
  }
}

function flip() {
  direction = direction === 'buy' ? 'sell' : 'buy';
  els.dirLabelIn.textContent = inSymbol();
  els.dirLabelOut.textContent = outSymbol();
  els.amountIn.value = '';
  els.amountOut.value = '';
  refreshBalances();
  refreshQuote();
}

els.connectBtn.addEventListener('click', connect);
els.swapBtn.addEventListener('click', swap);
els.flipBtn.addEventListener('click', flip);
els.amountIn.addEventListener('input', () => {
  clearTimeout(quoteTimer);
  quoteTimer = setTimeout(refreshQuote, 350);
});
if (window.ethereum) {
  window.ethereum.on?.('accountsChanged', (accounts) => {
    account = accounts[0] || null;
    els.accountLabel.textContent = account ? `${account.slice(0, 6)}…${account.slice(-4)}` : '';
    els.connectBtn.textContent = account ? 'Connected' : 'Connect wallet';
    refreshBalances();
    updateSwapBtn();
  });
}

document.querySelectorAll('[data-tamm-symbol]').forEach((el) => {
  el.textContent = TAMM_TOKEN_SYMBOL;
});
const nameEl = $('tammName');
if (nameEl) nameEl.textContent = `${TAMM_TOKEN_NAME} (${TAMM_TOKEN_SYMBOL})`;
const routerEl = $('routerAddr');
if (routerEl) {
  routerEl.textContent = `${ROUTER.slice(0, 6)}…${ROUTER.slice(-4)}`;
  routerEl.href = `${EXPLORER}/address/${ROUTER}`;
}
const poolEl = $('poolAddr');
if (poolEl) {
  poolEl.textContent = `${POOL.slice(0, 6)}…${POOL.slice(-4)}`;
  poolEl.href = `${EXPLORER}/address/${POOL}`;
}

refreshStats();
setInterval(refreshStats, 30000);
refreshQuote();
