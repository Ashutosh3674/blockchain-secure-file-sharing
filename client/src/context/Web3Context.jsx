import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { BrowserProvider, formatEther } from 'ethers';

const Web3Context = createContext(null);

const CHAIN_METADATA = {
  '0x1': { name: 'Ethereum Mainnet', short: 'Mainnet' },
  '0xaa36a7': {
    name: 'Sepolia Testnet',
    short: 'Sepolia',
    rpcUrls: ['https://rpc.sepolia.org'],
    nativeCurrency: { name: 'SepoliaETH', symbol: 'ETH', decimals: 18 },
    blockExplorerUrls: ['https://sepolia.etherscan.io'],
  },
  '0x89': { name: 'Polygon Mainnet', short: 'Polygon' },
  '0x13882': { name: 'Polygon Amoy', short: 'Amoy' },
  '0x7a69': {
    name: 'Hardhat Localhost (31337)',
    short: 'Localhost',
    rpcUrls: ['http://127.0.0.1:8545'],
    nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
  },
};

function resolveMetaMaskProvider(announcedProviders = []) {
  if (typeof window === 'undefined') return null;

  // 1. EIP-6963 announced MetaMask provider (most reliable in modern browsers)
  const eip6963MetaMask = announcedProviders.find(
    (p) =>
      p?.info?.rdns === 'io.metamask' ||
      p?.info?.rdns === 'io.metamask.flask' ||
      (p?.info?.name && p.info.name.toLowerCase().includes('metamask'))
  );
  if (eip6963MetaMask?.provider) return eip6963MetaMask.provider;

  // 2. Multi-wallet window.ethereum.providers array
  if (Array.isArray(window.ethereum?.providers)) {
    const mm = window.ethereum.providers.find((p) => p.isMetaMask && !p.isBraveWallet && !p.isPhantom);
    if (mm) return mm;
  }

  // 3. Direct window.ethereum
  if (window.ethereum) return window.ethereum;

  return null;
}

