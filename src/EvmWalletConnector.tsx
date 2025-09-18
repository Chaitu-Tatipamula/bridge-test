import { useState, useEffect } from 'react';
import { BrowserProvider } from 'ethers';

// Extend Window interface for EVM wallets
declare global {
  interface Window {
    ethereum?: any;
    okxwallet?: any;
    trustWallet?: any;
    coinbaseWalletExtension?: any;
  }
}

interface EvmWallet {
  name: string;
  icon: string;
  description: string;
  downloadUrl: string;
  isInstalled: () => boolean;
  getProvider: () => any;
}

const evmWallets: EvmWallet[] = [
  {
    name: 'MetaMask',
    icon: '🦊',
    description: 'Most popular EVM wallet',
    downloadUrl: 'https://metamask.io/download/',
    isInstalled: () => !!(window.ethereum && window.ethereum.isMetaMask),
    getProvider: () => window.ethereum
  },
  {
    name: 'OKX Wallet',
    icon: '⚫',
    description: 'Multi-chain wallet by OKX',
    downloadUrl: 'https://www.okx.com/web3',
    isInstalled: () => !!(window.okxwallet),
    getProvider: () => window.okxwallet
  },
  {
    name: 'Trust Wallet',
    icon: '🛡️',
    description: 'Secure multi-coin wallet',
    downloadUrl: 'https://trustwallet.com/browser-extension',
    isInstalled: () => !!(window.ethereum && window.ethereum.isTrust),
    getProvider: () => window.ethereum
  },
  {
    name: 'Coinbase Wallet',
    icon: '🔵',
    description: 'Coinbase\'s self-custody wallet',
    downloadUrl: 'https://www.coinbase.com/wallet',
    isInstalled: () => !!(window.ethereum && window.ethereum.isCoinbaseWallet),
    getProvider: () => window.ethereum
  }
];

interface EvmWalletConnectorProps {
  onWalletConnect: (address: string, provider: BrowserProvider, walletName: string) => void;
  onError: (error: string) => void;
  isConnecting: boolean;
}

