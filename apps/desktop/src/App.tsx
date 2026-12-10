import { useApp } from "./app-context";
import { Saarthi } from "./components/Saarthi";
import { Home } from "./screens/Home";
import { Memory } from "./screens/Memory";
import { Player } from "./screens/Player";
import { Scenarios } from "./screens/Scenarios";
import { Settings } from "./screens/Settings";
import { Task } from "./screens/Task";
import { Welcome } from "./screens/Welcome";

/** Tiny state-based router: the current Route decides which screen shows. */
function Screen() {
  const { route, learner } = useApp();
  if (route.name !== "welcome" && !learner) return <Welcome />;
  switch (route.name) {
    case "welcome":
      return <Welcome />;
    case "home":
      return <Home />;
    case "scenarios":
      return <Scenarios />;
    case "player":
      return <Player id={route.id} />;
    case "task":
      return <Task id={route.id} startStepIndex={route.startStepIndex} />;
    case "memory":
      return <Memory />;
    case "settings":
      return <Settings />;
  }
}

export function App() {
  return (
    <div className="app-shell">
      <main className="app-main" id="main">
        <Screen />
      </main>
      <Saarthi />
    </div>
  );
}
