import React from 'react';
import type { FitGasResults } from '../types';

interface FitGasResultsProps {
  fitGasResults: FitGasResults;
}

export const FitGasResultsDisplay: React.FC<FitGasResultsProps> = ({ fitGasResults }) => {
  return (
    <div style={{
      marginTop: "12px",
      padding: "16px",
      backgroundColor: "rgba(34, 197, 94, 0.1)",
      borderRadius: "8px",
      border: "1px solid rgba(34, 197, 94, 0.3)",
      fontSize: "13px"
    }}>
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        marginBottom: "12px",
        color: "#059669",
        fontWeight: "600"
      }}>
        ⚡ Fit Gas Results
      </div>
      
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "12px",
        fontSize: "12px"
      }}>
        <div style={{ color: "#059669" }}>
          <strong>Original Amount:</strong><br/>
          {parseFloat(fitGasResults.originalAmount).toFixed(6)} {fitGasResults.tokenSymbol}
        </div>
        <div style={{ color: "#059669" }}>
          <strong>Adjusted Amount:</strong><br/>
          {parseFloat(fitGasResults.adjustedAmount).toFixed(6)} {fitGasResults.tokenSymbol}
        </div>
        <div style={{ color: "#dc2626" }}>
          <strong>Gas Cost:</strong><br/>
          {parseFloat(fitGasResults.gasCost).toFixed(6)} {fitGasResults.tokenSymbol}
        </div>
        <div style={{ color: "#f59e0b" }}>
          <strong>Bridge Fee:</strong><br/>
          {parseFloat(fitGasResults.bridgeFee).toFixed(6)} {fitGasResults.tokenSymbol}
        </div>
      </div>
      
      <div style={{
        marginTop: "12px",
        padding: "8px 12px",
        backgroundColor: "rgba(34, 197, 94, 0.2)",
        borderRadius: "6px",
        color: "#059669",
        fontSize: "11px",
        textAlign: "center",
        fontWeight: "500"
      }}>
        💡 Amount adjusted to cover transaction costs
      </div>
    </div>
  );
};
