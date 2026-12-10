import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProvider } from "./app-context";
import { LocalLearnerStore } from "./services/store";
import { WebSpeechSpeaker } from "./services/speech";
import "./styles.css";

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing");

createRoot(container).render(
  <AppProvider store={new LocalLearnerStore()} speaker={new WebSpeechSpeaker()}>
    <App />
  </AppProvider>,
);
