import { CombinedTransferFlow } from "./CombinedTransferFlow";
import Iridescence from "./Iridescence";
import "./App.css"

function App() {
  return (
    <div style={{ 
      position: "relative", 
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }}>
      {/* Background Silk Animation */}
      <div style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        zIndex: -1,
        pointerEvents: "none"
      }}>
        <Iridescence
          color={[1, 1, 1]}
          mouseReact={true}
          amplitude={0.1}
          speed={1.0}
        />
      </div>

      {/* Content */}
      <div style={{ 
        position: "relative", 
        zIndex: 1,
        width: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "20px"
      }}>
        <CombinedTransferFlow />
      </div>
    </div>
  );
}

export default App;