import { useEffect, useState } from "react";

export type Route =
  | { name: "landing" }
  | { name: "connect" }
  | { name: "home" }
  | { name: "holdings" }
  | { name: "token"; mint: string }
  | { name: "options"; mint: string; fraction?: number }
  | { name: "timeline" }
  | { name: "rules" }
  | { name: "email" }
  | { name: "digest" };

export function parse(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const seg = path.split("/").filter(Boolean);
  const q = new URLSearchParams(query);
  switch (seg[0]) {
    case "home":
    case "today": return { name: "home" }; // "today" is the old name: bookmarks and emailed links still land here
    case "holdings": return { name: "holdings" };
    case "token": return seg[1] ? { name: "token", mint: seg[1] } : { name: "holdings" };
    case "options": return seg[1] ? { name: "options", mint: seg[1], fraction: q.get("f") ? Number(q.get("f")) : undefined } : { name: "holdings" };
    case "timeline": return { name: "timeline" };
    case "rules": return { name: "rules" };
    case "email": return { name: "email" };
    case "digest": return { name: "digest" };
    case "connect": return { name: "connect" };
    default: return { name: "landing" };
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function go(path: string) {
  window.location.hash = path.startsWith("#") ? path : `#${path}`;
}
