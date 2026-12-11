import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AppProvider } from "./app-context";
import { configureUpdates } from "./native/update-service";
import { createRuntime } from "./native/runtime";
import { WebSpeechSpeaker } from "./services/speech";
import "./styles.css";

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing");

// Inside the desktop shell the runtime talks to Rust; in a browser it is the practice-only runtime.
const runtime = await createRuntime();
configureUpdates(runtime);

createRoot(container).render(
  <AppProvider store={runtime.store} runtime={runtime} speaker={new WebSpeechSpeaker()}>
    <App />
  </AppProvider>,
);
