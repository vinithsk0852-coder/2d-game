(() => {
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
