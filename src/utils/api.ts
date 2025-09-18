import { Squid } from "@0xsquid/sdk";
import { AxelarQueryAPI, Environment } from "@axelar-network/axelarjs-sdk";
import { SQUID_INTEGRATOR_ID, SQUID_BASE_URL } from "../constants";

let globalSquid: Squid | null = null;
let globalAxelarAPI: AxelarQueryAPI | null = null;

export const getSquidSDK = async (): Promise<Squid> => {
  if (!globalSquid) {
    globalSquid = new Squid({
      baseUrl: SQUID_BASE_URL,
      integratorId: SQUID_INTEGRATOR_ID,
    });
    await globalSquid.init();
  }
  return globalSquid;
};

export const getAxelarAPI = (): AxelarQueryAPI => {
  if (!globalAxelarAPI) {
    globalAxelarAPI = new AxelarQueryAPI({
      environment: Environment.MAINNET,
    });
  }
  return globalAxelarAPI;
};

export const fetchChainsAndTokens = async (): Promise<{ chains: any[], tokens: any[] }> => {
  try {
    const response = await fetch('https://apiplus.squidrouter.com/v2/chains', { 
      headers: {
        'x-integrator-id': SQUID_INTEGRATOR_ID,
      },
    });
    
    if (response.ok) {
      const data = await response.json();
      const chains = data.chains?.map((chain: any) => ({
        chainId: chain.chainId,
        name: chain.networkIdentifier,
        logo: chain.logo,
        rpc: chain.rpc,
        type: chain.chainType 
      })) || [];

      // Fetch tokens for each chain
      const tokensResponse = await fetch('https://apiplus.squidrouter.com/v2/tokens', { 
        headers: {
          'x-integrator-id': SQUID_INTEGRATOR_ID,
        },
      });
      
      if (tokensResponse.ok) {
        const tokensData = await tokensResponse.json();
        const tokens = tokensData.tokens?.map((token: any) => ({
          symbol: token.symbol,
          denom: token.address || token.denom,
          decimals: token.decimals || 6,
          name: token.name || token.symbol,
          logo: token.logo,
          chainId: token.chainId,
          address: token.address
        })) || [];
        
        return { chains, tokens };
      }
    }
  } catch (error) {
    console.error('Failed to fetch chains and tokens:', error);
  }

  return { chains: [], tokens: [] };
};

export const getBridgeRoute = async (
  fromChainId: string, 
  toChainId: string, 
  fromToken: string, 
  toToken: string, 
  amount: string, 
  fromAddress: string, 
  toAddress: string
) => {
  try {
    const squid = await getSquidSDK();

    const route = await squid.getRoute({
      fromChain: fromChainId,
      fromToken: fromToken,
      fromAmount: amount,
      fromAddress: fromAddress,
      toChain: toChainId,
      toToken: toToken,
      toAddress: toAddress,
    });
    
    return route;
  } catch (error) {
    console.error('Failed to get bridge route:', error);
    throw error;
  }
};

export const executeBridge = async (
  route: any, 
  fromAddress: string, 
  sourceChain: any, 
  evmProvider?: any, 
  cosmosSigner?: any
) => {
  try {
    let signer: any;
    
    if (sourceChain.type === 'evm') {
      if (evmProvider) {
        signer = await evmProvider.getSigner();
      } else {
        throw new Error('Please connect your EVM wallet for EVM chains');
      }
    } else {
      if (cosmosSigner) {
        const { SigningStargateClient } = await import("@cosmjs/stargate");
        signer = await SigningStargateClient.connectWithSigner(sourceChain.rpc || "https://rpc-axelar.imperator.co", cosmosSigner);
      } else {
        throw new Error('Please connect your cosmos wallet for Cosmos chains');
      }
    }
    
    const squid = await getSquidSDK();
    
    const tx = await squid.executeRoute({
      signer: signer,
      signerAddress: fromAddress,
      route: route.route,
    });
    
    return tx;
  } catch (error) {
    throw new Error(`Failed to execute bridge: ${error}`);
  }
};
