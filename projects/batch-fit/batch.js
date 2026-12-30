// Steps through 41 made-up diffraction patterns of iron and the peaks that batch-fit found in each.
// fits.json holds the patterns with their background taken off, and the height, position, width and shape of every fitted peak.
(async () => {
  const root = document.getElementById("batch");
  if (!root) return;
  let about;
  try {
    about = await (await fetch(root.dataset.about)).json();
  } catch {
    return; // the still picture stays
  }
  const { pressure, fits, data, step, unit } = about, points = data[0].length, low = about.from, high = low + (points - 1) * step;
  const $ = (id) => document.getElementById(id);
  const canvas = $("batch-canvas"), slider = $("batch-number"), play = $("batch-play"), readout = $("batch-readout");
  const pen = canvas.getContext("2d"), font = getComputedStyle(root).fontFamily;

  // The peak shape batch-fit uses: part Gaussian, part Lorentzian
  const peak = (at, [height, centre, width, mix]) => {
    const away = ((at - centre) / (width / 2)) ** 2;
    return height * ((1 - mix) * Math.exp(-Math.LN2 * away) + mix / (1 + away));
  };

  const map = Object.assign(document.createElement("canvas"), { width: points, height: data.length });
  const image = map.getContext("2d").createImageData(points, data.length);
  data.forEach((row, n) => row.forEach((v, i) => {
    const share = Math.min(1, Math.max(0, v * unit)) ** 0.6, at = ((data.length - 1 - n) * points + i) * 4;
    image.data.set([11 + share * 221, 32 + share * 212, 52 + share * 197, 255], at);
  }));
  map.getContext("2d").putImageData(image, 0, 0);

  const draw = () => {
    const now = +slider.value, width = canvas.clientWidth, small = width < 560, ratio = Math.min(devicePixelRatio || 1, 2), letters = small ? 12 : 14;
    const left = small ? 34 : 48, right = width - 8, top = 30, tall = small ? 200 : 260, start = top + tall + 50, base = start + (small ? 130 : 180), under = base + 56, height = under + 50;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.height = `${height}px`;
    }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const x = (angle) => left + ((angle - low) / (high - low)) * (right - left), row = tall / data.length, up = (n) => top + tall - (n + 0.5) * row;
    const write = (text, at, y, { align = "left", colour = "#4c616b", weight = 400 } = {}) => {
      pen.font = `${weight} ${letters}px ${font}`;
      pen.textAlign = align;
      pen.fillStyle = colour;
      pen.fillText(text, at, y);
    };
    const line = (list, colour, thick) => {
      pen.beginPath();
      list.forEach(([a, b], i) => pen[i ? "lineTo" : "moveTo"](a, b));
      pen.strokeStyle = colour;
      pen.lineWidth = thick;
      pen.stroke();
    };

    // Every pattern, one row each, with the peaks found so far
    write("All 41 patterns, by pressure in GPa", left, 16, { colour: "#12252d", weight: 600 });
    pen.imageSmoothingEnabled = false;
    pen.drawImage(map, left, top, right - left, tall);
    for (const gpa of [0, 10, 20, 30]) write(gpa, left - 7, up(pressure.findIndex((p) => p >= gpa - 0.01)) + 5, { align: "right" });
    pen.fillStyle = "#ffb347";
    for (let n = 0; n <= now; n++) for (const [, centre] of fits[n]) {
      pen.beginPath();
      pen.arc(x(centre), up(n), small ? 1.8 : 2.4, 0, 2 * Math.PI);
      pen.fill();
    }
    pen.strokeStyle = "#ffffff";
    pen.lineWidth = 1.25;
    pen.strokeRect(left, up(now) - row / 2 - 1, right - left, row + 2);

    // This pattern: the data, each fitted peak, their total, and what is left over
    const y = (v) => base - (v / 1.05) * (base - start);
    write("This pattern, and the fit", left, start - 14, { colour: "#12252d", weight: 600 });
    const angles = Array.from({ length: Math.ceil(right - left) * 2 }, (_, i) => low + ((high - low) * i) / (Math.ceil(right - left) * 2 - 1));
    for (const one of fits[now]) {
      pen.beginPath();
      pen.moveTo(left, base);
      for (const angle of angles) pen.lineTo(x(angle), y(peak(angle, one)));
      pen.lineTo(right, base);
      pen.fillStyle = "rgb(255 179 71 / 0.45)";
      pen.fill();
    }
    pen.fillStyle = "#4c616b";
    data[now].forEach((v, i) => pen.fillRect(x(low + i * step) - 0.9, y(v * unit) - 0.9, 1.8, 1.8));
    line(angles.map((angle) => [x(angle), y(fits[now].reduce((sum, one) => sum + peak(angle, one), 0))]), "#14566f", 1.75);
    pen.fillStyle = "#4c616b";
    pen.fillRect(left, base, right - left, 1);
    const middle = base + 30;
    line(data[now].map((v, i) => { const angle = low + i * step; return [x(angle), middle - (v * unit - fits[now].reduce((sum, one) => sum + peak(angle, one), 0)) * 110]; }), "#8aa0aa", 1);
    write("Left over", right, middle - 13, { align: "right" });
    for (let angle = Math.ceil(low); angle < high; angle++) write(`${angle}°`, x(angle), under + 16, { align: "center" });
    write("Angle of the diffracted X-rays (2θ)", (left + right) / 2, under + 38, { align: "center", colour: "#12252d" });
    const list = fits[now].map(([, centre]) => `${centre.toFixed(2)}°`), end = list.pop();
    readout.textContent = `${pressure[now].toFixed(1)} GPa: ${list.length ? `${list.length + 1} peaks, at ${list.join(", ")} and ${end}` : `one peak, at ${end}`}`;
    slider.setAttribute("aria-valuetext", readout.textContent);
  };

  let timer = 0;
  const stop = () => {
    clearInterval(timer);
    timer = 0;
    play.textContent = "Play";
  };
  slider.max = data.length - 1;
  slider.value = 22;
  slider.addEventListener("input", () => { stop(); draw(); });
  let untouched = true; // it opens part of the way through, and plays from the beginning
  play.addEventListener("click", () => {
    if (timer) return stop();
    if (untouched || +slider.value >= data.length - 1) slider.value = 0;
    untouched = false;
    play.textContent = "Pause";
    draw();
    timer = setInterval(() => {
      slider.value = +slider.value + 1;
      draw();
      if (+slider.value >= data.length - 1) stop();
    }, 180);
  });
  new ResizeObserver(() => { if (canvas.clientWidth) draw(); }).observe(root);
  root.querySelector(".still")?.remove();
  root.querySelector(".live").hidden = false;
  draw();
})();
