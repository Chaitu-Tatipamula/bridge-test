import { useState, useCallback } from 'react';
import type { Chain, Token, FitGasResults } from '../types';
import { getBridgeRoute } from '../utils/api';
import { 
  AXELAR_CHAIN_ID, 
  MIN_AXEL_FOR_IBC, 
  FALLBACK_GAS_RESERVE_PERCENTAGE,
  GAS_COST_ESTIMATE_PERCENTAGE,
  BRIDGE_FEE_ESTIMATE_PERCENTAGE
} from '../constants';
import { handleApiError, isRetryableError } from '../utils/errorHandling';

export const useFitGas = () => {
  const [isFitGasLoading, setIsFitGasLoading] = useState<boolean>(false);
  const [fitGasResults, setFitGasResults] = useState<FitGasResults | null>(null);

  const calculateFitGas = useCallback(async (
    selectedChain: Chain | null,
    selectedToken: Token | null,
    sourceChainAddress: string,
    amount: string,
    axelarAddress: string
  ) => {
    if (!selectedChain || !selectedToken || !sourceChainAddress) return;
    
    // Check if user has input an amount
    if (!amount || amount === "0") {
      throw new Error("Please enter an amount first before using Fit Gas");
    }
    
    setIsFitGasLoading(true);
    
    try {
      if (selectedChain.chainId === AXELAR_CHAIN_ID) {
        // For Axelar, just reserve MIN_AXEL_FOR_IBC for gas
        const inputAmount = BigInt(amount);
        const adjustedAmount = inputAmount - BigInt(MIN_AXEL_FOR_IBC);
        
        if (adjustedAmount > 0) {
          // Calculate human-readable values for status
          const gasCostHuman = (MIN_AXEL_FOR_IBC / 10**selectedToken.decimals).toString();
          const originalAmountHuman = (parseFloat(amount) / 10**selectedToken.decimals).toString();
          const adjustedAmountHuman = (parseFloat(adjustedAmount.toString()) / 10**selectedToken.decimals).toString();
          
          // Store Fit Gas results for display
          setFitGasResults({
            gasCost: gasCostHuman,
            bridgeFee: "0",
            originalAmount: originalAmountHuman,
            adjustedAmount: adjustedAmountHuman,
            tokenSymbol: selectedToken.symbol
          });
          
          console.log(`Axelar gas-adjusted amount: ${adjustedAmount} (reserved ${MIN_AXEL_FOR_IBC} for gas)`);
          
          return {
            success: true,
            adjustedAmount: adjustedAmount.toString(),
            adjustedAmountHuman: adjustedAmountHuman,
            message: `Fit Gas Axelar: Reserved ${gasCostHuman} ${selectedToken.symbol} for gas fees`
          };
        } else {
          setFitGasResults(null);
          console.log("Input amount too small to reserve gas");
          return {
            success: false,
            error: "Input amount too small to reserve gas"
          };
        }
      }

      // For non-Axelar chains, calculate gas costs and fees from bridge route
      const route = await getBridgeRoute(
        selectedChain.chainId,
        AXELAR_CHAIN_ID,
        selectedToken.address || selectedToken.denom,
        "uaxl",
        amount,
        sourceChainAddress,
        axelarAddress
      );
      
      // Extract gas cost and bridge fees from the route estimate
      const gasCost = route.route?.estimate?.gasCosts?.[0]?.amount;
      const bridgeFee = route.route?.estimate?.feeCosts?.[0]?.amount;
      
      console.log(`Gas cost: ${gasCost}, Bridge fee: ${bridgeFee}`);
      
      if (gasCost || bridgeFee) {
        // Convert costs to the same units as amount
        const gasCostInBaseUnits = BigInt(gasCost || "0");
        const bridgeFeeInBaseUnits = BigInt(bridgeFee || "0");
        const inputAmountInBaseUnits = BigInt(amount);
        
        // Calculate total costs (gas + bridge fees)
        const totalCosts = gasCostInBaseUnits + bridgeFeeInBaseUnits;
        
        // Calculate available amount after total costs
        const availableAmount = inputAmountInBaseUnits - totalCosts;
        
        if (availableAmount > 0) {
          // Calculate human-readable values for status
          const gasCostHuman = (parseFloat(gasCost || "0") / 10**selectedToken.decimals).toString();
          const bridgeFeeHuman = (parseFloat(bridgeFee || "0") / 10**selectedToken.decimals).toString();
          const originalAmountHuman = (parseFloat(amount) / 10**selectedToken.decimals).toString();
          const adjustedAmountHuman = (parseFloat(availableAmount.toString()) / 10**selectedToken.decimals).toString();
          
          // Store Fit Gas results for display
          setFitGasResults({
            gasCost: gasCostHuman,
            bridgeFee: bridgeFeeHuman,
            originalAmount: originalAmountHuman,
            adjustedAmount: adjustedAmountHuman,
            tokenSymbol: selectedToken.symbol
          });

          console.log(`Gas and fee-adjusted amount: ${availableAmount} (gas: ${gasCostInBaseUnits}, fees: ${bridgeFeeInBaseUnits})`);
          
          return {
            success: true,
            adjustedAmount: availableAmount.toString(),
            adjustedAmountHuman: adjustedAmountHuman,
            message: `Fit Gas results: ${gasCostHuman} ${selectedToken.symbol} for gas, ${bridgeFeeHuman} ${selectedToken.symbol} for fees`
          };
        } else {
          console.log("Input amount too small to cover gas and bridge fees");
          setFitGasResults(null);
          return {
            success: false,
            error: "Input amount too small to cover gas and bridge fees"
          };
        }
      } else {
        // Fallback: reserve a small amount for gas and fees (5% of input amount)
        const reserveAmount = BigInt(amount) * BigInt(100 - FALLBACK_GAS_RESERVE_PERCENTAGE) / BigInt(100);
        const adjustedAmountHuman = (parseFloat(reserveAmount.toString()) / 10**selectedToken.decimals).toString();
        
        // Store Fit Gas results for fallback case
        const originalHumanReadable = parseFloat(amount) / 10**selectedToken.decimals;
        const reservedAmount = originalHumanReadable - parseFloat(adjustedAmountHuman);
        const gasCostEstimate = (reservedAmount * GAS_COST_ESTIMATE_PERCENTAGE / 100).toFixed(6); // Estimate 60% for gas
        const bridgeFeeEstimate = (reservedAmount * BRIDGE_FEE_ESTIMATE_PERCENTAGE / 100).toFixed(6); // Estimate 40% for fees
        
        setFitGasResults({
          gasCost: gasCostEstimate,
          bridgeFee: bridgeFeeEstimate,
          originalAmount: originalHumanReadable.toString(),
          adjustedAmount: adjustedAmountHuman,
          tokenSymbol: selectedToken.symbol
        });
        
        console.log(`Fallback gas adjustment: ${reserveAmount} (reserved ${FALLBACK_GAS_RESERVE_PERCENTAGE}% for gas/fees)`);
        
        return {
          success: true,
          adjustedAmount: reserveAmount.toString(),
          adjustedAmountHuman: adjustedAmountHuman,
          message: `Fallback gas adjustment: Reserved ${FALLBACK_GAS_RESERVE_PERCENTAGE}% for gas and fees`
        };
      }
    } catch (error) {
      console.error("Error calculating gas and fee requirements from bridge route:", error);
      
      // Use improved error handling
      const errorMessage = handleApiError(error, 'Fit Gas Calculation');
      
      // Log additional details for debugging
      if (isRetryableError(error)) {
        console.log("This error is retryable - consider implementing retry logic");
      }
      
      // Fallback: reserve a small amount for gas and fees (5% of input amount)
      const reserveAmount = BigInt(amount) * BigInt(100 - FALLBACK_GAS_RESERVE_PERCENTAGE) / BigInt(100);
      const adjustedAmountHuman = (parseFloat(reserveAmount.toString()) / 10**selectedToken.decimals).toString();
      
      // Store Fit Gas results for error fallback case
      const originalHumanReadable = parseFloat(amount) / 10**selectedToken.decimals;
      const reservedAmount = originalHumanReadable - parseFloat(adjustedAmountHuman);
      const gasCostEstimate = (reservedAmount * GAS_COST_ESTIMATE_PERCENTAGE / 100).toFixed(6); // Estimate 60% for gas
      const bridgeFeeEstimate = (reservedAmount * BRIDGE_FEE_ESTIMATE_PERCENTAGE / 100).toFixed(6); // Estimate 40% for fees
      
      setFitGasResults({
        gasCost: gasCostEstimate,
        bridgeFee: bridgeFeeEstimate,
        originalAmount: originalHumanReadable.toString(),
        adjustedAmount: adjustedAmountHuman,
        tokenSymbol: selectedToken.symbol
      });
      
      return {
        success: true,
        adjustedAmount: reserveAmount.toString(),
        adjustedAmountHuman: adjustedAmountHuman,
        message: `Fallback gas adjustment: Reserved ${FALLBACK_GAS_RESERVE_PERCENTAGE}% for gas and fees (due to: ${errorMessage})`
      };
    } finally {
      setIsFitGasLoading(false);
    }
  }, []);

  const resetFitGas = useCallback(() => {
    setFitGasResults(null);
    setIsFitGasLoading(false);
  }, []);

  return {
    isFitGasLoading,
    fitGasResults,
    calculateFitGas,
    resetFitGas,
    setFitGasResults,
  };
};
