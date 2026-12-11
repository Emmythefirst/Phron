# Phron: working rules

Phron is a weekly wallet check-up for casual Solana holders. It never says what to buy or sell. See README.md for the product and `.env.example` for config.

## Hard rules
- Never commit or print API keys. The CoinGecko key stays server-side.
- `progress.md` is local only and is never committed or pushed.
- Never add `Co-Authored-By` or "Generated with Claude Code" lines to commits or PRs.
- Do not commit or push unless asked.
- Run `cd web && npm run build` before any push (the dev server hides CSS errors).

## Design system (desktop first)
- Type: Inter for UI, Geist Mono for numbers and addresses. Ink `#111`, blue `#0070E0`, pill tab bar.
- Numbers use tabular figures. Never invent data; labelled illustrations only.

## Anti-slop ban list (applies to every UI session)
Do not use or add:
- Purple or blue-to-purple gradients.
- The "three feature cards in a row" layout.
- Eyebrow text (small uppercase label above a heading).
- Pulse or "live" dot icons used as decoration.
- Glowing text or neon glows.
- Emojis in the UI.
- Lucide (or any) icon spam: an icon on every line or card.
- Fake hero dashboards or invented stats.
- Walls of text. Plain, short copy.
- Fake names or testimonials ("Sarah Chen", "Marcus Chen", etc.).
