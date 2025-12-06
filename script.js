// ==================================================
// UTILIDADES
// ==================================================
function makeFn(expr) {
  // sustituir funciones comunes por Math.xxx para que el usuario pueda escribir exp, sin, cos, etc.
  const safe = expr.replace(/\b(exp|sin|cos|tan|sqrt|pow|log|abs|min|max)\b/g, "Math.$1");
  try {
    return new Function("x", "y", "return (" + safe + ");");
  } catch (e) {
    alert("Error en expresión: " + e);
    return () => 0;
  }
}

// ==================================================
// SETUP
// ==================================================
const c = document.getElementById("c");
const ctx = c.getContext("2d");

function resizeCanvas() {
  // mantener el canvas con el tamaño del contenedor
  c.width = c.clientWidth;
  c.height = c.clientHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// ==================================================
// RENDER: GRADIENTE NUMERICO
// ==================================================
function computeGradient(Tfn, x, y, h = 1e-4) {
  // límites: si x/h fuera fuera [0,1] el Tfn seguirá evaluando; si quieres, podemos clampear
  const Tx = (Tfn(x + h, y) - Tfn(x - h, y)) / (2 * h);
  const Ty = (Tfn(x, y + h) - Tfn(x, y - h)) / (2 * h);
  return { gx: Tx, gy: Ty };
}

function colorMap(t) {
  // t en [0,1] -> azul -> amarillo -> rojo
  if (t < 0) t = 0;
  if (t > 1) t = 1;
  const r = t < 0.5 ? t * 2 * 255 : 255;
  const g = t < 0.5 ? t * 2 * 255 : (1 - (t - 0.5) * 2) * 255;
  const b = t < 0.5 ? 255 : (1 - (t - 0.5) * 2) * 255;
  return [Math.round(r), Math.round(g), Math.round(b)];
}

// ==================================================
// HEATMAP (DₙT en cada pixel) - dos pasadas
// ==================================================
function drawHeatmap(Tfn, cx, cy, r, res) {
  res = Math.max(8, Math.min(1024, parseInt(res))); // limitamos resolución razonable
  // creamos canvas offscreen para el mapa (res x res)
  const off = document.createElement("canvas");
  off.width = res;
  off.height = res;
  const offCtx = off.getContext("2d");
  const img = offCtx.createImageData(res, res);
  const data = img.data;

  // 1) primera pasada: calcular DnT y guardar en array para obtener min/max
  const vals = new Float32Array(res * res);
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const x = i / (res - 1); // en [0,1]
      const y = j / (res - 1);

      const g = computeGradient(Tfn, x, y);
      const dist = Math.hypot(x - cx, y - cy);
      let nx = 0, ny = 0;
      if (dist > 1e-9) {
        nx = (x - cx) / dist;
        ny = (y - cy) / dist;
      } // si dist ~0 dejamos vector normal 0
      const dnt = g.gx * nx + g.gy * ny;
      const idx = j * res + i;
      vals[idx] = dnt;
      if (dnt < min) min = dnt;
      if (dnt > max) max = dnt;
    }
  }

  // 2) segunda pasada: normalizar y colorear
  const range = max - min + 1e-12;
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const idx = j * res + i;
      const dnt = vals[idx];
      const t = (dnt - min) / range;
      const col = colorMap(t);
      const p = 4 * idx;
      data[p] = col[0];
      data[p + 1] = col[1];
      data[p + 2] = col[2];
      data[p + 3] = 255;
    }
  }

  offCtx.putImageData(img, 0, 0);

  // escalar al canvas visible
  ctx.clearRect(0,0,c.width,c.height);
  ctx.drawImage(off, 0, 0, c.width, c.height);

  document.getElementById("minVal").textContent = min.toFixed(6);
  document.getElementById("maxVal").textContent = max.toFixed(6);
}

