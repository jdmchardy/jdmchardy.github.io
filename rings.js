// Moves the diffraction rings at the top of the page as rhodium is squeezed.
// Ring positions follow from the equation of state in J. D. McHardy et al.,
// Phys. Rev. B 109, 094113 (2024): an AP2 fit with V0 = 13.764 Å³/atom, K0 = 258 GPa, K' = 5.36.
(() => {
  const V0 = 13.764, K0 = 258, K1 = 5.36, Z = 45;
  const WAVELENGTH = 12.39842 / 18; // Å, for 18 keV X-rays
  const SCALE = 300;                // drawing units per unit of tan(2θ)

  const fermiGas = 2336.96 * (Z / V0) ** (5 / 3);
  const c0 = -Math.log((3 * K0) / fermiGas);
  const c2 = 1.5 * (K1 - 3) - c0;

  const pressureAt = (v) => {
    const x = Math.cbrt(v);
    return ((3 * K0 * (1 - x)) / x ** 5) * Math.exp(c0 * (1 - x)) * (1 + c2 * x * (1 - x));
  };

  // Volume, as a fraction of the uncompressed volume, by bisection.
  const volumeAt = (p) => {
    let low = 0.5, high = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (low + high) / 2;
      if (pressureAt(mid) > p) low = mid; else high = mid;
    }
    return (low + high) / 2;
  };

  const radius = (n, v) => {
    const spacing = Math.cbrt(4 * V0 * v) / Math.sqrt(n); // four atoms in each cubic cell
    return SCALE * Math.tan(2 * Math.asin(WAVELENGTH / (2 * spacing)));
  };

  const rings = document.querySelectorAll("#rings [data-n]");
  const slider = document.getElementById("pressure");
  const readout = document.getElementById("readout");
  if (!slider || !rings.length) return;

  const show = (p) => {
    const v = volumeAt(p);
    // Each group is drawn at its uncompressed radius, so the spots move with their ring.
    rings.forEach((ring) => {
      const { n, r } = ring.dataset;
      ring.setAttribute("transform", `scale(${(radius(+n, v) / +r).toFixed(4)})`);
    });
    const smaller = Math.round((1 - v) * 100);
    readout.textContent = p < 0.5
      ? "0 GPa, uncompressed"
      : `${Math.round(p)} GPa, ${smaller}% smaller`;
    slider.setAttribute("aria-valuetext", readout.textContent);
  };

  let frame = 0;
  slider.addEventListener("input", () => {
    cancelAnimationFrame(frame);
    show(+slider.value);
  });

  document.getElementById("control").hidden = false;
  show(+slider.value);

  // Squeeze once on arrival, to show what the slider does.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = 110, length = 1800;
  let start;
  const step = (now) => {
    start ??= now;
    const t = Math.min((now - start) / length, 1);
    const p = target * (1 - (1 - t) ** 3);
    slider.value = p;
    show(p);
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
})();
