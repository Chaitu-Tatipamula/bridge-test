import type { Chain, Token, GroupedChainOption, GroupedTokenOption } from "../types";
import { getAxelarAPI } from "./api";

export const getTokensForChain = (chainId: string, tokens: Token[]): Token[] => {
  let filteredTokens = tokens.filter(token => token.chainId === chainId);
  
  if (filteredTokens.length === 0) {
    filteredTokens = tokens.filter(token => 
      token.chainId.includes(chainId) || 
      chainId.includes(token.chainId) ||
      token.chainId.toLowerCase() === chainId.toLowerCase()
    );
  }
  
  return filteredTokens;
};

export const getAxelarTokens = (tokens: Token[]): Token[] => {
  return getTokensForChain("axelar-dojo-1", tokens);
};

export const getBlockxTokens = (tokens: Token[]): Token[] => {
  return getTokensForChain("blockx_19191-1", tokens);
};

// Function to get BlockX tokens that user has balance for
export const getBlockxTokensWithBalance = async (
  tokens: Token[], 
  blockxWalletAddress: string, 
  blockxSigner: any
): Promise<Token[]> => {
  if (!blockxWalletAddress || !blockxSigner) {
    return [];
  }

  // Import the getAllBlockxBalances function
  const { getAllBlockxBalances } = await import('./wallet');
  
  try {
    // Get all balances from BlockX
    const balances = await getAllBlockxBalances(blockxWalletAddress, blockxSigner);
    
    // Get all known BlockX tokens
    const blockxTokens = getBlockxTokens(tokens);
    
    // Match balances with known tokens
    const tokensWithBalance: Token[] = [];
    
    for (const balance of balances) {
      // Find matching token by denom
      const matchingToken = blockxTokens.find(token => 
        token.denom === balance.denom || 
        token.address === balance.denom
      );
      
      if (matchingToken) {
        tokensWithBalance.push(matchingToken);
      } else {
        // If token not found in known tokens, create a basic token object
        // This handles cases where user has tokens that aren't in our token list
        const unknownToken: Token = {
          symbol: balance.denom,
          denom: balance.denom,
          decimals: balance.denom === 'abcx' ? 18 : 6, // Default decimals for unknown tokens
          name: balance.denom,
          logo: '',
          chainId: 'blockx_19191-1',
          address: balance.denom
        };
        tokensWithBalance.push(unknownToken);
      }
    }
    
    return tokensWithBalance;
  } catch (error) {
    console.error('Failed to get BlockX tokens with balance:', error);
    return [];
  }
};

export const getAxelarEquivalentToken = async (token: string, chainName: string): Promise<string | null> => {
  try {
    const equivalentToken = await getAxelarAPI().getDenomFromSymbol(token, chainName);
    return equivalentToken;
  } catch (error) {
    console.warn(`Could not find Axelar equivalent for ${token} on ${chainName}:`, error);
    return null;
  }
};

export const getGroupedChainOptions = (chains: Chain[]): GroupedChainOption[] => {
  const cosmosChains = chains.filter(chain => chain.type === 'cosmos').map(chain => ({
    value: chain.chainId,
    label: chain.name,
    chain: chain
  }));
  
  const evmChains = chains.filter(chain => chain.type === 'evm').map(chain => ({
    value: chain.chainId,
    label: chain.name,
    chain: chain
  }));

  const groupedOptions: GroupedChainOption[] = [];
  
  if (cosmosChains.length > 0) {
    groupedOptions.push({
      label: '🌌 Cosmos Chains',
      options: cosmosChains
    });
  }
  
  if (evmChains.length > 0) {
    groupedOptions.push({
      label: '🔗 EVM Chains',
      options: evmChains
    });
  }

  return groupedOptions;
};

export const getFilteredTokens = async (
  selectedChain: Chain | null, 
  tokens: Token[]
): Promise<Token[]> => {
  if (!selectedChain) return [];
  
  const allTokens = getTokensForChain(selectedChain.chainId, tokens);
  const filteredTokens: Token[] = [];
  
  // Filter tokens to only show those available in Axelar
  for (const token of allTokens) {
    try {
      const axelarEquivalent = await getAxelarEquivalentToken(token.symbol, selectedChain.name);
      if (axelarEquivalent) {
        filteredTokens.push(token);
      }
    } catch (error) {
      console.warn(`Could not find Axelar equivalent for ${token.symbol} on ${selectedChain.name}:`, error);
    }
  }
  
  return filteredTokens;
};

export const createGroupedTokenOptions = (
  filteredTokens: Token[], 
  selectedChain: Chain | null, 
  tokens: Token[]
): GroupedTokenOption[] => {
  if (!selectedChain) return [];

  return [
    {
      label: '✅ Axelar-Compatible Tokens',
      options: filteredTokens.map(token => ({
        value: token.symbol,
        label: `${token.name} - (${token.symbol})`,
        token: token
      }))
    },
    {
      label: '⚠️ Other Available Tokens',
      options: getTokensForChain(selectedChain.chainId, tokens)
        .filter(token => !filteredTokens.find(ft => ft.symbol === token.symbol))
        .map(token => ({
          value: token.symbol,
          label: `${token.name} - (${token.symbol})`,
          token: token
        }))
    }
  ].filter(group => group.options.length > 0);
};
