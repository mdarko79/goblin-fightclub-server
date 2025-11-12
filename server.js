const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [
      'http://localhost:3000',
      'https://goblingibber.com',
      'https://www.goblingibber.com',
      'https://goblingibber.vercel.app',
    ],
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.use(cors({
  origin: [
    'http://localhost:3000',
    'https://goblingibber.com',
    'https://www.goblingibber.com',
    'https://goblingibber.vercel.app',
  ],
  methods: ['GET', 'POST'],
  credentials: true,
}));
app.use(express.json());
app.use(express.static('public'));

const waitingPlayers = [];
const battles = {};

// === ETAP 1: KLASY BOHATERÓW ===
const HeroClass = {
  MAGE: 'MAGE',
  WARRIOR: 'WARRIOR',
  ROGUE: 'ROGUE',
  PRIEST: 'PRIEST',
  HUNTER: 'HUNTER',
  DRUID: 'DRUID',
  WARLOCK: 'WARLOCK',
  SHAMAN: 'SHAMAN',
  PALADIN: 'PALADIN',
  DEMONHUNTER: 'DEMONHUNTER'
};

const HERO_POWERS = {
  [HeroClass.MAGE]: { name: 'Fireblast', cost: 2, effect: (state, isPlayer) => dealHeroDamage(state, !isPlayer, 1), icon: '🔥' },
  [HeroClass.WARRIOR]: { name: 'Armor Up!', cost: 2, effect: (state, isPlayer) => ({ ...state, [isPlayer ? 'playerArmor' : 'opponentArmor']: (state[isPlayer ? 'playerArmor' : 'opponentArmor'] || 0) + 2 }), icon: '🛡️' },
  [HeroClass.ROGUE]: { name: 'Dagger Mastery', cost: 2, effect: (state, isPlayer) => drawCards(state, isPlayer ? 'player' : 'opponent', 1), icon: '🗡️' },
  [HeroClass.PRIEST]: { name: 'Lesser Heal', cost: 2, effect: (state, isPlayer) => healHero(state, isPlayer, 2), icon: '❤️' },
  [HeroClass.HUNTER]: { name: 'Steady Shot', cost: 2, effect: (state, isPlayer) => dealHeroDamage(state, !isPlayer, 2), icon: '🎯' },
  [HeroClass.DRUID]: { name: 'Shapeshift', cost: 2, effect: (state, isPlayer) => ({ ...state, [isPlayer ? 'playerTempAttack' : 'opponentTempAttack']: (state[isPlayer ? 'playerTempAttack' : 'opponentTempAttack'] || 0) + 1, [isPlayer ? 'playerCanAttack' : 'opponentCanAttack']: true }), icon: '🍃' },
  [HeroClass.WARLOCK]: { name: 'Life Tap', cost: 2, effect: (state, isPlayer) => drawCards(dealHeroDamage(state, isPlayer, 2), isPlayer ? 'player' : 'opponent', 1), icon: '💉' },
  [HeroClass.SHAMAN]: { name: 'Totemic Call', cost: 2, effect: (state, isPlayer) => summonTotem(state, isPlayer), icon: '🪓' },
  [HeroClass.PALADIN]: { name: 'Reinforce', cost: 2, effect: (state, isPlayer) => summonSilverHand(state, isPlayer), icon: '🔨' },
  [HeroClass.DEMONHUNTER]: { name: 'Demon Claws', cost: 2, effect: (state, isPlayer) => ({ ...state, [isPlayer ? 'playerTempAttack' : 'opponentTempAttack']: (state[isPlayer ? 'playerTempAttack' : 'opponentTempAttack'] || 0) + 1, [isPlayer ? 'playerCanAttack' : 'opponentCanAttack']: true }), icon: '🦇' },
};

// === ETAP 1: PLEMIONA (TRIBES) ===
const Tribe = {
  GOBLIN: 'GOBLIN',
  DEMON: 'DEMON',
  MECH: 'MECH',
  BEAST: 'BEAST',
  NONE: 'NONE'
};

// === ROZSZERZONE KEYWORDS ===
const Keyword = [
  'battlecry',
  'deathrattle',
  'taunt',
  'charge',
  'divine-shield',
  'discover',
  'windfury',
  'lifesteal',
  'silence',
  'freeze',
  'secret'
];

