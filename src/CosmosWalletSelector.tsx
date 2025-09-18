import { useState, useEffect } from 'react';

// Extend Window interface for cosmos wallets
declare global {
  interface Window {
    keplr?: any;
    leap?: any;
    cosmostation?: any;
    okxwallet?: any;
    getOfflineSigner?: (chainId: string) => any;
    getOfflineSignerOnlyAmino?: (chainId: string) => any;
    getOfflineSignerAuto?: (chainId: string) => Promise<any>;
  }
}

// Define supported cosmos wallets
export interface CosmosWallet {
  name: string;
  icon: string;
  description: string;
  downloadUrl: string;
  isInstalled: () => boolean;
  connect: (chainId: string) => Promise<{ address: string; offlineSigner: any }>;
}

export const cosmosWallets: CosmosWallet[] = [
  {
    name: 'Keplr',
    icon: '🟣',
    description: 'Most popular Cosmos wallet',
    downloadUrl: 'https://chrome.google.com/webstore/detail/keplr/dmkamcknogkgcdfhhbddcghachkejeap',
    isInstalled: () => !!(window.keplr),
    connect: async (chainId: string) => {
      if (!window.keplr) {
        throw new Error('Keplr extension is not installed');
      }
      await window.keplr.enable(chainId);
      await window.keplr.experimentalSuggestChain({
        chainId: "blockx_19191-1",
        chainName: "BlockX",
        rpc: "https://rpc.blockxnet.com",
        rest: "https://api.blockxnet.com",
        bip44: {
            coinType: 60,
        },
        bech32Config: {
            bech32PrefixAccAddr: "blockx",
            bech32PrefixAccPub: "blockx" + "pub",
            bech32PrefixValAddr: "blockx" + "valoper",
            bech32PrefixValPub: "blockx" + "valoperpub",
            bech32PrefixConsAddr: "blockx" + "valcons",
            bech32PrefixConsPub: "blockx" + "valconspub",
        },
        coinType: 60,
        currencies: [ 
            { 
                coinDenom: "BCX", 
                coinMinimalDenom: "abcx", 
                coinDecimals: 18, 
                coinGeckoId: "blockx", 
            }, 
        ],
        feeCurrencies: [
            {
                coinDenom: "BCX",
                coinMinimalDenom: "abcx",
                coinDecimals: 18,
                coinGeckoId: "blockx",
                gasPriceStep: {
                    low: 0.01,
                    average: 0.025,
                    high: 0.04,
                },
            },
        ],
        stakeCurrency: {
            coinDenom: "BCX",
            coinMinimalDenom: "abcx",
            coinDecimals: 18,
            coinGeckoId: "blockx",
        },
    });
      const offlineSigner = window.getOfflineSigner!(chainId);
      const accounts = await offlineSigner.getAccounts();
      return {
        address: accounts[0].address,
        offlineSigner
      };
    }
  },
  {
    name: 'Leap',
    icon: '🟠',
    description: 'Fast and secure Cosmos wallet',
    downloadUrl: 'https://chrome.google.com/webstore/detail/leap-cosmos-wallet/fcfcfllfndlomdhbehjjcoimbgofdncg',
    isInstalled: () => !!(window.leap),
    connect: async (chainId: string) => {
      if (!window.leap) {
        throw new Error('Leap extension is not installed');
      }
      await window.leap.enable(chainId);
      const offlineSigner = window.leap.getOfflineSigner(chainId);
      const accounts = await offlineSigner.getAccounts();
      return {
        address: accounts[0].address,
        offlineSigner
      };
    }
  },
  {
    name: 'Cosmostation',
    icon: '🔵',
    description: 'Professional Cosmos wallet',
    downloadUrl: 'https://chrome.google.com/webstore/detail/cosmostation-wallet/fpkhgmpbidmiogeglndfbkegfdlnajnf',
    isInstalled: () => !!(window.cosmostation),
    connect: async (chainId: string) => {
      if (!window.cosmostation) {
        throw new Error('Cosmostation extension is not installed');
      }
      const account = await window.cosmostation.cosmos.request({
        method: 'cos_requestAccount',
        params: { chainName: chainId }
      });
      const offlineSigner = await window.cosmostation.cosmos.getOfflineSigner(chainId);
      return {
        address: account.address,
        offlineSigner
      };
    }
  }
];

interface CosmosWalletSelectorProps {
  chainId: string;
  onWalletConnect: (wallet: CosmosWallet, address: string, signer: any) => void;
  onError: (error: string) => void;
  isConnecting: boolean;
}

export const CosmosWalletSelector = ({ 
  chainId, 
  onWalletConnect, 
  onError, 
  isConnecting 
}: CosmosWalletSelectorProps) => {
  const [installedWallets, setInstalledWallets] = useState<CosmosWallet[]>([]);
  const [notInstalledWallets, setNotInstalledWallets] = useState<CosmosWallet[]>([]);

  useEffect(() => {
    const checkWallets = () => {
      const installed = cosmosWallets.filter(wallet => wallet.isInstalled());
      const notInstalled = cosmosWallets.filter(wallet => !wallet.isInstalled());
      setInstalledWallets(installed);
      setNotInstalledWallets(notInstalled);
    };

    checkWallets();
    
    // Check periodically for newly installed wallets
    const interval = setInterval(checkWallets, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = async (wallet: CosmosWallet) => {
    try {
      const { address, offlineSigner } = await wallet.connect(chainId);
      onWalletConnect(wallet, address, offlineSigner);
    } catch (error: any) {
      onError(`Failed to connect ${wallet.name}: ${error.message}`);
    }
  };

  const WalletButton = ({ wallet, isInstalled }: { wallet: CosmosWallet; isInstalled: boolean }) => (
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

  return (
    <div style={{
      padding: '24px',
      backgroundColor: 'rgba(255, 255, 255, 0.3)',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.4)',
      backdropFilter: 'blur(30px)',
      WebkitBackdropFilter: 'blur(30px)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)'
    }}>
      <h3 style={{
        fontSize: '20px',
        fontWeight: '600',
        color: '#1a1a1a',
        marginBottom: '8px',
        textAlign: 'center'
      }}>
        ⚛️ Connect Wallet
      </h3>
      <p style={{
        fontSize: '14px',
        color: '#6b7280',
        marginBottom: '20px',
        textAlign: 'center',
        lineHeight: '1.5'
      }}>
        Choose your preferred wallet
      </p>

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
            No Cosmos wallets installed
          </div>
          <div style={{
            fontSize: '12px',
            color: '#7f1d1d'
          }}>
            Please install at least one Cosmos wallet to continue
          </div>
        </div>
      )}
    </div>
  );
}; 