export const Web3Provider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [networkName, setNetworkName] = useState(null);
  const [balance, setBalance] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);
  const [hasProvider, setHasProvider] = useState(false);
  const [isMetaMask, setIsMetaMask] = useState(false);
  const [signer, setSigner] = useState(null);

  const eip6963Ref = useRef([]);
  const activeProviderRef = useRef(null);

  const getNetworkName = (chain) => {
    return CHAIN_METADATA[chain]?.name || `Chain ID: ${chain}`;
  };

  const handleAccountSetup = async (addr, ethProvider = null) => {
    try {
      const targetProvider = ethProvider || activeProviderRef.current || resolveMetaMaskProvider(eip6963Ref.current);
      if (!targetProvider) return;

      activeProviderRef.current = targetProvider;
      const provider = new BrowserProvider(targetProvider);
      const network = await provider.getNetwork();
      const hexChain = '0x' + network.chainId.toString(16);

      setAccount(addr.toLowerCase());
      setChainId(hexChain);
      setNetworkName(getNetworkName(hexChain));
      setIsMetaMask(Boolean(targetProvider.isMetaMask));

      try {
        const activeSigner = await provider.getSigner();
        setSigner(activeSigner);
      } catch {
        setSigner(null);
      }

      try {
        const bal = await provider.getBalance(addr);
        setBalance(parseFloat(formatEther(bal)).toFixed(4));
      } catch {
        setBalance('0.0000');
      }
    } catch (err) {
      console.error('Account setup failed:', err);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleAnnounceProvider = (event) => {
      const detail = event?.detail;
      if (!detail?.provider) return;
      if (!eip6963Ref.current.some((p) => p.info?.uuid === detail.info?.uuid)) {
        eip6963Ref.current.push(detail);
      }
      const mm = resolveMetaMaskProvider(eip6963Ref.current);
      if (mm) {
        activeProviderRef.current = mm;
        setHasProvider(true);
      }
    };

    window.addEventListener('eip6963:announceProvider', handleAnnounceProvider);
    window.dispatchEvent(new Event('eip6963:requestProvider'));

    const initProvider = () => {
      const eth = resolveMetaMaskProvider(eip6963Ref.current);
      if (!eth) {
        setHasProvider(false);
        return null;
      }

      activeProviderRef.current = eth;
      setHasProvider(true);

      eth
        .request({ method: 'eth_accounts' })
        .then(async (accounts) => {
          if (accounts && accounts.length > 0) {
            await handleAccountSetup(accounts[0], eth);
          }
        })
        .catch((err) => console.log('Wallet check error:', err));

      const handleAccountsChanged = async (accounts) => {
        if (!accounts || accounts.length === 0) {
          disconnectWallet();
        } else {
          await handleAccountSetup(accounts[0], eth);
        }
      };

      const handleChainChanged = async () => {
        const currentAccounts = await eth.request({ method: 'eth_accounts' }).catch(() => []);
        if (currentAccounts.length > 0) {
          await handleAccountSetup(currentAccounts[0], eth);
        }
      };

      eth.on?.('accountsChanged', handleAccountsChanged);
      eth.on?.('chainChanged', handleChainChanged);

      return () => {
        eth.removeListener?.('accountsChanged', handleAccountsChanged);
        eth.removeListener?.('chainChanged', handleChainChanged);
      };
    };

    let cleanupListeners = initProvider();

    const handleEthereumInitialized = () => {
      if (!cleanupListeners) {
        cleanupListeners = initProvider();
      }
    };
    window.addEventListener('ethereum#initialized', handleEthereumInitialized, { once: true });

    return () => {
      window.removeEventListener('eip6963:announceProvider', handleAnnounceProvider);
      window.removeEventListener('ethereum#initialized', handleEthereumInitialized);
      if (typeof cleanupListeners === 'function') cleanupListeners();
    };
  }, []);

  // Connect MetaMask Extension (or optional Demo Session)
  const connectWallet = async (useDemo = false) => {
    setIsConnecting(true);
    setError(null);

    const eth = resolveMetaMaskProvider(eip6963Ref.current);

    if (useDemo) {
      let sessionAddress = '0x71c67ed3e80435a55611f476c66337051b7b292a';
      try {
        const storedUser = localStorage.getItem('blockshare_user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          if (parsed.walletAddress) {
            sessionAddress = parsed.walletAddress.toLowerCase();
          }
        }
      } catch {}

      setAccount(sessionAddress);
      setChainId('0xaa36a7');
      setNetworkName('Sepolia Testnet (In-Browser Web3)');
      setBalance('1.5000');
      setIsMetaMask(false);
      setSigner(null);
      setIsConnecting(false);
      return {
        success: true,
        address: sessionAddress,
        isDemo: true,
        isMetaMaskMissing: !eth,
        message: 'Connected to local in-browser simulation wallet.',
      };
    }

    if (!eth) {
      setIsConnecting(false);
      setError('MetaMask extension not detected. Please install MetaMask from https://metamask.io');
      return {
        success: false,
        isMetaMaskMissing: true,
        error: 'MetaMask extension not detected in browser. Please install or unlock MetaMask extension.',
      };
    }

    try {
      activeProviderRef.current = eth;
      setHasProvider(true);
      const accounts = await eth.request({ method: 'eth_requestAccounts' });
      if (accounts && accounts.length > 0) {
        await handleAccountSetup(accounts[0], eth);
        setIsConnecting(false);
        return {
          success: true,
          address: accounts[0].toLowerCase(),
          isDemo: false,
          isMetaMaskMissing: false,
        };
      }
      setIsConnecting(false);
      return { success: false, error: 'No MetaMask accounts authorized.' };
    } catch (err) {
      console.warn('MetaMask connection error:', err);
      const friendlyMsg =
        err?.code === -32002
          ? 'MetaMask connection popup is already open. Please click the MetaMask extension icon to approve.'
          : err?.code === 4001
          ? 'MetaMask connection rejected by user.'
          : err?.message || 'Failed to connect MetaMask';
      setError(friendlyMsg);
      setIsConnecting(false);
      return { success: false, error: friendlyMsg };
    }
  };

  // Trigger MetaMask account picker so user can switch wallet accounts
  const switchAccount = async () => {
    const eth = activeProviderRef.current || resolveMetaMaskProvider(eip6963Ref.current);
    if (!eth) return { success: false, error: 'MetaMask extension not detected.' };
    try {
      await eth.request({
        method: 'wallet_requestPermissions',
        params: [{ eth_accounts: {} }],
      });
      const accounts = await eth.request({ method: 'eth_accounts' });
      if (accounts && accounts.length > 0) {
        await handleAccountSetup(accounts[0], eth);
        return { success: true, address: accounts[0].toLowerCase() };
      }
      return { success: false, error: 'No account selected.' };
    } catch (err) {
      return { success: false, error: err?.message || 'Account switch cancelled.' };
    }
  };

  // Switch MetaMask network (e.g. Sepolia 0xaa36a7)
  const switchNetwork = async (targetChainId = '0xaa36a7') => {
    const eth = activeProviderRef.current || resolveMetaMaskProvider(eip6963Ref.current);
    if (!eth) return { success: false, error: 'MetaMask not connected.' };
    try {
      await eth.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: targetChainId }],
      });
      return { success: true };
    } catch (err) {
      if (err?.code === 4902 && CHAIN_METADATA[targetChainId]?.rpcUrls) {
        const meta = CHAIN_METADATA[targetChainId];
        await eth.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: targetChainId,
              chainName: meta.name,
              rpcUrls: meta.rpcUrls,
              nativeCurrency: meta.nativeCurrency,
              blockExplorerUrls: meta.blockExplorerUrls || [],
            },
          ],
        });
        return { success: true };
      }
      return { success: false, error: err?.message || 'Network switch failed.' };
    }
  };

  // Sign a cryptographic message using MetaMask extension
  const signMessage = async (message) => {
    if (!signer) throw new Error('Connect MetaMask extension first to sign.');
    return await signer.signMessage(message);
  };

  const disconnectWallet = () => {
    setAccount(null);
    setChainId(null);
    setNetworkName(null);
    setBalance(null);
    setIsMetaMask(false);
    setSigner(null);
  };

  return (
    <Web3Context.Provider
      value={{
        account,
        chainId,
        networkName,
        balance,
        isConnecting,
        error,
        hasProvider,
        isMetaMask,
        signer,
        connectWallet,
        switchAccount,
        switchNetwork,
        signMessage,
        disconnectWallet,
      }}
    >
      {children}
    </Web3Context.Provider>
  );
};

export const useWeb3 = () => {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error('useWeb3 must be used within a Web3Provider');
  }
  return context;
};
