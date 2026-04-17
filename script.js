const API_URL = "https://api-colombia.com/api/v1/President";

// Colores fijos para Liberal, Conservador y Militar.
// Los partidos "otros" reciben colores de esta paleta
// automáticamente según el orden en que aparecen.
const COLORES_FIJOS = {
  "Liberal":     "#e74c3c",
  "Conservador": "#3498db",
  "Militar":     "#95a5a6"
};

const PALETA_OTROS = [
  "#8e44ad", "#FFDE21", "#722F37",
  "#27ae60", "#2c3e50", "#c0392b"
];

// Mapa de colores final (se construye en tiempo de ejecución)
const COLORES = { ...COLORES_FIJOS };

// ── Clasificación ───────────────────────────────────────
// Liberal y Conservador se agrupan bajo esas etiquetas.
// Militar/Junta también se agrupan.
// Cualquier otro partido conserva su nombre REAL de la API.
function clasificar(partido) {
  const p = (partido || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (p.includes("liberal"))                           return "Liberal";
  if (p.includes("conserv") ||
      p.includes("nacional") ||
      p.includes("republicana"))                        return "Conservador";
  if (p.includes("militar") || p.includes("junta"))     return "Militar";

  // Devuelve el nombre tal como viene en la API
  return partido || "Desconocido";
}

// Asigna un color a cada partido "otro" la primera vez que aparece
let paletaIdx = 0;
function colorDe(grupo) {
  if (!COLORES[grupo]) {
    COLORES[grupo] = PALETA_OTROS[paletaIdx % PALETA_OTROS.length];
    paletaIdx++;
  }
  return COLORES[grupo];
}

// ── Helpers ─────────────────────────────────────────────
function calcularDias(inicio, fin) {
  return Math.max(1,
    (new Date(fin) - new Date(inicio)) / 86400000);
}

function aAnios(dias) {
  return (dias / 365.25).toFixed(1);
}

function calcularDecadas(presidentes, grupos) {
  const dec = {};
  for (let d = 1880; d <= 2020; d += 10) {
    dec[d] = {};
    grupos.forEach(g => dec[d][g] = 0);
  }
  presidentes.forEach(p => {
    for (let d = 1880; d <= 2020; d += 10) {
      const ds = new Date(d,     0, 1).getTime();
      const de = new Date(d + 10, 0, 1).getTime();
      const os = Math.max(p.inicio.getTime(), ds);
      const oe = Math.min(p.fin.getTime(),   de);
      if (oe > os)
        dec[d][p.grupo] += (oe - os) / (365.25 * 86400000);
    }
  });
  return dec;
}

// ── Función principal ───────────────────────────────────
async function init() {
  try {
    const data = await fetch(API_URL).then(r => r.json());
    const today = new Date();

    // 1. Procesar presidentes
    const presidentes = data
      .filter(p => p.startPeriodDate)
      .map(p => ({
        nombre:  `${p.name} ${p.lastName}`,
        partido: p.politicalParty || "Desconocido",
        grupo:   clasificar(p.politicalParty),
        inicio:  new Date(p.startPeriodDate),
        fin:     p.endPeriodDate
                   ? new Date(p.endPeriodDate)
                   : today,
        dias:    calcularDias(
                   p.startPeriodDate,
                   p.endPeriodDate || today)
      }))
      .sort((a, b) => a.inicio - b.inicio);

    // 2. Registrar colores de todos los grupos que aparecen
    presidentes.forEach(p => colorDe(p.grupo));

    // 3. Lista de grupos únicos en orden de aparición
    const grupos = [...new Set(presidentes.map(p => p.grupo))];

    // 4. Totales por grupo
    const totales = {};
    grupos.forEach(g => totales[g] = 0);
    presidentes.forEach(p => totales[p.grupo] += p.dias);
    const totalDias = Object.values(totales).reduce((a, b) => a + b, 0);

    // 5. Datos por década
    const decadas = calcularDecadas(presidentes, grupos);

    // 6. Renderizar
    mostrarLeyenda(grupos);
    mostrarTarjetas(grupos, totales, totalDias);
    mostrarTimeline(presidentes);
    mostrarDonut(grupos, totales, totalDias);
    mostrarBarras(grupos, decadas);
    mostrarLista(presidentes);

    document.getElementById("loading").style.display = "none";
    document.getElementById("content").classList.remove("hidden");

  } catch (err) {
    document.getElementById("loading").textContent =
      `Error: ${err.message}`;
  }
}

// ── Renderizado ──────────────────────────────────────────
function mostrarLeyenda(grupos) {
  document.getElementById("legend").innerHTML =
    grupos.map(g => `
      <span class="leg-item">
        <span class="leg-dot"
          style="background:${COLORES[g]}">
        </span>
        ${g}
      </span>`).join("");
}

function mostrarTarjetas(grupos, totales, totalDias) {
  document.getElementById("stats-grid").innerHTML =
    grupos.map(g => `
      <div class="card"
        style="border-left-color:${COLORES[g]}">
        <div class="card-label">${g}</div>
        <div class="card-value"
          style="color:${COLORES[g]}">
          ${aAnios(totales[g])}
        </div>
        <div class="card-sub">
          años · ${Math.round(totales[g] / totalDias * 100)}%
        </div>
      </div>`).join("");
}

function mostrarTimeline(presidentes) {
  const bar  = document.getElementById("timeline-bar");
  const tip  = document.getElementById("tooltip");
  const MIN  = presidentes[0].inicio.getTime();
  const SPAN = new Date().getTime() - MIN;

  presidentes.forEach(p => {
    const w = (p.fin - p.inicio) / SPAN * 100;
    if (w < 0.08) return;
    const seg = document.createElement("div");
    seg.className = "seg";
    seg.style.cssText =
      `width:${w}%;background:${COLORES[p.grupo]};`;
    seg.addEventListener("mouseenter", () => {
      const finStr = p.fin >= new Date()
        ? "actualidad" : p.fin.getFullYear();
      tip.style.borderColor = COLORES[p.grupo];
      tip.innerHTML = `
        <strong>${p.nombre}</strong>
        ${p.partido} · 
        ${p.inicio.getFullYear()} – ${finStr} · 
        ${aAnios(p.dias)} años`;
    });
    bar.appendChild(seg);
  });
}

function mostrarDonut(grupos, totales, totalDias) {
  new Chart(document.getElementById("donutChart"), {
    type: "doughnut",
    data: {
      labels: grupos,
      datasets: [{
        data:            grupos.map(g => parseFloat(aAnios(totales[g]))),
        backgroundColor: grupos.map(g => COLORES[g]),
        borderWidth:     2,
        borderColor:     "#fff"
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: "60%",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const pct = Math.round(
                ctx.raw / (totalDias/365.25) * 100);
              return ` ${ctx.label}: ${ctx.raw} años (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

function mostrarBarras(grupos, decadas) {
  const keys = Object.keys(decadas).map(Number).sort((a,b) => a-b);

  new Chart(document.getElementById("barChart"), {
    type: "bar",
    data: {
      labels: keys.map(d => `'${String(d).slice(2)}`),
      datasets: grupos.map(g => ({
        label:           g,
        data:            keys.map(d =>
                           parseFloat(decadas[d][g].toFixed(1))),
        backgroundColor: COLORES[g],
        stack:           "s"
      }))
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { mode: "index", intersect: false }
      },
      scales: {
        x: { stacked: true, grid: { display: false },
             ticks: { font: { size: 11 }, maxRotation: 0 } },
        y: { stacked: true,
             ticks: { font: { size: 11 } },
             title: { display: true, text: "años" } }
      }
    }
  });
}

function mostrarLista(presidentes) {
  document.getElementById("lista").innerHTML =
    presidentes.map(p => {
      const finStr = p.fin >= new Date()
        ? "actualidad" : p.fin.getFullYear();
      return `
        <div class="pres-item">
          <div class="pres-color"
            style="background:${COLORES[p.grupo]}">
          </div>
          <div class="pres-name">
            ${p.nombre}
            <div class="pres-partido">${p.partido}</div>
          </div>
          <div class="pres-period">
            ${p.inicio.getFullYear()} – ${finStr}
          </div>
          <div class="pres-years"
            style="color:${COLORES[p.grupo]}">
            ${aAnios(p.dias)} a.
          </div>
        </div>`;
    }).join("");
}

init();