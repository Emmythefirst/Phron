import { useEffect, useState } from "react";

export type Route =
  | { name: "landing" }
  | { name: "connect" }
  | { name: "home" }
  | { name: "portfolio" }
  | { name: "token"; mint: string }
  | { name: "options"; mint: string; fraction?: number }
  | { name: "insights" }
  | { name: "rules"; set?: string }
  | { name: "rule"; rule: string }
  | { name: "you" }
  | { name: "email" }
  | { name: "digest"; week?: number };

export function parse(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const seg = path.split("/").filter(Boolean);
  const q = new URLSearchParams(query);
  switch (seg[0]) {
    case "home":
    case "today": return { name: "home" }; // "today" is the old name: bookmarks and emailed links still land here
    case "portfolio":
    case "holdings": return { name: "portfolio" }; // "holdings" is the old name
    case "token": return seg[1] ? { name: "token", mint: seg[1] } : { name: "portfolio" };
    case "options": return seg[1] ? { name: "options", mint: seg[1], fraction: q.get("f") ? Number(q.get("f")) : undefined } : { name: "portfolio" };
    case "insights":
    case "timeline": return { name: "insights" }; // "timeline" is the old name
    case "rules": return seg[1] ? { name: "rule", rule: seg[1] } : { name: "rules", set: q.get("set") ?? undefined };
    case "you": return { name: "you" };
    case "email": return { name: "email" };
    case "digest": return { name: "digest", week: q.get("w") != null ? Number(q.get("w")) : undefined };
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
