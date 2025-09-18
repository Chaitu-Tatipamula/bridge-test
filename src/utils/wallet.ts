import { BrowserProvider } from "ethers";
import { SigningStargateClient } from "@cosmjs/stargate";
import type { Chain, Token } from "../types";
import { AXELAR_RPC, BLOCKX_CHAIN_ID, BLOCKX_RPC } from "../constants";
import { createBlockxClient } from "./blockxIbcTransfer";

// Add function to fetch user balance
export const fetchUserBalance = async (
  chain: Chain, 
  token: Token, 
  address: string, 
  provider?: BrowserProvider, 
  signer?: any
): Promise<string> => {
  try {
    if (chain.type === 'evm' && provider) {
      if (token.address === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' ||
          token.address === '0x0000000000000000000000000000000000000000') {
        const balance = await provider.getBalance(address);
        const tokenBalance = balance / BigInt(10 ** (18 - token.decimals));
        return tokenBalance.toString();
      } else {
        const signer = await provider.getSigner();
        
        const balanceOfAbi = [
          {
            "constant": true,
            "inputs": [{"name": "_owner", "type": "address"}],
            "name": "balanceOf",
            "outputs": [{"name": "balance", "type": "uint256"}],
            "type": "function"
          }
        ];
        
        const tokenContract = new (await import('ethers')).Contract(token.address, balanceOfAbi, signer);
        const balance = await tokenContract.balanceOf(address);
        
        const tokenBalance = balance / BigInt(10 ** (18 - token.decimals));
        return tokenBalance.toString();
      }
    } else if (chain.type === 'cosmos' && signer) {
      // Use BlockX client for BlockX chain, standard client for others
      const client = chain.chainId === BLOCKX_CHAIN_ID ? 
        await createBlockxClient(chain.rpc || BLOCKX_RPC, signer) :
        await SigningStargateClient.connectWithSigner(chain.rpc || AXELAR_RPC, signer);
      
      const balance = await client.getBalance(address, token.denom);
      
      const tokenBalance = balance.amount;
      return tokenBalance.toString();
    }
    return "0";
  } catch (error) {
    console.error('Failed to fetch balance:', error);
    return "0";
  }
};

// Function to get all balances from BlockX using AllBalances RPC
export const getAllBlockxBalances = async (
  blockxWalletAddress: string, 
  blockxSigner: any
): Promise<{ denom: string; amount: string }[]> => {
  try {
    const client = await createBlockxClient(BLOCKX_RPC, blockxSigner);
    const balances = await client.getAllBalances(blockxWalletAddress);
    
    // Filter out zero balances and return only tokens with balance
    return balances.filter(balance => balance.amount !== "0" && parseFloat(balance.amount) > 0);
  } catch (error) {
    console.error('Failed to get all BlockX balances:', error);
    return [];
  }
};

export const connectToCosmosChain = async (chainId: string, connectedWallet: any): Promise<{ address: string; signer: any }> => {
  try {
    if (connectedWallet.name === 'Keplr') {
      if (!window.keplr) throw new Error('Keplr not installed');
      await window.keplr.enable(chainId);
      const signer = window.getOfflineSigner!(chainId);
      const accounts = await signer.getAccounts();
      return { address: accounts[0].address, signer };
    } else if (connectedWallet.name === 'Leap') {
      if (!window.leap) throw new Error('Leap not installed');
      await window.leap.enable(chainId);
      const signer = window.leap.getOfflineSigner(chainId);
      const accounts = await signer.getAccounts();
      return { address: accounts[0].address, signer };
    } else if (connectedWallet.name === 'Cosmostation') {
      if (!window.cosmostation) throw new Error('Cosmostation not installed');
      const account = await window.cosmostation.cosmos.request({
        method: 'cos_requestAccount',
        params: { chainName: chainId }
      });
      const signer = await window.cosmostation.cosmos.getOfflineSigner(chainId);
      return { address: account.address, signer };
    } else {
      throw new Error(`Unsupported wallet: ${connectedWallet.name}`);
    }
  } catch (error) {
    console.error(`Failed to connect to ${chainId}:`, error);
    throw error;
  }
};

// Function to switch EVM chain in wallet
export const switchEvmChain = async (provider: BrowserProvider, chainId: string) => {
  try {
    console.log(`Attempting to switch to chain: ${chainId}`);
    
    // Get the underlying provider to access wallet methods
    const walletProvider = (provider as any).provider;
    
    if (!walletProvider) {
      throw new Error('Wallet provider not available');
    }

    console.log('Wallet provider found, attempting chain switch...');

    // Try to switch to the chain
    try {
      // Convert chainId to 0x-prefixed hexadecimal format
      const hexChainId = chainId.startsWith('0x') ? chainId : `0x${parseInt(chainId).toString(16)}`;
      await walletProvider.send('wallet_switchEthereumChain', [{ chainId: hexChainId }]);
      console.log('Chain switch request sent successfully');
    } catch (switchError: any) {
      console.log('Chain switch error:', switchError);
      // If the chain is not added to the wallet, we need to add it
      if (switchError.code === 4902) {
        // For now, we'll just throw an error asking the user to add the chain manually
        throw new Error(`Chain ${chainId} is not added to your wallet. Please add it manually in your wallet settings.`);
      } else {
        throw switchError;
      }
    }

    // Verify the switch was successful
    const currentChainId = await walletProvider.send('eth_chainId', []);
    const hexChainId = chainId.startsWith('0x') ? chainId : `0x${parseInt(chainId).toString(16)}`;
    console.log(`Current chain ID: ${currentChainId}, Target: ${hexChainId}`);
    
    if (currentChainId !== hexChainId) {
      throw new Error(`Failed to switch to chain ${hexChainId}`);
    }

    console.log(`Successfully switched to chain ${chainId}`);
  } catch (error: any) {
    console.error('Error switching EVM chain:', error);
    throw new Error(`Failed to switch to chain ${chainId}: ${error.message}`);
  }
};