// ---- Special cards (updated with tribes and new keywords) ----
const specialCards = {
  'fire-imp': {
    id: 'fire-imp',
    gibberish: 'Fire Imp',
    audioUrl: '/sounds/fire-imp.mp3',
    imageUrl: '/images/fire-imp.png',
    stats: { cringe: 30, chaos: 30, iq: 20 },
    kind: 'minion',
    keywords: ['battlecry'],
    tribe: Tribe.DEMON,
  },
  'boom-bot': {
    id: 'boom-bot',
    gibberish: 'Boom Bot',
    audioUrl: '/sounds/boom-bot.mp3',
    imageUrl: '/images/boom-bot.png',
    stats: { cringe: 20, chaos: 20, iq: 10 },
    kind: 'minion',
    keywords: ['deathrattle'],
    tribe: Tribe.MECH,
  },
  'fireball': {
    id: 'fireball',
    gibberish: 'Fireball',
    audioUrl: '/sounds/fireball.mp3',
    imageUrl: '/images/fireball.png',
    stats: { cringe: 40, chaos: 40, iq: 30 },
    kind: 'spell',
    tribe: Tribe.NONE,
  },
  'taunt-goblin': {
    id: 'taunt-goblin',
    gibberish: 'Taunt Goblin',
    imageUrl: '/images/taunt-goblin.png',
    stats: { cringe: 40, chaos: 20, iq: 20 },
    kind: 'minion',
    keywords: ['taunt'],
    tribe: Tribe.GOBLIN,
  },
  'charge-goblin': {
    id: 'charge-goblin',
    gibberish: 'Charge Goblin',
    imageUrl: '/images/charge-goblin.png',
    stats: { cringe: 25, chaos: 35, iq: 15 },
    kind: 'minion',
    keywords: ['charge'],
    tribe: Tribe.GOBLIN,
  },
  'shield-goblin': {
    id: 'shield-goblin',
    gibberish: 'Shield Goblin',
    imageUrl: '/images/shield-goblin.png',
    stats: { cringe: 30, chaos: 25, iq: 25 },
    kind: 'minion',
    keywords: ['divine-shield'],
    tribe: Tribe.GOBLIN,
  },
  'discover-scroll': {
    id: 'discover-scroll',
    gibberish: 'Discover Scroll',
    imageUrl: '/images/discover-scroll.png',
    stats: { cringe: 10, chaos: 20, iq: 10 },
    kind: 'spell',
    keywords: ['discover'],
    tribe: Tribe.NONE,
  },
  // New cards
  'windfury-harpy': {
    id: 'windfury-harpy',
    gibberish: 'Windfury Harpy',
    imageUrl: '/images/windfury-harpy.png',
    stats: { cringe: 30, chaos: 30, iq: 20 },
    kind: 'minion',
    keywords: ['windfury'],
    tribe: Tribe.BEAST,
  },
  'lifesteal-vampire': {
    id: 'lifesteal-vampire',
    gibberish: 'Lifesteal Vampire',
    imageUrl: '/images/lifesteal-vampire.png',
    stats: { cringe: 35, chaos: 35, iq: 25 },
    kind: 'minion',
    keywords: ['lifesteal'],
    tribe: Tribe.DEMON,
  },
  'silence-priest': {
    id: 'silence-priest',
    gibberish: 'Silence Priest',
    imageUrl: '/images/silence-priest.png',
    stats: { cringe: 25, chaos: 20, iq: 30 },
    kind: 'minion',
    keywords: ['battlecry', 'silence'],
    tribe: Tribe.NONE,
  },
  'frost-nova': {
    id: 'frost-nova',
    gibberish: 'Frost Nova',
    imageUrl: '/images/frost-nova.png',
    stats: { cringe: 30, chaos: 40, iq: 30 },
    kind: 'spell',
    keywords: ['freeze'],
    tribe: Tribe.NONE,
  },
  'ice-barrier': {
    id: 'ice-barrier',
    gibberish: 'Ice Barrier',
    imageUrl: '/images/ice-barrier.png',
    stats: { cringe: 20, chaos: 30, iq: 40 },
    kind: 'spell',
    keywords: ['secret'],
    tribe: Tribe.NONE,
  },
};

// === FUNKCJE POMOCNICZE (aligned with client) ===
function dealHeroDamage(state, isPlayer, damage) {
  const armorKey = isPlayer ? 'playerArmor' : 'opponentArmor';
  const hpKey = isPlayer ? 'playerHp' : 'opponentHp';
  const armor = state[armorKey] || 0;
  const hp = state[hpKey] || 30;

  let remaining = damage;
  const newArmor = Math.max(0, armor - remaining);
  remaining = Math.max(0, remaining - armor);
  const newHp = Math.max(0, hp - remaining);

  const msg = `${isPlayer ? 'Player' : 'Opponent'} takes ${damage} damage!`;

  return {
    ...state,
    [armorKey]: newArmor,
    [hpKey]: newHp,
    log: [...(state.log || []), msg],
  };
}

function healHero(state, isPlayer, amount) {
  const hpKey = isPlayer ? 'playerHp' : 'opponentHp';
  const maxHp = 30;
  const currentHp = state[hpKey] || 0;
  const newHp = Math.min(maxHp, currentHp + amount);
  const msg = `${isPlayer ? 'Player' : 'Opponent'} heals for ${amount}!`;
  return { ...state, [hpKey]: newHp, log: [...(state.log || []), msg] };
}

function drawCards(state, side, count) {
  const msg = `${side} draws ${count} cards`;
  return { ...state, log: [...(state.log || []), msg] };
}

function summonTotem(state, isPlayer) {
  const msg = `${isPlayer ? 'Player' : 'Opponent'} summons Totem`;
  return { ...state, log: [...(state.log || []), msg] };
}

function summonSilverHand(state, isPlayer) {
  const msg = `${isPlayer ? 'Player' : 'Opponent'} summons Silver Hand`;
  return { ...state, log: [...(state.log || []), msg] };
}

// ---- Health Endpoint ----
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    waitingPlayers: waitingPlayers.length,
    activeBattles: Object.keys(battles).length,
    uptime: process.uptime(),
  });
});

// ---- Deck Validation ----
function validateFightClubDeck(deck) {
  if (!Array.isArray(deck) || deck.length < 10) {
    return {
      isValid: false,
      reason: `Deck must contain at least 10 cards, got ${deck?.length || 0}`,
      invalidCount: deck?.length || 0,
    };
  }

  const invalidCards = deck.filter((card) => {
    if (!card?.id || !card?.gibberish || !card?.imageUrl) return true;
    if (!card?.stats || typeof card.stats !== 'object') return true;
    if (!Number.isFinite(card.stats.cringe) || !Number.isFinite(card.stats.chaos) || !Number.isFinite(card.stats.iq)) return true;
    return false;
  });

  const isValid = invalidCards.length === 0;
  if (!isValid) {
    console.warn('Invalid Fight Club deck detected:', {
      invalidCount: invalidCards.length,
      totalCards: deck.length,
      sampleInvalid: invalidCards.slice(0, 2).map((c) => c?.id),
    });
  }

  return {
    isValid,
    invalidCount: invalidCards.length,
    reason: isValid ? null : `Found ${invalidCards.length} invalid cards in deck`,
  };
}

// ---- Goblin Synergy Buff ----
function applyGoblinBuff(board) {
  const goblins = board.filter(c => c.tribe === Tribe.GOBLIN);
  if (goblins.length === 0) return board;
  return board.map(card => 
    card.tribe === Tribe.GOBLIN 
      ? { ...card, stats: { ...card.stats, attack: card.stats.attack + 1, health: card.stats.health + 1, currentHealth: card.stats.currentHealth + 1 } }
      : card
  );
}

