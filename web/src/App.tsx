import { TabBar } from "./components/ui";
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
import { useStore } from "./store";

export default function App() {
  const route = useRoute();
  const { address, toast } = useStore();
  if (route.name === "landing") return <><Landing />{toast && <div className="toast" role="status">{toast}</div>}</>;
  const screen = !address || route.name === "connect" ? "connect" : route.name;
  return (
    <div className="app">
      {screen === "connect" && <Connect />}
      {screen === "today" && <Today />}
      {screen === "holdings" && <Holdings />}
      {route.name === "token" && address && <TokenDetail mint={route.mint} />}
      {route.name === "options" && address && <Options mint={route.mint} />}
      {screen === "timeline" && <Timeline />}
      {screen === "rules" && <RulesScreen />}
      {screen === "email" && <EmailScreen />}
      {screen === "digest" && <Digest />}
      {address && screen !== "connect" && <TabBar route={route} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
