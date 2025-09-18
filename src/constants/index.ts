export const AXELAR_CHAIN_ID = "axelar-dojo-1";
export const AXELAR_RPC = "https://rpc-axelar.imperator.co";
export const BLOCKX_CHAIN_ID = "blockx_19191-1";
export const BLOCKX_RPC = "https://rpc.blockxnet.com";
export const IBC_CHANNEL_TO_BLOCKX = "channel-179";
export const IBC_CHANNEL_FROM_BLOCKX = "channel-0";
export const SQUID_INTEGRATOR_ID = import.meta.env.VITE_SQUID_INTEGRATOR_ID;
export const MIN_AXEL_FOR_IBC = 700;

export const SQUID_BASE_URL = "https://apiplus.squidrouter.com";
export const SQUID_CHAINS_ENDPOINT = "https://apiplus.squidrouter.com/v2/chains";
export const SQUID_TOKENS_ENDPOINT = "https://apiplus.squidrouter.com/v2/tokens";

export const DEFAULT_GAS_LIMIT = "100000";
export const DEFAULT_FEE_AMOUNT = "5000";
export const DEFAULT_TIMEOUT = 600; // 10 minutes

export const DEBOUNCE_DELAY = 1500; // 1.5 seconds
export const ROUTE_ESTIMATION_DELAY = 800; // 800ms
export const GAS_ESTIMATION_DELAY = 10000; // 10 seconds
export const BRIDGE_WAIT_DELAY = 5000; // 5 seconds

export const MAX_RETRIES = 20;
export const RETRY_INTERVAL = 10000; // 10 seconds

export const FALLBACK_GAS_RESERVE_PERCENTAGE = 5; // 5%
export const GAS_COST_ESTIMATE_PERCENTAGE = 60; // 60% of reserved amount
export const BRIDGE_FEE_ESTIMATE_PERCENTAGE = 40; // 40% of reserved amount