// ---- Create Battle ----
function createFightClubBattle(player1, player2, roomId) {
  const shuffleDeck = (deck) => [...deck].sort(() => Math.random() - 0.5);

  const addKindKeywordsTribe = (deck) =>
    deck.map((card) => ({
      ...card,
      kind: card.kind || (Math.random() < 0.2 ? 'spell' : 'minion'),
      keywords: card.keywords || (Math.random() < 0.3 ? [Keyword[Math.floor(Math.random() * Keyword.length)]] : []),
      tribe: card.tribe || Tribe.NONE,
    }));

  const player1DeckWithKind = addKindKeywordsTribe(player1.deck);
  const player2DeckWithKind = addKindKeywordsTribe(player2.deck);

  const player1Deck = shuffleDeck(player1DeckWithKind).slice(0, 30);
  const player2Deck = shuffleDeck(player2DeckWithKind).slice(0, 30);

  const player1Initial = player1Deck.slice(0, 5);
  const player2Initial = player2Deck.slice(0, 5);

  console.log('[SERVER PvP] Player1 initial hand raw stats:', player1Initial.map((c) => c.stats));

  return {
    roomId,
    player1: {
      ...player1,
      heroClass: player1.heroClass || HeroClass.MAGE,
      deck: player1Deck.slice(5),
      hand: player1Initial,
      board: [],
      hp: 30,
      armor: 0,
      mana: 0,
      maxMana: 0,
      heroPowerUsed: false,
      fatigueDamage: 0,
      tempAttack: 0,
      canAttack: false,
      disconnectedAt: null,
    },
    player2: {
      ...player2,
      heroClass: player2.heroClass || HeroClass.WARRIOR,
      deck: player2Deck.slice(5),
      hand: player2Initial,
      board: [],
      hp: 30,
      armor: 0,
      mana: 0,
      maxMana: 0,
      heroPowerUsed: false,
      fatigueDamage: 0,
      tempAttack: 0,
      canAttack: false,
      disconnectedAt: null,
    },
    turn: 'player1',
    turnCount: 1,
    phase: 'mulligan',
    currentMulligan: 'player1',
    log: [{ message: `⚔️ Fight Club begins! ${player1.name} (${player1.heroClass}) vs ${player2.name} (${player2.heroClass})`, timestamp: Date.now() }],
    createdAt: Date.now(),
    lastAction: Date.now(),
  };
}

// ---- Map Raw Stats to Game Stats (match client: attack=cringe, health=chaos) ----
function mapRawToStats(goblinStats) {
  console.log('[SERVER] mapRawToStats input:', goblinStats);
  const cost = Math.max(1, 1 + Math.floor(goblinStats.iq / 10));
  const attack = Math.min(goblinStats.cringe, 12);
  const health = Math.min(goblinStats.chaos, 15);
  const result = { cost, attack, health };
  console.log('[SERVER] mapRawToStats output:', result);
  return result;
}

// ---- Deal Damage to Hero (with armor) ----
function dealHeroDamage(player, damage) {
  let remaining = damage;
  player.armor = Math.max(0, player.armor - remaining);
  remaining = Math.max(0, remaining - player.armor);
  player.hp = Math.max(0, player.hp - remaining);
  return player;
}

// ---- Discover Helper ----
const generateDiscoverChoices = (deckPool) => {
  const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
  const pool = [...deckPool, ...Object.values(specialCards)];
  return shuffle(pool).slice(0, 3).map((card) => ({
    ...card,
    id: `${card.id}-discover-${Date.now()}-${Math.random()}`,
  }));
};

