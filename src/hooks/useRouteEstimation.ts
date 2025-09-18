import { useState, useEffect, useCallback, useRef } from 'react';
import type { Chain, Token } from '../types';
import { getBridgeRoute } from '../utils/api';
import { 
  AXELAR_CHAIN_ID, 
  MIN_AXEL_FOR_IBC, 
  DEBOUNCE_DELAY, 
  ROUTE_ESTIMATION_DELAY 
} from '../constants';
import { handleApiError, isRetryableError } from '../utils/errorHandling';

export const useRouteEstimation = () => {
  const [estimatedToAmount, setEstimatedToAmount] = useState<string | null>(null);
  const [isEstimatingRoute, setIsEstimatingRoute] = useState<boolean>(false);
  const [routeEstimateError, setRouteEstimateError] = useState<string | null>(null);

  const estimationTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentRequestIdRef = useRef<number>(0);

  const estimateRoute = useCallback(async (
    selectedChain: Chain | null,
    selectedToken: Token | null,
    amount: string,
    axelarAddress: string,
    sourceChainAddress: string,
    selectedIbcToken: Token | null,
    transferDirection: 'to-blockx' | 'from-blockx' = 'to-blockx'
  ) => {
    if (!selectedChain || !selectedToken || !amount || !axelarAddress || !sourceChainAddress || !selectedIbcToken) {
      setEstimatedToAmount(null);
      return;
    }

    // Increment request ID to track current request
    const requestId = ++currentRequestIdRef.current;
    
    setIsEstimatingRoute(true);
    setRouteEstimateError(null);

    try {
      // Handle different flows based on transfer direction
      if (transferDirection === 'from-blockx') {
        await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));
        // FROM BLOCKX FLOW: BlockX → Axelar → Destination Chain
        // Step 1: IBC transfer from BlockX to Axelar (usually 1:1)
        const blockxToAxelarAmount = parseInt(amount);
        
        if (blockxToAxelarAmount <= 0) {
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(null);
            setRouteEstimateError(`Insufficient ${selectedToken.symbol}: Need at least some ${selectedToken.symbol} to transfer`);
          }
          return;
        }
        
        // Special case: If destination is Axelar, just return the same amount (1:1 IBC transfer)
        if (selectedChain.chainId === AXELAR_CHAIN_ID) {
          const tokenAmount = (parseFloat(amount) / 10**selectedToken.decimals).toString();
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(tokenAmount);
          }
          return;
        }
        
        // Step 2: Get gas cost estimation for destination chain
        const finalRoute = await getBridgeRoute(
          AXELAR_CHAIN_ID,
          selectedChain.chainId,
          selectedToken.denom,
          selectedIbcToken.denom,
          amount,
          axelarAddress,
          sourceChainAddress
        );

        // if (requestId !== currentRequestIdRef.current) return;

        // const gasCosts = gasEstimateRoute.route?.estimate?.gasCosts;
        
        // if (!gasCosts || gasCosts.length === 0) {
        //   if (requestId === currentRequestIdRef.current) {
        //     setEstimatedToAmount(null);
        //     setRouteEstimateError("Unable to estimate gas costs for destination chain");
        //   }
        //   return;
        // }
        
        // // Step 3: Calculate required AXL for gas
        // const axlGasCost = gasCosts.find(cost => cost.token.symbol === 'AXL');
        // if (!axlGasCost) {
        //   if (requestId === currentRequestIdRef.current) {
        //     setEstimatedToAmount(null);
        //     setRouteEstimateError("AXL gas cost not found in route estimation");
        //   }
        //   return;
        // }
        // await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));

        // const tokenAfterGasConversion = await getBridgeRoute(
        //   AXELAR_CHAIN_ID,
        //   AXELAR_CHAIN_ID,
        //   "uaxl",
        //   selectedToken.denom,
        //   axlGasCost.amount,
        //   axelarAddress,
        //   axelarAddress
        // );

        // if (requestId !== currentRequestIdRef.current) return;

        // const tokenAfterGasConversionAmount = tokenAfterGasConversion.route?.estimate?.toAmount;
        // if (!tokenAfterGasConversionAmount) {
        //   if (requestId === currentRequestIdRef.current) {
        //     setEstimatedToAmount(null);
        //     setRouteEstimateError("Unable to estimate token conversion for gas");
        //   }
        //   return;
        // }
        // await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));
        
        // const remainingForBridge = blockxToAxelarAmount - parseInt(tokenAfterGasConversionAmount);
        
        // if (remainingForBridge <= 0) {
        //   if (requestId === currentRequestIdRef.current) {
        //     setEstimatedToAmount(null);
        //     setRouteEstimateError(`Insufficient ${selectedToken.symbol} after gas conversion: Need at least ${tokenAfterGasConversionAmount} ${selectedToken.symbol} for gas fees`);
        //   }
        //   return;
        // }
        // await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));
        // // Step 6: Estimate final bridge with remaining amount
        // const finalRoute = await getBridgeRoute(
        //   AXELAR_CHAIN_ID,
        //   selectedChain.chainId,
        //   selectedToken.denom,
        //   selectedIbcToken.denom,
        //   (remainingForBridge).toString(),
        //   axelarAddress,
        //   sourceChainAddress
        // );

        if (requestId !== currentRequestIdRef.current) return;

        const finalAmount = finalRoute.route?.estimate?.toAmount;
        
        if (finalAmount) {
          const finalTokenAmount = (parseFloat(finalAmount) / 10**selectedIbcToken.decimals).toString();
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(finalTokenAmount);
          }
        } else {
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(null);
            setRouteEstimateError("Unable to estimate final destination amount");
          }
        }
        return;
      }

      // TO BLOCKX FLOW: Source Chain → Axelar → BlockX
      // If Axelar is the source chain, calculate direct IBC transfer
      if (selectedChain.chainId === AXELAR_CHAIN_ID) {
        const userTokenBalance = parseFloat(amount);
        const requiredAxelForGas = MIN_AXEL_FOR_IBC / 1000000; // Convert to AXL units
        
        // Check if user has enough of the selected token for transfer
        if (userTokenBalance <= 0) {
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(null);
            setRouteEstimateError(`Insufficient ${selectedToken.symbol}: Need at least some ${selectedToken.symbol} to transfer`);
          }
          return;
        }
        
        // For gas fees, we need to check AXL balance separately
        let availableForTransfer = userTokenBalance;
        
        if (selectedToken.symbol === 'AXL') {
          // If AXL is the source token, reserve some for gas
          availableForTransfer = userTokenBalance - requiredAxelForGas;
          if (availableForTransfer <= 0) {
            if (requestId === currentRequestIdRef.current) {
              setEstimatedToAmount(null);
              setRouteEstimateError(`Insufficient AXL: Need at least ${requiredAxelForGas} AXL for gas fees`);
            }
            return;
          }
        }
        
        if (requestId === currentRequestIdRef.current) {
          setEstimatedToAmount(availableForTransfer.toString());
        }
        return;
      }

      // For non-Axelar source chains, use the bridge estimation logic
      // First, estimate from source chain to Axelar AXL
      const route = await getBridgeRoute(
        selectedChain.chainId,
        AXELAR_CHAIN_ID,
        selectedToken.denom,
        "uaxl",
        amount,
        sourceChainAddress,
        axelarAddress
      );

      if (requestId !== currentRequestIdRef.current) return;

      const axlAmount = route.route?.estimate?.toAmount;
      
      if (axlAmount) {
        // Reduced delay to improve responsiveness
        await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));
        
        if (requestId !== currentRequestIdRef.current) return;
        
        // Get gas estimate for the second bridge (using a small amount for estimation)
        const gasEstimateRoute = await getBridgeRoute(
          AXELAR_CHAIN_ID,
          AXELAR_CHAIN_ID,
          "uaxl",
          selectedIbcToken.denom,
          "100",
          axelarAddress,
          axelarAddress
        );
        
        if (requestId !== currentRequestIdRef.current) return;
        
        const axltoTokenGas = gasEstimateRoute.route?.estimate?.gasCosts[0]?.amount;
        const axlWithIBC = parseInt(axlAmount) - MIN_AXEL_FOR_IBC;
        
        // Calculate available AXL for token bridge (subtracting gas cost)
        const axelarForTokenBridge = axlWithIBC - Number(axltoTokenGas || 0);
        
        if (axelarForTokenBridge <= 0) {
          if (requestId === currentRequestIdRef.current) {
            setEstimatedToAmount(null);
            setRouteEstimateError("Insufficient AXL after gas costs for second bridge");
          }
          return;
        }

        // Reduced delay to improve responsiveness
        await new Promise(resolve => setTimeout(resolve, ROUTE_ESTIMATION_DELAY));
        
        if (requestId !== currentRequestIdRef.current) return;
        
        // Now estimate from AXL to the selected IBC token using the adjusted amount
        const finalRoute = await getBridgeRoute(
          AXELAR_CHAIN_ID,
          AXELAR_CHAIN_ID,
          "uaxl",
          selectedIbcToken.denom,
          axelarForTokenBridge.toString(),
          axelarAddress,
          axelarAddress
        );

        if (requestId !== currentRequestIdRef.current) return;

        const finalTokenAmount = (parseFloat(finalRoute.route?.estimate?.toAmount) / 10**selectedIbcToken.decimals).toString();
        if (requestId === currentRequestIdRef.current) {
          setEstimatedToAmount(finalTokenAmount);
        }
      } else {
        if (requestId === currentRequestIdRef.current) {
          setEstimatedToAmount(null);
        }
      }

    } catch (error: any) {
      // Only set error if this is still the current request
      if (requestId === currentRequestIdRef.current) {
        console.error("Error estimating route:", error);
        
        // Use improved error handling
        const errorMessage = handleApiError(error, 'Route Estimation');
        setRouteEstimateError(errorMessage);
        setEstimatedToAmount(null);
        
        // Log additional details for debugging
        if (isRetryableError(error)) {
          console.log("This error is retryable - consider implementing retry logic");
        }
      }
    } finally {
      // Only update loading state if this is still the current request
      if (requestId === currentRequestIdRef.current) {
        setIsEstimatingRoute(false);
      }
    }
  }, []);

  const debouncedEstimateRoute = useCallback((
    selectedChain: Chain | null,
    selectedToken: Token | null,
    amount: string,
    axelarAddress: string,
    sourceChainAddress: string,
    selectedIbcToken: Token | null,
    transferDirection: 'to-blockx' | 'from-blockx' = 'to-blockx'
  ) => {
    // Clear previous timeout
    if (estimationTimeoutRef.current) {
      clearTimeout(estimationTimeoutRef.current);
    }

    // Set new timeout
    estimationTimeoutRef.current = setTimeout(() => {
      estimateRoute(selectedChain, selectedToken, amount, axelarAddress, sourceChainAddress, selectedIbcToken, transferDirection);
    }, DEBOUNCE_DELAY);
  }, [estimateRoute]);

  const resetEstimation = useCallback(() => {
    setEstimatedToAmount(null);
    setRouteEstimateError(null);
    setIsEstimatingRoute(false);
    if (estimationTimeoutRef.current) {
      clearTimeout(estimationTimeoutRef.current);
    }
    currentRequestIdRef.current++;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (estimationTimeoutRef.current) {
        clearTimeout(estimationTimeoutRef.current);
      }
    };
  }, []);

  return {
    estimatedToAmount,
    isEstimatingRoute,
    routeEstimateError,
    estimateRoute: debouncedEstimateRoute,
    resetEstimation,
  };
};
