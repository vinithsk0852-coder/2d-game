(() => {
  const PORT = Object.freeze({ NORTH: 1, EAST: 2, SOUTH: 4, WEST: 8 });
  const PORTS = [
    { bit: PORT.NORTH, opposite: PORT.SOUTH, row: -1, col: 0 },
    { bit: PORT.EAST, opposite: PORT.WEST, row: 0, col: 1 },
    { bit: PORT.SOUTH, opposite: PORT.NORTH, row: 1, col: 0 },
    { bit: PORT.WEST, opposite: PORT.EAST, row: 0, col: -1 },
  ];

  function rotateMask(mask, direction) {
    let turns = ((direction % 4) + 4) % 4;
    while (turns--) mask = ((mask << 1) & 15) | ((mask >> 3) & 1);
    return mask;
  }

  class Tile {
    constructor({
      row, col, type = "empty", ports = 0, isLocked = false, required = false,
      color = "cyan", requiredColor = null, requiresRelay = false, channels = null,
      hazardInterval = 0, hazardMovesEvery = 0,
    }) {
      this.row = row;
      this.col = col;
      this.type = type;
      this.ports = ports;
      this.isLocked = isLocked;
      this.required = required;
      this.color = color;
      this.requiredColor = requiredColor;
      this.signalColor = null;
      this.isPowered = false;
      this.currentAngle = 0;
      this.targetAngle = 0;
      this.basePorts = ports;
      this.relayActive = false;
      this.requiresRelay = requiresRelay;
      this.isOpen = !this.requiresRelay;
      this.hazard = hazardInterval > 0 || hazardMovesEvery > 0;
      this.hazardInterval = hazardInterval;
      this.hazardMovesEvery = hazardMovesEvery;
      this.hazardCountdown = hazardInterval;
      this.hazardMoveCount = 0;
      this.channels = type === "bridge" ? { vertical: null, horizontal: null } : channels;
      this.rotation = 0;
    }

    rotate(direction) {
      this.ports = rotateMask(this.ports, direction);
      this.rotation = (this.rotation + direction + 4) % 4;
      this.targetAngle += direction * Math.PI / 2;
    }
  }

  class Board {
    constructor(definition) {
      this.rows = definition.rows;
      this.cols = definition.cols;
      this.grid = Array.from({ length: this.rows }, (_, row) =>
        Array.from({ length: this.cols }, (_, col) => {
          const spec = (definition.tiles || []).find((item) => item.row === row && item.col === col) || {};
          return new Tile({ row, col, ...spec });
        }),
      );
      this.source = this.findType("source");
      this.sources = this.grid.flat().filter((tile) => tile.type === "source");
      this.exits = this.grid.flat().filter((tile) => tile.type === "exit");
      this.relays = this.grid.flat().filter((tile) => tile.type === "relay");
      this.par = definition.par || 12;
      this.name = definition.name || "First Contact";
      this.surgeSeconds = definition.surgeSeconds || 0;
    }

    findType(type) {
      return this.grid.flat().find((tile) => tile.type === type);
    }

    tileAt(row, col) {
      return this.grid[row]?.[col] || null;
    }
  }

  function campaignLevel(name, rows, cols, par, exitRows, specials = [], sourceRows = null, colors = null, surgeSeconds = 0) {
    const sources = sourceRows || [Math.floor(rows / 2)];
    const tiles = sources.map((row, index) => ({
      row, col: 0, type: "source", isLocked: true, color: colors?.[index] || "cyan",
    }));
    for (const [index, row] of exitRows.entries()) {
      const color = colors?.[index] || "cyan";
      tiles.push({ row, col: cols - 1, type: "exit", isLocked: true, required: true, requiredColor: color });
    }
    return { name, rows, cols, par, tiles: tiles.concat(specials), surgeSeconds };
  }

  const LEVELS = [
    campaignLevel("First Contact", 4, 4, 7, [1]),
    campaignLevel("Open Channel", 4, 4, 8, [0], [{ row: 1, col: 1, type: "blocker", isLocked: true }]),
    campaignLevel("Split Signal", 4, 4, 10, [0, 3]),
    campaignLevel("Cross Current", 5, 5, 12, [0, 4], [{ row: 1, col: 2, type: "blocker", isLocked: true }]),
    campaignLevel("Quiet Decoy", 5, 5, 12, [1, 4], [{ row: 1, col: 1, type: "decoy", ports: PORT.NORTH }]),
    campaignLevel("Locked Loop", 5, 5, 13, [0, 4], [{ row: 2, col: 2, type: "wire", isLocked: true }]),
    campaignLevel("Three Terminals", 5, 5, 15, [0, 2, 4]),
    campaignLevel("Relay Room", 5, 5, 16, [0, 4], [
      { row: 2, col: 2, type: "relay" },
      { row: 2, col: 3, type: "gate", requiresRelay: true },
      { row: 0, col: 2, type: "blocker", isLocked: true },
    ]),
    campaignLevel("Red and Blue", 6, 6, 16, [1, 4], [
      { row: 2, col: 2, type: "blocker", isLocked: true },
      { row: 3, col: 3, type: "blocker", isLocked: true },
    ], [1, 4], ["red", "blue"]),
    campaignLevel("Bridgework", 6, 6, 18, [0, 5], [
      { row: 2, col: 3, type: "bridge", ports: 15, isLocked: true },
      { row: 1, col: 2, type: "blocker", isLocked: true },
    ]),
    campaignLevel("Surge Warning", 5, 5, 16, [0, 4], [
      { row: 2, col: 2, type: "wire", hazardInterval: 8 },
    ], null, null, 90),
    campaignLevel("Capacitor Gate", 6, 6, 19, [0, 5], [
      { row: 2, col: 2, type: "relay" },
      { row: 2, col: 3, type: "gate", requiresRelay: true },
      { row: 3, col: 2, type: "blocker", isLocked: true },
    ], null, null, 110),
    campaignLevel("Polarity Bridge", 6, 6, 20, [1, 4], [
      { row: 2, col: 3, type: "bridge", ports: 15, isLocked: true },
      { row: 3, col: 2, type: "blocker", isLocked: true },
    ], [1, 4], ["red", "blue"]),
    campaignLevel("Moving Parts", 6, 6, 21, [0, 5], [
      { row: 2, col: 2, type: "wire", hazardMovesEvery: 4 },
      { row: 3, col: 3, type: "blocker", isLocked: true },
    ]),
    campaignLevel("Grand Circuit", 6, 6, 23, [0, 2, 5], [
      { row: 2, col: 2, type: "relay" },
      { row: 3, col: 3, type: "gate", requiresRelay: true },
      { row: 1, col: 3, type: "bridge", ports: 15, isLocked: true },
      { row: 4, col: 2, type: "wire", isLocked: true },
    ], null, null, 120),
  ];

  const SAVE_KEY = "circuit-shuffle-progress-v1";
  function defaultProgress() {
    return { unlockedLevel: 1, bestByLevel: {}, muted: false, hintsUsed: 0 };
  }

  function loadProgress() {
    let raw;
    try {
      raw = window.localStorage.getItem(SAVE_KEY);
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError") {
        console.warn("Circuit Shuffle progress cannot be read in this browser context.", error);
        return defaultProgress();
      }
      throw error;
    }
    if (!raw) return defaultProgress();
    let saved;
    try {
      saved = JSON.parse(raw);
    } catch (error) {
      if (error instanceof SyntaxError) {
        console.warn("Circuit Shuffle save data is malformed; starting a fresh campaign.", error);
        return defaultProgress();
      }
      throw error;
    }
    if (!saved || saved.version !== 1 || !Number.isInteger(saved.unlockedLevel)) return defaultProgress();
    return {
      unlockedLevel: Math.max(1, Math.min(LEVELS.length, saved.unlockedLevel)),
      bestByLevel: saved.bestByLevel && typeof saved.bestByLevel === "object" ? saved.bestByLevel : {},
      muted: Boolean(saved.muted),
      hintsUsed: Number.isInteger(saved.hintsUsed) ? Math.max(0, saved.hintsUsed) : 0,
    };
  }

  const progress = loadProgress();

  function saveProgress() {
    const saved = { ...progress, version: 1 };
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    } catch (error) {
      if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.name === "SecurityError")) {
        console.error("Circuit Shuffle could not save campaign progress.", error);
        return;
      }
      throw error;
    }
  }

  let board = new Board(LEVELS[progress.unlockedLevel - 1]);
  const particles = [];

  function spawnBurst(x, y, color = "#ffd166", count = 10) {
    for (let i = 0; i < count && particles.length < 180; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 85;
      const life = 0.35 + Math.random() * 0.55;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        color,
      });
    }
  }

  function generateLevel(levelBoard) {
    const source = levelBoard.source;
    const exits = levelBoard.exits;
    const blockers = new Set(levelBoard.grid.flat().filter((tile) => tile.type === "blocker"));
    for (const tile of levelBoard.grid.flat()) {
      tile.ports = 0;
      if (tile.type !== "source" && tile.type !== "exit" && tile.type !== "blocker" && tile.type !== "decoy") {
        tile.type = "empty";
      }
    }

    const routeColors = new Map();
    for (const exit of exits) {
      const matchingSource = levelBoard.sources.find((candidate) =>
        !exit.requiredColor || candidate.color === exit.requiredColor,
      );
      if (!matchingSource) throw new Error(`No source matches exit color "${exit.requiredColor}".`);
      const start = matchingSource.row * levelBoard.cols + matchingSource.col;
      const goal = exit.row * levelBoard.cols + exit.col;
      const routeColor = matchingSource.color;
      const queue = [start];
      const parent = new Map([[start, -1]]);
      while (queue.length && !parent.has(goal)) {
        const index = queue.shift();
        const row = Math.floor(index / levelBoard.cols);
        const col = index % levelBoard.cols;
        const directions = PORTS.slice().sort(() => Math.random() - 0.5);
        for (const direction of directions) {
          if (levelBoard.tileAt(row, col).type === "bridge" && parent.get(index) !== -1) {
            const previousIndex = parent.get(index);
            const incomingVertical = Math.floor(previousIndex / levelBoard.cols) !== row;
            if (incomingVertical !== (direction.row !== 0)) continue;
          }
          const nextRow = row + direction.row;
          const nextCol = col + direction.col;
          const next = nextRow * levelBoard.cols + nextCol;
          const neighbor = levelBoard.tileAt(nextRow, nextCol);
          if (!neighbor || blockers.has(neighbor) || parent.has(next) ||
            (routeColors.has(neighbor) && routeColors.get(neighbor) !== routeColor)) continue;
          parent.set(next, index);
          queue.push(next);
        }
      }

      if (!parent.has(goal)) throw new Error("Level layout has no route from source to exit.");
      const path = [];
      for (let cursor = goal; cursor !== -1; cursor = parent.get(cursor)) path.push(cursor);
      path.reverse();
      for (let i = 1; i < path.length; i++) {
        const a = levelBoard.tileAt(Math.floor(path[i - 1] / levelBoard.cols), path[i - 1] % levelBoard.cols);
        const b = levelBoard.tileAt(Math.floor(path[i] / levelBoard.cols), path[i] % levelBoard.cols);
        const direction = PORTS.find((port) => a.row + port.row === b.row && a.col + port.col === b.col);
        a.ports |= direction.bit;
        b.ports |= direction.opposite;
        if (a.type !== "source" && a.type !== "exit") routeColors.set(a, routeColor);
        if (b.type !== "source" && b.type !== "exit") routeColors.set(b, routeColor);
        for (const tile of [a, b]) {
          if (!["source", "exit", "relay", "gate"].includes(tile.type)) tile.type = "wire";
        }
      }
    }

    for (const tile of levelBoard.grid.flat()) tile.basePorts = tile.ports;
    let baselineMoves = 0;
    for (const tile of levelBoard.grid.flat()) {
      if (tile.type !== "wire" || tile.isLocked || !tile.ports) continue;
      const turns = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < turns; i++) tile.rotate(1);
      baselineMoves += Math.min(turns, 4 - turns);
    }
    levelBoard.baselineMoves = baselineMoves;
    for (const tile of levelBoard.grid.flat()) tile.currentAngle = tile.targetAngle;
    levelBoard.startingTiles = levelBoard.grid.flat().map((tile) => ({
      ports: tile.ports,
      rotation: tile.rotation,
      currentAngle: tile.targetAngle,
      targetAngle: tile.targetAngle,
      type: tile.type,
      isLocked: tile.isLocked,
      hazardCountdown: tile.hazardCountdown,
      hazardMoveCount: tile.hazardMoveCount,
    }));
    return levelBoard;
  }

  generateLevel(board);

  function propagatePower(levelBoard, effects = true) {
    const previouslyPowered = new Set(levelBoard.grid.flat().filter((tile) => tile.isPowered));
    for (const tile of levelBoard.grid.flat()) {
      tile.isPowered = false;
      tile.signalColor = null;
      tile.relayActive = false;
      if (tile.type === "gate") tile.isOpen = !tile.requiresRelay;
      if (tile.type === "bridge") tile.channels = { vertical: null, horizontal: null };
    }
    if (!levelBoard.sources.length) return new Set();
    const powered = new Set(levelBoard.sources);
    const queue = levelBoard.sources.map((tile) => ({ tile, color: tile.color, entryBit: 0 }));
    for (const source of levelBoard.sources) {
      source.isPowered = true;
      source.signalColor = source.color;
    }
    let gateOpened = true;
    while (queue.length || gateOpened) {
      gateOpened = false;
      while (queue.length) {
        const { tile, color, entryBit } = queue.shift();
        const bridgeEntry = entryBit & (PORT.NORTH | PORT.SOUTH) ? "vertical" : "horizontal";
        const allowedPorts = tile.type === "bridge" && entryBit
          ? bridgeEntry === "vertical" ? PORT.NORTH | PORT.SOUTH : PORT.EAST | PORT.WEST
          : tile.ports;
        for (const port of PORTS) {
          if (!(allowedPorts & port.bit)) continue;
          const neighbor = levelBoard.tileAt(tile.row + port.row, tile.col + port.col);
          if (!neighbor || !(neighbor.ports & port.opposite) || neighbor.type === "blocker" ||
            (neighbor.type === "gate" && !neighbor.isOpen) ||
            (neighbor.requiredColor && neighbor.requiredColor !== color) ||
            (neighbor.type !== "bridge" && neighbor.signalColor && neighbor.signalColor !== color)) continue;
          const targetChannel = neighbor.type === "bridge"
            ? port.opposite & (PORT.NORTH | PORT.SOUTH) ? "vertical" : "horizontal"
            : null;
          if (targetChannel && neighbor.channels[targetChannel]) continue;
          if (!targetChannel && powered.has(neighbor) && neighbor.signalColor === color) continue;
          neighbor.isPowered = true;
          if (targetChannel) neighbor.channels[targetChannel] = color;
          else neighbor.signalColor = color;
          neighbor.relayActive = neighbor.type === "relay";
          powered.add(neighbor);
          queue.push({ tile: neighbor, color, entryBit: port.opposite });
        }
      }
      if (levelBoard.relays.length && levelBoard.relays.every((relay) => powered.has(relay))) {
        for (const gate of levelBoard.grid.flat().filter((tile) => tile.type === "gate" && !tile.isOpen)) {
          gate.isOpen = true;
          gateOpened = true;
          queue.push(...powered);
        }
      }
    }
    levelBoard.poweredTiles = powered;
    if (effects) {
      for (const tile of powered) {
        if (previouslyPowered.has(tile)) continue;
        if (tile.type === "exit" || (tile.ports.toString(2).replace(/0/g, "").length >= 3)) {
          spawnBurst(layout.x + (tile.col + 0.5) * layout.tileSize, layout.y + (tile.row + 0.5) * layout.tileSize);
        }
      }
    }
    return powered;
  }

  propagatePower(board, false);

  const game = {
    state: "START_SCREEN",
    moves: 0,
    levelNumber: progress.unlockedLevel,
    levelCompleteAt: 0,
    message: "",
    history: [],
    surgeRemaining: board.surgeSeconds,
    hints: 0,
    shake: 0,
  };
  const GAME_STATE = Object.freeze({
    START_SCREEN: "START_SCREEN",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
  });

  function advanceLevel() {
    if (game.levelNumber >= LEVELS.length) {
      game.message = "Campaign complete";
      game.state = GAME_STATE.LEVEL_COMPLETE;
      return;
    }
    board = new Board(LEVELS[game.levelNumber]);
    generateLevel(board);
    propagatePower(board, false);
    game.levelNumber += 1;
    game.moves = 0;
    game.history.length = 0;
    game.surgeRemaining = board.surgeSeconds;
    game.hints = 0;
    game.state = GAME_STATE.PLAYING;
    particles.length = 0;
    pointer.hintTile = null;
    fitLayout();
    updateHover();
  }
  const audio = { muted: progress.muted, context: null };

  function playSound(kind) {
    if (audio.muted) return;
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return;
    audio.context = audio.context || new AudioEngine();
    const notes = kind === "complete" ? [523, 659, 784] : [kind === "rotate" ? 420 : kind === "lock" ? 280 : 150];
    for (const [index, frequency] of notes.entries()) {
      const oscillator = audio.context.createOscillator();
      const gain = audio.context.createGain();
      const start = audio.context.currentTime + index * 0.09;
      oscillator.type = kind === "invalid" ? "sawtooth" : "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      oscillator.connect(gain);
      gain.connect(audio.context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    }
  }

  function checkWin() {
    const allExitsPowered = board.exits.length > 0 && board.exits.every((exit) => exit.isPowered);
    const rotating = board.grid.flat().some((tile) => Math.abs(tile.targetAngle - tile.currentAngle) > 0.01);
    if (allExitsPowered && !rotating && game.state === "PLAYING") {
      game.state = "LEVEL_COMPLETE";
      game.levelCompleteAt = performance.now();
      game.shake = 8;
      const stars = Math.max(0, (game.moves <= board.par ? 3 : game.moves <= board.par + 3 ? 2 : 1) - game.hints);
      const oldBest = progress.bestByLevel[game.levelNumber] || { moves: Infinity, stars: 0 };
      progress.bestByLevel[game.levelNumber] = {
        moves: Math.min(oldBest.moves, game.moves),
        stars: Math.max(oldBest.stars, stars),
      };
      progress.unlockedLevel = Math.min(LEVELS.length, Math.max(progress.unlockedLevel, game.levelNumber + 1));
      saveProgress();
      playSound("complete");
    }
    return allExitsPowered && !rotating;
  }

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const state = {
    width: 800,
    height: 600,
    time: 0,
    lastFrame: 0,
    pointer: { x: 0, y: 0 },
  };
  const layout = { x: 180, y: 92, tileSize: 88 };
  const pointer = { hoveredTile: null, hintTile: null, hintDirection: 1, hintUntil: 0 };

  function fitLayout() {
    layout.tileSize = Math.min(440 / board.cols, 440 / board.rows);
    layout.x = (state.width - board.cols * layout.tileSize) / 2;
    layout.y = 92 + (440 - board.rows * layout.tileSize) / 2;
  }

  fitLayout();

  function pointerToCell(x, y) {
    const col = Math.floor((x - layout.x) / layout.tileSize);
    const row = Math.floor((y - layout.y) / layout.tileSize);
    if (row < 0 || col < 0 || row >= board.rows || col >= board.cols) return null;
    return { row, col };
  }

  function updateHover() {
    const cell = pointerToCell(state.pointer.x, state.pointer.y);
    pointer.hoveredTile = cell ? board.tileAt(cell.row, cell.col) : null;
    canvas.style.cursor = pointer.hoveredTile && !pointer.hoveredTile.isLocked ? "pointer" : "default";
  }

  function rotateTile(tile, direction) {
    if (!tile || tile.isLocked || game.state === "LEVEL_COMPLETE" || game.state === "GAME_OVER") return;
    if (game.state !== "PLAYING") return;
    if (board.grid.flat().some((candidate) => Math.abs(candidate.targetAngle - candidate.currentAngle) > 0.02)) return;
    game.history.push({
      tiles: board.grid.flat().map((previousTile) => ({
        tile: previousTile,
        ports: previousTile.ports,
        rotation: previousTile.rotation,
        currentAngle: previousTile.currentAngle,
        targetAngle: previousTile.targetAngle,
        hazardCountdown: previousTile.hazardCountdown,
        hazardMoveCount: previousTile.hazardMoveCount,
      })),
      moves: game.moves,
    });
    tile.rotate(direction);
    game.moves += 1;
    for (const hazard of board.grid.flat().filter((candidate) => candidate.hazardMovesEvery)) {
      hazard.hazardMoveCount += 1;
      if (hazard.hazardMoveCount >= hazard.hazardMovesEvery) {
        hazard.rotate(1);
        hazard.hazardMoveCount = 0;
      }
    }
    playSound("rotate");
    propagatePower(board);
  }

  function undoMove() {
    if (game.state !== "PLAYING" || !game.history.length) return;
    const previous = game.history.pop();
    for (const snapshot of previous.tiles) {
      snapshot.tile.ports = snapshot.ports;
      snapshot.tile.rotation = snapshot.rotation;
      snapshot.tile.currentAngle = snapshot.currentAngle;
      snapshot.tile.targetAngle = snapshot.targetAngle;
      snapshot.tile.hazardCountdown = snapshot.hazardCountdown;
      snapshot.tile.hazardMoveCount = snapshot.hazardMoveCount;
    }
    game.moves = previous.moves;
    propagatePower(board);
  }

  function resetLevel() {
    board.grid.flat().forEach((tile, index) => {
      const start = board.startingTiles[index];
      tile.ports = start.ports;
      tile.rotation = start.rotation;
      tile.currentAngle = start.currentAngle;
      tile.targetAngle = start.targetAngle;
      tile.type = start.type;
      tile.isLocked = start.isLocked;
      tile.hazardCountdown = start.hazardCountdown;
      tile.hazardMoveCount = start.hazardMoveCount;
      tile.isPowered = false;
    });
    game.moves = 0;
    game.history.length = 0;
    game.surgeRemaining = board.surgeSeconds;
    game.hints = 0;
    game.state = "PLAYING";
    particles.length = 0;
    pointer.hintTile = null;
    propagatePower(board);
  }

  function showHint() {
    if (game.state !== GAME_STATE.PLAYING) return;
    const tile = board.grid.flat().find((candidate) =>
      candidate.type === "wire" && !candidate.isLocked && candidate.ports !== candidate.basePorts,
    );
    if (!tile) return;
    let turns = 1;
    while (turns < 4 && rotateMask(tile.ports, turns) !== tile.basePorts) turns += 1;
    pointer.hintTile = tile;
    pointer.hintDirection = turns === 3 ? -1 : 1;
    pointer.hintUntil = state.time + 3;
    game.hints += 1;
    progress.hintsUsed += 1;
    saveProgress();
  }

  function toggleLock(tile) {
    if (game.state !== "PLAYING") return;
    if (!tile || ["source", "exit", "blocker"].includes(tile.type)) return;
    tile.isLocked = !tile.isLocked;
    playSound("lock");
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    ctx.setTransform(canvas.width / state.width, 0, 0, canvas.height / state.height, 0, 0);
    fitLayout();
    updateHover();
    render();
  }

  function handlePointer(event) {
    const bounds = canvas.getBoundingClientRect();
    state.pointer.x = (event.clientX - bounds.left) * state.width / bounds.width;
    state.pointer.y = (event.clientY - bounds.top) * state.height / bounds.height;
    updateHover();
  }

  function selectLevel(levelNumber) {
    if (game.state !== GAME_STATE.START_SCREEN) return;
    game.levelNumber = Math.max(1, Math.min(progress.unlockedLevel, levelNumber));
    board = new Board(LEVELS[game.levelNumber - 1]);
    generateLevel(board);
    propagatePower(board, false);
    game.moves = 0;
    game.history.length = 0;
    game.surgeRemaining = board.surgeSeconds;
    game.hints = 0;
    fitLayout();
  }

  function handlePress(event) {
    if (!event.isPrimary || (event.button !== 0 && event.button !== 2)) return;
    handlePointer(event);
    if (event.button === 0 && handleHudPress(state.pointer.x, state.pointer.y)) return;
    if (event.shiftKey && event.button === 0) {
      toggleLock(pointer.hoveredTile);
      return;
    }
    if (pointer.hoveredTile && pointer.hoveredTile.isLocked) {
      spawnBurst(state.pointer.x, state.pointer.y, "#f0a36d", 5);
      playSound("invalid");
      return;
    }
    rotateTile(pointer.hoveredTile, event.button === 2 ? -1 : 1);
  }

  function handleHudPress(x, y) {
    if (handleOverlayPress(x, y)) return true;
    if (y >= 24 && y <= 58 && x >= 680 && x <= 776) {
      audio.muted = !audio.muted;
      progress.muted = audio.muted;
      saveProgress();
      return true;
    }
    if (y < 540 || y > 592) return false;
    if (x >= 184 && x <= 278) undoMove();
    else if (x >= 286 && x <= 380) resetLevel();
    else if (x >= 388 && x <= 482) showHint();
    else return false;
    return true;
  }

  function handleOverlayPress(x, y) {
    const overlayStates = [GAME_STATE.START_SCREEN, GAME_STATE.PAUSED, GAME_STATE.LEVEL_COMPLETE, GAME_STATE.GAME_OVER];
    if (!overlayStates.includes(game.state)) return false;
    if (game.state === GAME_STATE.START_SCREEN && y >= 317 && y <= 341) {
      if (x >= 292 && x <= 360) selectLevel(game.levelNumber - 1);
      else if (x >= 440 && x <= 508) selectLevel(game.levelNumber + 1);
      return true;
    }
    if (x < 290 || x > 510 || y < 330 || y > 420) return true;
    if (game.state === GAME_STATE.START_SCREEN) game.state = GAME_STATE.PLAYING;
    else if (game.state === GAME_STATE.PAUSED) game.state = GAME_STATE.PLAYING;
    else if (game.state === GAME_STATE.LEVEL_COMPLETE) {
      if (game.message === "Campaign complete") {
        game.message = "";
        game.state = GAME_STATE.START_SCREEN;
        selectLevel(1);
        game.state = GAME_STATE.PLAYING;
      } else advanceLevel();
    }
    else if (game.state === GAME_STATE.GAME_OVER) resetLevel();
    else return false;
    return true;
  }

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (game.state === GAME_STATE.PLAYING) game.state = GAME_STATE.PAUSED;
      else if (game.state === GAME_STATE.PAUSED) game.state = GAME_STATE.PLAYING;
      return;
    }
    if (game.state === GAME_STATE.START_SCREEN && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      selectLevel(game.levelNumber + (event.key === "ArrowRight" ? 1 : -1));
      return;
    }
    if (event.key.toLowerCase() === "l") toggleLock(pointer.hoveredTile);
    if (event.key.toLowerCase() === "m") {
      audio.muted = !audio.muted;
      progress.muted = audio.muted;
      saveProgress();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undoMove();
    }
  });

  function drawTile(tile, time) {
    const size = layout.tileSize;
    const x = layout.x + tile.col * size;
    const y = layout.y + tile.row * size;
    const center = size / 2;
    ctx.fillStyle = "#0b1a27";
    ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
    ctx.strokeStyle = "#193141";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3.5, y + 3.5, size - 7, size - 7);
    ctx.save();
    ctx.translate(x + center, y + center);
    ctx.rotate(tile.currentAngle);
    const powerPalette = { red: "#ff647c", blue: "#68a7ff", cyan: "#00e4ef" };
    const trace = tile.isPowered ? powerPalette[tile.signalColor] || "#00e4ef" : "#465a6e";
    ctx.strokeStyle = trace;
    ctx.fillStyle = trace;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.shadowColor = tile.isPowered ? "#00e4ef" : "transparent";
    ctx.shadowBlur = tile.isPowered ? 12 + Math.sin(time * 4 + tile.row) * 3 : 0;
    if (tile.type !== "blocker" && tile.type !== "empty") {
      if (tile.type === "bridge") {
        const vertical = tile.channels?.vertical;
        const horizontal = tile.channels?.horizontal;
        const colorFor = (color) => color === "red" ? "#ff647c" : color === "blue" ? "#68a7ff" : "#465a6e";
        ctx.lineWidth = 6;
        ctx.strokeStyle = colorFor(vertical);
        ctx.beginPath();
        ctx.moveTo(0, -center + 3);
        ctx.lineTo(0, center - 3);
        ctx.stroke();
        ctx.strokeStyle = colorFor(horizontal);
        ctx.beginPath();
        ctx.moveTo(-center + 3, 0);
        ctx.lineTo(-8, 0);
        ctx.moveTo(8, 0);
        ctx.lineTo(center - 3, 0);
        ctx.stroke();
      } else {
        for (const port of PORTS) {
          if (!(tile.basePorts & port.bit)) continue;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(port.col * (center - 3), port.row * (center - 3));
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(port.col * (center - 8), port.row * (center - 8), 3, 0, Math.PI * 2);
          ctx.fill();
          if (tile.isPowered) {
            const progress = (time * 44 + tile.row * 17 + tile.col * 9) % (center - 12);
            ctx.beginPath();
            ctx.arc(port.col * progress, port.row * progress, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = "#ffd166";
            ctx.fill();
          }
        }
        ctx.beginPath();
        ctx.arc(0, 0, tile.type === "source" || tile.type === "exit" ? 9 : 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tile.type === "blocker") {
      ctx.fillStyle = "#273440";
      ctx.fillRect(-18, -18, 36, 36);
      ctx.strokeStyle = "#546575";
      ctx.lineWidth = 2;
      ctx.strokeRect(-18, -18, 36, 36);
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(9, 9);
      ctx.moveTo(9, -9);
      ctx.lineTo(-9, 9);
      ctx.stroke();
    }
    if (tile.type === "source" || tile.type === "exit") {
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.strokeStyle = tile.isPowered ? "#ffd166" : "#4b6877";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = tile.type === "source" ? "#ffd166" : tile.isPowered ? "#ffd166" : "#607785";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tile.type === "source" ? "P" : "E", 0, 1);
    }
    ctx.restore();
    if (pointer.hoveredTile === tile) {
      ctx.strokeStyle = tile.isLocked ? "#f0a36d" : "#c2faff";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);
      if (tile.isLocked) {
        ctx.fillStyle = "#f0a36d";
        ctx.fillRect(x + size - 21, y + 8, 12, 10);
        ctx.beginPath();
        ctx.arc(x + size - 15, y + 8, 4, Math.PI, 0);
        ctx.strokeStyle = "#f0a36d";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (pointer.hintTile === tile && state.time < pointer.hintUntil) {
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 9, y + 9, size - 18, size - 18);
      ctx.fillStyle = "#ffd166";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(pointer.hintDirection > 0 ? "+90" : "-90", x + size / 2, y + 18);
    }
    if (tile.hazardInterval) {
      ctx.beginPath();
      ctx.arc(x + center, y + center, center - 7, -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * tile.hazardCountdown / tile.hazardInterval);
      ctx.strokeStyle = "#ff8b76";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function render() {
    const gradient = ctx.createLinearGradient(0, 0, state.width, state.height);
    gradient.addColorStop(0, "#0b1c29");
    gradient.addColorStop(1, "#08131f");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.fillStyle = "#d9e8ef";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = "600 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(`LEVEL ${game.levelNumber} · ${board.name}`, 28, 37);
    ctx.fillStyle = "#7e9aaa";
    ctx.font = "13px Consolas, monospace";
    ctx.fillText(`MOVES ${game.moves}     PAR ${board.par}`, 28, 61);
    const stars = Math.max(0, (game.moves <= board.par ? 3 : game.moves <= board.par + 3 ? 2 : 1) - game.hints);
    ctx.fillStyle = "#ffd166";
    ctx.textAlign = "right";
    ctx.font = "19px sans-serif";
    ctx.fillText(`${"★".repeat(stars)}${"☆".repeat(3 - stars)}`, 654, 47);
    ctx.fillStyle = "#102534";
    ctx.fillRect(680, 24, 96, 34);
    ctx.strokeStyle = "#284759";
    ctx.strokeRect(680.5, 24.5, 95, 33);
    ctx.fillStyle = "#a9c2ce";
    ctx.font = "12px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(audio.muted ? "SOUND OFF · M" : "SOUND ON · M", 729, 47);
    if (board.surgeSeconds) {
      const progress = Math.max(0, game.surgeRemaining / board.surgeSeconds);
      ctx.fillStyle = "#183140";
      ctx.fillRect(layout.x, 70, board.cols * layout.tileSize, 5);
      ctx.fillStyle = progress < 0.25 ? "#ff6b6b" : "#ffd166";
      ctx.fillRect(layout.x, 70, board.cols * layout.tileSize * progress, 5);
    }
    for (const tile of board.grid.flat()) drawTile(tile, state.time);
    for (const [label, x] of [["UNDO", 184], ["RESET", 286], ["HINT", 388]]) {
      ctx.fillStyle = "#102534";
      ctx.fillRect(x, 548, 94, 34);
      ctx.strokeStyle = "#284759";
      ctx.strokeRect(x + 0.5, 548.5, 93, 33);
      ctx.fillStyle = "#a9c2ce";
      ctx.font = "12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + 47, 565);
    }
    ctx.fillStyle = "#6b8593";
    ctx.font = "11px Consolas, monospace";
    ctx.fillText("CLICK: ROTATE     RIGHT-CLICK: REVERSE     SHIFT/ L: LOCK", 400, 598);
    for (const particle of particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if ([GAME_STATE.START_SCREEN, GAME_STATE.PAUSED, GAME_STATE.LEVEL_COMPLETE, GAME_STATE.GAME_OVER].includes(game.state)) {
      ctx.fillStyle = "rgba(3, 10, 17, .78)";
      ctx.fillRect(0, 0, state.width, state.height);
      const title = game.message || {
        START_SCREEN: "READY TO CONNECT?",
        PAUSED: "CIRCUIT PAUSED",
        LEVEL_COMPLETE: "CIRCUIT COMPLETE",
        GAME_OVER: "CIRCUIT OVERLOADED",
      }[game.state];
      const action = game.message === "Campaign complete" ? "REPLAY CAMPAIGN" : {
        START_SCREEN: "START PUZZLE",
        PAUSED: "RESUME",
        LEVEL_COMPLETE: "NEXT LEVEL",
        GAME_OVER: "TRY AGAIN",
      }[game.state];
      ctx.textAlign = "center";
      ctx.fillStyle = game.state === GAME_STATE.GAME_OVER ? "#ff8b76" : "#e4f6fb";
      ctx.font = "600 25px 'Trebuchet MS', sans-serif";
      ctx.fillText(title, 400, 310);
      ctx.fillStyle = "#00d9eb";
      ctx.fillRect(312, 345, 176, 46);
      ctx.fillStyle = "#07111c";
      ctx.font = "bold 13px Consolas, monospace";
      ctx.textBaseline = "middle";
      ctx.fillText(action, 400, 368);
      ctx.textBaseline = "alphabetic";
      if (game.state === GAME_STATE.START_SCREEN) {
        ctx.fillStyle = "#9bb4c0";
        ctx.font = "13px Consolas, monospace";
        ctx.fillText(`LEVEL ${game.levelNumber} OF ${LEVELS.length}`, 400, 333);
        ctx.fillStyle = "#00d9eb";
        ctx.font = "bold 18px Consolas, monospace";
        ctx.fillText("‹", 326, 333);
        ctx.fillText("›", 474, 333);
      }
    }
  }

  function frame(timestamp) {
    const deltaTime = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, 0.05) : 0;
    state.lastFrame = timestamp;
    state.time += deltaTime;
    if (state.time >= pointer.hintUntil) pointer.hintTile = null;
    if (game.state === "PLAYING" && game.surgeRemaining > 0) {
      game.surgeRemaining = Math.max(0, game.surgeRemaining - deltaTime);
      if (game.surgeRemaining === 0) {
        game.state = "GAME_OVER";
        game.shake = 10;
        playSound("invalid");
      }
    }
    if (game.state === "PLAYING") {
      let hazardShifted = false;
      for (const tile of board.grid.flat()) {
        if (!tile.hazardInterval) continue;
        tile.hazardCountdown -= deltaTime;
        if (tile.hazardCountdown <= 0) {
          tile.rotate(1);
          tile.hazardCountdown = tile.hazardInterval;
          hazardShifted = true;
        }
      }
      if (hazardShifted) propagatePower(board);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.life -= deltaTime;
      particle.x += particle.vx * deltaTime;
      particle.y += particle.vy * deltaTime;
      particle.vy += 35 * deltaTime;
      if (particle.life <= 0) particles.splice(i, 1);
    }
    for (const tile of board.grid.flat()) {
      tile.currentAngle += (tile.targetAngle - tile.currentAngle) * (1 - Math.exp(-14 * deltaTime));
      if (Math.abs(tile.targetAngle - tile.currentAngle) < 0.002) tile.currentAngle = tile.targetAngle;
    }
    checkWin();
    game.shake *= Math.exp(-7 * deltaTime);
    ctx.save();
    if (game.shake > 0.1) ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    render(deltaTime);
    ctx.restore();
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("pointermove", handlePointer);
  canvas.addEventListener("pointerdown", handlePress);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  window.addEventListener("resize", resize);
  if ("ResizeObserver" in window) {
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
  }
  resize();
  requestAnimationFrame(frame);
})();