// ---- Handle Fight Club Action (DODANE LOGI DLA SYNCHRONIZACJI DŹWIĘKÓW) ----
function handleFightClubAction(battle, action, socketId) {
  const isPlayer1 = socketId === battle.player1.id;
  const currentPlayerKey = isPlayer1 ? 'player1' : 'player2';
  const opponentKey = isPlayer1 ? 'player2' : 'player1';
  const currentPlayer = battle[currentPlayerKey];
  const opponent = battle[opponentKey];

  if (currentPlayer.disconnectedAt) {
    currentPlayer.disconnectedAt = null;
    console.log(`[RECONNECT] Player ${socketId} rejoined battle ${battle.roomId}`);
  }

  if (battle.phase === 'mulligan' && action.type !== 'mulligan') {
    return { error: 'Mulligan phase active!' };
  }
  if (battle.phase === 'playing' && battle.turn !== currentPlayerKey && action.type !== 'endTurn') {
    return { error: 'Not your turn!' };
  }

  switch (action.type) {
    case 'mulligan':
      if (battle.currentMulligan !== currentPlayerKey) {
        return { error: 'Not your mulligan turn!' };
      }
      const { cardsToReplace = [] } = action;
      if (cardsToReplace.length > 3 || cardsToReplace.length > currentPlayer.hand.length) {
        return { error: 'Invalid mulligan selection!' };
      }
      let newHand = [...currentPlayer.hand];
      let newDeck = [...currentPlayer.deck];
      cardsToReplace.forEach((cardId) => {
        const cardIndex = newHand.findIndex((c) => c.id === cardId);
        if (cardIndex !== - 1) {
          newDeck.push(newHand[cardIndex]);
          newHand.splice(cardIndex, 1);
        }
      });
      const shuffledDeck = [...newDeck].sort(() => Math.random() - 0.5);
      const replacements = shuffledDeck.splice(0, cardsToReplace.length);
      battle[currentPlayerKey].hand = [...newHand, ...replacements];
      battle[currentPlayerKey].deck = shuffledDeck;
      battle.log.push({
        message: `${currentPlayer.name} mulligans ${cardsToReplace.length} cards`,
        timestamp: Date.now(),
        player: currentPlayerKey,
      });
      if (battle.currentMulligan === 'player1') {
        battle.currentMulligan = 'player2';
        battle.log.push({
          message: `${battle.player2.name}'s mulligan turn`,
          timestamp: Date.now(),
        });
      } else {
        battle.phase = 'playing';
        battle.turn = 'player1';
        battle.player1.maxMana = 1;
        battle.player1.mana = 1;
        battle.player2.maxMana = 0;
        battle.player2.mana = 0;
        battle.log.push({
          message: 'Mulligan complete! Player 1 starts!',
          timestamp: Date.now(),
        });
      }
      battle.lastAction = Date.now();
      return { success: true, phase: battle.phase, currentMulligan: battle.currentMulligan };

    case 'playCard':
      const cardIndex = currentPlayer.hand.findIndex((c) => c.id === action.cardId);
      if (cardIndex === -1) return { error: 'Card not found in hand!' };
      const card = currentPlayer.hand[cardIndex];
      const stats = mapRawToStats(card.stats);
      if (currentPlayer.mana < stats.cost) return { error: `Not enough mana! Need ${stats.cost}` };
      currentPlayer.mana = Math.max(0, currentPlayer.mana - stats.cost);
      currentPlayer.hand.splice(cardIndex, 1);

      if (card.keywords?.includes('discover')) {
        console.log('[SERVER] Discover triggered for player:', currentPlayer.name); // DODANY LOG
        const choices = generateDiscoverChoices([...currentPlayer.deck, ...Object.values(specialCards).map((sc) => ({ ...sc, id: sc.id + '-special' }))]);
        const discoverData = {
          choices,
          callbackType: 'addToHand',
        };
        io.to(socketId).emit('fightclub-discover', discoverData);
        battle.log.push({
          message: `${currentPlayer.name} discovers a card! Choose one.`,
          timestamp: Date.now(),
        });
        return { success: true, discover: true };
      }

      if (card.kind === 'spell') {
        // Handle freeze spell
        if (card.keywords?.includes('freeze')) {
          opponent.board.forEach(minion => {
            minion.frozen = true;
          });
          battle.log.push({
            message: `${currentPlayer.name} casts ${card.gibberish.slice(0, 16)}: Enemy minions frozen!`,
            timestamp: Date.now(),
          });
        }
        // Damage
        opponent.hp = Math.max(0, opponent.hp - stats.attack);
        battle.log.push({
          message: `${currentPlayer.name} casts ${card.gibberish.slice(0, 16)} for ${stats.attack} damage!`,
          timestamp: Date.now(),
          player: currentPlayerKey,
          card,
        });
      } else {
        if (currentPlayer.board.length >= 7) return { error: 'Board full (max 7 minions)!' };
        const newMinion = {
          id: `${card.id}-${Date.now()}`,
          originalId: card.id,
          name: card.gibberish.slice(0, 16),
          imageUrl: card.imageUrl,
          stats: { cost: stats.cost, attack: stats.attack, health: stats.health, currentHealth: stats.health },
          rawStats: card.stats,
          canAttack: card.keywords?.includes('charge') || false,
          summonTurn: battle.turnCount,
          keywords: card.keywords || [],
          tribe: card.tribe || Tribe.NONE,
          owner: currentPlayerKey,
          kind: card.kind || 'minion',
          divineShield: card.keywords?.includes('divine-shield'),
          frozen: false,
          attackedThisTurn: 0,
        };
        let updatedBoard = [...currentPlayer.board, newMinion];
        updatedBoard = applyGoblinBuff(updatedBoard);
        currentPlayer.board = updatedBoard;
        battle.log.push({
          message: `${currentPlayer.name} summons ${newMinion.name} (${stats.attack}/${stats.health})`,
          timestamp: Date.now(),
          player: currentPlayerKey,
          card: newMinion,
        });
        if (newMinion.keywords.includes('battlecry')) {
          console.log('[SERVER] Battlecry triggered for:', newMinion.name); // DODANY LOG
          if (newMinion.keywords.includes('silence')) {
            // Random silence on enemy minion
            if (opponent.board.length > 0) {
              const targetIdx = Math.floor(Math.random() * opponent.board.length);
              const target = opponent.board[targetIdx];
              target.keywords = [];
              target.divineShield = undefined;
              target.frozen = undefined;
              battle.log.push({
                message: `${newMinion.name} battlecry silences ${target.name}!`,
                timestamp: Date.now(),
              });
            }
          } else {
            opponent.hp = Math.max(0, opponent.hp - 1);
            battle.log.push({
              message: `${newMinion.name} battlecry deals 1 damage!`,
              timestamp: Date.now(),
            });
          }
        }
      }
      battle.lastAction = Date.now();
      return { success: true, manaLeft: currentPlayer.mana };

    case 'chooseDiscover':
      const chosenCard =
        battle[currentPlayerKey].deck.find((c) => c.id === action.chosenId) ||
        Object.values(specialCards).find((sc) => sc.id === action.chosenId.replace('-discover-', '')) || {
          id: action.chosenId,
          gibberish: 'Chosen Card',
          stats: { cringe: 10, chaos: 10, iq: 10 },
          kind: 'minion',
          tribe: Tribe.NONE,
          imageUrl: '/images/default-goblin.png',
        };
      currentPlayer.hand.push(chosenCard);
      battle.log.push({
        message: `${currentPlayer.name} discovers ${chosenCard.gibberish}!`,
        timestamp: Date.now(),
      });
      battle.lastAction = Date.now();
      return { success: true };

    case 'attack':
      const attacker = currentPlayer.board.find((m) => m.id === action.attackerId);
      if (!attacker || !attacker.canAttack || attacker.frozen || attacker.attackedThisTurn >= (attacker.keywords?.includes('windfury') ? 2 : 1)) return { error: 'Cannot attack!' };
      let targetHp = opponent.hp;
      let targetMinion = null;
      if (action.targetId) {
        targetMinion = opponent.board.find((m) => m.id === action.targetId);
        if (!targetMinion) return { error: 'Target not found!' };

        const opponentHasTaunt = opponent.board.some((m) => m.keywords?.includes('taunt') && m.stats.currentHealth > 0);
        if (opponentHasTaunt && !targetMinion.keywords?.includes('taunt')) {
          return { error: 'Taunt minions must be attacked first!' };
        }

        let damageToTarget = attacker.stats.attack;
        if (targetMinion.divineShield) {
          targetMinion.divineShield = false;
          battle.log.push({ message: `${targetMinion.name} divine shield absorbs the attack!`, timestamp: Date.now() });
          damageToTarget = 0;
        }
        targetMinion.stats.currentHealth -= damageToTarget;

        let damageToAttacker = targetMinion.stats.attack;
        if (attacker.divineShield) {
          attacker.divineShield = false;
          battle.log.push({ message: `${attacker.name} divine shield absorbs the counterattack!`, timestamp: Date.now() });
          damageToAttacker = 0;
        }
        attacker.stats.currentHealth -= damageToAttacker;

        // Lifesteal
        if (attacker.keywords?.includes('lifesteal')) {
          currentPlayer.hp = Math.min(30, currentPlayer.hp + damageToTarget);
          battle.log.push({ message: `${attacker.name} lifesteals ${damageToTarget} HP!`, timestamp: Date.now() });
        }

        battle.log.push({
          message: `${attacker.name} attacks ${targetMinion.name}! (${damageToTarget} / ${damageToAttacker})`,
          timestamp: Date.now(),
        });

        if (targetMinion.stats.currentHealth <= 0) {
          opponent.board = opponent.board.filter((m) => m.id !== targetMinion.id);
          battle.log.push({
            message: `${targetMinion.name} destroyed!`,
            timestamp: Date.now(),
          });
          if (targetMinion.keywords?.includes('deathrattle')) {
            if (currentPlayer.board.length > 0) {
              const randomTarget = currentPlayer.board[Math.floor(Math.random() * currentPlayer.board.length)];
              randomTarget.stats.currentHealth -= 2;
              battle.log.push({
                message: `${targetMinion.name} deathrattle: 2 damage to ${randomTarget.name}!`,
                timestamp: Date.now(),
              });
              if (randomTarget.stats.currentHealth <= 0) {
                currentPlayer.board = currentPlayer.board.filter((m) => m.id !== randomTarget.id);
                battle.log.push({
                  message: `${randomTarget.name} destroyed!`,
                  timestamp: Date.now(),
                });
              }
            } else {
              currentPlayer.hp = Math.max(0, currentPlayer.hp - 2);
              battle.log.push({
                message: `${targetMinion.name} deathrattle: 2 damage to ${currentPlayer.name}!`,
                timestamp: Date.now(),
              });
            }
          }
        }
        if (attacker.stats.currentHealth <= 0) {
          currentPlayer.board = currentPlayer.board.filter((m) => m.id !== attacker.id);
          battle.log.push({
            message: `${attacker.name} destroyed!`,
            timestamp: Date.now(),
          });
          if (attacker.keywords?.includes('deathrattle')) {
            if (opponent.board.length > 0) {
              const randomTarget = opponent.board[Math.floor(Math.random() * opponent.board.length)];
              randomTarget.stats.currentHealth -= 2;
              battle.log.push({
                message: `${attacker.name} deathrattle: 2 damage to ${randomTarget.name}!`,
                timestamp: Date.now(),
              });
              if (randomTarget.stats.currentHealth <= 0) {
                opponent.board = opponent.board.filter((m) => m.id !== randomTarget.id);
                battle.log.push({
                  message: `${randomTarget.name} destroyed!`,
                  timestamp: Date.now(),
                });
              }
            } else {
              opponent.hp = Math.max(0, opponent.hp - 2);
              battle.log.push({
                message: `${attacker.name} deathrattle: 2 damage to ${opponent.name}!`,
                timestamp: Date.now(),
              });
            }
          }
        }
      } else {
        // Attack hero
        opponent.hp = Math.max(0, opponent.hp - attacker.stats.attack);

        // Lifesteal
        if (attacker.keywords?.includes('lifesteal')) {
          currentPlayer.hp = Math.min(30, currentPlayer.hp + attacker.stats.attack);
          battle.log.push({ message: `${attacker.name} lifesteals ${attacker.stats.attack} HP!`, timestamp: Date.now() });
        }

        battle.log.push({
          message: `${attacker.name} attacks hero for ${attacker.stats.attack}!`,
          timestamp: Date.now(),
        });
      }
      attacker.attackedThisTurn += 1;
      if (attacker.keywords?.includes('windfury') && attacker.attackedThisTurn < 2) {
        attacker.canAttack = true;
      } else {
        attacker.canAttack = false;
      }
      battle.lastAction = Date.now();
      return {
        success: true,
        damageDealt: attacker.stats.attack,
        targetHp: opponent.hp,
        targetArmor: opponent.armor,
      };

    case 'heroPower':
      const power = HERO_POWERS[currentPlayer.heroClass];
      if (!power) return { error: 'Invalid hero class!' };
      if (currentPlayer.heroPowerUsed) return { error: 'Hero power already used this turn!' };
      if (currentPlayer.mana < power.cost) return { error: 'Not enough mana for hero power!' };
      
      currentPlayer.mana -= power.cost;
      currentPlayer.heroPowerUsed = true;

      // PRZEPISANY CASE Z INLINE EFEKTAMI DLA KAŻDEJ KLASY
      let logMessages = [];
      
      switch(currentPlayer.heroClass) {
        case HeroClass.MAGE:
          // Fireblast - 1 dmg do przeciwnika
          opponent.hp = Math.max(0, opponent.hp - 1);
          logMessages.push(`${currentPlayer.name} uses Fireblast - 1 damage to opponent!`);
          break;
          
        case HeroClass.WARRIOR:
          // Armor Up - +2 armor
          currentPlayer.armor += 2;
          logMessages.push(`${currentPlayer.name} uses Armor Up! - gains 2 armor!`);
          break;
          
        case HeroClass.ROGUE:
          // Dagger Mastery - dobierz kartę
          if (currentPlayer.deck.length > 0 && currentPlayer.hand.length < 10) {
            const drawnCard = currentPlayer.deck.shift();
            currentPlayer.hand.push(drawnCard);
            logMessages.push(`${currentPlayer.name} uses Dagger Mastery - draws a card!`);
          } else {
            logMessages.push(`${currentPlayer.name} uses Dagger Mastery - but cannot draw!`);
          }
          break;
          
        case HeroClass.PRIEST:
          // Lesser Heal - ulecz siebie za 2
          currentPlayer.hp = Math.min(30, currentPlayer.hp + 2);
          logMessages.push(`${currentPlayer.name} uses Lesser Heal - restores 2 HP!`);
          break;
          
        case HeroClass.HUNTER:
          // Steady Shot - 2 dmg do przeciwnika
          opponent.hp = Math.max(0, opponent.hp - 2);
          logMessages.push(`${currentPlayer.name} uses Steady Shot - 2 damage to opponent!`);
          break;
          
        case HeroClass.DRUID:
          // Shapeshift - +1 attack (placeholder, not used in combat)
          currentPlayer.tempAttack = (currentPlayer.tempAttack || 0) + 1;
          currentPlayer.canAttack = true;
          logMessages.push(`${currentPlayer.name} uses Shapeshift - gains 1 attack!`);
          break;
          
        case HeroClass.WARLOCK:
          // Life Tap - 2 dmg do siebie, dobierz kartę
          currentPlayer.hp = Math.max(0, currentPlayer.hp - 2);
          if (currentPlayer.deck.length > 0 && currentPlayer.hand.length < 10) {
            const drawnCard = currentPlayer.deck.shift();
            currentPlayer.hand.push(drawnCard);
            logMessages.push(`${currentPlayer.name} uses Life Tap - takes 2 damage and draws a card!`);
          } else {
            logMessages.push(`${currentPlayer.name} uses Life Tap - takes 2 damage but cannot draw!`);
          }
          break;
          
        case HeroClass.SHAMAN:
          // Totemic Call - summon totem (uproszczone - tylko log)
          if (currentPlayer.board.length < 7) {
            const totem = {
              id: `totem-${Date.now()}`,
              name: 'Stoneclaw Totem',
              imageUrl: '/images/totem.png',
              stats: { cost: 0, attack: 0, health: 2, currentHealth: 2 },
              rawStats: { cringe: 0, chaos: 2, iq: 0 },
              canAttack: false,
              kind: 'minion',
              keywords: ['taunt'],
              tribe: Tribe.NONE,
              summonTurn: battle.turnCount,
              divineShield: false,
              frozen: false,
              attackedThisTurn: 0,
              owner: currentPlayerKey,
            };
            currentPlayer.board.push(totem);
            logMessages.push(`${currentPlayer.name} uses Totemic Call - summons Stoneclaw Totem (0/2 Taunt)!`);
          } else {
            logMessages.push(`${currentPlayer.name} uses Totemic Call - but board full!`);
          }
          break;
          
        case HeroClass.PALADIN:
          // Reinforce - summon Silver Hand Recruit (uproszczone - tylko log)
          if (currentPlayer.board.length < 7) {
            const recruit = {
              id: `recruit-${Date.now()}`,
              name: 'Silver Hand Recruit',
              imageUrl: '/images/recruit.png',
              stats: { cost: 1, attack: 1, health: 1, currentHealth: 1 },
              rawStats: { cringe: 1, chaos: 1, iq: 10 },
              canAttack: false,
              kind: 'minion',
              keywords: [],
              tribe: Tribe.NONE,
              summonTurn: battle.turnCount,
              divineShield: false,
              frozen: false,
              attackedThisTurn: 0,
              owner: currentPlayerKey,
            };
            currentPlayer.board.push(recruit);
            logMessages.push(`${currentPlayer.name} uses Reinforce - summons Silver Hand Recruit (1/1)!`);
          } else {
            logMessages.push(`${currentPlayer.name} uses Reinforce - but board full!`);
          }
          break;
          
        case HeroClass.DEMONHUNTER:
          // Demon Claws - +1 attack (placeholder)
          currentPlayer.tempAttack = (currentPlayer.tempAttack || 0) + 1;
          currentPlayer.canAttack = true;
          logMessages.push(`${currentPlayer.name} uses Demon Claws - gains 1 attack!`);
          break;
          
        default:
          logMessages.push(`${currentPlayer.name} uses ${power.name}!`);
      }

      // Dodaj wszystkie logi
      logMessages.forEach(msg => {
        battle.log.push({
          message: msg,
          timestamp: Date.now(),
        });
      });
      
      battle.lastAction = Date.now();
      return { success: true, opponentHp: opponent.hp, playerHp: currentPlayer.hp };

    case 'heroAttack':
      if (!currentPlayer.canAttack || currentPlayer.tempAttack <= 0) return { error: 'Cannot attack with hero!' };
      const damage = currentPlayer.tempAttack;
      opponent.hp = Math.max(0, opponent.hp - damage);
      currentPlayer.canAttack = false;
      currentPlayer.tempAttack = 0;
      battle.log.push({
        message: `${currentPlayer.name} attacks with hero for ${damage} damage!`,
        timestamp: Date.now(),
      });
      battle.lastAction = Date.now();
      return { success: true, opponentHp: opponent.hp };

    case 'endTurn':
      const nextPlayerKey = battle.turn === 'player1' ? 'player2' : 'player1';
      const nextPlayer = battle[nextPlayerKey];
      nextPlayer.maxMana = Math.min(10, nextPlayer.maxMana + 1);
      nextPlayer.mana = nextPlayer.maxMana;
      nextPlayer.heroPowerUsed = false;
      nextPlayer.tempAttack = 0;
      nextPlayer.canAttack = false;

      // Reset attackedThisTurn and frozen
      nextPlayer.board.forEach((minion) => {
        minion.attackedThisTurn = 0;
        minion.frozen = false;
        minion.canAttack = minion.summonTurn < battle.turnCount || minion.keywords?.includes('charge');
      });

      if (nextPlayer.deck.length > 0 && nextPlayer.hand.length < 10) {
        const drawnCard = nextPlayer.deck.shift();
        nextPlayer.hand.push(drawnCard);
        battle.log.push({
          message: `${nextPlayer.name} draws a card`,
          timestamp: Date.now(),
          player: nextPlayerKey,
        });
      } else if (nextPlayer.deck.length === 0) {
        nextPlayer.fatigueDamage++;
        nextPlayer.hp = Math.max(0, nextPlayer.hp - nextPlayer.fatigueDamage);
        battle.log.push({
          message: `${nextPlayer.name} takes ${nextPlayer.fatigueDamage} fatigue damage!`,
          timestamp: Date.now(),
        });
      }
      battle.turn = nextPlayerKey;
      battle.turnCount++;
      battle.log.push({
        message: `${currentPlayer.name} ends turn. ${nextPlayer.name}'s turn!`,
        timestamp: Date.now(),
      });
      battle.lastAction = Date.now();
      return { success: true, nextTurn: nextPlayerKey };

    default:
      return { error: 'Unknown action type' };
  }
}

