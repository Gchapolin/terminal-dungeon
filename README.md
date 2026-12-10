# Terminal Dungeon

> A Munchkin-inspired multiplayer card game: the host opens the room in the terminal, and everyone else plays in the browser

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)

## About this version

This is a modified version of [Terminal Dungeon](https://github.com/hitoshyamamoto/terminal-dungeon), created by [hitoshyamamoto](https://github.com/hitoshyamamoto). The base comes from the original project: the local network, password-protected rooms, room discovery and reconnection. On top of it, this version changed the rules, the cards and the way to play:

- **Classes:** 10 classes as Door cards (Warrior, Knight, Thief, Bard, Ranger, Hunter, Wizard, Warlock, Cleric and Shaman), each with its own ability (`hab` command).
- **Equipment sheet:** 7 slots (head, body, feet, two hands and two accessories). Two-handed weapons take both hands, and an item that fits the class gives +1.
- **Risky combat:** when a monster appears, the other players can hinder, help or pass. Ties and fleeing are decided by a d20 against the monster's d20, and losing costs levels or even your life.
- **Illustrated cards:** 100 pixel-art illustrations, with the full-size card at the Door, smaller cards in the hand and in fights, and the d20 drawn on screen.
- **The Mestre:** a narrator that tells what happens at the table.
- **Portuguese and English:** the game was translated to Portuguese, and commands work in both languages, with Tab completion.
- **Action menu:** press Enter on an empty line to see what you can do right now, on your turn or while you wait, and pick it with its number or the arrows.
- **Online play:** `npm run online` puts the match behind a link, and each friend plays in the browser, phones included.

<p align="center">
  <img src="docs/img/carta-grande.png" alt="Full-size Ancient Dragon card, as shown when the Door is opened" width="360">
</p>

<p align="center">
  <img src="docs/img/mao.png" alt="Cards in hand: Vampire, Long Sword +7, Wizard and Curse of Weakness" width="720">
</p>

---

## Quick Start

```bash
# Install dependencies
npm install

# Build
npm run build

# Terminal 1: Start server/host
npm run server

# Terminal 2: Start client/player
npm run client
```

**[Full Installation Guide](docs/INSTALL.md)** | **[5-Minute Quickstart](docs/QUICKSTART.md)** | **[Português](README_PT.md)**

---

## Play online in the browser

With `ttyd` and `cloudflared` installed (`brew install ttyd cloudflared`), one command starts everything:

```bash
npm run online
```

It creates the room, serves the game as a web page and prints the link and the room password. Each friend opens the link in any browser and types a name and the password. Whoever joins first types `start` once everyone is in. Ctrl-C stops everything; the link changes every time.

---

## What is Terminal Dungeon?

A **text-only multiplayer card game** for 2-6 players, on LAN or online in the browser:
- **38 CLI commands** - No GUI, pure terminal interface
- **Auto-discovery** - Find games on your network automatically
- **124 cards** (100 different) - Complete deck system with 3 progression tiers
- **Password-protected lobbies** - Private games
- **Munchkin-style gameplay** - Battle monsters, collect loot, reach Level 15

---

## Features

| Feature | Description |
|---------|-------------|
| **CLI-Only** | All actions via text commands, no keyboard shortcuts |
| **LAN Multiplayer** | UDP auto-discovery + TCP synchronized gameplay |
| **Multiple Lobbies** | Password-protected games on the same network |
| **Modular Decks** | YAML-based card definitions with schema validation |
| **Tier Progression** | Unlock stronger cards as you level up |
| **Server-Authoritative** | Robust FSM-based rules engine |
| **Reconnection** | Automatic state resync if disconnected |

---

## Gameplay

**Objective:** Be the first to reach **Level 15**!

**Your Turn:**
1. **Open Door** - Reveal a Monster, Curse, or Event
2. **Fight or Flee** - Battle monsters to gain levels and loot
3. **Loot** - Draw treasure if you didn't fight
4. **End Turn** - Discard down to 5 cards

**Power = Your Level + Item Bonuses**

[Complete Rules](docs/ABOUT_GAME/rules.md) | [All Commands](docs/ABOUT_GAME/commands.md)

---

## Documentation

| Document | Description |
|----------|-------------|
| **[START_HERE.md](docs/START_HERE.md)** | New user guide - start here! |
| **[QUICKSTART.md](docs/QUICKSTART.md)** | Get playing |
| **[INSTALL.md](docs/INSTALL.md)** | Detailed installation instructions |
| **[TESTING_GUIDE.md](docs/TESTING_GUIDE.md)** | Automated testing & simulation |
| **[LAN_SETUP_GUIDE.md](docs/LAN_SETUP_GUIDE.md)** | Network configuration & troubleshooting |
| **[PROJECT_SUMMARY.md](docs/PROJECT_SUMMARY.md)** | Technical overview & architecture |
| **[CONTRIBUTING.md](CONTRIBUTING.md)** | How to contribute |

### Game Documentation

- [Commands Reference](docs/ABOUT_GAME/commands.md) - All 38 commands explained
- [Game Rules](docs/ABOUT_GAME/rules.md) - Complete gameplay rules
- [Networking Guide](docs/ABOUT_GAME/networking.md) - LAN setup & firewall
- [Protocol Spec](docs/ABOUT_GAME/protocol.md) - Network protocol details
- [Card Interactions](docs/ABOUT_GAME/card_interactions.md) - Card mechanics & effects

---

## Commands Cheat Sheet

```bash
# Lobby
list                  # List available games
join <code>           # Join a lobby (4-char code)
create <name>         # Create a lobby (host)
start                 # Start game (host, 2-6 players)

# Gameplay
open                  # Open a door
fight                 # Fight monster
flee                  # Attempt to flee (d20 against the monster's d20)
loot                  # Draw treasure
end                   # End your turn

# Items & Cards
hand                  # View your hand
equip <id>            # Equip item
levelup               # Use "Go Up a Level" card
view all              # See everything

# Help
help                  # Show all commands
rules                 # Quick rules summary
status                # Your level and power
```

---

## Development

```bash
# Run automated tests
npm run test:complete

# Run game simulator
npm run test:simulate

# Validate decks
npm run deckcheck

# Lint code
npm run lint
```

---

## Tech Stack

- **Runtime:** Node.js 18+ with TypeScript
- **Networking:** Native TCP (`net`) and UDP (`dgram`)
- **Validation:** Zod schemas
- **Data Format:** YAML decks (js-yaml)
- **Logging:** Pino

---

## Network Ports

- **UDP 9999** - Lobby discovery (beacons every 2s)
- **TCP 4000+** - Game protocol (JSON-per-line)

Make sure these ports are open in your firewall for multiplayer!

---

## Project Structure

```
terminal-dungeon/
├── client/           # Client implementation
├── server/           # Server implementation
├── shared/           # Shared code & types
├── decks/            # YAML card definitions
├── docs/             # Documentation
└── scripts/          # Utilities & tests
```

---

## Credits and license

- **Original game:** [Terminal Dungeon](https://github.com/hitoshyamamoto/terminal-dungeon), by [hitoshyamamoto](https://github.com/hitoshyamamoto).
- **This version:** classes, equipment sheet, new combat, illustrated cards, the Mestre, Portuguese translation and online play, by [Gchapolin](https://github.com/Gchapolin).

This version keeps the original's [MIT license](LICENSE), and the original project's copyright notice stays in the LICENSE file.

---

## Status

**100% Complete** - All requirements implemented and tested!

---

**Ready to play?** Check out **[START_HERE.md](docs/START_HERE.md)** to get started!
