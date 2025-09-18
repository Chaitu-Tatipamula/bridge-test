"use client";

import { useState, useEffect, useRef } from "react";
import { SigningStargateClient} from "@cosmjs/stargate";
import { type OfflineSigner } from "@cosmjs/proto-signing";
import { BrowserProvider } from "ethers";
import Select from 'react-select';
import { CosmosWalletSelector, type CosmosWallet } from './CosmosWalletSelector';
import { EvmWalletConnector } from './EvmWalletConnector';
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { 
  performBlockXIBCTransfer, 
  createBlockXTimeoutTimestamp, 
  createBlockXIBCFee,
  createBlockxClient
} from './utils/blockxIbcTransfer';


import { 
  AXELAR_CHAIN_ID, 
  AXELAR_RPC, 
  BLOCKX_CHAIN_ID,
  BLOCKX_RPC,
  IBC_CHANNEL_TO_BLOCKX, 
  IBC_CHANNEL_FROM_BLOCKX,
  MIN_AXEL_FOR_IBC 
} from './constants';
import { 
  getSquidSDK, 
  fetchChainsAndTokens, 
  getBridgeRoute, 
  executeBridge 
} from './utils/api';
import { 
  getTokensForChain, 
  getAxelarTokens, 
  getBlockxTokensWithBalance,
  getAxelarEquivalentToken,
  getGroupedChainOptions,
  getFilteredTokens
} from './utils/tokens';
import { monitorTransactionStatus } from './utils/transaction';
import { cleanErrorMessage } from './utils/errorHandling';
import { useWalletConnection } from './hooks/useWalletConnection';
import { useBalance } from './hooks/useBalance';
import { useRouteEstimation } from './hooks/useRouteEstimation';
import { useFitGas } from './hooks/useFitGas';
import { ProgressSteps } from './components/ProgressSteps';
import { FitGasResultsDisplay } from './components/FitGasResults';

import type { 
  Chain, 
  Token, 
  ChainOption, 
  GroupedChainOption, 
  GroupedTokenOption, 
  IbcTokenOption, 
  SourceTokenOption 
} from './types';

declare global {
  interface Window {
    ethereum?: any;
    keplr?: any;
    leap?: any;
    cosmostation?: any;
    getOfflineSigner?: (chainId: string) => any;
    getOfflineSignerOnlyAmino?: (chainId: string) => any;
    getOfflineSignerAuto?: (chainId: string) => Promise<any>;
  }
}

