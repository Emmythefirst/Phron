import { Screen, TabBar, Toast } from "./components/ui";
import { useRoute } from "./router";
import Connect from "./screens/Connect";
import Today from "./screens/Today";
import Holdings from "./screens/Holdings";
import TokenDetail from "./screens/TokenDetail";
import Options from "./screens/Options";
import Timeline from "./screens/Timeline";
import RulesScreen from "./screens/Rules";
import EmailScreen from "./screens/Email";
import Digest from "./screens/Digest";
import Landing from "./screens/Landing";
import { lazy, Suspense } from "react";
import { useStore } from "./store";
const DataToggle = import.meta.env.DEV ? lazy(() => import("./dev/DataToggle")) : null;

export default function App() {
  const route = useRoute();
  const { address, toast, say } = useStore();
  if (import.meta.env.DEV) (window as unknown as { __phronSay?: (m: string) => void }).__phronSay = say; // dev-only test handle
  const dev = DataToggle ? <Suspense fallback={null}><DataToggle /></Suspense> : null;
  if (route.name === "landing") return <><Landing />{dev}<Toast text={toast} /></>;
  const screen = !address || route.name === "connect" ? "connect" : route.name;
  return (
    <div className="app">
      <Screen name={route.name === "token" || route.name === "options" ? `${route.name}` : screen} key={route.name === "token" || route.name === "options" ? `${route.name}/${route.mint}` : screen}>
        {screen === "connect" && <Connect />}
        {screen === "today" && <Today />}
        {screen === "holdings" && <Holdings />}
        {route.name === "token" && address && <TokenDetail mint={route.mint} />}
        {route.name === "options" && address && <Options mint={route.mint} />}
        {screen === "timeline" && <Timeline />}
        {screen === "rules" && <RulesScreen />}
        {screen === "email" && <EmailScreen />}
        {screen === "digest" && <Digest />}
      </Screen>
      {address && screen !== "connect" && <TabBar route={route} />}
      {dev}
      <Toast text={toast} />
    </div>
  );
}