export const EvmWalletConnector = ({ 
  onWalletConnect, 
  onError, 
  isConnecting 
}: EvmWalletConnectorProps) => {
  const [installedWallets, setInstalledWallets] = useState<EvmWallet[]>([]);
  const [notInstalledWallets, setNotInstalledWallets] = useState<EvmWallet[]>([]);
  const [connectedWallet, setConnectedWallet] = useState<{ wallet: EvmWallet; address: string } | null>(null);

  useEffect(() => {
    const checkWallets = () => {
      const installed = evmWallets.filter(wallet => wallet.isInstalled());
      const notInstalled = evmWallets.filter(wallet => !wallet.isInstalled());
      setInstalledWallets(installed);
      setNotInstalledWallets(notInstalled);
    };

    checkWallets();
    
    // Check periodically for newly installed wallets
    const interval = setInterval(checkWallets, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = async (wallet: EvmWallet) => {
    try {
      const provider = wallet.getProvider();
      if (!provider) {
        throw new Error(`${wallet.name} provider not found`);
      }

      // Request account access
      const accounts = await provider.request({
        method: 'eth_requestAccounts',
      });

      if (accounts.length > 0) {
        const ethersProvider = new BrowserProvider(provider);
        setConnectedWallet({ wallet, address: accounts[0] });
        onWalletConnect(accounts[0], ethersProvider, wallet.name);
      }
    } catch (error: any) {
      onError(`Failed to connect ${wallet.name}: ${error.message}`);
    }
  };

  const handleDisconnect = () => {
    setConnectedWallet(null);
  };

  const WalletButton = ({ wallet, isInstalled }: { wallet: EvmWallet; isInstalled: boolean }) => (
    <div
      key={wallet.name}
      onClick={() => isInstalled ? handleConnect(wallet) : window.open(wallet.downloadUrl, '_blank')}
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '12px 16px',
        backgroundColor: isInstalled ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.5)',
        border: '1px solid rgba(255, 255, 255, 0.6)',
        borderRadius: '8px',
        cursor: isConnecting ? 'not-allowed' : 'pointer',
        transition: 'all 0.3s ease',
        opacity: isConnecting ? 0.6 : 1,
        marginBottom: '8px'
      }}
    >
      <div style={{
        fontSize: '18px',
        marginRight: '12px'
      }}>
        {wallet.icon}
      </div>
      <div style={{ flex: 1 }}>
        <div style={{
          fontWeight: '600',
          fontSize: '14px',
          color: '#1a1a1a'
        }}>
          {wallet.name}
          {!isInstalled && (
            <span style={{
              marginLeft: '8px',
              fontSize: '10px',
              padding: '2px 4px',
              backgroundColor: 'rgba(239, 68, 68, 0.2)',
              color: '#dc2626',
              borderRadius: '3px',
              fontWeight: '400'
            }}>
              Install
            </span>
          )}
        </div>
        <div style={{
          fontSize: '12px',
          color: '#6b7280'
        }}>
          {wallet.description}
        </div>
      </div>
      <div style={{
        fontSize: '16px',
        color: isInstalled ? '#22c55e' : '#f59e0b'
      }}>
        {isInstalled ? '→' : '⬇'}
      </div>
    </div>
  );

  if (connectedWallet) {
    return (
      <div style={{
        padding: '24px',
        backgroundColor: 'rgba(255, 255, 255, 0.3)',
        borderRadius: '16px',
        border: '1px solid rgba(255, 255, 255, 0.4)',
        backdropFilter: 'blur(30px)',
        WebkitBackdropFilter: 'blur(30px)',
        textAlign: 'center'
      }}>
        <h3 style={{
          fontSize: '20px',
          marginBottom: '16px',
          color: '#1a1a1a',
          fontWeight: '600'
        }}>🌐 EVM Wallet Connected</h3>
        
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: "16px"
        }}>
          <div style={{
            fontSize: '20px',
            marginRight: '8px'
          }}>
            {connectedWallet.wallet.icon}
          </div>
          <span style={{
            fontSize: '16px',
            fontWeight: '600',
            color: '#1a1a1a'
          }}>
            {connectedWallet.wallet.name}
          </span>
        </div>
        
        <div style={{
          padding: "12px",
          backgroundColor: "rgba(34, 197, 94, 0.2)",
          borderRadius: "8px",
          color: "#059669",
          fontSize: "14px",
          border: "1px solid rgba(34, 197, 94, 0.3)",
          marginBottom: "16px"
        }}>
          ✅ {connectedWallet.address.slice(0, 6)}...{connectedWallet.address.slice(-4)}
        </div>
        
        <button
          onClick={handleDisconnect}
          style={{
            padding: "8px 16px",
            backgroundColor: "rgba(239, 68, 68, 0.1)",
            color: "#dc2626",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            borderRadius: "6px",
            cursor: "pointer",
            fontSize: "12px",
            fontWeight: "500"
          }}
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div style={{
      padding: '24px',
      backgroundColor: 'rgba(255, 255, 255, 0.3)',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.4)',
      backdropFilter: 'blur(30px)',
      WebkitBackdropFilter: 'blur(30px)'
    }}>
      <h3 style={{
        fontSize: '20px',
        marginBottom: '12px',
        color: '#1a1a1a',
        fontWeight: '600',
        textAlign: 'center'
      }}>🌐 Connect EVM Wallet</h3>
      <p style={{
        fontSize: '14px',
        color: '#4a4a4a',
        marginBottom: '20px',
        lineHeight: '1.5',
        textAlign: 'center'
      }}>Connect your EVM wallet for source chain transactions</p>
      
      {installedWallets.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '500',
            color: '#059669',
            marginBottom: '8px'
          }}>
            ✅ Available Wallets
          </h4>
          {installedWallets.map(wallet => (
            <WalletButton key={wallet.name} wallet={wallet} isInstalled={true} />
          ))}
        </div>
      )}

      {notInstalledWallets.length > 0 && (
        <div>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '500',
            color: '#f59e0b',
            marginBottom: '8px'
          }}>
            📥 Install to Use
          </h4>
          {notInstalledWallets.map(wallet => (
            <WalletButton key={wallet.name} wallet={wallet} isInstalled={false} />
          ))}
        </div>
      )}

      {installedWallets.length === 0 && (
        <div style={{
          padding: '16px',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderRadius: '8px',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          textAlign: 'center'
        }}>
          <div style={{
            fontSize: '14px',
            color: '#dc2626',
            marginBottom: '8px'
          }}>
            No EVM wallets installed
          </div>
          <div style={{
            fontSize: '12px',
            color: '#7f1d1d'
          }}>
            Please install at least one EVM wallet to continue
          </div>
        </div>
      )}
    </div>
  );
};