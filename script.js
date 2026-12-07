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
    constructor({ row, col, type = "empty", ports = 0, isLocked = false, required = false, color = "cyan" }) {
      this.row = row;
      this.col = col;
      this.type = type;
      this.ports = ports;
      this.isLocked = isLocked;
      this.required = required;
      this.color = color;
      this.isPowered = false;
      this.currentAngle = 0;
      this.targetAngle = 0;
      this.relayActive = false;
      this.hazard = false;
      this.channels = null;
      this.rotation = 0;
    }

    rotate(direction) {
      this.ports = rotateMask(this.ports, direction);
      this.rotation = (this.rotation + direction + 4) % 4;
      this.targetAngle = this.rotation * Math.PI / 2;
    }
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

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    ctx.setTransform(canvas.width / state.width, 0, 0, canvas.height / state.height, 0, 0);
    render();
  }

  function handlePointer(event) {
    const bounds = canvas.getBoundingClientRect();
    state.pointer.x = (event.clientX - bounds.left) * state.width / bounds.width;
    state.pointer.y = (event.clientY - bounds.top) * state.height / bounds.height;
  }

  function render() {
    const gradient = ctx.createLinearGradient(0, 0, state.width, state.height);
    gradient.addColorStop(0, "#0b1c29");
    gradient.addColorStop(1, "#08131f");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.fillStyle = "#7893a2";
    ctx.font = "500 15px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("CIRCUIT SHUFFLE", state.width / 2, state.height / 2 - 7);
    ctx.fillStyle = "#496574";
    ctx.font = "13px 'Space Grotesk', sans-serif";
    ctx.fillText("Initializing circuit board...", state.width / 2, state.height / 2 + 20);
  }

  function frame(timestamp) {
    const deltaTime = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, 0.05) : 0;
    state.lastFrame = timestamp;
    state.time += deltaTime;
    render(deltaTime);
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("pointermove", handlePointer);
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
})();
