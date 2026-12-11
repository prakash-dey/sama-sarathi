import { useApp } from "./app-context";
import { Saarthi } from "./components/Saarthi";
import { Demo } from "./screens/Demo";
import { Home } from "./screens/Home";
import { Intro } from "./screens/Intro";
import { Learned } from "./screens/Learned";
import { Memory } from "./screens/Memory";
import { Player } from "./screens/Player";
import { Quiz } from "./screens/Quiz";
import { Scenarios } from "./screens/Scenarios";
import { Settings } from "./screens/Settings";
import { Task } from "./screens/Task";
import { Welcome } from "./screens/Welcome";

/** Tiny state-based router: the current Route decides which screen shows. */
function Screen() {
  const { route, learner } = useApp();
  if (route.name !== "welcome" && route.name !== "demo" && !learner) return <Welcome />;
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
    case "intro":
      return <Intro />;
    case "quiz":
      return <Quiz key={route.quizId} quizId={route.quizId} firstRun={route.firstRun === true} />;
    case "learned":
      return <Learned />;
    case "demo":
      return <Demo />;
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
