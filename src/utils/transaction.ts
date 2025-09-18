import { Squid } from "@0xsquid/sdk";
import { MAX_RETRIES, RETRY_INTERVAL, SQUID_INTEGRATOR_ID } from "../constants";

export const monitorTransactionStatus = async (
  squid: Squid, 
  txHash: string, 
  requestId: string
) => {
  const getStatusParams = {
    transactionId: txHash,
    requestId: requestId,
    integratorId: SQUID_INTEGRATOR_ID,
    quoteId: requestId,
    fromChainId: "axelar-dojo-1",
    toChainId: "axelar-dojo-1",
  };

  const completedStatuses = ["success", "partial_success", "needs_gas", "not_found"];
  let retryCount = 0;

  while (retryCount < MAX_RETRIES) {
    try {
      await new Promise((resolve) => setTimeout(resolve, RETRY_INTERVAL));

      const status = await squid.getStatus(getStatusParams);
      
      if (status.squidTransactionStatus && completedStatuses.includes(status.squidTransactionStatus)) {
        return {
          ...status,
          retryCount,
          totalTime: (retryCount + 1) * (RETRY_INTERVAL / 1000)
        };
      }

      retryCount++;
    } catch (error: unknown) {
      if (error instanceof Error && (error as any).response?.status === 404) {
        retryCount++;
        if (retryCount >= MAX_RETRIES) {
          throw new Error("Max retries reached. Transaction not found.");
        }
        continue;
      } else {
        throw error;
      }
    }
  }
  
  throw new Error("Transaction monitoring timeout");
};
