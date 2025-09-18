import React from 'react';
import type { Chain, Token } from '../types';
import { AXELAR_CHAIN_ID } from '../constants';

interface ProgressStepsProps {
  currentStep: number;
  selectedChain: Chain | null;
  selectedToken: Token | null;
  selectedIbcToken: Token | null;
  transferDirection?: 'to-blockx' | 'from-blockx';
}

export const ProgressSteps: React.FC<ProgressStepsProps> = ({
  currentStep,
  selectedChain,
  selectedToken,
  selectedIbcToken,
  transferDirection = 'to-blockx'
}) => {
  const getProgressSteps = () => {
    // Different steps based on transfer direction and chain type
    let steps: string[] = [];
    
    if (transferDirection === 'from-blockx') {
      // Reverse flow: BlockX → Axelar → Destination (simplified)
      if (selectedChain?.chainId === AXELAR_CHAIN_ID) {
        // Special case: BlockX → Axelar (direct IBC transfer)
        steps = [
          "Select Token",
          `${selectedToken?.symbol || 'Token'} → Axelar (IBC Transfer)`,
          "Complete"
        ];
      } else {
        // Regular case: BlockX → Axelar → Destination
        steps = [
          "Select Destination Chain & Token",
          `${selectedToken?.symbol || 'Token'} → Axelar (IBC Transfer)`,
          `Axelar → ${selectedChain?.name || 'Destination'} (Direct Bridge)`,
          "Complete"
        ];
      }
    } else if (selectedChain?.chainId === AXELAR_CHAIN_ID) {
      // Axelar source chain - direct IBC transfer
      steps = [
        "Select Source Chain & Token",
        "Check Balance & Gas Fees",
        `${selectedToken?.symbol || 'Token'} → BlockX (IBC)`,
        "Complete"
      ];
    } else {
      // Non-Axelar source chain - bridge then IBC
      steps = [
        "Select Source Chain & Token",
        "Source Chain → Axelar AXL",
        `AXL → ${selectedIbcToken?.symbol || 'Token'} on Axelar`,
        `${selectedIbcToken?.symbol || 'Token'} → BlockX (IBC)`,
        "Complete"
      ];
    }
    
    return steps.map((step, index) => (
      <div key={index} style={{
        display: "flex",
        alignItems: "center",
        marginBottom: "8px",
        opacity: index <= currentStep ? 1 : 0.5
      }}>
        <div style={{
          width: "24px",
          height: "24px",
          borderRadius: "50%",
          backgroundColor: index < currentStep ? "#22c55e" : index === currentStep ? "#f59e0b" : "#e5e7eb",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginRight: "12px",
          fontSize: "12px",
          color: "white",
          fontWeight: "bold"
        }}>
          {index < currentStep ? "✓" : index === currentStep ? "●" : index + 1}
        </div>
        <span style={{
          color: index <= currentStep ? "#1a1a1a" : "#9ca3af",
          fontSize: "14px",
          fontWeight: "400"
        }}>
          {step}
        </span>
      </div>
    ));
  };

  return (
    <div style={{
      backgroundColor: "rgba(255, 255, 255, 0.3)",
      backdropFilter: "blur(25px)",
      WebkitBackdropFilter: "blur(25px)",
      padding: "20px",
      borderRadius: "8px",
      marginBottom: "20px",
      fontSize: "13px",
      color: "#4a4a4a",
      border: "1px solid rgba(255, 255, 255, 0.4)",
      fontWeight: "400"
    }}>
      <strong>Progress Steps:</strong>
      <div style={{ marginTop: "12px" }}>
        {getProgressSteps()}
      </div>
    </div>
  );
};