// ==================================================
// ANILLO (grafico de valores alrededor del círculo)
// ==================================================
function drawRing(Tfn, cx, cy, r, samples) {
  samples = Math.max(8, Math.min(10000, parseInt(samples)));
  const vals = new Float32Array(samples);
  let min = Infinity, max = -Infinity;

  for (let i = 0; i < samples; i++) {
    const ang = (i / samples) * 2 * Math.PI;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);

    const g = computeGradient(Tfn, x, y);
    // n = vector radial unitario
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const dnt = g.gx * nx + g.gy * ny;

    vals[i] = dnt;
    if (dnt < min) min = dnt;
    if (dnt > max) max = dnt;
  }

  ctx.clearRect(0, 0, c.width, c.height);

  const mid = c.height / 2;
  const w = c.width / samples;

  const range = max - min + 1e-12;
  for (let i = 0; i < samples; i++) {
    const t = (vals[i] - min) / range;
    const col = colorMap(t);
    ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
    ctx.fillRect(i * w, mid - 20, Math.ceil(w) + 1, 40);
  }

  document.getElementById("minVal").textContent = min.toFixed(6);
  document.getElementById("maxVal").textContent = max.toFixed(6);
}

// ==================================================
// (Opcional) dibujar campo gradiente con flechas
// ==================================================
function drawGradientField(Tfn, step = 20) {
  ctx.clearRect(0,0,c.width,c.height);
  ctx.save();
  ctx.translate(0,0);
  // campo muestreo en pixels
  for (let py = 10; py < c.height; py += step) {
    for (let px = 10; px < c.width; px += step) {
      // convertir px->xy
      const x = px / c.width;
      const y = py / c.height;
      const g = computeGradient(Tfn, x, y);
      // dibujar vector (escalado)
      const scale = 0.02 * Math.min(c.width, c.height);
      const gx = g.gx * scale;
      const gy = g.gy * scale;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + gx, py + gy);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 1;
      ctx.stroke();
      // punta simple
      ctx.beginPath();
      ctx.moveTo(px + gx, py + gy);
      ctx.lineTo(px + gx - gx*0.2 - gy*0.2, py + gy - gy*0.2 + gx*0.2);
      ctx.lineTo(px + gx - gx*0.2 + gy*0.2, py + gy - gy*0.2 - gx*0.2);
      ctx.closePath();
      ctx.fillStyle = 'white';
      ctx.fill();
    }
  }
  ctx.restore();
}

// ==================================================
// BOTONES Y UI
// ==================================================
document.getElementById("run").onclick = () => {
  const T = makeFn(document.getElementById("texpr").value);
  const cx = parseFloat(document.getElementById("cx").value);
  const cy = parseFloat(document.getElementById("cy").value);
  const r  = parseFloat(document.getElementById("cr").value);
  const res = parseInt(document.getElementById("res").value);
  const mode = document.getElementById("vis").value;

  document.getElementById("metaAutor").textContent =
    document.getElementById("autor").value;

  if (mode === "heatmap") {
    drawHeatmap(T, cx, cy, r, res);
    document.getElementById("modeLabel").textContent = "Heatmap";
  } else if (mode === "grad") {
    drawGradientField(T, Math.max(12, Math.floor(Math.min(c.width, c.height)/20)));
    document.getElementById("modeLabel").textContent = "Campo ∇T";
  } else {
    drawRing(T, cx, cy, r, parseInt(document.getElementById("ringSamples").value));
    document.getElementById("modeLabel").textContent = "Anillo";
  }
};

// Exportar PNG
document.getElementById("exportBtn").onclick = () => {
  const link = document.createElement("a");
  link.download = "simulacion.png";
  link.href = c.toDataURL();
  link.click();
};

// Ejemplos dialog
const examplesDlg = document.getElementById("examplesDlg");
document.getElementById("exampleBtn").addEventListener("click", () => {
  if (typeof examplesDlg.showModal === "function") examplesDlg.showModal();
  else alert("Tu navegador no soporta <dialog>, usa el botón 'Ejemplos' para insertar expresiones manualmente.");
});

document.querySelectorAll("#examplesDlg button[data-ex]").forEach(btn => {
  btn.addEventListener("click", (ev) => {
    const ex = ev.currentTarget.getAttribute("data-ex");
    const t = document.getElementById("texpr");
    if (ex === "gauss") {
      t.value = "100*exp(-(((x-0.5)*(x-0.5))+((y-0.5)*(y-0.5)))/0.002)";
    } else if (ex === "linear") {
      t.value = "50*(x-0.5)";
    } else if (ex === "two") {
      t.value = "80*exp(-(((x-0.3)*(x-0.3))+((y-0.4)*(y-0.4)))/0.001) + 60*exp(-(((x-0.7)*(x-0.7))+((y-0.6)*(y-0.6)))/0.0008)";
    }
    examplesDlg.close();
  });
});
document.getElementById("closeEx").addEventListener("click", () => examplesDlg.close());