// ---- Check Battle End ----
function checkBattleEnd(battle) {
  if (battle.player1.hp <= 0 || battle.player2.hp <= 0) {
    let winner = null;
    let result;
    
    if (battle.player1.hp <= 0 && battle.player2.hp <= 0) {
      result = 'Draw! Both heroes fall in epic battle!';
    } else if (battle.player1.hp <= 0) {
      winner = 'player2';
      result = `${battle.player2.name} wins!`;
    } else {
      winner = 'player1';
      result = `${battle.player1.name} wins!`;
    }
    
    battle.log.push({
      message: `🏆 Battle ends! ${result}`,
      timestamp: Date.now(),
    });
    
    return { ended: true, result, winner };
  }
  return { ended: false };
}

// ---- Broadcast Battle State ----
function broadcastBattleState(battle) {
  const endCheck = checkBattleEnd(battle);
  const ended = endCheck.ended;
  if (ended) {
    battle.endResult = endCheck.result;
  }

  const transformBoardForPlayer = (isPlayer1) => {
    const myBoard = isPlayer1 ? battle.player1.board : battle.player2.board;
    const opponentBoard = isPlayer1 ? battle.player2.board : battle.player1.board;

    return {
      myBoard: myBoard.map((card) => ({ ...card, owner: 'me', rawStats: card.rawStats || undefined, divineShield: card.divineShield })),
      opponentBoard: opponentBoard.map((card) => ({ ...card, owner: 'opponent', rawStats: card.rawStats || undefined, divineShield: card.divineShield })),
    };
  };

  const player1Boards = transformBoardForPlayer(true);
  const player2Boards = transformBoardForPlayer(false);

  const player1View = {
    me: {
      id: battle.player1.id,
      name: battle.player1.name,
      heroClass: battle.player1.heroClass,
      hp: battle.player1.hp,
      armor: battle.player1.armor,
      mana: battle.player1.mana,
      maxMana: battle.player1.maxMana,
      heroPowerUsed: battle.player1.heroPowerUsed,
      tempAttack: battle.player1.tempAttack || 0,
      canAttack: battle.player1.canAttack || false,
      hand: battle.player1.hand.map((card) => ({ ...card, rawStats: card.stats })),
      board: player1Boards.myBoard,
      deckCount: battle.player1.deck.length,
    },
    opponent: {
      id: battle.player2.id,
      name: battle.player2.name,
      heroClass: battle.player2.heroClass,
      hp: battle.player2.hp,
      armor: battle.player2.armor,
      mana: battle.player2.mana,
      maxMana: battle.player2.maxMana,
      heroPowerUsed: battle.player2.heroPowerUsed,
      tempAttack: battle.player2.tempAttack || 0,
      canAttack: battle.player2.canAttack || false,
      handCount: battle.player2.hand.length,
      board: player1Boards.opponentBoard,
      deckCount: battle.player2.deck.length,
    },
    turn: battle.turn === 'player1' ? 'me' : 'opponent',
    turnCount: battle.turnCount,
    phase: battle.phase,
    currentMulligan: battle.currentMulligan === 'player1' ? 'me' : battle.currentMulligan === 'player2' ? 'opponent' : null,
    log: battle.log.slice(-15),
    roomId: battle.roomId,
  };

  const player2View = {
    me: {
      id: battle.player2.id,
      name: battle.player2.name,
      heroClass: battle.player2.heroClass,
      hp: battle.player2.hp,
      armor: battle.player2.armor,
      mana: battle.player2.mana,
      maxMana: battle.player2.maxMana,
      heroPowerUsed: battle.player2.heroPowerUsed,
      tempAttack: battle.player2.tempAttack || 0,
      canAttack: battle.player2.canAttack || false,
      hand: battle.player2.hand.map((card) => ({ ...card, rawStats: card.stats })),
      board: player2Boards.myBoard,
      deckCount: battle.player2.deck.length,
    },
    opponent: {
      id: battle.player1.id,
      name: battle.player1.name,
      heroClass: battle.player1.heroClass,
      hp: battle.player1.hp,
      armor: battle.player1.armor,
      mana: battle.player1.mana,
      maxMana: battle.player1.maxMana,
      heroPowerUsed: battle.player1.heroPowerUsed,
      tempAttack: battle.player1.tempAttack || 0,
      canAttack: battle.player1.canAttack || false,
      handCount: battle.player1.hand.length,
      board: player2Boards.opponentBoard,
      deckCount: battle.player1.deck.length,
    },
    turn: battle.turn === 'player2' ? 'me' : 'opponent',
    turnCount: battle.turnCount,
    phase: battle.phase,
    currentMulligan: battle.currentMulligan === 'player2' ? 'me' : battle.currentMulligan === 'player1' ? 'opponent' : null,
    log: battle.log.slice(-15),
    roomId: battle.roomId,
  };

  if (!battle.player1.disconnectedAt || Date.now() - battle.player1.disconnectedAt < 30000) {
    io.to(battle.player1.id).emit('fightclub-update', player1View);
  }
  if (!battle.player2.disconnectedAt || Date.now() - battle.player2.disconnectedAt < 30000) {
    io.to(battle.player2.id).emit('fightclub-update', player2View);
  }

  if (ended) {
    // Personalizowane komunikaty dla każdego gracza
    let player1Result, player2Result;
    
    if (!endCheck.winner) {
      // Remis
      player1Result = player2Result = 'DRAW! Both heroes fell in epic battle! 🤝';
    } else if (endCheck.winner === 'player1') {
      player1Result = 'VICTORY! You crushed your opponent! 🏆';
      player2Result = 'DEFEAT! You were defeated... 💀';
    } else {
      player1Result = 'DEFEAT! You were defeated... 💀';
      player2Result = 'VICTORY! You crushed your opponent! 🏆';
    }
    
    if (!battle.player1.disconnectedAt || Date.now() - battle.player1.disconnectedAt < 30000) {
      io.to(battle.player1.id).emit('fightclub-end', {
        result: player1Result,
        ...player1View,
      });
    }
    if (!battle.player2.disconnectedAt || Date.now() - battle.player2.disconnectedAt < 30000) {
      io.to(battle.player2.id).emit('fightclub-end', {
        result: player2Result,
        ...player2View,
      });
    }
    delete battles[battle.roomId];
    return true;
  }
  return false;
}

