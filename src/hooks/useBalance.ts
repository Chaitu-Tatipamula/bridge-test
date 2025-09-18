import { useState, useCallback } from 'react';
import { BrowserProvider } from 'ethers';
import type { Chain, Token } from '../types';
import { fetchUserBalance } from '../utils/wallet';

export const useBalance = () => {
  const [userBalance, setUserBalance] = useState<string>("0");
  const [isLoadingBalance, setIsLoadingBalance] = useState<boolean>(false);

  const loadUserBalance = useCallback(async (
    selectedChain: Chain | null,
    selectedToken: Token | null,
    sourceChainAddress: string,
    evmProvider: BrowserProvider | null,
    sourceChainSigner: any
  ) => {
    if (!selectedChain || !selectedToken || !sourceChainAddress) {
      setUserBalance("0");
      return;
    }

    setIsLoadingBalance(true);
    try {
      let provider: BrowserProvider | undefined;
      let signer: any = undefined;

      if (selectedChain.type === 'evm') {
        provider = evmProvider || undefined;
      } else if (selectedChain.type === 'cosmos') {
        signer = sourceChainSigner || undefined;
      }

      const balance = await fetchUserBalance(
        selectedChain, 
        selectedToken, 
        sourceChainAddress, 
        provider, 
        signer
      );
      setUserBalance(balance);
    } catch (error) {
      console.error('Failed to load user balance:', error);
      setUserBalance("0");
    } finally {
      setIsLoadingBalance(false);
    }
  }, []);

  const resetBalance = useCallback(() => {
    setUserBalance("0");
    setIsLoadingBalance(false);
  }, []);

  return {
    userBalance,
    isLoadingBalance,
    loadUserBalance,
    resetBalance,
    setUserBalance,
  };
};
