// Attribution per CoinGecko's guide (brand.coingecko.com/resources/attribution-guide), read 2026-12-10:
// - text option "Powered by CoinGecko API" linking to https://www.coingecko.com/en/api/ is explicitly allowed
// - place it visibly, next to the data (above or below), without overloading a page
// - optional UTM on the link: ?utm_source=[projectname]&utm_medium=referral
// - never credit CoinGecko for another provider's data; never imply partnership or endorsement
// - do not modify the official logo (the frontend uses the logo from CoinGecko's Brand Kit, if at all)

const UTM = "?utm_source=phron&utm_medium=referral";

export const ATTRIBUTION = {
  /** shown next to prices, balances, holder data and history (all from the CoinGecko API) */
  data: {
    prefix: "Powered by",
    label: "CoinGecko API",
    url: `https://www.coingecko.com/en/api/${UTM}`,
    plainText: "Powered by CoinGecko API",
  },
  /** shown next to exit values and swap previews (not CoinGecko data) */
  quotes: {
    prefix: "Swap quotes from",
    label: "Jupiter",
    url: "https://jup.ag",
    plainText: "Swap quotes from Jupiter",
  },
  disclaimer: "Phron reports on your own wallet and your own rules. It is not financial advice.",
} as const;