// ---- Socket Connection Handling ----
io.on('connection', (socket) => {
  console.log(`[FIGHTCLUB] Player connected: ${socket.id}`);

  for (const roomId in battles) {
    const battle = battles[roomId];
    const player1 = battle.player1;
    const player2 = battle.player2;
    if ((player1.playerId === socket.handshake.auth.playerId || player2.playerId === socket.handshake.auth.playerId) && (player1.disconnectedAt || player2.disconnectedAt)) {
      if (player1.playerId === socket.handshake.auth.playerId && player1.disconnectedAt) {
        player1.disconnectedAt = null;
        console.log(`[RECONNECT] Player1 ${socket.id} rejoined ${roomId}`);
      } else if (player2.playerId === socket.handshake.auth.playerId && player2.disconnectedAt) {
        player2.disconnectedAt = null;
        console.log(`[RECONNECT] Player2 ${socket.id} rejoined ${roomId}`);
      }
      socket.join(roomId);
      broadcastBattleState(battle);
      socket.emit('fightclub-reconnected', { roomId, message: 'Reconnected to battle!' });
      return;
    }
  }

  socket.on('join-fightclub', ({ deck, playerName = 'Goblin Warrior', playerId, heroClass = HeroClass.MAGE }) => {
    console.log(`[JOIN] ${socket.id} attempts to join with deck of ${deck?.length || 0} cards, hero: ${heroClass}`);
    if (deck && deck.length > 0) {
      console.log('[SERVER PvP] Sample deck raw stats (cringe/chaos/iq):', deck.slice(0, 3).map((c) => c.stats));
    }
    const validation = validateFightClubDeck(deck);
    if (!validation.isValid) {
      socket.emit('fightclub-error', {
        message: validation.reason,
        code: 'INVALID_DECK',
      });
      return;
    }

    const existingIndex = waitingPlayers.findIndex((p) => p.id === socket.id);
    if (existingIndex !== -1) {
      waitingPlayers.splice(existingIndex, 1);
    }

    const player = {
      id: socket.id,
      name: playerName.substring(0, 16),
      deck,
      playerId,
      heroClass,
      joinedAt: Date.now(),
    };
    waitingPlayers.push(player);
    socket.emit('fightclub-waiting', {
      message: `⏳ Waiting for opponent... (${waitingPlayers.length - 1} more needed)`,
      position: waitingPlayers.length,
    });

    console.log(`[QUEUE] ${waitingPlayers.length} players waiting`);

    if (waitingPlayers.length >= 2) {
      const player1 = waitingPlayers.shift();
      const player2 = waitingPlayers.shift();
      const roomId = `fightclub-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      battles[roomId] = createFightClubBattle(player1, player2, roomId);
      battles[roomId].endResult = null;
      console.log(`[MATCH] Fight Club started: ${roomId} (${player1.name} (${player1.heroClass}) vs ${player2.name} (${player2.heroClass}))`);
      io.to(player1.id).emit('fightclub-start', {
        roomId,
        phase: 'mulligan',
        myTurn: true,
        ...battles[roomId],
      });
      io.to(player2.id).emit('fightclub-start', {
        roomId,
        phase: 'mulligan',
        myTurn: false,
        ...battles[roomId],
      });
      broadcastBattleState(battles[roomId]);
    }
  });

  socket.on('fightclub-action', (data) => {
    const { roomId, action } = data;
    const battle = battles[roomId];
    if (!battle) {
      socket.emit('fightclub-error', { message: 'Battle not found!' });
      return;
    }

    console.log(`[ACTION] ${socket.id} in ${roomId}: ${action.type}`);
    const result = handleFightClubAction(battle, action, socket.id);

    if (result.error) {
      socket.emit('fightclub-error', { message: result.error });
    } else if (result.discover) {
      // Wait for discover choice, no broadcast
    } else {
      battle.lastAction = Date.now();
      const gameEnded = broadcastBattleState(battle);
      if (!gameEnded) {
        socket.to(battle.player1.id).to(battle.player2.id).emit('fightclub-action-result', {
          roomId,
          action: action.type,
          result,
          timestamp: Date.now(),
        });
      }
    }
  });

  socket.on('disconnect', () => {
    console.log(`[DISCONNECT] Player ${socket.id} left`);
    const queueIndex = waitingPlayers.findIndex((p) => p.id === socket.id);
    if (queueIndex !== -1) {
      waitingPlayers.splice(queueIndex, 1);
      console.log(`[QUEUE] Removed ${socket.id} from waiting`);
    }
    for (const roomId in battles) {
      const battle = battles[roomId];
      if (battle.player1.id === socket.id) {
        battle.player1.disconnectedAt = Date.now();
        console.log(`[DISCONNECT] Player1 in ${roomId} disconnected - grace period started`);
      } else if (battle.player2.id === socket.id) {
        battle.player2.disconnectedAt = Date.now();
        console.log(`[DISCONNECT] Player2 in ${roomId} disconnected - grace period started`);
      }
    }
  });
});

// ---- Timers ----
setInterval(() => {
  const now = Date.now();
  Object.keys(battles).forEach((roomId) => {
    const battle = battles[roomId];
    const p1Disconnected = battle.player1.disconnectedAt && now - battle.player1.disconnectedAt > 30000;
    const p2Disconnected = battle.player2.disconnectedAt && now - battle.player2.disconnectedAt > 30000;
    if (p1Disconnected || p2Disconnected) {
      let result;
      if (p1Disconnected && p2Disconnected) {
        result = 'Draw! Both players disconnected.';
      } else if (p1Disconnected) {
        result = `${battle.player2.name} wins by default! Player 1 disconnected.`;
      } else {
        result = `${battle.player1.name} wins by default! Player 2 disconnected.`;
      }
      io.to(battle.player1.id).emit('fightclub-end', { result, roomId, reason: 'disconnection' });
      io.to(battle.player2.id).emit('fightclub-end', { result, roomId, reason: 'disconnection' });
      console.log(`[FORFEIT] Battle ${roomId} ended: ${result}`);
      delete battles[roomId];
      return;
    }
    if (now - battle.lastAction > 120000) {
      const result = 'Draw! Battle timed out due to inactivity.';
      io.to(battle.player1.id).emit('fightclub-end', {
        result,
        roomId,
        reason: 'timeout',
      });
      io.to(battle.player2.id).emit('fightclub-end', {
        result,
        roomId,
        reason: 'timeout',
      });
      console.log(`[TIMEOUT] Battle ${roomId} ended due to inactivity`);
      delete battles[roomId];
    }
  });
}, 30000);

setInterval(() => {
  Object.values(battles).forEach((battle) => {
    if (battle.phase === 'playing' && Date.now() - battle.lastAction > 5000) {
      broadcastBattleState(battle);
    }
  });
}, 2000);

// ---- Graceful Shutdown ----
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

// ---- Start Server ----
const PORT = process.env.PORT || 4001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎮 Fight Club Server running on port ${PORT}`);
  console.log(`📊 Health: http://localhost:${PORT}/health`);
  console.log(`⚔️ PVP matchmaking enabled with tribes, keywords, and hero classes`);
  console.log(`👥 Waiting players: ${waitingPlayers.length}`);
});