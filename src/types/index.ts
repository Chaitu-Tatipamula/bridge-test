export interface Token {
  symbol: string;
  denom: string;
  decimals: number;
  name: string;
  logo?: string;
  chainId: string;
  address: string;
}

export interface Chain {
  chainId: string;
  name: string;
  logo?: string;
  rpc?: string;
  type?: string;
}

export interface CosmosWallet {
  name: string;
  icon: string;
  description: string;
  downloadUrl: string;
  isInstalled: () => boolean;
  connect: (chainId: string) => Promise<{ address: string; offlineSigner: any }>;
}

// React Select types for grouped chain selection
export interface ChainOption {
  value: string;
  label: string;
  chain: Chain;
}

export interface GroupedChainOption {
  label: string;
  options: ChainOption[];
}

export interface GroupedTokenOption {
  label: string;
  options: IbcTokenOption[];
}

export interface IbcTokenOption {
  value: string;
  label: string;
  token: Token;
}

export interface SourceTokenOption {
  value: string;
  label: string;
  token: Token;
}

export interface FitGasResults {
  gasCost: string;
  bridgeFee: string;
  originalAmount: string;
  adjustedAmount: string;
  tokenSymbol: string;
}

export interface WalletConnectionState {
  evmAddress: string;
  evmProvider: any;
  evmWalletName: string;
  connectedCosmosWallet: CosmosWallet | null;
  axelarAddress: string;
  axelarSigner: any;
  sourceChainAddress: string;
  sourceChainSigner: any;
  sourceChainWallet: CosmosWallet | null;
}

export interface TransferState {
  selectedChain: Chain | null;
  selectedToken: Token | null;
  blockxAddress: string;
  amount: string;
  displayAmount: string;
  selectedIbcToken: Token | null;
  filteredTokens: Token[];
  userBalance: string;
  estimatedToAmount: string | null;
  fitGasResults: FitGasResults | null;
}

export interface ProcessingState {
  isProcessing: boolean;
  status: string;
  currentStep: number;
  walletError: string;
  isLoading: boolean;
  isLoadingBalance: boolean;
  isEstimatingRoute: boolean;
  isFitGasLoading: boolean;
  routeEstimateError: string | null;
}
