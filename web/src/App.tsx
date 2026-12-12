import { Screen, TabBar, Toast } from "./components/ui";
import { useRoute } from "./router";
import Connect from "./screens/Connect";
import Home from "./screens/Home";
import Portfolio from "./screens/Portfolio";
import TokenDetail from "./screens/TokenDetail";
import Options from "./screens/Options";
import Insights from "./screens/Insights";
import RuleDetail from "./screens/RuleDetail";
import You from "./screens/You";
import RulesScreen from "./screens/Rules";
import EmailScreen from "./screens/Email";
import Digest from "./screens/Digest";
import Landing from "./screens/Landing";
import Prompts from "./components/Prompts";
import { Shell } from "./components/Shell";
import { Boundary } from "./components/Boundary";
import { lazy, Suspense } from "react";
import { useStore } from "./store";
import { applyTheme, useTheme } from "./hooks";
import { useEffect, useLayoutEffect } from "react";
import redesign from "./redesign.css?inline";
const DataToggle = import.meta.env.DEV ? lazy(() => import("./dev/DataToggle")) : null;

export default function App() {
  const route = useRoute();
  const { address, toast, say } = useStore();
  const theme = useTheme();
  // one theme for the whole site, the landing page included
  useEffect(() => { applyTheme(theme.resolved); }, [theme.resolved]);
  // the app has its own styles on top of the shared ones; the landing page must not get them
  const onLanding = route.name === "landing";
  useLayoutEffect(() => {
    if (onLanding) return;
    const el = document.createElement("style");
    el.textContent = redesign;
    document.head.appendChild(el);
    return () => el.remove();
  }, [onLanding]);
  if (import.meta.env.DEV) (window as unknown as { __phronSay?: (m: string) => void }).__phronSay = say; // dev-only test handle
  const dev = DataToggle ? <Suspense fallback={null}><DataToggle /></Suspense> : null;
  if (route.name === "landing") return <><Landing />{dev}<Toast text={toast} /></>;
  const screen = !address || route.name === "connect" ? "connect" : route.name;
  const app = route.name === "connect" || !address;
  const screens = (
    <>
      <Boundary resetKey={window.location.hash}>
        <Screen name={route.name === "token" || route.name === "options" ? `${route.name}` : screen} key={route.name === "token" || route.name === "options" ? `${route.name}/${route.mint}` : screen}>
          {screen === "connect" && <Connect />}
          {screen === "home" && <Home />}
          {screen === "portfolio" && <Portfolio />}
          {route.name === "token" && address && <TokenDetail mint={route.mint} />}
          {route.name === "options" && address && <Options mint={route.mint} />}
          {screen === "insights" && <Insights />}
          {route.name === "rule" && address && <RuleDetail rule={route.rule} />}
          {screen === "you" && <You />}
          {screen === "rules" && <RulesScreen shared={route.name === "rules" ? route.set : undefined} />}
          {screen === "email" && <EmailScreen />}
          {screen === "digest" && <Digest week={route.name === "digest" ? route.week : undefined} />}
        </Screen>
      </Boundary>
      {address && screen !== "connect" && <TabBar route={route} />}
      {address && screen !== "connect" && <Prompts route={route} />}
      {dev}
      <Toast text={toast} />
    </>
  );
  // the connect screen stands alone; every other screen sits in the frame with the sidebar
  return app ? <div className="app solo">{screens}</div> : <Shell route={route}>{screens}</Shell>;
}
