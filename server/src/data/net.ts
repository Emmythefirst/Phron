import dns from "node:dns";
import { Agent, fetch as undiciFetch } from "undici";

// Prefer IPv4: some hosts (e.g. WSL) have no IPv6 route but resolve AAAA records first.
dns.setDefaultResultOrder("ipv4first");

const fallback = new dns.promises.Resolver();
fallback.setServers(["1.1.1.1", "8.8.8.8"]);

/**
 * fetch() that survives a broken system resolver: if the normal lookup yields no IPv4 address
 * it asks public DNS directly. Used for the CoinGecko API, the one host the whole product depends on.
 */
const agent = new Agent({
  connect: {
    lookup(hostname: string, options: any, cb: any) {
      const done = (address: string) => (options?.all ? cb(null, [{ address, family: 4 }]) : cb(null, address, 4));
      dns.lookup(hostname, { family: 4 }, (err, address) => {
        if (!err && address) return done(address);
        fallback.resolve4(hostname).then((a) => (a[0] ? done(a[0]) : cb(err ?? new Error("no address"))), (e) => cb(e));
      });
    },
  },
});

export const resilientFetch = (url: URL | string, init: Record<string, unknown> = {}) =>
  undiciFetch(url as any, { ...init, dispatcher: agent } as any);
