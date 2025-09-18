// Helper function to clean up error messages from wallets and APIs
export const cleanErrorMessage = (error: any): string => {
  if (typeof error === 'string') {
    return error;
  }
  
  // Handle different types of error objects
  let message = '';
  
  // Handle Axios/HTTP errors
  if (error?.response) {
    const status = error.response.status;
    const data = error.response.data;
    
    // Handle specific HTTP status codes
    switch (status) {
      case 400:
        message = data?.message || data?.error || 'Bad request - please check your input parameters';
        break;
      case 401:
        message = 'Unauthorized - please check your API credentials';
        break;
      case 403:
        message = 'Forbidden - you don\'t have permission to access this resource';
        break;
      case 404:
        message = 'Resource not found - the requested endpoint or data is not available';
        break;
      case 429:
        message = 'Rate limit exceeded - please wait a moment before trying again';
        break;
      case 500:
        message = data?.message || data?.error || 'Internal server error - the service is experiencing issues. Please try again later.';
        break;
      case 502:
        message = 'Bad gateway - the service is temporarily unavailable. Please try again later.';
        break;
      case 503:
        message = 'Service unavailable - the service is temporarily down for maintenance. Please try again later.';
        break;
      case 504:
        message = 'Gateway timeout - the request took too long to process. Please try again.';
        break;
      default:
        message = data?.message || data?.error || `HTTP error ${status} - please try again later`;
    }
  }
  // Handle fetch errors
  else if (error?.status) {
    const status = error.status;
    const data = error.data || error.body;
    
    switch (status) {
      case 400:
        message = data?.message || data?.error || 'Bad request - please check your input parameters';
        break;
      case 500:
        message = data?.message || data?.error || 'Internal server error - the service is experiencing issues. Please try again later.';
        break;
      default:
        message = data?.message || data?.error || `HTTP error ${status} - please try again later`;
    }
  }
  // Handle network errors
  else if (error?.code === 'NETWORK_ERROR' || error?.message?.includes('network')) {
    message = 'Network error - please check your internet connection and try again';
  }
  // Handle timeout errors
  else if (error?.code === 'TIMEOUT' || error?.message?.includes('timeout')) {
    message = 'Request timeout - the operation took too long. Please try again.';
  }
  // Handle generic errors
  else {
    message = error?.message || error?.error || String(error);
  }
  
  // Clean up common verbose error patterns
  let cleanedMessage = message;
  
  // Remove long hex strings and technical details
  cleanedMessage = cleanedMessage.replace(/0x[a-fA-F0-9]{64,}/g, 'transaction hash');
  cleanedMessage = cleanedMessage.replace(/0x[a-fA-F0-9]{40,}/g, 'address');
  
  // Clean up MetaMask specific verbose messages
  if (cleanedMessage.includes('MetaMask')) {
    if (cleanedMessage.includes('User denied') || cleanedMessage.includes('User rejected')) {
      return 'Transaction was rejected by user';
    }
    if (cleanedMessage.includes('insufficient funds')) {
      return 'Insufficient funds for transaction';
    }
    if (cleanedMessage.includes('gas')) {
      return 'Gas estimation failed';
    }
    if (cleanedMessage.includes('RPC Error')) {
      return 'Transaction was rejected';
    }
  }
  
  // Clean up common bridge/API errors
  if (cleanedMessage.includes('rate limit')) {
    return 'Rate limit exceeded. Please try again later.';
  }
  if (cleanedMessage.includes('insufficient funds')) {
    return 'Insufficient funds for transaction';
  }
  if (cleanedMessage.includes('gas')) {
    return 'Gas estimation failed';
  }
  
  // Limit message length to prevent UI expansion
  if (cleanedMessage.length > 100) {
    cleanedMessage = cleanedMessage.substring(0, 97) + '...';
  }
  
  return cleanedMessage;
};

export const isRateLimitError = (error: any): boolean => {
  return error?.response?.status === 429 || error?.status === 429;
};

export const isInsufficientFundsError = (error: any): boolean => {
  const message = String(error).toLowerCase();
  return message.includes('insufficient funds') || message.includes('insufficient balance');
};

export const isGasEstimationError = (error: any): boolean => {
  const message = String(error).toLowerCase();
  return message.includes('gas') || message.includes('gas estimation');
};

// New function to handle specific API errors
export const handleApiError = (error: any, context: string = 'API'): string => {
  const cleanedError = cleanErrorMessage(error);
  
  // Add context to the error message
  if (cleanedError.includes('HTTP error') || cleanedError.includes('Internal server error')) {
    return `${cleanedError} (${context})`;
  }
  
  return cleanedError;
};

// Function to check if error is retryable
export const isRetryableError = (error: any): boolean => {
  const status = error?.response?.status || error?.status;
  
  // Retry on server errors and timeouts
  return status >= 500 || 
         status === 429 || 
         error?.code === 'TIMEOUT' || 
         error?.code === 'NETWORK_ERROR';
};
