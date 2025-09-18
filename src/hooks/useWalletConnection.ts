import { useState, useCallback } from 'react';
import { BrowserProvider } from 'ethers';
import type { CosmosWallet } from '../types';
import { cleanErrorMessage } from '../utils/errorHandling';
import { switchEvmChain, connectToCosmosChain } from '../utils/wallet';

export const useWalletConnection = () => {
  const [evmAddress, setEvmAddress] = useState<string>("");
  const [evmProvider, setEvmProvider] = useState<BrowserProvider | null>(null);
  const [evmWalletName, setEvmWalletName] = useState<string>("");
  
  const [connectedCosmosWallet, setConnectedCosmosWallet] = useState<CosmosWallet | null>(null);
  const [axelarAddress, setAxelarAddress] = useState<string>("");
  const [axelarSigner, setAxelarSigner] = useState<any>(null);
  const [sourceChainAddress, setSourceChainAddress] = useState<string>("");
  const [sourceChainSigner, setSourceChainSigner] = useState<any>(null);
  const [sourceChainWallet, setSourceChainWallet] = useState<CosmosWallet | null>(null);

  const handleEvmWalletConnect = useCallback(async (
    address: string, 
    provider: BrowserProvider, 
    walletName: string
  ) => {
    try {
      setEvmAddress(address);
      setEvmProvider(provider);
      setEvmWalletName(walletName);
      return { success: true };
    } catch (error: any) {
      console.error('Error in EVM wallet connection:', error);
      const cleanedError = cleanErrorMessage(error);
      return { success: false, error: cleanedError };
    }
  }, []);

  const handleEvmWalletError = useCallback((error: string) => {
    const cleanedError = cleanErrorMessage(error);
    return cleanedError;
  }, []);

  const handleCosmosWalletConnect = useCallback(async (
    wallet: CosmosWallet, 
    address: string, 
    signer: any
  ) => {
    try {
      setConnectedCosmosWallet(wallet);
      setAxelarAddress(address);
      setAxelarSigner(signer);
      return { success: true };
    } catch (error: any) {
      const cleanedError = cleanErrorMessage(error);
      return { success: false, error: cleanedError };
    }
  }, []);

  const handleSourceChainWalletConnect = useCallback(async (
    wallet: CosmosWallet, 
    _address: string
  ) => {
    try {
      setSourceChainWallet(wallet);
      return { success: true };
    } catch (error: any) {
      const cleanedError = cleanErrorMessage(error);
      return { success: false, error: cleanedError };
    }
  }, []);

  const switchToChain = useCallback(async (chainId: string, chainType: string) => {
    if (chainType === 'evm' && evmProvider && evmAddress) {
      try {
        await switchEvmChain(evmProvider, chainId);
        setSourceChainAddress(evmAddress);
        setSourceChainSigner(null);
        return { success: true, message: `Switched to ${chainId} network` };
      } catch (error: any) {
        const cleanedError = cleanErrorMessage(error);
        setSourceChainAddress("");
        return { success: false, error: cleanedError };
      }
    } else if (chainType === 'cosmos' && sourceChainWallet) {
      try {
        const { address, signer } = await connectToCosmosChain(chainId, sourceChainWallet);
        setSourceChainAddress(address);
        setSourceChainSigner(signer);
        return { success: true, message: `Connected to ${chainId}: ${address.slice(0, 10)}...${address.slice(-4)}` };
      } catch (error: any) {
        const cleanedError = cleanErrorMessage(error);
        setSourceChainAddress("");
        setSourceChainSigner(null);
        return { success: false, error: cleanedError };
      }
    }
    
    return { success: false, error: "No wallet connected for this chain type" };
  }, [evmProvider, evmAddress, sourceChainWallet]);

  const resetWallets = useCallback(() => {
    setEvmAddress("");
    setEvmProvider(null);
    setEvmWalletName("");
    setConnectedCosmosWallet(null);
    setAxelarAddress("");
    setAxelarSigner(null);
    setSourceChainAddress("");
    setSourceChainSigner(null);
    setSourceChainWallet(null);
  }, []);

  return {
    // State
    evmAddress,
    evmProvider,
    evmWalletName,
    connectedCosmosWallet,
    axelarAddress,
    axelarSigner,
    sourceChainAddress,
    sourceChainSigner,
    sourceChainWallet,
    
    // Actions
    handleEvmWalletConnect,
    handleEvmWalletError,
    handleCosmosWalletConnect,
    handleSourceChainWalletConnect,
    switchToChain,
    resetWallets,
    
    // Setters
    setEvmAddress,
    setEvmProvider,
    setEvmWalletName,
    setConnectedCosmosWallet,
    setAxelarAddress,
    setAxelarSigner,
    setSourceChainAddress,
    setSourceChainSigner,
    setSourceChainWallet,
  };
};
