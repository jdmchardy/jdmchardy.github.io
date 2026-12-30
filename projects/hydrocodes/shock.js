// Plays two TRACE runs: a target of plastic (50 µm) on titanium (20 µm), pushed from the left.
// shock.json describes the saved runs, and shock.bin holds their pressure and temperature every 0.1 µm and 0.05 ns,
// as whole numbers of small steps, each stored as its difference from the one before, and gzipped.
(async () => {
  const root = document.getElementById("shock");
  if (!root) return;
  let data, numbers;
  try {
    const [about, packed] = await Promise.all([fetch(root.dataset.runs), fetch(root.dataset.values)]);
    data = await about.json();
    const unpacked = packed.body.pipeThrough(new DecompressionStream("gzip"));
    numbers = new Int16Array(await new Response(unpacked).arrayBuffer());
  } catch {
    return; // the still picture stays
  }
  const size = data.nx * data.nt;
  for (let i = 0; i < numbers.length; i++) if (i % data.nx) numbers[i] += numbers[i - 1];
  Object.values(data.runs).forEach((run, i) => {
    run.P = numbers.subarray(2 * i * size, (2 * i + 1) * size);
    run.T = numbers.subarray((2 * i + 1) * size, (2 * i + 2) * size);
  });

  const FIELDS = {
    P: {
      unit: "GPa", name: "Pressure", floor: -5, low: 0, high: 50, ticks: [0, 10, 20, 30, 40, 50],
      ramp: [[0, "#f1f5f6"], [0.2, "#c3dbe3"], [0.45, "#6fa6bb"], [0.75, "#1b5c79"], [1, "#0b2034"]], line: "#14566f",
    },
    T: {
      unit: "K", name: "Temperature", floor: 0, low: 300, high: 3000, ticks: [1000, 2000, 3000],
      ramp: [[0, "#fbf3e4"], [0.2, "#f6d59c"], [0.45, "#e3913f"], [0.75, "#a33f17"], [1, "#4a140a"]], line: "#a33f17",
    },
  };
  const RIGHT = 90, END = (data.nt - 1) * data.dt; // µm and ns shown
  const number = new Intl.NumberFormat("en-GB");
  const $ = (id) => document.getElementById(id);
  const canvas = $("shock-canvas"), slider = $("shock-time"), play = $("shock-play"), readout = $("shock-readout");
  const chosen = (name) => root.querySelector(`input[name=${name}]:checked`).value;
  const pen = canvas.getContext("2d");
  const font = getComputedStyle(root).fontFamily;

  const mix = (stops, at) => {
    const i = Math.max(1, stops.findIndex(([edge]) => edge >= at));
    const [a, from] = stops[i - 1], [b, to] = stops[i], share = Math.min(1, Math.max(0, (at - a) / (b - a)));
    return [1, 3, 5].map((k) => {
      const [u, v] = [from, to].map((hex) => parseInt(hex.slice(k, k + 2), 16));
      return Math.round(u + (v - u) * share);
    });
  };
  const value = (run, field, step, column) => {
    const steps = data.runs[run][field][step * data.nx + column];
    return steps === data.none ? null : steps * data.step[field];
  };

  // The map of the whole run, one pixel for each saved value. It is only drawn once for each choice.
  const maps = {};
  const mapOf = (run, field) => (maps[run + field] ??= (() => {
    const map = Object.assign(document.createElement("canvas"), { width: data.nx, height: data.nt });
    const image = map.getContext("2d").createImageData(data.nx, data.nt), { ramp, low, high } = FIELDS[field];
    const colours = Array.from({ length: 256 }, (_, i) => [...mix(ramp, i / 255), 255]);
    for (let step = 0; step < data.nt; step++) for (let column = 0; column < data.nx; column++) {
      const v = value(run, field, step, column);
      if (v !== null) image.data.set(colours[Math.round(255 * Math.min(1, Math.max(0, (v - low) / (high - low))))], ((data.nt - 1 - step) * data.nx + column) * 4);
    }
    map.getContext("2d").putImageData(image, 0, 0);
    return map;
  })());

  const draw = () => {
    const run = chosen("shock-drive"), field = chosen("shock-field"), step = +slider.value;
    const { name, unit, floor, high, ticks, line } = FIELDS[field], saved = data.runs[run];
    const width = canvas.clientWidth, small = width < 560, ratio = Math.min(devicePixelRatio || 1, 2);
    const left = small ? 40 : 52, right = width - 8, top = 30, middle = small ? 185 : 235, gap = 44, tall = small ? 235 : 300;
    const mapTop = middle + gap, mapEnd = mapTop + tall, height = mapEnd + 46;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.height = `${height}px`;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const x = (um) => left + (um / RIGHT) * (right - left);
    const y = (v) => middle - ((v - floor) / (high - floor)) * (middle - top);
    const yt = (ns) => mapEnd - (ns / END) * tall;
    const letters = small ? 12 : 14;
    const write = (text, at, up, { align = "left", colour = "#4c616b", weight = 400 } = {}) => {
      pen.font = `${weight} ${letters}px ${font}`;
      pen.textAlign = align;
      pen.fillStyle = colour;
      pen.fillText(text, at, up);
    };
    const stroke = (colour, thick, points, dash = []) => {
      pen.beginPath();
      points.forEach(([a, b], i) => (i ? pen.lineTo(a, b) : pen.moveTo(a, b)));
      pen.strokeStyle = colour;
      pen.lineWidth = thick;
      pen.setLineDash(dash);
      pen.stroke();
      pen.setLineDash([]);
    };

    // Above: the target at this moment
    const [front, face, rear] = [saved.front[step], saved.face[step], Math.min(saved.rear[step], RIGHT)];
    pen.fillStyle = "#eef4f5";
    pen.fillRect(x(front), top, x(face) - x(front), middle - top);
    pen.fillStyle = "#d9e3e6";
    pen.fillRect(x(face), top, x(rear) - x(face), middle - top);
    write(`${name}, ${unit}`, left, 16, { colour: "#12252d", weight: 600 });
    write("Plastic", x((front + face) / 2), top + 18, { align: "center" });
    write("Titanium", x((face + rear) / 2), top + 18, { align: "center" });
    for (const tick of ticks) {
      stroke("rgb(76 97 107 / 0.2)", 1, [[left, y(tick)], [right, y(tick)]]);
      write(number.format(tick), left - 7, y(tick) + 4, { align: "right" });
    }
    const points = [];
    for (let column = 0; column < data.nx; column++) {
      const v = value(run, field, step, column), um = data.dx * (column + 0.5);
      if (v !== null && um <= RIGHT) points.push([x(um), y(Math.max(floor, Math.min(high, v)))]);
    }
    stroke(line, 2.25, points);

    // Below: the whole run, with time going up
    write("Time, ns", left, mapTop - 12, { colour: "#12252d", weight: 600 });
    pen.imageSmoothingEnabled = true;
    pen.save();
    pen.beginPath();
    pen.rect(left, mapTop, right - left, tall);
    pen.clip();
    pen.drawImage(mapOf(run, field), x(0), mapTop, x(data.nx * data.dx) - x(0), tall);
    const edge = (list) => list.map((um, i) => [x(um), yt(i * data.dt)]);
    stroke("#12252d", 1.2, edge(saved.face));
    stroke("#4c616b", 1, edge(saved.front));
    stroke("#4c616b", 1, edge(saved.rear));
    stroke("#12252d", 1.5, edge(saved.point.map(([um]) => um)), [2, 4]);
    pen.restore();
    for (const ns of [0, 5, 10, 15]) write(ns, left - 7, yt(ns) + 4, { align: "right" });
    for (let um = 0; um <= 80; um += 20) write(um, x(um), mapEnd + 18, { align: "center" });
    write("Distance, µm", (left + right) / 2, mapEnd + 38, { align: "center", colour: "#12252d" });
    const now = yt(step * data.dt);
    stroke("#ffffff", 4, [[left, now], [right, now]]);
    stroke("#12252d", 1.75, [[left, now], [right, now]]);

    // The followed point, on both
    const [um, p, t] = saved.point[step];
    for (const up of [y(Math.max(floor, Math.min(high, field === "P" ? p : t))), now]) {
      pen.beginPath();
      pen.arc(x(um), up, 6, 0, 2 * Math.PI);
      pen.fillStyle = "#12252d";
      pen.fill();
      pen.strokeStyle = "#fff";
      pen.lineWidth = 2;
      pen.stroke();
    }
    readout.textContent = `${(step * data.dt).toFixed(1)} ns. At the marked point: ${Math.round(p)} GPa, ${number.format(Math.round(t / 100) * 100)} K`;
    slider.setAttribute("aria-valuetext", readout.textContent);
  };

  let frame = 0, untouched = true; // it opens part of the way through, and plays from the beginning
  const opening = () => { slider.value = Math.round({ one: 5, two: 9 }[chosen("shock-drive")] / data.dt); }; // ns, with the shock still in the plastic
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = "Play";
  };
  const start = () => {
    let last;
    if (untouched || +slider.value >= data.nt - 1) slider.value = 0;
    untouched = false;
    play.textContent = "Pause";
    let step = +slider.value;
    const tick = (now) => {
      step += last === undefined ? 0 : ((now - last) / 1000) * (2.4 / data.dt); // 2.4 ns a second
      last = now;
      slider.value = Math.min(Math.floor(step), data.nt - 1);
      draw();
      if (step >= data.nt - 1) stop(); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  slider.max = data.nt - 1;
  opening();
  slider.addEventListener("input", () => { untouched = false; stop(); draw(); });
  play.addEventListener("click", () => (frame ? stop() : start()));
  root.addEventListener("change", (e) => { if (e.target.name === "shock-drive" && untouched) opening(); if (e.target.type === "radio") draw(); });
  new ResizeObserver(() => draw()).observe(root);
  root.querySelector(".still").remove();
  root.querySelector(".live").hidden = false;
  draw();
})();
