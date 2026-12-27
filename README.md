# Amusement Park (online playtest)

A 2 to 4 player prototype built on [@noble/bg-engine](../noble-bg-engine), set up the same way as Zia. Server game id: `amusement-park`.

- `src/data/gameConfig.ts`: every tunable number, including all ride data. Change balance here.
- `src/logic/`: rules, shared by the client and the server bundle. `park.ts` is geometry and scoring, `game.ts` is turns, auctions and the Grand Opening, `bot.ts` is the solo opponent.
- `src/views/GameView.vue` and `src/components/`: the interface.

## Run it

Needs `noble-bg-engine` checked out next to this folder.

```bash
cd ../noble-bg-engine && npm start   # builds and serves on port 8000
npm install && npm run dev           # in this folder
```

In the lobby, "Fill with Bots" adds a bot opponent. Rebuild and restart the server after changing `src/logic` or `src/data`. Tests: `npm test`.

## Rules decided after the brief

- Installing a won ride is an action. It costs the ride's install weeks and can wait as long as you like.
- With 3 or 4 players there are more copies of each new ride, more lots (used rides repeat), and no Scrap Dealer unless the host turns it on. Bids are hidden at every player count.
- Nominations go around the table in seat order.
- Cash isn't shown to opponents, but every change to it is public in the log.
- If ratings are tied, whoever reached the quarter line last nominates first.
- Rides beside a finished ride count for quirks even if that neighbour is closed.
- Path squares can go on any empty unlocked square and never move. A path reaches the gate by covering a gate square.

When a game ends, any player can download a JSON log of every action, bid and Dealer card.