export const CombinedTransferFlow = () => {
    const [chains, setChains] = useState<Chain[]>([]);
    const [tokens, setTokens] = useState<Token[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    
    const [transferDirection, setTransferDirection] = useState<'to-blockx' | 'from-blockx'>('to-blockx');
    
    const [toBlockxSelectedChain, setToBlockxSelectedChain] = useState<Chain | null>(null);
    const [toBlockxFromToken, setToBlockxFromToken] = useState<Token | null>(null);
    const [toBlockxDestToken, setToBlockxDestToken] = useState<Token | null>(null);
    const [toBlockxFilteredTokens, setToBlockxFilteredTokens] = useState<Token[]>([]);
    
    const [fromBlockxSelectedChain, setFromBlockxSelectedChain] = useState<Chain | null>(null);
    const [fromBlockxFromToken, setFromBlockxFromToken] = useState<Token | null>(null);
    const [fromBlockxDestToken, setFromBlockxDestToken] = useState<Token | null>(null);
    const [fromBlockxFilteredTokens, setFromBlockxFilteredTokens] = useState<Token[]>([]);
    const [blockxTokensWithBalance, setBlockxTokensWithBalance] = useState<Token[]>([]);
    const [isLoadingBlockxTokens, setIsLoadingBlockxTokens] = useState<boolean>(false);
    
    const [blockxAddress, setBlockxAddress] = useState<string>("");
    const [blockxWalletAddress, setBlockxWalletAddress] = useState<string>("");
    const [amount, setAmount] = useState<string>("");
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [status, setStatus] = useState<string>("Ready to onboard");
    const [currentStep, setCurrentStep] = useState<number>(0);
    const [walletError, setWalletError] = useState<string>("");
    
    const amountInputRef = useRef<HTMLInputElement>(null);
    
    const [displayAmount, setDisplayAmount] = useState<string>("");
    
    const getCurrentSelectedChain = () => transferDirection === 'to-blockx' ? toBlockxSelectedChain : fromBlockxSelectedChain;
    const getCurrentFromToken = () => transferDirection === 'to-blockx' ? toBlockxFromToken : fromBlockxFromToken;
    const getCurrentDestToken = () => transferDirection === 'to-blockx' ? toBlockxDestToken : fromBlockxDestToken;
    const getCurrentFilteredTokens = () => transferDirection === 'to-blockx' ? toBlockxFilteredTokens : fromBlockxFilteredTokens;
    
    const setCurrentSelectedChain = (chain: Chain | null) => {
        if (transferDirection === 'to-blockx') {
            setToBlockxSelectedChain(chain);
        } else {
            setFromBlockxSelectedChain(chain);
        }
    };
    
    const setCurrentFromToken = (token: Token | null) => {
        if (transferDirection === 'to-blockx') {
            setToBlockxFromToken(token);
        } else {
            setFromBlockxFromToken(token);
        }
    };
    
    const setCurrentDestToken = (token: Token | null) => {
        if (transferDirection === 'to-blockx') {
            setToBlockxDestToken(token);
        } else {
            setFromBlockxDestToken(token);
        }
    };
    
    const setCurrentFilteredTokens = (tokens: Token[]) => {
        if (transferDirection === 'to-blockx') {
            setToBlockxFilteredTokens(tokens);
        } else {
            setFromBlockxFilteredTokens(tokens);
        }
    };
    
    const {
        evmAddress,
        evmProvider,
        evmWalletName,
        connectedCosmosWallet,
        axelarAddress,
        axelarSigner,
        sourceChainAddress,
        sourceChainSigner,
        sourceChainWallet,
        handleEvmWalletConnect,
        handleEvmWalletError,
        handleCosmosWalletConnect,
        handleSourceChainWalletConnect,
        switchToChain,
        resetWallets,
        setEvmAddress,
        setEvmProvider,
        setEvmWalletName,
        setConnectedCosmosWallet,
        setAxelarAddress,
        setAxelarSigner,
        setSourceChainAddress,
        setSourceChainSigner,
        setSourceChainWallet
    } = useWalletConnection();
    
    const {
        userBalance,
        isLoadingBalance,
        loadUserBalance,
        resetBalance
    } = useBalance();
    
    const {
        estimatedToAmount,
        isEstimatingRoute,
        routeEstimateError,
        estimateRoute,
        resetEstimation
    } = useRouteEstimation();
    
    const {
        isFitGasLoading,
        fitGasResults,
        calculateFitGas,
        resetFitGas
    } = useFitGas();
    
    const [isCosmosConnecting, setIsCosmosConnecting] = useState<boolean>(false);
    const [isSourceChainConnecting, setIsSourceChainConnecting] = useState<boolean>(false);
    const [isBlockxConnecting, setIsBlockxConnecting] = useState<boolean>(false);
    const [blockxWallet, setBlockxWallet] = useState<CosmosWallet | null>(null);
    const [blockxSigner, setBlockxSigner] = useState<any>(null);
    
    useEffect(() => {
        const loadData = async () => {
            setIsLoading(true);
            try {
                const { chains, tokens } = await fetchChainsAndTokens();
                setChains(chains);
                setTokens(tokens);
                setStatus(`✅ Loaded ${chains.length} chains and ${tokens.length} tokens`);
            } catch (error) {
                console.error('Error loading data:', error);
                setStatus("❌ Failed to load chains and tokens");
            } finally {
                setIsLoading(false);
            }
        };

        loadData();
    }, []);

    useEffect(() => {
        const currentChain = getCurrentSelectedChain();
        const currentFromToken = getCurrentFromToken();
        const currentDestToken = getCurrentDestToken();
        estimateRoute(currentChain, currentFromToken, amount, axelarAddress, sourceChainAddress, currentDestToken, transferDirection);
    }, [toBlockxSelectedChain, toBlockxFromToken, toBlockxDestToken, fromBlockxSelectedChain, fromBlockxFromToken, fromBlockxDestToken, amount, axelarAddress, sourceChainAddress, estimateRoute, transferDirection]);

        // Use the balance hook
    useEffect(() => {
        const currentChain = getCurrentSelectedChain();
        const currentFromToken = getCurrentFromToken();
        
        if (transferDirection === 'from-blockx') {
            // For From BlockX flow, load balance from BlockX using blockxWalletAddress
            const blockxChain = { chainId: BLOCKX_CHAIN_ID, name: 'BlockX', type: 'cosmos', rpc: BLOCKX_RPC };
            loadUserBalance(blockxChain, currentFromToken, blockxWalletAddress, null, blockxSigner);
        } else {
            // For To BlockX flow, use standard logic
            loadUserBalance(currentChain, currentFromToken, sourceChainAddress, evmProvider, sourceChainSigner);
        }
    }, [toBlockxSelectedChain, toBlockxFromToken, fromBlockxSelectedChain, fromBlockxFromToken, sourceChainAddress, evmProvider, sourceChainSigner, blockxWalletAddress, blockxSigner, transferDirection, loadUserBalance]);

    useEffect(() => {
        const updateSourceAddress = async () => {
            const currentChain = getCurrentSelectedChain();
            if (!currentChain) return;
            
            if (currentChain.type === 'evm') {
                // For EVM chains, use EVM wallet and switch to the selected chain
                if (evmProvider && evmAddress) {
                    try {
                        const result = await switchToChain(currentChain.chainId, 'evm');
                        if (result.success) {
                            setStatus(`✅ ${result.message}`);
                        } else {
                            setWalletError(`Failed to switch to ${currentChain.name}: ${result.error}`);
                        }
                    } catch (error: any) {
                        const cleanedError = cleanErrorMessage(error);
                        setWalletError(`Failed to switch to ${currentChain.name}: ${cleanedError}`);
                    }
                } else {
                    setSourceChainAddress("");
                }
            } else if (currentChain.type === 'cosmos') {
                // For Cosmos chains, check if we have a source chain wallet
                if (sourceChainWallet) {
                    try {
                        const result = await switchToChain(currentChain.chainId, 'cosmos');
                        if (result.success) {
                            setStatus(`✅ ${result.message}`);
                        } else {
                            setWalletError(`Failed to connect to ${currentChain.name}: ${result.error}`);
                        }
                    } catch (error: any) {
                        const cleanedError = cleanErrorMessage(error);
                        setWalletError(`Failed to connect to ${currentChain.name}: ${cleanedError}`);
                    }
                } else {
                    // No wallet connected for source chain yet
                    setSourceChainAddress("");
                    setSourceChainSigner(null);
                }
            }
        };

        updateSourceAddress();
    }, [toBlockxSelectedChain, fromBlockxSelectedChain, evmAddress, sourceChainWallet, evmProvider, switchToChain, transferDirection]);

    // Update filtered tokens when chain changes
    useEffect(() => {
        const currentChain = getCurrentSelectedChain();
        if (currentChain) {
            const updateFilteredTokens = async () => {
                const filteredTokensResult = await getFilteredTokens(currentChain, tokens);
                setCurrentFilteredTokens(filteredTokensResult);
            };
            updateFilteredTokens();
        } else {
            setCurrentFilteredTokens([]);
        }
    }, [toBlockxSelectedChain, fromBlockxSelectedChain, transferDirection]);

    // Load BlockX tokens with balance when BlockX wallet is connected
    useEffect(() => {
        const loadBlockxTokensWithBalance = async () => {
            if (transferDirection === 'from-blockx' && blockxWalletAddress && blockxSigner) {
                setIsLoadingBlockxTokens(true);
                try {
                    const tokensWithBalance = await getBlockxTokensWithBalance(tokens, blockxWalletAddress, blockxSigner);
                    setBlockxTokensWithBalance(tokensWithBalance);
                } catch (error) {
                    console.error('Failed to load BlockX tokens with balance:', error);
                    setBlockxTokensWithBalance([]);
                } finally {
                    setIsLoadingBlockxTokens(false);
                }
            } else {
                setBlockxTokensWithBalance([]);
            }
        };

        loadBlockxTokensWithBalance();
    }, [transferDirection, blockxWalletAddress, blockxSigner, tokens]);

    // Use the wallet connection hooks
    const handleEvmWalletConnectWrapper = async (address: string, provider: BrowserProvider, walletName: string) => {
        try {
            const result = await handleEvmWalletConnect(address, provider, walletName);
            if (result.success) {
                setWalletError("");
                setStatus(`✅ ${walletName} connected! Address: ${address.slice(0, 6)}...${address.slice(-4)}`);
                
                // If there's a selected chain, try to switch to it
                const currentChain = getCurrentSelectedChain();
                if (currentChain && currentChain.type === 'evm') {
                    const switchResult = await switchToChain(currentChain.chainId, 'evm');
                    if (switchResult.success) {
                        setStatus(`✅ ${switchResult.message}`);
                    }
                }
            } else {
                setWalletError(`Failed to connect ${walletName}: ${result.error}`);
            }
        } catch (error: any) {
            console.error('Error in EVM wallet connection:', error);
            const cleanedError = cleanErrorMessage(error);
            setWalletError(`Failed to connect ${walletName}: ${cleanedError}`);
        }
    };

    const handleEvmWalletErrorWrapper = (error: string) => {
        const cleanedError = handleEvmWalletError(error);
        setWalletError(cleanedError);
        setStatus(`❌ ${cleanedError}`);
    };

    const handleCosmosWalletConnectWrapper = async (wallet: CosmosWallet, address: string, signer: any) => {
        setIsCosmosConnecting(true);
        try {
            const result = await handleCosmosWalletConnect(wallet, address, signer);
            if (result.success) {
                setWalletError("");
                setStatus(`✅ ${wallet.name} connected! Ready to onboard to BlockX.`);
            } else {
                setWalletError(`Failed to connect ${wallet.name}: ${result.error}`);
            }
        } catch (error: any) {
            const cleanedError = cleanErrorMessage(error);
            setWalletError(`Failed to connect ${wallet.name}: ${cleanedError}`);
        } finally {
            setIsCosmosConnecting(false);
        }
    };

    const handleCosmosWalletErrorWrapper = (error: string) => {
        const cleanedError = cleanErrorMessage(error);
        setWalletError(cleanedError);
        setStatus(`❌ ${cleanedError}`);
    };

    const handleSourceChainWalletConnectWrapper = async (wallet: CosmosWallet, address: string) => {
        setIsSourceChainConnecting(true);
        try {
            const result = await handleSourceChainWalletConnect(wallet, address);
            if (result.success) {
                setWalletError("");
                setStatus(`✅ ${wallet.name} connected to source chain: ${address.slice(0, 10)}...${address.slice(-4)}`);
            } else {
                setWalletError(`Failed to connect ${wallet.name} to source chain: ${result.error}`);
            }
        } catch (error: any) {
            const cleanedError = cleanErrorMessage(error);
            setWalletError(`Failed to connect ${wallet.name} to source chain: ${cleanedError}`);
        } finally {
            setIsSourceChainConnecting(false);
        }
    };

    const handleBlockxWalletConnectWrapper = async (wallet: CosmosWallet, address: string, signer: any) => {
        setIsBlockxConnecting(true);
        try {
            setBlockxWallet(wallet);
            setBlockxWalletAddress(address);
            setBlockxSigner(signer);
            setWalletError("");
            setStatus(`✅ ${wallet.name} connected to BlockX: ${address.slice(0, 10)}...${address.slice(-4)}`);
        } catch (error: any) {
            const cleanedError = cleanErrorMessage(error);
            setWalletError(`Failed to connect ${wallet.name} to BlockX: ${cleanedError}`);
        } finally {
            setIsBlockxConnecting(false);
        }
    };

         // Add function to handle MAX button click
     const handleMaxButtonClick = () => {
        resetFitGas();
        const currentFromToken = getCurrentFromToken();
         if (userBalance && currentFromToken && userBalance !== "0") {
             // Set the amount to the full user balance in base units
             setAmount(userBalance);
             
             // Update display amount to show human-readable value
             const humanReadable = parseFloat(userBalance) / 10**currentFromToken.decimals;
             setDisplayAmount(humanReadable.toString());
             
             // Focus back to the input field after setting the amount
             setTimeout(() => {
                 if (amountInputRef.current) {
                     amountInputRef.current.focus();
                     amountInputRef.current.select();
                 }
             }, 100);
         }
     };

         // Use the Fit Gas hook
    const handleFitGasClick = async () => {
        const currentChain = getCurrentSelectedChain();
        const currentFromToken = getCurrentFromToken();
        if (!currentChain || !currentFromToken || !sourceChainAddress) return;
        
        // Check if user has input an amount
        if (!amount || amount === "0") {
            setStatus("❌ Please enter an amount first before using Fit Gas");
            return;
        }
        
        // Check if user has sufficient balance for the input amount
        if (userBalance && parseFloat(amount) > parseFloat(userBalance)) {
            setStatus("❌ Input amount exceeds your balance. Cannot calculate gas requirements.");
            return;
        }
        
        try {
            const result = await calculateFitGas(currentChain, currentFromToken, sourceChainAddress, amount, axelarAddress);
            
            if (result && result.success) {
                setAmount(result.adjustedAmount || "0");
                setDisplayAmount(result.adjustedAmountHuman || "0");
                setStatus(`✅ ${result.message}`);
                
                // Focus back to input field
                setTimeout(() => {
                    if (amountInputRef.current) {
                        amountInputRef.current.focus();
                        amountInputRef.current.select();
                    }
                }, 100);
            } else if (result) {
                setStatus(`❌ ${result.error}`);
            }
        } catch (error: any) {
            console.error("Error in Fit Gas calculation:", error);
            const cleanedError = cleanErrorMessage(error);
            setStatus(`❌ Error calculating gas requirements: ${cleanedError}`);
            
            // Log additional error details for debugging
            if (error?.response?.status) {
                console.log(`HTTP Status: ${error.response.status}`);
                console.log(`Response Data:`, error.response.data);
            }
        }
    };





    const startReverseTransfer = async () => {
        const currentChain = getCurrentSelectedChain();
        const currentFromToken = getCurrentFromToken();
        const currentDestToken = getCurrentDestToken();
        
        if (!currentChain || !currentFromToken || !currentDestToken || !amount || !axelarAddress || !sourceChainAddress) {
            setStatus("❌ Please fill in all required fields and connect required wallets");
            return;
        }
        
        if (!connectedCosmosWallet) {
            setStatus("❌ Please connect a Cosmos wallet for operations");
            return;
        }

        setIsProcessing(true);
        setCurrentStep(1);
        setStatus("🔄 Starting reverse transfer from BlockX...");

        try {
            // Special case: If destination is Axelar, just do IBC transfer
            if (currentChain.chainId === AXELAR_CHAIN_ID) {
                setStatus("🔄 Direct IBC transfer from BlockX to Axelar...");
                
                // Use the already connected BlockX wallet with Ethermint support
                const blockxAddress = blockxWalletAddress;
                console.log("blockxSigner",blockxSigner);
                
                const blockxClient = await createBlockxClient(BLOCKX_RPC, blockxSigner);
                
                setStatus(`📍 BlockX address: ${blockxAddress.slice(0, 10)}...${blockxAddress.slice(-4)}`);
                
                // Check BlockX balance
                const blockxBalance = await blockxClient.getBalance(blockxAddress, currentFromToken.denom);
                const blockxBalanceAmount = parseFloat(blockxBalance.amount) / 10**currentFromToken.decimals;
                
                if (blockxBalanceAmount < parseFloat(amount)) {
                    throw new Error(`Insufficient balance on BlockX: ${blockxBalanceAmount} ${currentFromToken.symbol}`);
                }
                
                setStatus(`📤 Initiating IBC transfer: ${amount} ${currentFromToken.symbol} from BlockX to Axelar...`);
                
                // Use BlockX-specific fee configuration
                const blockxFee = createBlockXIBCFee();
                
                const ibcResult = await performBlockXIBCTransfer(
                    blockxClient as any,
                    blockxSigner as any,
                    BLOCKX_CHAIN_ID,
                    {
                        sourcePort: 'transfer',
                        sourceChannel: IBC_CHANNEL_FROM_BLOCKX,
                        token: { denom: currentFromToken.denom, amount: parseFloat(amount).toString() },
                        sender: blockxAddress,
                        receiver: axelarAddress,
                        timeoutTimestamp: createBlockXTimeoutTimestamp(),
                        memo: `IBC transfer of ${currentFromToken.symbol} from BlockX to Axelar`,
                    },
                    blockxFee
                );
                
                setCurrentStep(2);
                setStatus(`✅ IBC transfer complete! ${currentFromToken.symbol} transferred to Axelar. Tx: ${ibcResult.transactionHash}`);
                return;
            }
            
            setStatus("🔄 Step 1: IBC transfer from BlockX to Axelar...");
            
            // Use the already connected BlockX wallet with Ethermint support
            const blockxAddress = blockxWalletAddress;
            const blockxClient = await createBlockxClient(BLOCKX_RPC, blockxSigner);
            
            setStatus(`📍 BlockX address: ${blockxAddress.slice(0, 10)}...${blockxAddress.slice(-4)}`);
            
            // Check BlockX balance
            const blockxBalance = await blockxClient.getBalance(blockxAddress, currentFromToken.denom);
            const blockxBalanceAmount = parseFloat(blockxBalance.amount) / 10**currentFromToken.decimals;
            
            if (blockxBalanceAmount < parseFloat(amount)/10**currentFromToken.decimals) {
                throw new Error(`Insufficient balance on BlockX: ${blockxBalanceAmount} ${currentFromToken.symbol}`);
            }
            
            setStatus(`📤 Initiating IBC transfer: ${amount} ${currentFromToken.symbol} from BlockX to Axelar...`);
            
            // Use BlockX-specific fee configuration
            const blockxFee = createBlockXIBCFee();
            
            const ibcResult = await performBlockXIBCTransfer(
                blockxClient as any,
                blockxSigner as any,
                BLOCKX_CHAIN_ID,
                {
                    sourcePort: 'transfer',
                    sourceChannel: IBC_CHANNEL_FROM_BLOCKX,
                    token: { denom: currentFromToken.denom, amount: parseFloat(amount).toString() },
                    sender: blockxAddress,
                    receiver: axelarAddress,
                    timeoutTimestamp: createBlockXTimeoutTimestamp(),
                    memo: `IBC transfer of ${currentFromToken.symbol} from BlockX to Axelar`,
                },
                blockxFee
            );
            
            setCurrentStep(2);
            setStatus(`✅ IBC transfer completed! Tx: ${ibcResult.transactionHash}`);
            
            setStatus("🔄 Step 2: Executing bridge from Axelar to destination chain...");
            
            // Direct bridge from Axelar to destination chain
            const mainRoute = await getBridgeRoute(
                AXELAR_CHAIN_ID,
                currentChain.chainId,
                currentFromToken.denom,
                currentDestToken.denom,
                amount,
                axelarAddress,
                sourceChainAddress
            );
            
            const bridgeTx = await executeBridge(mainRoute, axelarAddress, { chainId: AXELAR_CHAIN_ID, name: 'Axelar', type: 'cosmos', rpc: AXELAR_RPC }, undefined, axelarSigner);
            
            setStatus(`⏳ Waiting for bridge to complete...`);
            
            const offlineSigner: OfflineSigner = axelarSigner;
            const client = await SigningStargateClient.connectWithSigner(AXELAR_RPC, offlineSigner);
            
            let mainTxHash: string = 'unknown';
            if (bridgeTx && typeof bridgeTx === 'object') {
                    try {
                        if ('signatures' in bridgeTx && 'bodyBytes' in bridgeTx) {
                            setStatus(`📡 Broadcasting Cosmos transaction to Axelar network...`);
                            
                            const broadcastRes = await client.broadcastTx(
                                TxRaw.encode(bridgeTx).finish()
                            );
                            mainTxHash = broadcastRes.transactionHash;
                        setStatus(`✅ Transaction broadcasted successfully: ${mainTxHash.slice(0, 10)}...`);
                            
                            if (mainTxHash) {
                                const squid = await getSquidSDK();
                            setStatus(`⏳ Monitoring bridge transaction: ${mainTxHash.slice(0, 10)}...`);
                                const res = await monitorTransactionStatus(squid, mainTxHash, '');
                            setStatus(`✅ Bridge transaction completed successfully in ${res.totalTime}s (${res.retryCount} retries, Hash : ${mainTxHash})`);
                            }
                        } else if ('hash' in bridgeTx) {
                        mainTxHash = bridgeTx.hash as string;
                            await (bridgeTx as any).wait?.();
                    } else if ('transactionHash' in bridgeTx) {
                        mainTxHash = (bridgeTx as any).transactionHash as string;
                        }
                    } catch (broadcastError) {
                        console.error('Failed to broadcast transaction:', broadcastError);
                        const errorMessage = broadcastError instanceof Error ? broadcastError.message : String(broadcastError);
                        setStatus(`❌ Failed to broadcast transaction: ${errorMessage}`);
                        
                        if (errorMessage.includes('txRaw must follow ADR-027')) {
                            setStatus(`❌ Transaction encoding error: Invalid transaction format. Please try again.`);
                        } else if (errorMessage.includes('insufficient funds')) {
                            setStatus(`❌ Insufficient funds for transaction. Please check your balance.`);
                        } else if (errorMessage.includes('broadcasting transaction failed')) {
                            setStatus(`❌ Network error: Transaction failed to reach the network. Please try again.`);
                        }
                        
                        throw new Error(`Broadcast failed: ${errorMessage}`);
                    }
                }
            
            setCurrentStep(3);
            setStatus(`✅ Reverse transfer complete! ${currentFromToken.symbol} transferred to ${currentChain.name}`);
            
        } catch (error: any) {
            console.error("Reverse transfer error:", error);
            const cleanedError = cleanErrorMessage(error);
            setStatus(`❌ Reverse transfer failed: ${cleanedError}`);
            setCurrentStep(0);
        } finally {
            setIsProcessing(false);
        }
    };

    const startOnboarding = async () => {
        if (transferDirection === 'from-blockx') {
            return startReverseTransfer();
        }
        
        const currentChain = getCurrentSelectedChain();
        const currentFromToken = getCurrentFromToken();
        const currentDestToken = getCurrentDestToken();
        
        if (!currentChain || !currentFromToken || !blockxAddress || !amount || !axelarAddress || !sourceChainAddress) {
            setStatus("❌ Please fill in all required fields and connect required wallets");
            return;
        }
        
        if (!connectedCosmosWallet) {
            setStatus("❌ Please connect a Cosmos wallet for Axelar operations");
            return;
        }

        // Validate source chain wallet based on chain type
        if (currentChain.type === 'evm') {
            if (!evmAddress || !evmProvider) {
                setStatus("❌ Please connect an EVM wallet for the selected source chain");
                return;
            }
        } else if (currentChain.type === 'cosmos') {
            if (!sourceChainAddress || !sourceChainSigner) {
                setStatus("❌ Please connect a Cosmos wallet for the selected source chain");
                return;
            }
        }

        setIsProcessing(true);
        setCurrentStep(1);
        setStatus("🔄 Starting automated onboarding process...");

        try {
            // Check if source chain is Axelar - if so, skip bridge steps
            if (currentChain.chainId === AXELAR_CHAIN_ID) {
                setStatus("🔄 Axelar source chain detected - proceeding directly to IBC transfer...");
                
                // For Axelar source, we need to check if the user has enough of the selected token
                // and enough AXL for gas fees (gas fees are always in AXL)
                const userTokenBalance = parseFloat(amount);
                const requiredAxelForGas = MIN_AXEL_FOR_IBC / 1000000; // Convert to AXL units
                
                setStatus(`📊 Checking balances: ${userTokenBalance} ${currentFromToken.symbol}, need ${requiredAxelForGas} AXL for gas fees`);
                
                // Check if user has enough of the selected token for transfer
                if (userTokenBalance <= 0) {
                    throw new Error(`Insufficient ${currentFromToken.symbol}: ${userTokenBalance}. Need at least some ${currentFromToken.symbol} to transfer.`);
                }
                
                // For gas fees, we need to check AXL balance separately
                // Get the user's AXL balance for gas fees
                const axelarClient = await SigningStargateClient.connectWithSigner(AXELAR_RPC, axelarSigner);
                const axlBalance = await axelarClient.getBalance(sourceChainAddress, "uaxl");
                const axlBalanceInAxel = parseFloat(axlBalance.amount) / 1000000; // Convert from base units
                
                setStatus(`💰 AXL balance: ${axlBalanceInAxel} AXL (need ${requiredAxelForGas} AXL for gas)`);
                
                // Check if user has enough AXL for gas fees
                if (axlBalanceInAxel < requiredAxelForGas) {
                    throw new Error(`Insufficient AXL for gas fees: ${axlBalanceInAxel} AXL. Need at least ${requiredAxelForGas} AXL for IBC transfer gas fees.`);
                }
                
                setCurrentStep(4);
                setStatus(`🔄 Step 4: Transferring ${currentFromToken.symbol} to BlockX via IBC...`);
                
                // Use the source chain signer (which should be connected to Axelar)
                const signer = sourceChainSigner || axelarSigner;
                if (!signer) {
                    throw new Error("No signer available for Axelar operations");
                }
                
                const client = await SigningStargateClient.connectWithSigner(AXELAR_RPC, signer);
                
                // For non-AXL tokens, we can transfer the full amount since gas is paid in AXL
                // For AXL tokens, we need to reserve some for gas
                let availableForTransfer = userTokenBalance;
                let transferAmount: string;
                
                if (currentFromToken.symbol === 'AXL') {
                    // If AXL is the source token, reserve some for gas
                    availableForTransfer = userTokenBalance - requiredAxelForGas;
                    transferAmount = availableForTransfer.toString(); // Convert to base units
                    setStatus(`💰 Available for transfer: ${availableForTransfer} AXL (reserving ${requiredAxelForGas} AXL for gas)`);
                } else {
                    // For other tokens, transfer full amount since gas is paid in AXL
                    transferAmount = availableForTransfer.toString(); // Convert to base units
                    setStatus(`💰 Available for transfer: ${availableForTransfer} ${currentFromToken.symbol} (gas fees paid in AXL)`);
                }
                
                const fee = { amount: [{ denom: "uaxl", amount: "5000" }], gas: "100000" };
                const transferDenom = currentFromToken.denom;
                
                setStatus(`📤 Initiating IBC transfer: ${availableForTransfer} ${currentFromToken.symbol} → BlockX (${blockxAddress.slice(0, 10)}...)`);

                const ibcResult = await client.sendIbcTokens(
                    sourceChainAddress,
                    blockxAddress,
                    { denom: transferDenom, amount: transferAmount },
                    "transfer",
                    IBC_CHANNEL_TO_BLOCKX,
                    undefined,
                    Math.floor(Date.now() / 1000) + 600,
                    fee,
                    `IBC transfer of ${currentFromToken.symbol} to BlockX`
                );

                setCurrentStep(5);
                setStatus(`✅ Onboarding complete! ${currentFromToken.symbol} transferred to BlockX. IBC Tx: ${ibcResult.transactionHash}`);
                
            } else {
                // Original bridge logic for non-Axelar source chains
                setStatus("🔄 Step 1: Calculating route from source chain to Axelar AXL...");

                if (!currentDestToken) {
                    throw new Error("Select source token first to auto-select the destination token");
                }
                
                const route = await getBridgeRoute(
                    currentChain.chainId,
                    AXELAR_CHAIN_ID,
                    currentFromToken.denom,
                    "uaxl",
                    amount,
                    sourceChainAddress,
                    axelarAddress
                );
                
                const axlAmount = route.route?.estimate?.toAmount;
                const estimatedAxelAmount = parseInt(axlAmount || "0");

                if (estimatedAxelAmount < MIN_AXEL_FOR_IBC + 3500) {
                    throw new Error(`Insufficient AXL : ${estimatedAxelAmount / 1000000} AXL. Need at least ${MIN_AXEL_FOR_IBC / 1000000} AXL for IBC transfer and atleast 3500 AXL for gas to convert AXL to ${currentDestToken.symbol}.`);
                }
                
                setStatus(`📊 Route calculated: ${estimatedAxelAmount / 1000000} AXL estimated`);
                
                if (estimatedAxelAmount < MIN_AXEL_FOR_IBC) {
                    throw new Error(`Insufficient estimated AXL: ${estimatedAxelAmount / 1000000} AXL. Need at least ${MIN_AXEL_FOR_IBC / 1000000} AXL for IBC transfer. Please increase the input amount.`);
                }
                
                setCurrentStep(2);
                setStatus(`🔄 Step 2: Executing bridge from ${currentChain.name} to Axelar...`);
                
                const bridgeTx = await executeBridge(route, sourceChainAddress, currentChain, evmProvider || undefined, sourceChainSigner);
                
                setStatus(`⏳ Waiting for first bridge to complete...`);
                
                let txHash0: string = '';
                if (bridgeTx && typeof bridgeTx === 'object') {
                    if ('hash' in bridgeTx) {
                        txHash0 = bridgeTx.hash as string;
                        await (bridgeTx as any).wait?.();
                    } else if ('transactionHash' in bridgeTx) {
                        txHash0 = (bridgeTx as any).transactionHash as string;
                    }
                }
                
                if (txHash0) {
                    setStatus(`⏳ Monitoring first bridge: ${txHash0.slice(0, 10)}...`);
                    const squid = await getSquidSDK();
                    const res0 = await monitorTransactionStatus(squid, txHash0, '');
                    setStatus(`✅ First bridge completed successfully in ${res0.totalTime}s (${res0.retryCount} retries, Hash : ${txHash0})`);
                }

                await new Promise(resolve => setTimeout(resolve, 5000));
                
                const actualAxelAmount = parseInt(route.route?.estimate?.toAmount || "0");
                setStatus(`💰 Received ${actualAxelAmount / 1000000} AXL on Axelar`);
                
                if (actualAxelAmount < MIN_AXEL_FOR_IBC) {
                    throw new Error(`Insufficient AXL received: ${actualAxelAmount / 1000000} AXL. Need at least ${MIN_AXEL_FOR_IBC / 1000000} AXL for IBC transfer.`);
                }
                
                setStatus(`🔄 Step 3: Converting AXL to ${currentDestToken.symbol} on Axelar...`);
                const gasEstimateRoute = await getBridgeRoute(
                    AXELAR_CHAIN_ID,
                    AXELAR_CHAIN_ID,
                    "uaxl",
                    currentDestToken.denom,
                    "100",
                    axelarAddress,
                    axelarAddress
                );
                
                const axltoTokenGas = gasEstimateRoute.route?.estimate?.gasCosts[0].amount;
                const axlWithIBC = actualAxelAmount - MIN_AXEL_FOR_IBC;

                const axelarForTokenBridge = axlWithIBC - Number(axltoTokenGas);
                
                setStatus(`💰 Available for token bridge: ${axelarForTokenBridge / 1000000} AXL (reserving ${MIN_AXEL_FOR_IBC / 1000000} AXL for IBC gas)`);

                setStatus("⏳ Waiting for gas estimate to complete...");
                await new Promise(resolve => setTimeout(resolve, 10000));

                const gasRoute = await getBridgeRoute(
                    AXELAR_CHAIN_ID,
                    AXELAR_CHAIN_ID,
                    "uaxl",
                    currentDestToken.denom,
                    axelarForTokenBridge.toString(),
                    axelarAddress,
                    axelarAddress
                );
                
                setStatus(`🔄 Executing AXL to ${currentDestToken.symbol} conversion...`);
                    
                const gasTx = await executeBridge(gasRoute, axelarAddress, { chainId: AXELAR_CHAIN_ID, name: 'Axelar', type: 'cosmos', rpc: AXELAR_RPC }, undefined, axelarSigner);

                const offlineSigner: OfflineSigner = axelarSigner;
                const client = await SigningStargateClient.connectWithSigner(AXELAR_RPC, offlineSigner);

                let txHash: string = 'unknown';
                if (gasTx && typeof gasTx === 'object') {
                    try {
                        if ('signatures' in gasTx && 'bodyBytes' in gasTx) {
                            setStatus(`📡 Broadcasting Cosmos transaction to Axelar network...`);
                            
                            const broadcastRes = await client.broadcastTx(
                                TxRaw.encode(gasTx).finish()
                            );
                            txHash = broadcastRes.transactionHash;
                            setStatus(`✅ Transaction broadcasted successfully: ${txHash.slice(0, 10)}...`);
                            
                            if (txHash) {
                                const squid = await getSquidSDK();
                                setStatus(`⏳ Monitoring gas bridge transaction: ${txHash.slice(0, 10)}...`);
                                const res = await monitorTransactionStatus(squid, txHash, '');
                                setStatus(`✅ Gas bridge transaction completed successfully in ${res.totalTime}s (${res.retryCount} retries, Hash : ${txHash})`);
                            }
                        } else if ('hash' in gasTx) {
                            txHash = gasTx.hash as string;
                            await (gasTx as any).wait?.();
                        } else if ('transactionHash' in gasTx) {
                            txHash = (gasTx as any).transactionHash as string;
                        }
                    } catch (broadcastError) {
                        console.error('Failed to broadcast transaction:', broadcastError);
                        const errorMessage = broadcastError instanceof Error ? broadcastError.message : String(broadcastError);
                        setStatus(`❌ Failed to broadcast transaction: ${errorMessage}`);
                        
                        if (errorMessage.includes('txRaw must follow ADR-027')) {
                            setStatus(`❌ Transaction encoding error: Invalid transaction format. Please try again.`);
                        } else if (errorMessage.includes('insufficient funds')) {
                            setStatus(`❌ Insufficient funds for transaction. Please check your balance.`);
                        } else if (errorMessage.includes('broadcasting transaction failed')) {
                            setStatus(`❌ Network error: Transaction failed to reach the network. Please try again.`);
                        }
                        
                        throw new Error(`Broadcast failed: ${errorMessage}`);
                    }
                }

                setStatus(`⏳ Waiting for AXL → ${currentDestToken.symbol} conversion to complete...`);
                await new Promise(resolve => setTimeout(resolve, 5000));
                
                const tokenAmount = gasRoute.route?.estimate?.toAmount;
                setStatus(`💰 ${currentDestToken.symbol} conversion completed: ${tokenAmount} tokens available`);

                setCurrentStep(4);
                setStatus(`🔄 Step 4: Transferring ${currentDestToken.symbol} to BlockX via IBC...`);
                
                const fee = { amount: [{ denom: "uaxl", amount: "5000" }], gas: "100000" };

                const transferDenom = currentDestToken.denom;
                setStatus(`📤 Initiating IBC transfer: ${tokenAmount} ${currentDestToken.symbol} → BlockX (${blockxAddress.slice(0, 10)}...)`);

                const ibcResult = await client.sendIbcTokens(
                    axelarAddress,
                    blockxAddress,
                    { denom: transferDenom, amount: tokenAmount.toString() },
                    "transfer",
                    IBC_CHANNEL_TO_BLOCKX,
                    undefined,
                    Math.floor(Date.now() / 1000) + 600,
                    fee,
                    `IBC transfer of ${currentDestToken.symbol} to BlockX`
                );

                setCurrentStep(5);
                setStatus(`✅ Onboarding complete! ${currentDestToken.symbol} transferred to BlockX. IBC Tx: ${ibcResult.transactionHash}`);
            }
            
        } catch (error: any) {
            console.error("Onboarding error:", error);
            const cleanedError = cleanErrorMessage(error);
            setStatus(`❌ Onboarding failed: ${cleanedError}`);
            setCurrentStep(0);
            
            // Log additional error details for debugging
            if (error?.response?.status) {
                console.log(`HTTP Status: ${error.response.status}`);
                console.log(`Response Data:`, error.response.data);
            }
        } finally {
            setIsProcessing(false);
        }
    };

    const reset = () => {
        // Reset wallet connections using hooks
        resetWallets();
        resetBalance();
        resetEstimation();
        resetFitGas();
        
        // Reset local state
        setTransferDirection('to-blockx');
        
        // Reset To BlockX state
        setToBlockxSelectedChain(null);
        setToBlockxFromToken(null);
        setToBlockxDestToken(null);
        setToBlockxFilteredTokens([]);
        
        // Reset From BlockX state
        setFromBlockxSelectedChain(null);
        setFromBlockxFromToken(null);
        setFromBlockxDestToken(null);
        setFromBlockxFilteredTokens([]);
        setBlockxTokensWithBalance([]);
        setIsLoadingBlockxTokens(false);
        
        // Reset common state
        setBlockxAddress("");
        setBlockxWalletAddress("");
        setBlockxWallet(null);
        setBlockxSigner(null);
        setAmount("");
        setDisplayAmount("");
        setStatus("Ready to onboard");
        setCurrentStep(0);
        setIsProcessing(false);
        setWalletError("");
    };

    // Progress steps are now handled by the ProgressSteps component

    const hasRequiredWallets = connectedCosmosWallet;

    if (!hasRequiredWallets) {
        return (
            <div style={{
                marginTop: 32,
                padding: 40,
                border: "1px solid rgba(255, 255, 255, 0.3)",
                borderRadius: "12px",
                backgroundColor: "rgba(255, 255, 255, 0.25)",
                backdropFilter: "blur(40px)",
                WebkitBackdropFilter: "blur(40px)",
                color: "#1a1a1a",
                maxWidth: "1000px",
                margin: "0 auto",
                textAlign: "center",
                boxShadow: "0 12px 40px rgba(255, 255, 255, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.4)",
                fontFamily: "'Varela', sans-serif"
            }}>
                <h2 style={{ 
                    color: "#1a1a1a", 
                    marginBottom: "16px", 
                    fontSize: "28px",
                    fontWeight: "400",
                    letterSpacing: "-0.5px"
                }}>🚀 BlockX Automated Onboarding</h2>
                <p style={{ 
                    color: "#4a4a4a", 
                    marginBottom: "32px",
                    fontSize: "16px",
                    lineHeight: "1.5",
                    fontWeight: "400"
                }}>Connect your wallets to start the automated onboarding process to BlockX.</p>
                
                {isLoading && (
                    <div style={{
                        marginBottom: "24px",
                        padding: "16px",
                        backgroundColor: "rgba(255, 193, 7, 0.2)",
                        borderRadius: "8px",
                        color: "#b8860b",
                        border: "1px solid rgba(255, 193, 7, 0.4)",
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        fontSize: "14px",
                        fontWeight: "400"
                    }}>
                        🔄 Loading available chains and tokens...
                    </div>
                )}
                
                <div style={{
                    display: "grid",
                    gridTemplateColumns: "1fr",
                    gap: "32px",
                    marginTop: "32px"
                }}>
                    {!connectedCosmosWallet ? (
                        <div style={{
                            padding: "24px",
                            backgroundColor: "rgba(255, 255, 255, 0.3)",
                            borderRadius: "16px",
                            border: "1px solid rgba(255, 255, 255, 0.4)",
                            backdropFilter: "blur(30px)",
                            WebkitBackdropFilter: "blur(30px)",
                            textAlign: "center",
                            maxWidth: "400px",
                            margin: "0 auto"
                        }}>
                            <h3 style={{
                                fontSize: "20px",
                                marginBottom: "16px",
                                color: "#1a1a1a",
                                fontWeight: "600"
                            }}>⚛️ Connect to your wallet for Axelar operations</h3>
                            <p style={{
                                fontSize: "14px",
                                color: "#6b7280",
                                marginBottom: "20px",
                                lineHeight: "1.5"
                            }}>
                                You'll need a Cosmos wallet (Keplr, Leap, or Cosmostation) to interact with Axelar network
                            </p>
                            <CosmosWalletSelector
                                chainId={AXELAR_CHAIN_ID}
                                onWalletConnect={handleCosmosWalletConnectWrapper}
                                onError={handleCosmosWalletErrorWrapper}
                                isConnecting={isCosmosConnecting}
                            />
                        </div>
                    ) : (
                        <div style={{
                            padding: "24px",
                            backgroundColor: "rgba(255, 255, 255, 0.3)",
                            borderRadius: "16px",
                            border: "1px solid rgba(255, 255, 255, 0.4)",
                            backdropFilter: "blur(30px)",
                            WebkitBackdropFilter: "blur(30px)",
                            textAlign: "center",
                            maxWidth: "400px",
                            margin: "0 auto"
                        }}>
                            <h3 style={{
                                fontSize: "20px",
                                marginBottom: "16px",
                                color: "#1a1a1a",
                                fontWeight: "600"
                            }}>⚛️ Axelar Wallet Connected</h3>
                            
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: "16px"
                            }}>
                                <div style={{
                                    width: '24px',
                                    height: '24px',
                                    marginRight: '8px',
                                    borderRadius: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}>
                                    {connectedCosmosWallet && (connectedCosmosWallet as CosmosWallet).name === 'Keplr' && '🟣'}
                                    {connectedCosmosWallet && (connectedCosmosWallet as CosmosWallet).name === 'Leap' && '🟠'}
                                    {connectedCosmosWallet && (connectedCosmosWallet as CosmosWallet).name === 'Cosmostation' && '🔵'}
                                </div>
                                <span style={{
                                    fontSize: '16px',
                                    fontWeight: '600',
                                    color: '#1a1a1a'
                                }}>
                                    {(connectedCosmosWallet as CosmosWallet).name}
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
                                ✅ {axelarAddress.slice(0, 10)}...{axelarAddress.slice(-4)}
                            </div>
                            
                            <button
                                onClick={() => {
                                    setConnectedCosmosWallet(null);
                                    setAxelarAddress("");
                                    setAxelarSigner(null);
                                    setSourceChainAddress("");
                                    setSourceChainSigner(null);
                                    setSourceChainWallet(null);
                                }}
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
                                Switch Wallet
                            </button>
                        </div>
                    )}
                </div>

                {walletError && (
                    <div style={{
                        marginTop: "24px",
                        padding: "16px",
                        backgroundColor: "rgba(239, 68, 68, 0.2)",
                        borderRadius: "8px",
                        color: "#dc2626",
                        border: "1px solid rgba(239, 68, 68, 0.4)",
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        fontSize: "14px",
                        fontWeight: "400"
                    }}>
                        {walletError}
                    </div>
                )}

                {status !== "Ready to onboard" && !walletError && (
                    <div style={{
                        marginTop: "24px",
                        padding: "16px",
                        backgroundColor: status.includes("✅") ? "rgba(34, 197, 94, 0.2)" : 
                                   status.includes("❌") ? "rgba(245, 158, 11, 0.2)" : "rgba(255, 193, 7, 0.2)",
                        borderRadius: "8px",
                        color: status.includes("✅") ? "#059669" : 
                               status.includes("❌") ? "#f59e0b" : "#b8860b",
                        border: `1px solid ${status.includes("✅") ? "rgba(34, 197, 94, 0.4)" : 
                                           status.includes("❌") ? "rgba(245, 158, 11, 0.4)" : "rgba(255, 193, 7, 0.4)"}`,
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        fontSize: "14px",
                        fontWeight: "400"
                    }}>
                        {status}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div style={{
            marginTop: 32,
            padding: 40,
            border: "1px solid rgba(255, 255, 255, 0.3)",
            borderRadius: "12px",
            backgroundColor: "rgba(255, 255, 255, 0.25)",
            backdropFilter: "blur(40px)",
            WebkitBackdropFilter: "blur(40px)",
            color: "#1a1a1a",
            width: "100%",
            margin: "0 auto",
            boxShadow: "0 12px 40px rgba(255, 255, 255, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.4)",
            fontFamily: "'Varela', sans-serif"
        }}>
            <h2 style={{ 
                marginBottom: "24px", 
                color: "#1a1a1a", 
                textAlign: "center", 
                fontWeight: "400",
                fontSize: "28px",
                letterSpacing: "-0.5px"
            }}>
                🚀 BlockX Cross-Chain Swap
            </h2>
            
            {/* Direction Toggle */}
            <div style={{
                display: "flex",
                justifyContent: "center",
                marginBottom: "32px"
            }}>
                <div style={{
                    display: "flex",
                    backgroundColor: "rgba(255, 255, 255, 0.3)",
                    borderRadius: "12px",
                    padding: "4px",
                    border: "1px solid rgba(255, 255, 255, 0.4)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)"
                }}>
                    <button
                        onClick={() => setTransferDirection('to-blockx')}
                        style={{
                            padding: "12px 24px",
                            borderRadius: "8px",
                            border: "none",
                            backgroundColor: transferDirection === 'to-blockx' ? "rgba(34, 197, 94, 0.8)" : "transparent",
                            color: transferDirection === 'to-blockx' ? "#ffffff" : "#4a4a4a",
                            fontSize: "14px",
                            fontWeight: "600",
                            cursor: "pointer",
                            transition: "all 0.2s ease"
                        }}
                    >
                        To BlockX
                    </button>
                    <button
                        onClick={() => setTransferDirection('from-blockx')}
                        style={{
                            padding: "12px 24px",
                            borderRadius: "8px",
                            border: "none",
                            backgroundColor: transferDirection === 'from-blockx' ? "rgba(34, 197, 94, 0.8)" : "transparent",
                            color: transferDirection === 'from-blockx' ? "#ffffff" : "#4a4a4a",
                            fontSize: "14px",
                            fontWeight: "600",
                            cursor: "pointer",
                            transition: "all 0.2s ease"
                        }}
                    >
                        From BlockX
                    </button>
                </div>
            </div>
            
            <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.3)",
                backdropFilter: "blur(25px)",
                WebkitBackdropFilter: "blur(25px)",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "32px",
                fontSize: "13px",
                color: "#4a4a4a",
                border: "1px solid rgba(255, 255, 255, 0.4)",
                fontWeight: "400",
                lineHeight: "1.5",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px"
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {evmAddress && evmWalletName && (
                        <div>
                            <strong>{evmWalletName}:</strong> {evmAddress.slice(0, 6)}...{evmAddress.slice(-4)}
                        </div>
                    )}
                    {sourceChainWallet && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '16px' }}>
                                {sourceChainWallet.name === 'Keplr' && '🟣'}
                                {sourceChainWallet.name === 'Leap' && '🟠'}
                                {sourceChainWallet.name === 'Cosmostation' && '🔵'}
                            </span>
                            <strong>Source:</strong> {sourceChainAddress.slice(0, 10)}...{sourceChainAddress.slice(-4)}
                        </div>
                    )}
                    {connectedCosmosWallet && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '16px' }}>
                                {connectedCosmosWallet.name === 'Keplr' && '🟣'}
                                {connectedCosmosWallet.name === 'Leap' && '🟠'}
                                {connectedCosmosWallet.name === 'Cosmostation' && '🔵'}
                            </span>
                            <strong>Axelar:</strong> {axelarAddress.slice(0, 10)}...{axelarAddress.slice(-4)}
                        </div>
                    )}
                </div>
                <div><strong>Chains:</strong> {chains.length}</div>
            </div>

            <div style={{ 
                display: "grid", 
                gridTemplateColumns: "1fr 1fr", 
                gap: "32px" 
            }}>
                
                {/* Left Side - DEX Interface */}
                <div style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "24px"
                }}>
                    {/* Source Section */}
                    <div style={{
                        display: "flex",
                        flexDirection: "column",
                        border: "1px solid rgba(255, 255, 255, 0.4)",
                        borderRadius: "16px",
                        padding: "24px",
                        backgroundColor: "rgba(255, 255, 255, 0.3)",
                        backdropFilter: "blur(30px)",
                        WebkitBackdropFilter: "blur(30px)",
                        boxShadow: "0 8px 24px rgba(255, 255, 255, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.4)"
                    }}>
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "20px"
                        }}>
                            <span style={{
                                fontSize: "16px",
                                fontWeight: "600",
                                color: "#1a1a1a"
                            }}>
                                {transferDirection === 'to-blockx' ? 'From' : 'From BlockX'}
                            </span>
                        </div>
                    
                    {transferDirection === 'to-blockx' && (
                    <div style={{ marginBottom: "20px" }}>
                        <label style={{ 
                            display: "block", 
                            marginBottom: "8px", 
                            color: "#4a4a4a", 
                            fontWeight: "400",
                            fontSize: "14px"
                        }}>
                            Source Chain:
                        </label>
                        <Select<ChainOption, false, GroupedChainOption>
                            placeholder="Search and select a source chain..."
                            options={getGroupedChainOptions(chains)}
                            value={getCurrentSelectedChain() ? {
                                value: getCurrentSelectedChain()!.chainId,
                                label: getCurrentSelectedChain()!.name,
                                chain: getCurrentSelectedChain()!
                            } : null}
                            onChange={(option) => {
                                if (option) {
                                    setCurrentSelectedChain(option.chain);
                                    setCurrentFromToken(null); // Reset token when chain changes
                                    
                                    // Reset amount when chain changes
                                    setAmount("");
                                    setDisplayAmount("");
                                    resetFitGas();
                                    
                                    // Reset source chain wallet when chain changes
                                    setSourceChainWallet(null);
                                    setSourceChainAddress("");
                                    setSourceChainSigner(null);
                                    // Reset EVM wallet when chain changes
                                    setEvmAddress("");
                                    setEvmProvider(null);
                                    setEvmWalletName("");
                                } else {
                                    setCurrentSelectedChain(null);
                                    setAmount(""); // Also reset amount when clearing chain
                                    setDisplayAmount(""); // Also reset display amount when clearing chain
                                    resetFitGas(); // Also reset Fit Gas results when clearing chain
                                }
                            }}
                            isDisabled={isProcessing}
                            isClearable
                            isSearchable
                            formatGroupLabel={(data) => (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 0'
                                }}>
                                    <span style={{ fontWeight: '600', color: '#4a4a4a' }}>
                                        {data.label}
                                    </span>
                                    <span style={{
                                        backgroundColor: '#EBECF0',
                                        borderRadius: '2em',
                                        color: '#172B4D',
                                        display: 'inline-block',
                                        fontSize: 12,
                                        fontWeight: 'normal',
                                        lineHeight: '1',
                                        minWidth: 1,
                                        padding: '0.16666666666667em 0.5em',
                                        textAlign: 'center'
                                    }}>
                                        {data.options.length}
                                    </span>
                                </div>
                            )}
                            styles={{
                                control: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    minHeight: '56px',
                                    width: '100%',
                                    minWidth: '100%',
                                    maxWidth: '100%',
                                    '&:hover': {
                                        border: '1px solid rgba(255, 255, 255, 0.8)'
                                    }
                                }),
                                option: (provided, state) => ({
                                    ...provided,
                                    backgroundColor: state.isSelected 
                                        ? 'rgba(59, 130, 246, 0.8)' 
                                        : state.isFocused 
                                        ? 'rgba(59, 130, 246, 0.1)' 
                                        : 'transparent',
                                    color: state.isSelected ? '#ffffff' : '#1a1a1a',
                                    cursor: 'pointer',
                                    padding: '12px 16px'
                                }),
                                groupHeading: (provided) => ({
                                    ...provided,
                                    color: '#4a4a4a',
                                    fontWeight: '600',
                                    fontSize: '14px',
                                    textTransform: 'none',
                                    margin: '0',
                                    padding: '8px 16px'
                                }),
                                menu: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                                    minWidth: '100%',
                                    zIndex: 9999
                                }),
                                singleValue: (provided) => ({
                                    ...provided,
                                    color: '#1a1a1a',
                                    fontWeight: '500',
                                    maxWidth: 'calc(100% - 40px)',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }),
                                placeholder: (provided) => ({
                                    ...provided,
                                    color: '#9ca3af'
                                }),
                                valueContainer: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                }),
                                input: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                })
                            }}
                        />
                    </div>
                    )}



                    {/* Source Chain Wallet Connection for Cosmos chains - Only for To BlockX flow */}
                    {transferDirection === 'to-blockx' && getCurrentSelectedChain()?.type === 'cosmos' && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Connect to {getCurrentSelectedChain()?.name}:
                            </label>
                            {!sourceChainWallet ? (
                                <div style={{
                                    padding: "16px",
                                    backgroundColor: "rgba(59, 130, 246, 0.1)",
                                    borderRadius: "8px",
                                    border: "1px solid rgba(59, 130, 246, 0.3)"
                                }}>
                                    <p style={{
                                        fontSize: "12px",
                                        color: "#1e40af",
                                        marginBottom: "12px",
                                        textAlign: "center"
                                    }}>
                                        🔗 Connect your wallet to interact with {getCurrentSelectedChain()?.name}
                                    </p>
                                    <CosmosWalletSelector
                                        chainId={getCurrentSelectedChain()!.chainId}
                                        onWalletConnect={handleSourceChainWalletConnectWrapper}
                                        onError={handleCosmosWalletErrorWrapper}
                                        isConnecting={isSourceChainConnecting}
                                    />
                                </div>
                            ) : (
                                <div style={{
                                    padding: "12px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "8px",
                                    color: "#059669",
                                    fontSize: "14px",
                                    border: "1px solid rgba(34, 197, 94, 0.3)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between"
                                }}>
                                    <span>
                                        ✅ {sourceChainWallet.name} connected to {getCurrentSelectedChain()?.name}
                                    </span>
                                    <button
                                        onClick={() => {
                                            setSourceChainWallet(null);
                                            setSourceChainAddress("");
                                            setSourceChainSigner(null);
                                        }}
                                        style={{
                                            padding: "4px 8px",
                                            backgroundColor: "rgba(239, 68, 68, 0.1)",
                                            color: "#dc2626",
                                            border: "1px solid rgba(239, 68, 68, 0.3)",
                                            borderRadius: "4px",
                                            cursor: "pointer",
                                            fontSize: "10px",
                                            fontWeight: "500"
                                        }}
                                    >
                                        Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Source Chain Wallet Connection for EVM chains - Only for To BlockX flow */}
                    {transferDirection === 'to-blockx' && getCurrentSelectedChain()?.type === 'evm' && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Connect to {getCurrentSelectedChain()?.name}:
                            </label>
                            {!evmAddress ? (
                                <div style={{
                                    padding: "16px",
                                    backgroundColor: "rgba(59, 130, 246, 0.1)",
                                    borderRadius: "8px",
                                    border: "1px solid rgba(59, 130, 246, 0.3)"
                                }}>
                                    <p style={{
                                        fontSize: "12px",
                                        color: "#1e40af",
                                        marginBottom: "12px",
                                        textAlign: "center"
                                    }}>
                                        🔗 Connect your EVM wallet to interact with {getCurrentSelectedChain()?.name}
                                    </p>
                                    <EvmWalletConnector
                                        onWalletConnect={handleEvmWalletConnectWrapper}
                                        onError={handleEvmWalletErrorWrapper}
                                        isConnecting={false}
                                    />
                                </div>
                            ) : (
                                <div style={{
                                    padding: "12px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "8px",
                                    color: "#059669",
                                    fontSize: "14px",
                                    border: "1px solid rgba(34, 197, 94, 0.3)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between"
                                }}>
                                    <span>
                                        ✅ {evmWalletName} connected to {getCurrentSelectedChain()?.name}
                                    </span>
                                    <button
                                        onClick={() => {
                                            setEvmAddress("");
                                            setEvmProvider(null);
                                            setEvmWalletName("");
                                            setSourceChainAddress("");
                                            setSourceChainSigner(null);
                                        }}
                                        style={{
                                            padding: "4px 8px",
                                            backgroundColor: "rgba(239, 68, 68, 0.1)",
                                            color: "#dc2626",
                                            border: "1px solid rgba(239, 68, 68, 0.3)",
                                            borderRadius: "4px",
                                            cursor: "pointer",
                                            fontSize: "10px",
                                            fontWeight: "500"
                                        }}
                                    >
                                        Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                                        {/* BlockX Wallet Connection for From BlockX flow */}
                    {transferDirection === 'from-blockx' && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Connect to BlockX:
                            </label>
                            {!blockxWalletAddress ? (
                                <div style={{
                                    padding: "16px",
                                    backgroundColor: "rgba(59, 130, 246, 0.1)",
                                    borderRadius: "8px",
                                    border: "1px solid rgba(59, 130, 246, 0.3)"
                                }}>
                                    <p style={{
                                        fontSize: "12px",
                                        color: "#1e40af",
                                        marginBottom: "12px",
                                        textAlign: "center"
                                    }}>
                                        🔗 Connect your wallet to interact with BlockX
                                    </p>
                                    <CosmosWalletSelector
                                        chainId={BLOCKX_CHAIN_ID}
                                        onWalletConnect={handleBlockxWalletConnectWrapper}
                                        onError={handleCosmosWalletErrorWrapper}
                                        isConnecting={isBlockxConnecting}
                                    />
                                </div>
                            ) : (
                                <div style={{
                                    padding: "12px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "8px",
                                    color: "#059669",
                                    fontSize: "14px",
                                    border: "1px solid rgba(34, 197, 94, 0.3)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between"
                                }}>
                                    <span>
                                        ✅ {blockxWallet?.name} connected to BlockX
                                    </span>
                                    <button
                                        onClick={() => {
                                            setBlockxWallet(null);
                                            setBlockxWalletAddress("");
                                            setBlockxSigner(null);
                                        }}
                                        style={{
                                            padding: "4px 8px",
                                            backgroundColor: "rgba(239, 68, 68, 0.1)",
                                            color: "#dc2626",
                                            border: "1px solid rgba(239, 68, 68, 0.3)",
                                            borderRadius: "4px",
                                            cursor: "pointer",
                                            fontSize: "10px",
                                            fontWeight: "500"
                                        }}
                                    >
                                        Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* BlockX Address Display for From BlockX flow */}
                    {transferDirection === 'from-blockx' && blockxWalletAddress && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                BlockX Address:
                            </label>
                            <div style={{
                                padding: "12px",
                                backgroundColor: "rgba(34, 197, 94, 0.2)",
                                borderRadius: "8px",
                                color: "#059669",
                                fontSize: "14px",
                                border: "1px solid rgba(34, 197, 94, 0.3)",
                                fontFamily: "monospace"
                            }}>
                                {blockxWalletAddress}
                            </div>
                        </div>
                    )}

                    <div style={{ marginBottom: "20px" }}>
                                                <label style={{
                            display: "block",
                            marginBottom: "8px",
                            color: "#4a4a4a",
                            fontWeight: "400",
                            fontSize: "14px"
                        }}>
                            {transferDirection === 'from-blockx' ? 
                                `BlockX Token: ${isLoadingBlockxTokens ? 'Loading...' : `(${blockxTokensWithBalance.length} with balance)`}` : 
                                `Token: ${getCurrentSelectedChain() && `(${getTokensForChain(getCurrentSelectedChain()!.chainId, tokens).length} total available - grouped by Axelar compatibility)`}`}
                        </label>

                        <Select<SourceTokenOption, false, GroupedTokenOption>
                            placeholder={transferDirection === 'from-blockx' ? 
                                (isLoadingBlockxTokens ? "Loading tokens with balance..." : 
                                 blockxTokensWithBalance.length === 0 ? "No tokens with balance found" : 
                                 "Select token to transfer from BlockX") : 
                                (getCurrentSelectedChain() ? `Select token on ${getCurrentSelectedChain()!.name}` : "Select a chain first")}
                            options={transferDirection === 'from-blockx' ? 
                                blockxTokensWithBalance.map(token => ({
                                    value: token.symbol,
                                    label: `${token.name} - (${token.symbol})`,
                                    token: token
                                })) :
                                [
                                {
                                    label: '✅ Axelar-Compatible Tokens',
                                    options: getCurrentFilteredTokens().map(token => ({
                                        value: token.symbol,
                                        label: `${token.name} - (${token.symbol})`,
                                        token: token
                                    }))
                                },
                                {
                                    label: '⚠️ Other Available Tokens',
                                    options: getCurrentSelectedChain() ? getTokensForChain(getCurrentSelectedChain()!.chainId, tokens)
                                        .filter(token => !getCurrentFilteredTokens().find(ft => ft.symbol === token.symbol))
                                        .map(token => ({
                                            value: token.symbol,
                                            label: `${token.name} - (${token.symbol})`,
                                            token: token
                                        })) : []
                                }
                                ].filter(group => group.options.length > 0)
                            }
                            value={getCurrentFromToken() ? {
                                value: getCurrentFromToken()!.symbol,
                                label: `${getCurrentFromToken()!.name} (${getCurrentFromToken()!.symbol})`,
                                token: getCurrentFromToken()!
                            } : null}
                            onChange={async (option) => {
                                if (option) {
                                    setCurrentFromToken(option.token);
                                    console.log(option.token);
                                    // Automatically set the IBC token to the Axelar equivalent
                                    try {
                                        const axelarDenom = await getAxelarEquivalentToken(option.token.symbol, getCurrentSelectedChain()!.name);
                                        console.log(axelarDenom);
                                        if (axelarDenom) {
                                            // const axelarSymbol = await getAxelarAPI().getSymbolFromDenom(axelarDenom, AXELAR_CHAIN_ID);
                                            // console.log(axelarSymbol);
                                            // Find the corresponding token in Axelar tokens
                                            const axelarTokens = getAxelarTokens(tokens);
                                            const axelarToken = axelarTokens.find(t => t.symbol === option.token.symbol || t.denom === axelarDenom);
                                            console.log(axelarToken);
                                            if (axelarToken) {
                                                setCurrentDestToken(axelarToken);
                                            }
                                        }
                                    } catch (error) {
                                        console.error('Failed to get Axelar equivalent token:', error);
                                    }
                                } else {
                                    setCurrentFromToken(null);
                                    setCurrentDestToken(null);
                                }
                            }}
                            isDisabled={isProcessing || !getCurrentSelectedChain() || (transferDirection === 'from-blockx' && isLoadingBlockxTokens)}
                            isClearable
                            isSearchable
                            formatGroupLabel={(data) => (
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '8px 0'
                                }}>
                                    <span style={{ fontWeight: '600', color: '#4a4a4a' }}>
                                        {data.label}
                                    </span>
                                    <span style={{
                                        backgroundColor: '#EBECF0',
                                        borderRadius: '2em',
                                        color: '#172B4D',
                                        display: 'inline-block',
                                        fontSize: 12,
                                        fontWeight: 'normal',
                                        lineHeight: '1',
                                        minWidth: 1,
                                        padding: '0.16666666666667em 0.5em',
                                        textAlign: 'center'
                                    }}>
                                        {data.options.length}
                                    </span>
                                </div>
                            )}
                            styles={{
                                control: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    minHeight: '56px',
                                    width: '100%',
                                    minWidth: '100%',
                                    maxWidth: '100%',
                                    '&:hover': {
                                        border: '1px solid rgba(255, 255, 255, 0.8)'
                                    }
                                }),
                                option: (provided, state) => ({
                                    ...provided,
                                    backgroundColor: state.isSelected 
                                        ? 'rgba(59, 130, 246, 0.8)' 
                                        : state.isFocused 
                                        ? 'rgba(59, 130, 246, 0.1)' 
                                        : 'transparent',
                                    color: state.isSelected ? '#ffffff' : '#1a1a1a',
                                    cursor: 'pointer',
                                    padding: '12px 16px'
                                }),
                                menu: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                                    zIndex: 9999
                                }),
                                singleValue: (provided) => ({
                                    ...provided,
                                    color: '#1a1a1a',
                                    fontWeight: '500',
                                    maxWidth: 'calc(100% - 40px)',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }),
                                placeholder: (provided) => ({
                                    ...provided,
                                    color: '#9ca3af'
                                }),
                                valueContainer: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden',
                                    zIndex: 1000
                                }),
                                input: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                })
                            }}
                        />

                    </div>

                    <div style={{ marginBottom: "20px", width: "100%" }}>
                        <label style={{ 
                            display: "block", 
                            marginBottom: "8px", 
                            color: "#4a4a4a", 
                            fontWeight: "400",
                            fontSize: "14px"
                        }}>
                            Amount:
                        </label>
                        <div style={{
                            display: "flex",
                            gap: "12px",
                            alignItems: "center"
                        }}>
                                                        <input
                                 ref={amountInputRef}
                                type="number"
                                 step="any"
                                 value={displayAmount}
                                 onChange={e => {
                                     const inputValue = e.target.value;
                                     
                                     // Update display value immediately for smooth typing
                                     setDisplayAmount(inputValue);
                                     
                                     // Clear Fit Gas results when user changes input
                                     if (fitGasResults) {
                                         resetFitGas();
                                     }
                                     
                                     // Only convert to base units if we have a valid number
                                     if (inputValue === "") {
                                         setAmount("");
                                         return;
                                     }
                                     
                                     // Don't convert while user is typing decimals
                                     if (inputValue === "." || inputValue.endsWith(".") || inputValue === "0.") {
                                         return;
                                     }
                                     
                                     const numValue = parseFloat(inputValue);
                                     if (isNaN(numValue) || numValue < 0) return;
                                     
                                     // Convert to base units and store
                                     const currentFromToken = getCurrentFromToken();
                                     if (currentFromToken) {
                                         const amountInBaseUnits = (numValue * 10**currentFromToken.decimals).toString();
                                         setAmount(amountInBaseUnits);
                                     }
                                 }}
                                 onFocus={e => {
                                     // Select all text when focusing on the input for easy editing
                                     e.target.select();
                                 }}
                                 onBlur={() => {
                                     // Sync display amount with actual amount when leaving the field
                                     const currentFromToken = getCurrentFromToken();
                                     if (currentFromToken && amount && amount !== "") {
                                         const formattedValue = (parseFloat(amount) / 10**currentFromToken.decimals).toString();
                                         setDisplayAmount(formattedValue);
                                     }
                                 }}
                                 disabled={isProcessing || !getCurrentFromToken() || !userBalance || userBalance === "0"}
                                 placeholder={!getCurrentFromToken() || !userBalance || userBalance === "0" ? "No balance available" : "0.0"}
                                style={{
                                    flex: 1,
                                    padding: "16px",
                                     backgroundColor: !getCurrentFromToken() || !userBalance || userBalance === "0" 
                                         ? "rgba(156, 163, 175, 0.3)" 
                                         : "rgba(255, 255, 255, 0.9)",
                                     color: !getCurrentFromToken() || !userBalance || userBalance === "0" 
                                         ? "#9ca3af" 
                                         : "#1a1a1a",
                                     border: !getCurrentFromToken() || !userBalance || userBalance === "0"
                                         ? "1px solid rgba(156, 163, 175, 0.4)"
                                         : "1px solid rgba(255, 255, 255, 0.6)",
                                    borderRadius: "8px",
                                    fontSize: "18px",
                                    fontWeight: "600",
                                    backdropFilter: "blur(20px)",
                                    WebkitBackdropFilter: "blur(20px)",
                                    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
                                    fontFamily: "'Varela', sans-serif"
                                }}
                            />
                            <button
                                onClick={handleMaxButtonClick}
                                 disabled={!userBalance || userBalance === "0" || isLoadingBalance || !getCurrentFromToken()}
                                style={{
                                    padding: "8px 12px",
                                     backgroundColor: !userBalance || userBalance === "0" || isLoadingBalance || !getCurrentFromToken()
                                        ? "rgba(156, 163, 175, 0.1)" 
                                        : "rgba(59, 130, 246, 0.1)",
                                     color: !userBalance || userBalance === "0" || isLoadingBalance || !getCurrentFromToken()
                                        ? "#9ca3af" 
                                        : "#1e40af",
                                    border: "1px solid rgba(59, 130, 246, 0.3)",
                                    borderRadius: "8px",
                                    fontSize: "12px",
                                    fontWeight: "600",
                                     cursor: !userBalance || userBalance === "0" || isLoadingBalance || !getCurrentFromToken()
                                        ? "not-allowed" 
                                        : "pointer",
                                    transition: "all 0.2s ease",
                                    minWidth: "60px"
                                }}
                                 title={isLoadingBalance ? "Loading balance..." : `Click to set amount to: ${getCurrentFromToken() ? (parseFloat(userBalance) / 10**getCurrentFromToken()!.decimals).toString() : "0"} ${getCurrentFromToken()?.symbol || ''}`}
                            >
                                 {isLoadingBalance ? "..." : `MAX (${getCurrentFromToken() ? (parseFloat(userBalance) / 10**getCurrentFromToken()!.decimals).toString() : "0"} ${getCurrentFromToken()?.symbol || ''})`}
                            </button>
                             <button
                                 onClick={handleFitGasClick}
                                 disabled={!getCurrentFromToken() || !sourceChainAddress || isFitGasLoading || !amount || amount === "0"}
                                 style={{
                                     padding: "8px 12px",
                                     backgroundColor: !getCurrentFromToken() || !sourceChainAddress || isFitGasLoading || !amount || amount === "0"
                                         ? "rgba(156, 163, 175, 0.1)" 
                                         : "rgba(34, 197, 94, 0.1)",
                                     color: !getCurrentFromToken() || !sourceChainAddress || isFitGasLoading || !amount || amount === "0"
                                         ? "#9ca3af" 
                                         : "#059669",
                                     border: "1px solid rgba(34, 197, 94, 0.3)",
                                     borderRadius: "8px",
                                     fontSize: "12px",
                                     fontWeight: "600",
                                     cursor: !getCurrentFromToken() || !sourceChainAddress || isFitGasLoading || !amount || amount === "0"
                                         ? "not-allowed" 
                                         : "pointer",
                                     transition: "all 0.2s ease",
                                     minWidth: "60px"
                                 }}
                                 title="Click to adjust amount for gas fees"
                             >
                                 {isFitGasLoading ? "..." : "Fit Gas"}
                             </button>
                         </div>
                         
                         {/* Balance warning */}
                         {getCurrentFromToken() && userBalance && userBalance !== "0" && amount && (
                             (() => {
                                 const currentFromToken = getCurrentFromToken()!;
                                 const inputAmount = parseFloat(amount) / 10**currentFromToken.decimals;
                                 const balanceAmount = parseFloat(userBalance) / 10**currentFromToken.decimals;
                                 
                                 if (inputAmount > balanceAmount) {
                                     return (
                                         <div style={{
                                             marginTop: "8px",
                                             padding: "8px 12px",
                                             backgroundColor: "rgba(239, 68, 68, 0.1)",
                                             borderRadius: "6px",
                                             color: "#dc2626",
                                             fontSize: "12px",
                                             border: "1px solid rgba(239, 68, 68, 0.3)",
                                             display: "flex",
                                             alignItems: "center",
                                             gap: "6px"
                                         }}>
                                             ⚠️ Insufficient balance: You have {balanceAmount.toFixed(6)} {currentFromToken.symbol} but trying to send {inputAmount.toFixed(6)} {currentFromToken.symbol}
                                        </div>
                                     );
                                 } else if (inputAmount === balanceAmount) {
                                     return (
                                         <div style={{
                                             marginTop: "8px",
                                             padding: "8px 12px",
                                             backgroundColor: "rgba(245, 158, 11, 0.1)",
                                             borderRadius: "6px",
                                             color: "#d97706",
                                             fontSize: "12px",
                                             border: "1px solid rgba(245, 158, 11, 0.3)",
                                             display: "flex",
                                             alignItems: "center",
                                             gap: "6px"
                                         }}>
                                             ⚠️ Using entire balance: This will leave you with 0 {currentFromToken.symbol} (consider leaving some for gas fees)
                                        </div>
                                     );
                                 } else if (inputAmount > balanceAmount * 0.9) {
                                     return (
                                         <div style={{
                                             marginTop: "8px",
                                             padding: "8px 12px",
                                             backgroundColor: "rgba(59, 130, 246, 0.1)",
                                             borderRadius: "6px",
                                             color: "#1e40af",
                                             fontSize: "12px",
                                             border: "1px solid rgba(59, 130, 246, 0.3)",
                                             display: "flex",
                                             alignItems: "center",
                                             gap: "6px"
                                         }}>
                                             ℹ️ Using {(inputAmount / balanceAmount * 100).toFixed(1)}% of your balance
                                         </div>
                                     );
                                 }
                                 return null;
                             })()
                         )}
                         
                         {/* No balance message */}
                         {getCurrentFromToken() && (!userBalance || userBalance === "0") && (
                             <div style={{
                                 marginTop: "8px",
                                 padding: "8px 12px",
                                 backgroundColor: "rgba(156, 163, 175, 0.1)",
                                 borderRadius: "6px",
                                 color: "#6b7280",
                                 fontSize: "12px",
                                 border: "1px solid rgba(156, 163, 175, 0.3)",
                                 display: "flex",
                                 alignItems: "center",
                                 gap: "6px"
                             }}>
                                 💡 No {getCurrentFromToken()!.symbol} balance available. Please select a different token or add funds to your wallet.
                             </div>
                         )}
                         
                         {/* Fit Gas Results Display */}
                         {fitGasResults && (
                             <FitGasResultsDisplay fitGasResults={fitGasResults} />
                         )}
                     </div>
                </div>

                {/* Swap Arrow */}
                <div style={{
                    display: "flex",
                    justifyContent: "center",
                    margin: "-12px 0",
                    position: "relative",
                    zIndex: 1
                }}>
                    <div style={{
                        background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                        color: "white",
                        width: "40px",
                        height: "40px",
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        fontWeight: "bold",
                        boxShadow: "0 4px 16px rgba(102, 126, 234, 0.3)",
                        cursor: "pointer",
                        transition: "all 0.2s ease"
                    }}>
                        ↓
                    </div>
                </div>

                {/* Destination Section */}
                <div style={{
                    display: "flex",
                    flexDirection: "column",
                    border: "1px solid rgba(255, 255, 255, 0.4)",
                    borderRadius: "16px",
                    padding: "24px",
                    backgroundColor: "rgba(255, 255, 255, 0.3)",
                    backdropFilter: "blur(30px)",
                    WebkitBackdropFilter: "blur(30px)",
                    boxShadow: "0 8px 24px rgba(255, 255, 255, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.4)"
                }}>
                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "20px"
                    }}>
                        <span style={{
                            fontSize: "16px",
                            fontWeight: "600",
                            color: "#1a1a1a"
                        }}>
                            {transferDirection === 'to-blockx' ? 'To' : 'To'}
                        </span>
                        <div style={{
                            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                            color: "white",
                            padding: "6px 12px",
                            borderRadius: "20px",
                            fontSize: "12px",
                            fontWeight: "600"
                        }}>
                            {transferDirection === 'to-blockx' ? 'BlockX' : getCurrentSelectedChain()?.name || 'Destination'}
                        </div>
                    </div>

                    {/* Destination Chain Selection for From BlockX flow - Hide if destination is Axelar */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Destination Chain:
                            </label>
                            <Select<ChainOption, false, GroupedChainOption>
                                placeholder="Search and select a destination chain..."
                                options={getGroupedChainOptions(chains)}
                                value={getCurrentSelectedChain() ? {
                                    value: getCurrentSelectedChain()!.chainId,
                                    label: getCurrentSelectedChain()!.name,
                                    chain: getCurrentSelectedChain()!
                                } : null}
                                onChange={(option) => {
                                    if (option) {
                                        setCurrentSelectedChain(option.chain);
                                        setCurrentDestToken(null); // Reset destination token when chain changes
                                        
                                        // Reset amount when chain changes
                                        setAmount("");
                                        setDisplayAmount("");
                                        resetFitGas();
                                        
                                        // Reset destination chain wallet when chain changes
                                        setSourceChainWallet(null);
                                        setSourceChainAddress("");
                                        setSourceChainSigner(null);
                                        // Reset EVM wallet when chain changes
                                        setEvmAddress("");
                                        setEvmProvider(null);
                                        setEvmWalletName("");
                                    } else {
                                        setCurrentSelectedChain(null);
                                        setCurrentDestToken(null);
                                        setAmount(""); // Also reset amount when clearing chain
                                        setDisplayAmount(""); // Also reset display amount when clearing chain
                                        resetFitGas(); // Also reset Fit Gas results when clearing chain
                                    }
                                }}
                                isDisabled={isProcessing}
                                isClearable
                                isSearchable
                                formatGroupLabel={(data) => (
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '8px 0'
                                    }}>
                                        <span style={{ fontWeight: '600', color: '#4a4a4a' }}>
                                            {data.label}
                                        </span>
                                        <span style={{
                                            backgroundColor: '#EBECF0',
                                            borderRadius: '2em',
                                            color: '#172B4D',
                                            display: 'inline-block',
                                            fontSize: 12,
                                            fontWeight: 'normal',
                                            lineHeight: '1',
                                            minWidth: 1,
                                            padding: '0.16666666666667em 0.5em',
                                            textAlign: 'center'
                                        }}>
                                            {data.options.length}
                                        </span>
                                    </div>
                                )}
                                styles={{
                                    control: (provided) => ({
                                        ...provided,
                                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                        border: '1px solid rgba(255, 255, 255, 0.6)',
                                        borderRadius: '8px',
                                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                                        backdropFilter: 'blur(20px)',
                                        WebkitBackdropFilter: 'blur(20px)',
                                        minHeight: '56px',
                                        width: '100%',
                                        minWidth: '100%',
                                        maxWidth: '100%',
                                        '&:hover': {
                                            border: '1px solid rgba(255, 255, 255, 0.8)'
                                        }
                                    }),
                                    option: (provided, state) => ({
                                        ...provided,
                                        backgroundColor: state.isSelected 
                                            ? 'rgba(59, 130, 246, 0.8)' 
                                            : state.isFocused 
                                            ? 'rgba(59, 130, 246, 0.1)' 
                                            : 'transparent',
                                        color: state.isSelected ? '#ffffff' : '#1a1a1a',
                                        cursor: 'pointer',
                                        padding: '12px 16px'
                                    }),
                                    groupHeading: (provided) => ({
                                        ...provided,
                                        color: '#4a4a4a',
                                        fontWeight: '600',
                                        fontSize: '14px',
                                        textTransform: 'none',
                                        margin: '0',
                                        padding: '8px 16px'
                                    }),
                                    menu: (provided) => ({
                                        ...provided,
                                        backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                        backdropFilter: 'blur(20px)',
                                        WebkitBackdropFilter: 'blur(20px)',
                                        border: '1px solid rgba(255, 255, 255, 0.6)',
                                        borderRadius: '8px',
                                        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                                        minWidth: '100%',
                                        zIndex: 9999
                                    }),
                                    singleValue: (provided) => ({
                                        ...provided,
                                        color: '#1a1a1a',
                                        fontWeight: '500',
                                        maxWidth: 'calc(100% - 40px)',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap'
                                    }),
                                    placeholder: (provided) => ({
                                        ...provided,
                                        color: '#9ca3af'
                                    }),
                                    valueContainer: (provided) => ({
                                        ...provided,
                                        maxWidth: '100%',
                                        overflow: 'hidden'
                                    }),
                                    input: (provided) => ({
                                        ...provided,
                                        maxWidth: '100%',
                                        overflow: 'hidden'
                                    })
                                }}
                            />
                        </div>
                    )}

                    {/* Destination Chain Wallet Connection for From BlockX flow - Hide if destination is Axelar */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain()?.type === 'cosmos' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Connect to {getCurrentSelectedChain()?.name}:
                            </label>
                            {!sourceChainWallet ? (
                                <div style={{
                                    padding: "16px",
                                    backgroundColor: "rgba(59, 130, 246, 0.1)",
                                    borderRadius: "8px",
                                    border: "1px solid rgba(59, 130, 246, 0.3)"
                                }}>
                                    <p style={{
                                        fontSize: "12px",
                                        color: "#1e40af",
                                        marginBottom: "12px",
                                        textAlign: "center"
                                    }}>
                                        🔗 Connect your wallet to interact with {getCurrentSelectedChain()?.name}
                                    </p>
                                    <CosmosWalletSelector
                                        chainId={getCurrentSelectedChain()!.chainId}
                                        onWalletConnect={handleSourceChainWalletConnectWrapper}
                                        onError={handleCosmosWalletErrorWrapper}
                                        isConnecting={isSourceChainConnecting}
                                    />
                                </div>
                            ) : (
                                <div style={{
                                    padding: "12px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "8px",
                                    color: "#059669",
                                    fontSize: "14px",
                                    border: "1px solid rgba(34, 197, 94, 0.3)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between"
                                }}>
                                    <span>
                                        ✅ {sourceChainWallet.name} connected to {getCurrentSelectedChain()?.name}
                                    </span>
                                    <button
                                        onClick={() => {
                                            setSourceChainWallet(null);
                                            setSourceChainAddress("");
                                            setSourceChainSigner(null);
                                        }}
                                        style={{
                                            padding: "4px 8px",
                                            backgroundColor: "rgba(239, 68, 68, 0.1)",
                                            color: "#dc2626",
                                            border: "1px solid rgba(239, 68, 68, 0.3)",
                                            borderRadius: "4px",
                                            cursor: "pointer",
                                            fontSize: "10px",
                                            fontWeight: "500"
                                        }}
                                    >
                                        Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Destination Chain Wallet Connection for From BlockX flow - EVM - Hide if destination is Axelar */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain()?.type === 'evm' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Connect to {getCurrentSelectedChain()?.name}:
                            </label>
                            {!evmAddress ? (
                                <div style={{
                                    padding: "16px",
                                    backgroundColor: "rgba(59, 130, 246, 0.1)",
                                    borderRadius: "8px",
                                    border: "1px solid rgba(59, 130, 246, 0.3)"
                                }}>
                                    <p style={{
                                        fontSize: "12px",
                                        color: "#1e40af",
                                        marginBottom: "12px",
                                        textAlign: "center"
                                    }}>
                                        🔗 Connect your EVM wallet to interact with {getCurrentSelectedChain()?.name}
                                    </p>
                                    <EvmWalletConnector
                                        onWalletConnect={handleEvmWalletConnectWrapper}
                                        onError={handleEvmWalletErrorWrapper}
                                        isConnecting={false}
                                    />
                                </div>
                            ) : (
                                <div style={{
                                    padding: "12px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "8px",
                                    color: "#059669",
                                    fontSize: "14px",
                                    border: "1px solid rgba(34, 197, 94, 0.3)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between"
                                }}>
                                    <span>
                                        ✅ {evmWalletName} connected to {getCurrentSelectedChain()?.name}
                                    </span>
                                    <button
                                        onClick={() => {
                                            setEvmAddress("");
                                            setEvmProvider(null);
                                            setEvmWalletName("");
                                            setSourceChainAddress("");
                                            setSourceChainSigner(null);
                                        }}
                                        style={{
                                            padding: "4px 8px",
                                            backgroundColor: "rgba(239, 68, 68, 0.1)",
                                            color: "#dc2626",
                                            border: "1px solid rgba(239, 68, 68, 0.3)",
                                            borderRadius: "4px",
                                            cursor: "pointer",
                                            fontSize: "10px",
                                            fontWeight: "500"
                                        }}
                                    >
                                        Switch
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Destination Token Selection for From BlockX flow - Hide if destination is Axelar */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain() && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Destination Token: {getTokensForChain(getCurrentSelectedChain()!.chainId, tokens).length > 0 && `(${getTokensForChain(getCurrentSelectedChain()!.chainId, tokens).length} available)`}
                            </label>

                            <Select<IbcTokenOption, false>
                                placeholder="Select destination token..."
                                options={getTokensForChain(getCurrentSelectedChain()!.chainId, tokens).map(token => ({
                                    value: token.symbol,
                                    label: `${token.name} - (${token.symbol})`,
                                    token: token
                                }))}
                                value={getCurrentDestToken() ? {
                                    value: getCurrentDestToken()!.symbol,
                                    label: `${getCurrentDestToken()!.name} (${getCurrentDestToken()!.symbol})`,
                                    token: getCurrentDestToken()!
                                } : null}
                                onChange={(option) => {
                                    if (option) {
                                        setCurrentDestToken(option.token);
                                        console.log(option.token);
                                    } else {
                                        setCurrentDestToken(null);
                                    }
                                }}
                                isDisabled={isProcessing}
                                isClearable
                                isSearchable
                                styles={{
                                    control: (provided) => ({
                                        ...provided,
                                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                        border: '1px solid rgba(255, 255, 255, 0.6)',
                                        borderRadius: '8px',
                                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                                        backdropFilter: 'blur(20px)',
                                        WebkitBackdropFilter: 'blur(20px)',
                                        minHeight: '56px',
                                        width: '100%',
                                        minWidth: '100%',
                                        maxWidth: '100%',
                                        '&:hover': {
                                            border: '1px solid rgba(255, 255, 255, 0.8)'
                                    }
                                }),
                                option: (provided, state) => ({
                                    ...provided,
                                    backgroundColor: state.isSelected 
                                        ? 'rgba(59, 130, 246, 0.8)' 
                                        : state.isFocused 
                                        ? 'rgba(59, 130, 246, 0.1)' 
                                        : 'transparent',
                                    color: state.isSelected ? '#ffffff' : '#1a1a1a',
                                    cursor: 'pointer',
                                    padding: '12px 16px'
                                }),
                                menu: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                                    zIndex: 9999
                                }),
                                singleValue: (provided) => ({
                                    ...provided,
                                    color: '#1a1a1a',
                                    fontWeight: '500',
                                    maxWidth: 'calc(100% - 40px)',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }),
                                placeholder: (provided) => ({
                                    ...provided,
                                    color: '#9ca3af'
                                }),
                                valueContainer: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden',
                                    zIndex: 1000
                                }),
                                input: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                })
                            }}
                        />

                            {getCurrentDestToken() && (
                                <div style={{
                                    marginTop: "8px",
                                    padding: "8px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "4px",
                                    color: "#059669",
                                    fontSize: "12px",
                                    fontWeight: "400"
                                }}>
                                    ✅ Will send {getCurrentDestToken()!.symbol} to {getCurrentSelectedChain()?.name}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Destination Token Selection - Only show for non-Axelar source chains in To BlockX flow */}
                    {transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <label style={{ 
                                display: "block", 
                                marginBottom: "8px", 
                                color: "#4a4a4a", 
                                fontWeight: "400",
                                fontSize: "14px"
                            }}>
                                Destination Token: {getAxelarTokens(tokens).length > 0 && `(${getAxelarTokens(tokens).length} available)`}
                            </label>

                            <Select<IbcTokenOption, false>
                                placeholder="Select destination token..."
                                options={getAxelarTokens(tokens).map(token => ({
                                    value: token.symbol,
                                    label: `${token.name} - (${token.symbol})`,
                                    token: token
                                }))}
                                value={getCurrentDestToken() ? {
                                    value: getCurrentDestToken()!.symbol,
                                    label: `${getCurrentDestToken()!.name} (${getCurrentDestToken()!.symbol})`,
                                    token: getCurrentDestToken()!
                                } : null}
                                onChange={(option) => {
                                    if (option) {
                                        setCurrentDestToken(option.token);
                                        console.log(option.token);
                                    } else {
                                        setCurrentDestToken(null);
                                    }
                                }}
                                isDisabled={isProcessing}
                                isClearable
                                isSearchable
                                styles={{
                                    control: (provided) => ({
                                        ...provided,
                                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                                        border: '1px solid rgba(255, 255, 255, 0.6)',
                                        borderRadius: '8px',
                                        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
                                        backdropFilter: 'blur(20px)',
                                        WebkitBackdropFilter: 'blur(20px)',
                                        minHeight: '56px',
                                        width: '100%',
                                        minWidth: '100%',
                                        maxWidth: '100%',
                                        '&:hover': {
                                            border: '1px solid rgba(255, 255, 255, 0.8)'
                                    }
                                }),
                                option: (provided, state) => ({
                                    ...provided,
                                    backgroundColor: state.isSelected 
                                        ? 'rgba(59, 130, 246, 0.8)' 
                                        : state.isFocused 
                                        ? 'rgba(59, 130, 246, 0.1)' 
                                        : 'transparent',
                                    color: state.isSelected ? '#ffffff' : '#1a1a1a',
                                    cursor: 'pointer',
                                    padding: '12px 16px'
                                }),
                                menu: (provided) => ({
                                    ...provided,
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                    backdropFilter: 'blur(20px)',
                                    WebkitBackdropFilter: 'blur(20px)',
                                    border: '1px solid rgba(255, 255, 255, 0.6)',
                                    borderRadius: '8px',
                                    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
                                    zIndex: 9999
                                }),
                                singleValue: (provided) => ({
                                    ...provided,
                                    color: '#1a1a1a',
                                    fontWeight: '500',
                                    maxWidth: 'calc(100% - 40px)',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }),
                                placeholder: (provided) => ({
                                    ...provided,
                                    color: '#9ca3af'
                                }),
                                valueContainer: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden',
                                    zIndex: 1000
                                }),
                                input: (provided) => ({
                                    ...provided,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                })
                            }}
                        />

                            {getCurrentDestToken() && (
                                <div style={{
                                    marginTop: "8px",
                                    padding: "8px",
                                    backgroundColor: "rgba(34, 197, 94, 0.2)",
                                    borderRadius: "4px",
                                    color: "#059669",
                                    fontSize: "12px",
                                    fontWeight: "400"
                                }}>
                                    ✅ Will send {getCurrentDestToken()!.symbol} to BlockX
                                </div>
                            )}
                        </div>
                    )}

                    {/* Show info message when Axelar is destination chain in From BlockX flow */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain()?.chainId === AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <div style={{
                                padding: "12px",
                                backgroundColor: "rgba(59, 130, 246, 0.1)",
                                borderRadius: "8px",
                                color: "#1e40af",
                                fontSize: "14px",
                                border: "1px solid rgba(59, 130, 246, 0.3)",
                                textAlign: "center"
                            }}>
                                ℹ️ Direct IBC Transfer: {getCurrentFromToken()?.symbol || 'Token'} will be sent directly from BlockX to Axelar
                            </div>
                        </div>
                    )}

                    {/* Show info message when Axelar is source chain in To BlockX flow */}
                    {transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId === AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <div style={{
                                padding: "12px",
                                backgroundColor: "rgba(59, 130, 246, 0.1)",
                                borderRadius: "8px",
                                color: "#1e40af",
                                fontSize: "14px",
                                border: "1px solid rgba(59, 130, 246, 0.3)",
                                textAlign: "center"
                            }}>
                                ℹ️ Direct IBC Transfer: {getCurrentFromToken()?.symbol || 'Token'} will be sent directly to BlockX
                            </div>
                        </div>
                    )}

                    {/* Estimated Amount Display - Show for both flows but with different logic */}
                    {transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && (
                        <div style={{ marginBottom: "20px" }}>
                            <div style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "16px",
                                background: "rgba(255, 255, 255, 0.6)",
                                border: "1px solid rgba(255, 255, 255, 0.6)",
                                borderRadius: "12px",
                                backdropFilter: "blur(20px)",
                                WebkitBackdropFilter: "blur(20px)"
                            }}>
                                {isEstimatingRoute ? (
                                    <span style={{
                                        fontSize: "18px",
                                        fontWeight: "600",
                                        color: "#1a1a1a"
                                    }}>
                                        Calculating...
                                    </span>
                                ) : routeEstimateError ? (
                                    <span style={{
                                        fontSize: "18px",
                                        fontWeight: "600",
                                        color: "#f59e0b"
                                    }}>
                                        ⚠️ {routeEstimateError}
                                    </span>
                                ) : (
                                    <>
                                        <span style={{
                                            fontSize: "18px",
                                            fontWeight: "600",
                                            color: "#1a1a1a"
                                        }}>
                                            {estimatedToAmount ? `~${estimatedToAmount}` : '0.0'}
                                        </span>
                                        <span style={{
                                            fontSize: "14px",
                                            color: "#6b7280",
                                            fontWeight: "500"
                                        }}>
                                            {getCurrentDestToken()?.symbol || 'TOKEN'} on BlockX
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Estimated Amount Display for From BlockX flow */}
                    {transferDirection === 'from-blockx' && getCurrentSelectedChain() && (
                        <div style={{ marginBottom: "20px" }}>
                            <div style={{
                                padding: "16px",
                                background: "rgba(255, 255, 255, 0.6)",
                                border: "1px solid rgba(255, 255, 255, 0.6)",
                                borderRadius: "12px",
                                backdropFilter: "blur(20px)",
                                WebkitBackdropFilter: "blur(20px)"
                            }}>
                                {isEstimatingRoute ? (
                                    <div style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "8px"
                                    }}>
                                        <span style={{
                                            fontSize: "18px",
                                            fontWeight: "600",
                                            color: "#1a1a1a"
                                        }}>
                                            Calculating...
                                        </span>
                                    </div>
                                ) : routeEstimateError ? (
                                    <div style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "8px"
                                    }}>
                                        <span style={{
                                            fontSize: "18px",
                                            fontWeight: "600",
                                            color: "#f59e0b"
                                        }}>
                                            ⚠️ {routeEstimateError}
                                        </span>
                                    </div>
                                ) : (
                                    <div>
                                        <div style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "8px",
                                            marginBottom: "8px"
                                        }}>
                                            <span style={{
                                                fontSize: "18px",
                                                fontWeight: "600",
                                                color: "#1a1a1a"
                                            }}>
                                                {estimatedToAmount ? `~${estimatedToAmount}` : '0.0'}
                                            </span>
                                            <span style={{
                                                fontSize: "14px",
                                                color: "#6b7280",
                                                fontWeight: "500"
                                            }}>
                                                {getCurrentDestToken()?.symbol || 'TOKEN'} on {getCurrentSelectedChain()?.name || 'Destination'}
                                            </span>
                                        </div>
                                        <div style={{
                                            fontSize: "12px",
                                            color: "#6b7280",
                                            lineHeight: "1.4"
                                        }}>
                                            {getCurrentSelectedChain()?.chainId === AXELAR_CHAIN_ID ? 
                                                "💡 Direct IBC transfer from BlockX to Axelar (1:1 transfer)" :
                                                `💡 After IBC transfer from BlockX to Axelar, you'll receive this amount on ${getCurrentSelectedChain()?.name || 'destination chain'}`
                                            }
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* BlockX Destination Address - Only for To BlockX flow */}
                    {transferDirection === 'to-blockx' && (
                    <div style={{ marginBottom: "20px" }}>
                        <label style={{ 
                            display: "block", 
                            marginBottom: "8px", 
                            color: "#4a4a4a", 
                            fontWeight: "400",
                            fontSize: "14px"
                        }}>
                            BlockX Destination Address:
                        </label>
                        <input
                            placeholder="Enter BlockX address (blockx1...)"
                            value={blockxAddress}
                            onChange={e => setBlockxAddress(e.target.value)}
                            disabled={isProcessing}
                            style={{
                                width: "-webkit-fill-available",
                                padding: "16px",
                                backgroundColor: "rgba(255, 255, 255, 0.9)",
                                color: "#1a1a1a",
                                border: "1px solid rgba(255, 255, 255, 0.6)",
                                borderRadius: "8px",
                                fontSize: "14px",
                                backdropFilter: "blur(20px)",
                                WebkitBackdropFilter: "blur(20px)",
                                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
                                fontFamily: "'Varela', sans-serif",
                                fontWeight: "400"
                            }}
                        />
                    </div>
                    )}
                </div>

                {/* Swap Button - Below DEX Interface */}
                <div style={{ 
                    gridColumn: "1 / -1", 
                    marginTop: "24px", 
                    textAlign: "center" 
                }}>
                                         <button 
                         onClick={startOnboarding}
                         disabled={Boolean(isProcessing || !getCurrentSelectedChain() || !getCurrentFromToken() || amount === "" || 
                                  (transferDirection === 'to-blockx' && !blockxAddress) ||
                                  (transferDirection === 'from-blockx' && !sourceChainAddress) ||
                                  (transferDirection === 'from-blockx' && !blockxWalletAddress) ||
                                  (transferDirection === 'from-blockx' && !axelarAddress) ||
                                  (transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && !getCurrentDestToken()) ||
                                  (transferDirection === 'from-blockx' && !getCurrentDestToken()) ||
                                  (getCurrentFromToken() && userBalance && parseFloat(amount) > parseFloat(userBalance)))}
                         style={{
                             width: "100%",
                             maxWidth: "600px",
                             padding: "18px",
                             backgroundColor: Boolean(isProcessing || !getCurrentSelectedChain() || !getCurrentFromToken() || amount === "" || 
                                             (transferDirection === 'to-blockx' && !blockxAddress) ||
                                             (transferDirection === 'from-blockx' && !sourceChainAddress) ||
                                             (transferDirection === 'from-blockx' && !blockxWalletAddress) ||
                                             (transferDirection === 'from-blockx' && !axelarAddress) ||
                                             (transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && !getCurrentDestToken()) ||
                                             (transferDirection === 'from-blockx' && !getCurrentDestToken()) ||
                                             (getCurrentFromToken() && userBalance && parseFloat(amount) > parseFloat(userBalance))) ? "rgba(255, 255, 255, 0.4)" : "rgba(34, 197, 94, 0.95)",
                             color: Boolean(isProcessing || !getCurrentSelectedChain() || !getCurrentFromToken() || amount === "" || 
                                    (transferDirection === 'to-blockx' && !blockxAddress) ||
                                    (transferDirection === 'from-blockx' && !sourceChainAddress) ||
                                    (transferDirection === 'from-blockx' && !blockxWalletAddress) ||
                                    (transferDirection === 'from-blockx' && !axelarAddress) ||
                                    (transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && !getCurrentDestToken()) ||
                                    (transferDirection === 'from-blockx' && !getCurrentDestToken()) ||
                                    (getCurrentFromToken() && userBalance && parseFloat(amount) > parseFloat(userBalance))) ? "#9ca3af" : "#ffffff",
                             border: "1px solid rgba(255, 255, 255, 0.5)",
                             borderRadius: "8px",
                             cursor: Boolean(isProcessing || !getCurrentSelectedChain() || !getCurrentFromToken() || amount === "" || 
                                     (transferDirection === 'to-blockx' && !blockxAddress) ||
                                     (transferDirection === 'from-blockx' && !sourceChainAddress) ||
                                     (transferDirection === 'from-blockx' && !blockxWalletAddress) ||
                                     (transferDirection === 'from-blockx' && !axelarAddress) ||
                                     (transferDirection === 'to-blockx' && getCurrentSelectedChain()?.chainId !== AXELAR_CHAIN_ID && !getCurrentDestToken()) ||
                                     (transferDirection === 'from-blockx' && !getCurrentDestToken()) ||
                                     (getCurrentFromToken() && userBalance && parseFloat(amount) > parseFloat(userBalance))) ? "not-allowed" : "pointer",
                             fontSize: "16px",
                             fontWeight: "400",
                             backdropFilter: "blur(20px)",
                             WebkitBackdropFilter: "blur(20px)",
                             boxShadow: "0 4px 16px rgba(0, 0, 0, 0.1)",
                             fontFamily: "'Varela', sans-serif",
                             letterSpacing: "0.2px"
                         }}
                     >
                         {isProcessing ? "🔄 Processing..." : 
                          (getCurrentFromToken() && userBalance && parseFloat(amount) > parseFloat(userBalance)) ? "⚠️ Insufficient Balance" : 
                          transferDirection === 'from-blockx' ? "🚀 Start Transfer" : "🚀 Start Swap"}
                     </button>
                </div>

                {/* Progress Section */}
            </div>

            {/* Progress Section */}
            <div style={{
                border: "1px solid rgba(255, 255, 255, 0.4)",
                borderRadius: "12px",
                padding: "32px",
                backgroundColor: "rgba(255, 255, 255, 0.3)",
                backdropFilter: "blur(30px)",
                WebkitBackdropFilter: "blur(30px)",
                boxShadow: "0 8px 24px rgba(255, 255, 255, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.4)",
                marginTop: "32px"
            }}>
                <h3 style={{ 
                    marginBottom: "24px", 
                    color: "#1a1a1a", 
                    textAlign: "center", 
                    fontWeight: "400",
                    fontSize: "22px",
                    letterSpacing: "-0.3px"
                }}>
                    📊 Progress
                </h3>

                <div style={{
                    backgroundColor: status.includes("✅") ? "rgba(34, 197, 94, 0.2)" : 
                                   status.includes("❌") ? "rgba(245, 158, 11, 0.2)" : "rgba(255, 255, 255, 0.3)",
                    backdropFilter: "blur(25px)",
                    WebkitBackdropFilter: "blur(25px)",
                    padding: "20px",
                    borderRadius: "8px",
                    marginBottom: "20px",
                    fontSize: "13px",
                    color: status.includes("✅") ? "#059669" : 
                           status.includes("❌") ? "#f59e0b" : "#4a4a4a",
                    border: `1px solid ${status.includes("✅") ? "rgba(34, 197, 94, 0.4)" : 
                                       status.includes("❌") ? "rgba(245, 158, 11, 0.4)" : "rgba(255, 255, 255, 0.4)"}`,
                    fontWeight: "400"
                }}>
                    <strong>Status:</strong> {status}
                </div>

                <ProgressSteps
                    currentStep={currentStep}
                    selectedChain={getCurrentSelectedChain()}
                    selectedToken={getCurrentFromToken()}
                    selectedIbcToken={getCurrentDestToken()}
                    transferDirection={transferDirection}
                />

                <div style={{
                    marginTop: "20px",
                    fontSize: "13px",
                    color: "#4a4a4a",
                    padding: "20px",
                    backgroundColor: "rgba(255, 255, 255, 0.3)",
                    borderRadius: "8px",
                    backdropFilter: "blur(25px)",
                    WebkitBackdropFilter: "blur(25px)",
                    border: "1px solid rgba(255, 255, 255, 0.4)",
                    fontWeight: "400",
                    lineHeight: "1.5"
                }}>
                    <strong>Process Details:</strong><br/>
                    {transferDirection === 'from-blockx' ? (
                        getCurrentSelectedChain()?.chainId === AXELAR_CHAIN_ID ? (
                            <>
                                • BlockX → Axelar via IBC transfer (user handles gas)<br/>
                                • Direct 1:1 transfer<br/>
                                • Simple 1-step process<br/>
                                • {getCurrentFromToken()?.symbol || 'Token'} tokens on Axelar
                            </>
                        ) : (
                            <>
                                • BlockX → Axelar via IBC transfer (user handles gas)<br/>
                                • Axelar → {getCurrentSelectedChain()?.name || 'Destination'} via direct bridge<br/>
                                • Simple 2-step process<br/>
                                • {getCurrentFromToken()?.symbol || 'Token'} tokens on {getCurrentSelectedChain()?.name || 'Destination'}
                            </>
                        )
                    ) : getCurrentSelectedChain()?.chainId === AXELAR_CHAIN_ID ? (
                        <>
                            • Axelar source chain detected<br/>
                            • Check {getCurrentFromToken()?.symbol || 'Token'} balance and gas fees<br/>
                            • Reserve {MIN_AXEL_FOR_IBC / 1000000} AXL for IBC gas<br/>
                            • Direct IBC transfer to BlockX<br/>
                            • {getCurrentFromToken()?.symbol || 'Token'} tokens on BlockX
                        </>
                    ) : (
                        <>
                            • {getCurrentSelectedChain()?.name || 'Source chain'} → Axelar AXL tokens<br/>
                            • Subtract gas fee, convert remaining AXL → {getCurrentDestToken()?.symbol || 'Token'}<br/>
                            • {getCurrentDestToken()?.symbol || 'Token'} → BlockX via IBC transfer<br/>
                            • Fully automated process<br/>
                            • {getCurrentDestToken()?.symbol || 'Token'} tokens on BlockX
                        </>
                    )}
                </div>
            </div>

            <div style={{ marginTop: "32px", textAlign: "center" }}>
                <button 
                    onClick={reset}
                    style={{
                        padding: "16px 32px",
                        backgroundColor: "rgba(255, 255, 255, 0.3)",
                        color: "#4a4a4a",
                        border: "1px solid rgba(255, 255, 255, 0.5)",
                        borderRadius: "8px",
                        cursor: "pointer",
                        fontSize: "16px",
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        boxShadow: "0 4px 16px rgba(0, 0, 0, 0.1)",
                        fontWeight: "400",
                        fontFamily: "'Varela', sans-serif",
                        letterSpacing: "0.2px"
                    }}
                >
                    🔄 Reset & Disconnect
                </button>
            </div>
        </div>
        </div>
    );
};