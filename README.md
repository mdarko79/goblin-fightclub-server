# Goblin Fight Club Server

Backend server for the Fight Club PVP mode in Goblin Card Arena, built with Express and Socket.IO. This server handles matchmaking, game state management, and real-time communication for the Fight Club mode, where players battle using minion-only decks.

## Features
- Real-time matchmaking for 2 players.
- Supports mulligan phase, minion-only gameplay, and turn-based mechanics.
- Handles battle actions: play card, attack, end turn.
- Automatic cleanup of inactive battles (2-minute timeout).
- Health check endpoint (`/health`).

## Tech Stack
- **Node.js**: >=18.0.0
- **Express**: HTTP server
- **Socket.IO**: Real-time communication
- **CORS**: Cross-origin resource sharing for client compatibility

## Prerequisites
- Node.js (>=18.0.0)
- npm
- Client application running on Vercel (e.g., `https://goblingibber.vercel.app`)
- Environment variables configured (see below)

## Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/goblin-fightclub-server.git
   cd goblin-fightclub-server