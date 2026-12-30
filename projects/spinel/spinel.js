// Draws the diffraction pattern of a squeezed metal from strains worked out by SPINEL.
// strain.bin holds the strain for a stress of 1 GPa in every grain orientation SPINEL sampled, as differences
// between whole numbers of small steps, gzipped. Strain is proportional to stress, so the page only has to scale it. SPINEL counts squeezing as positive.
(async () => {
  const root = document.getElementById("spinel");
  if (!root) return;
  let about, numbers;
  try {
    const [first, second] = await Promise.all([fetch(root.dataset.about), fetch(root.dataset.values)]);
    about = await first.json();
    numbers = new Int16Array(await new Response(second.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  } catch {
    return; // the still picture stays
  }
  const AZIMUTHS = 180; // SPINEL works round the detector in steps of 2 degrees
  let from = 0;
  const take = (count) => {
    const list = new Float64Array(count);
    let sum = 0;
    for (let i = 0; i < count; i++) list[i] = (sum += numbers[from + i]) * about.step;
    from += count;
    return list;
  };
  for (const metal of Object.values(about.materials)) {
    metal.along = metal.lines.map(() => take(about.phi)); // the same at every azimuth
    metal.across = metal.lines.map(() => take(about.phi * AZIMUTHS));
  }

  const MOST = { gold: 2, iron: 8, tin: 0.6 }, START = { gold: 1.2, iron: 5, tin: 0.4 }; // GPa
  const WIDTH = 0.1; // full width of each line, in degrees
  const $ = (id) => document.getElementById(id);
  const canvas = $("spinel-canvas"), slider = $("spinel-stress"), play = $("spinel-play"), readout = $("spinel-readout");
  const pen = canvas.getContext("2d"), font = getComputedStyle(root).fontFamily;
  const chosen = (name) => root.querySelector(`input[name=${name}]:checked`).value;
  const COLUMNS = 900;

  // How strong the diffraction is at each angle, along each azimuth and added up over all of them
  const pattern = (metal, way, stress) => {
    const [low, high] = metal.range, step = (high - low) / COLUMNS, map = new Float32Array(COLUMNS * AZIMUTHS);
    metal.lines.forEach(({ d, I }, n) => {
      const strain = metal[way][n], each = I / about.phi;
      for (let azimuth = 0; azimuth < AZIMUTHS; azimuth++) for (let i = 0; i < about.phi; i++) {
        const e = strain[way === "across" ? azimuth * about.phi + i : i] * stress;
        const at = ((360 / Math.PI) * Math.asin(metal.wavelength / (2 * d * (1 - e))) - low) / step - 0.5, left = Math.floor(at);
        if (left < 0 || left >= COLUMNS - 1) continue;
        map[azimuth * COLUMNS + left] += each * (left + 1 - at);
        map[azimuth * COLUMNS + left + 1] += each * (at - left);
      }
    });
    const sigma = WIDTH / 2.3548 / step, reach = Math.ceil(4 * sigma), bell = [];
    for (let i = -reach; i <= reach; i++) bell.push(Math.exp(-0.5 * (i / sigma) ** 2));
    const smooth = new Float32Array(map.length), total = new Float64Array(COLUMNS);
    for (let azimuth = 0; azimuth < AZIMUTHS; azimuth++) for (let column = 0; column < COLUMNS; column++) {
      const v = map[azimuth * COLUMNS + column];
      if (!v) continue;
      for (let i = -reach; i <= reach; i++) {
        const to = column + i;
        if (to >= 0 && to < COLUMNS) smooth[azimuth * COLUMNS + to] += v * bell[i + reach];
      }
    }
    for (let i = 0; i < smooth.length; i++) total[i % COLUMNS] += smooth[i] / AZIMUTHS;
    return { smooth, total, low, step };
  };

  const picture = Object.assign(document.createElement("canvas"), { width: COLUMNS, height: AZIMUTHS });
  const still = {};
  const draw = () => {
    const key = chosen("spinel-metal"), metal = about.materials[key], way = chosen("spinel-way"), stress = +slider.value;
    const now = pattern(metal, way, stress), before = (still[key] ??= pattern(metal, "along", 0));
    const width = canvas.clientWidth, small = width < 560, ratio = Math.min(devicePixelRatio || 1, 2), letters = small ? 12 : 14;
    const left = small ? 40 : 56, right = width - 8, top = 50, tall = small ? 170 : 250, base = top + tall + (small ? 165 : 215), height = base + 46;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.height = `${height}px`;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const [low, high] = metal.range, x = (angle) => left + ((angle - low) / (high - low)) * (right - left);
    const write = (text, at, up, { align = "left", colour = "#4c616b", weight = 400 } = {}) => {
      pen.font = `${weight} ${letters}px ${font}`;
      pen.textAlign = align;
      pen.fillStyle = colour;
      pen.fillText(text, at, up);
    };

    // The rings, unrolled: angle across, and position round the ring going up
    const image = pen.createImageData(COLUMNS, AZIMUTHS), strongest = Math.max(...metal.lines.map(({ I }) => I)) * 0.75;
    for (let row = 0; row < AZIMUTHS; row++) for (let column = 0; column < COLUMNS; column++) {
      const share = Math.min(1, now.smooth[(AZIMUTHS - 1 - row) * COLUMNS + column] / strongest) ** 0.6, i = (row * COLUMNS + column) * 4;
      image.data[i] = 11 + share * 221;
      image.data[i + 1] = 32 + share * 212;
      image.data[i + 2] = 52 + share * 197;
      image.data[i + 3] = 255;
    }
    picture.getContext("2d").putImageData(image, 0, 0);
    pen.drawImage(picture, left, top, right - left, tall);
    write("Position round the ring", left, 16, { colour: "#12252d", weight: 600 });
    write("0°", left - 7, top + 10, { align: "right" }); // only the ends and middle are marked
    write("180°", left - 7, top + tall / 2 + 4, { align: "right" });
    write("360°", left - 7, top + tall, { align: "right" });
    let last = -99;
    for (const { hkl, d } of metal.lines) {
      const at = x((360 / Math.PI) * Math.asin(metal.wavelength / (2 * d)));
      if (at - last > (small ? 26 : 32)) write(hkl, (last = at), top - 9, { align: "center" });
    }

    // The pattern, against the one with no stress
    const most = Math.max(...before.total), y = (v) => base - (v / most) * (base - top - tall - 44);
    const line = (list, colour, thick, fill) => {
      pen.beginPath();
      list.forEach((v, i) => pen[i ? "lineTo" : "moveTo"](left + ((i + 0.5) / COLUMNS) * (right - left), y(v)));
      if (fill) {
        pen.lineTo(right, base);
        pen.lineTo(left, base);
        pen.fillStyle = colour;
        pen.fill();
      } else {
        pen.strokeStyle = colour;
        pen.lineWidth = thick;
        pen.stroke();
      }
    };
    write("Added up round the ring", left, top + tall + 30, { colour: "#12252d", weight: 600 });
    line(before.total, "#d3dfe3", 0, true);
    line(now.total, "#14566f", 2);
    pen.fillStyle = "#4c616b";
    pen.fillRect(left, base, right - left, 1);
    const every = high - low > 12 ? 2 : 1;
    for (let angle = Math.ceil(low / every) * every; angle < high; angle += every) if (!small || (angle / every) % 2 === 0) write(`${angle}°`, x(angle), base + 18, { align: "center" });
    write("Angle of the diffracted X-rays (2θ)", (left + right) / 2, base + 38, { align: "center", colour: "#12252d" });
    readout.textContent = stress < 0.005 ? "No stress" : `Stress difference ${stress.toFixed(stress < 1 ? 2 : 1)} GPa`;
    slider.setAttribute("aria-valuetext", readout.textContent);
  };

  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = "Play";
  };
  const start = () => {
    const most = +slider.max;
    let begun;
    play.textContent = "Pause";
    const tick = (time) => {
      begun ??= time;
      const share = (time - begun) / 5000; // up and back down in five seconds
      slider.value = most * Math.sin(Math.min(1, share) * Math.PI);
      draw();
      if (share >= 1) stop(); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  const setUp = () => {
    const key = chosen("spinel-metal");
    slider.max = MOST[key];
    slider.step = MOST[key] / 200;
    slider.value = START[key];
  };
  setUp();
  slider.addEventListener("input", () => { stop(); draw(); });
  play.addEventListener("click", () => (frame ? stop() : start()));
  root.addEventListener("change", (e) => {
    if (e.target.name === "spinel-metal") { stop(); setUp(); }
    if (e.target.type === "radio") draw();
  });
  new ResizeObserver(() => { if (canvas.clientWidth) draw(); }).observe(root);
  root.querySelector(".still")?.remove();
  root.querySelector(".live").hidden = false;
  draw();
})();
