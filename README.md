# Turnstile (online playtest)

An amusement park board game: a 2 to 4 player prototype (5 is experimental) built on [@noble/bg-engine](../noble-bg-engine), set up the same way as Zia. The repo, address and server game id keep the working title, `amusement-park`: changing the id would break running games.

- `src/data/gameConfig.ts`: every tunable number, including all ride data. Change balance here.
- `src/logic/`: rules, shared by the client and the server bundle. `park.ts` is geometry and ratings, `guests.ts` is seating, preview days and visions, `game.ts` is turns, auctions and the Grand Opening, `bot.ts` is the solo opponent.
- `src/views/GameView.vue` and `src/components/`: the interface.

## Run it

Needs `noble-bg-engine` checked out next to this folder.

```bash
cd ../noble-bg-engine && npm start   # builds and serves on port 8000
npm install && npm run dev           # in this folder
```

In the lobby, "Fill with Bots" adds bot opponents, each with its own building style (`BOT_STYLES` in `bot.ts`). Bots run in the browser of whoever added them. Rebuild and restart the server after changing `src/logic` or `src/data`. Tests: `npm test`.

## Rules

The game follows the rulebook, draft 14 (52 weeks). `CONFIG.rules` holds the last draft that changed how the game plays: raise it whenever a change would break matches in progress, and those matches will say they can't be continued.

Five players and the Old Fairground map belong to an expansion in the rulebook, but both are still available here.

Five more maps are optional (City Block, Two Gates, Hillside, Lakeside and Old Fairground), each rated 1 to 4 for complexity: turn on "Choose park maps" when creating a game. The last player in turn order picks first, and there is only one of each map except the standard one. Maps live in `MAPS` in `gameConfig.ts`.

Where the rulebook leaves room, the online version does this:

- After one action, you go straight into a new turn if you're still furthest back. Otherwise you can do a second, different action or end your turn.
- Street performers, the Celebrity guest and the Food festival work on their own at the Grand Opening.
- Preview days seat your guests for the most money automatically. Nothing else is at stake.
- Everyone seats their guests at the same time on opening morning.
- Walk-ins and wanderers move on their own. You only choose when a waiting guest could go to more than one rival.
- Money from a bonus circle arrives after you pay for the build that covers it.
- Placing a used ride over one of yours replaces it. There's no separate step.
- A used ride you can't place has no effect.
- Cash is hidden from opponents until the gates open at the start of the Grand Opening, but every public change to it is in the log.

When a game ends, any player can download a JSON log of every action, bid and Dealer card.
