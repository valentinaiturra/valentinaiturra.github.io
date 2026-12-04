// ====== SECCIÓN VERTICAL DE UNA CAMPAÑA ======
// Copia para Rapa Nui de la sección de las campañas de Puyuhuapi. Se carga DESPUÉS de visor.js
// y usa lo que ese archivo ya define: indice, campana, cargarTabla (con su memoria de Excel ya leídos),
// etiqueta, COLUMNA_PROFUNDIDAD y COLUMNAS_EXCLUIDAS.
// Es la misma sección de transecto_ctd.html, con la campaña fija y recorte por profundidad.

// ====== AJUSTES (puedes cambiarlos) ======
// Estaciones de la sección: las del grupo abierto (GRUPOS en visor.js), en el orden de esa lista.
//   Estaciones:  55 → 54 → 33 → 35 → 39 → 40 → 41 → Hanga O Teo → 48 (rodeando la isla por el sur, este y norte)
//   Transecto P: T2/P1 → P2 → P3 → P4 → P5 (desde la costa hacia mar adentro)
//   Transecto T: T0 → T7 (de sur a norte por la costa oeste)
const estacionesTransecto = () => GRUPOS[grupoActual === null ? 0 : grupoActual].estaciones;
const PASO_VERTICAL_M = 1;          // tamaño del promedio vertical (bin) en metros
// Resolución horizontal de la grilla interpolada. Con ~50 km (el recorrido más largo), 100 columnas son ~0,5 km:
// más fino que la separación entre estaciones, y mucho más rápido de dibujar que 300.
const COLUMNAS_HORIZONTALES = 100;
const COLOR_FONDO = "#bdbab3";      // zona bajo la profundidad máxima medida

// Paletas cmocean (aproximadas con 8 colores), aptas para daltonismo
const CMOCEAN = {
  thermal: ["#042333", "#2c3172", "#5b3f95", "#89508f", "#b8617d", "#e2765f", "#f8a043", "#e8fa5b"],
  haline:  ["#2a186c", "#16409b", "#11668d", "#2f8a87", "#4dad7b", "#82cb63", "#c6e46a", "#fdef9a"],
  dense:   ["#e6f1f1", "#b3d0e2", "#8daede", "#7d86d9", "#7a5fc0", "#723c96", "#5d2167", "#360e24"],
  algae:   ["#d7f9d0", "#a5d9a0", "#6fbd72", "#3ea04c", "#20803a", "#13613a", "#11402c", "#122414"],
  oxy:     ["#400505", "#850a0b", "#6e6e6d", "#8f8f8e", "#b2b1b0", "#d6d5d4", "#ebf34b", "#ddaf19"],
  speed:   ["#fffdcd", "#e1cd73", "#aaac20", "#5f920c", "#187a2f", "#0f5d3e", "#1a3d30", "#172313"]
};
const PALETA_POR_VARIABLE = {
  "Temperature": "thermal",
  "Temperature (2)": "thermal",
  "Salinity": "haline",
  "Conductivity": "haline",
  "Specific conductivity": "haline",
  "Density anomaly": "dense",
  "Chlorophyll a": "algae",
  "Dissolved O₂ concentration": "oxy",
  "Dissolved O₂ saturation": "oxy",
  "Speed of sound": "speed"
};
function escalaColor(variable) {
  const colores = CMOCEAN[PALETA_POR_VARIABLE[variable]];
  if (!colores) return "Viridis";
  return colores.map((c, i) => [i / (colores.length - 1), c]);
}

// ====== OXÍGENO: paleta "oxy" de cmocean amarrada a umbrales fijos ======
// La paleta oxy tiene 3 tramos: rojo (hipoxia), gris (valores normales) y amarillo (sobresaturación).
// En cmocean el rojo ocupa el primer 20 % de la paleta, el gris va del 20 % al 79,6 % y el amarillo
// el resto. Aquí se amarra para que el paso rojo→gris caiga justo en el umbral bajo y el paso
// gris→amarillo justo en el umbral alto. La escala queda FIJA (no depende de los datos que se ven),
// así un mismo color significa siempre el mismo valor.
// Colores tomados de cmocean.cm.oxy (Python), muestreados en cada tramo.
const OXY_ROJO = ["#400505", "#500709", "#62070d", "#72060f", "#83080c", "#8f1808"];
const OXY_GRIS = ["#504f4f", "#5f5f5e", "#6f6f6e", "#81807f", "#929190", "#a3a2a1", "#b5b5b4", "#cac9c8", "#dededd", "#f4f4f3"];
const OXY_AMARILLO = ["#f8fe69", "#ebf248", "#e9e032", "#e5cf28", "#e1be20", "#ddaf19"];
const OXY_INICIO_GRIS = 51 / 255, OXY_FIN_GRIS = 203 / 255;   // dónde parte y termina el gris en cmocean

// Arma la lista [valor, color] de la paleta oxy para dos umbrales.
// Devuelve también el mínimo y máximo de la escala (donde parte el rojo y termina el amarillo).
function paletaOxy(umbralBajo, umbralAlto) {
  const unidadesPorPaleta = (umbralAlto - umbralBajo) / (OXY_FIN_GRIS - OXY_INICIO_GRIS);
  const minimo = umbralBajo - OXY_INICIO_GRIS * unidadesPorPaleta;
  const maximo = umbralAlto + (1 - OXY_FIN_GRIS) * unidadesPorPaleta;
  // Reparte los colores de un tramo entre dos valores
  const tramo = (colores, v0, v1) => colores.map((c, i) => [v0 + (v1 - v0) * i / (colores.length - 1), c]);
  return {
    minimo, maximo,
    // Un valor repetido (el umbral) produce un corte nítido de color
    anclas: [
      ...tramo(OXY_ROJO, minimo, umbralBajo),
      ...tramo(OXY_GRIS, umbralBajo, umbralAlto),
      ...tramo(OXY_AMARILLO, umbralAlto, maximo)
    ]
  };
}

const UMBRALES_OXIGENO = {
  // Concentración [µmol/L]: rojo bajo 89 (≈ 2 mL/L, hipoxia), amarillo sobre 297 (saturado)
  // "marcas": números de la barra de color (incluyen los umbrales, donde cambia el color)
  "Dissolved O₂ concentration": { ...paletaOxy(89, 297), marcas: [50, 89, 150, 200, 250, 297, 350] },
  // Saturación [%]: rojo bajo 30 %, amarillo sobre 100 %
  "Dissolved O₂ saturation": { ...paletaOxy(30, 100), marcas: [10, 30, 50, 75, 100, 120] }
};

// Intervalo "redondo" (1, 2, 5, 10, 20, 50…) para las isolíneas, según el rango de los datos
function pasoRedondo(rango, nLineas) {
  const bruto = rango / nLineas;
  const potencia = Math.pow(10, Math.floor(Math.log10(bruto)));
  const factor = [1, 2, 5, 10].find(f => f * potencia >= bruto);
  return factor * potencia;
}

// Mezcla dos colores hex: f = 0 → c1, f = 1 → c2
function mezclarColor(c1, c2, f) {
  const a = [1, 3, 5].map(i => parseInt(c1.slice(i, i + 2), 16));
  const b = [1, 3, 5].map(i => parseInt(c2.slice(i, i + 2), 16));
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * f).toString(16).padStart(2, "0")).join("");
}

// Color de la paleta de umbrales en un valor v (fuera de los extremos se usa el color del extremo)
function colorEnValor(anclas, v) {
  if (v <= anclas[0][0]) return anclas[0][1];
  for (let i = 1; i < anclas.length; i++) {
    const [v0, c0] = anclas[i - 1], [v1, c1] = anclas[i];
    if (v <= v1 && v1 > v0) return mezclarColor(c0, c1, (v - v0) / (v1 - v0));
  }
  return anclas[anclas.length - 1][1];
}

// Escala de Plotly (posiciones 0–1) para el rango [zmin, zmax] que se está mostrando
function escalaUmbrales(anclas, zmin, zmax) {
  const posicion = v => (v - zmin) / (zmax - zmin);
  const escala = [[0, colorEnValor(anclas, zmin)]];
  anclas.forEach(([v, c]) => { if (v > zmin && v < zmax) escala.push([posicion(v), c]); });
  escala.push([1, colorEnValor(anclas, zmax)]);
  return escala;
}

// Sección ya calculada (se reutiliza al cambiar la profundidad, sin recalcular)
let seccion = null;   // { variable, grilla, estaciones, sinDatos, distancias }
const cacheSecciones = {};   // secciones ya calculadas, por grupo y variable ("1|Salinity")
let seccionIniciada = false; // true cuando el menú de variables ya está listo (ver iniciarSeccion)

// ====== DISTANCIA ======
// Distancia en km entre dos puntos sobre la Tierra (fórmula del haversine)
function distanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const rad = g => g * Math.PI / 180;
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Distancia acumulada desde la primera estación, siguiendo el orden de la sección
function distanciasAcumuladas(ids) {
  const coords = ids.map(id => indice.estaciones.find(e => e.id === id));
  const distancias = [0];
  for (let i = 1; i < coords.length; i++) {
    distancias.push(distancias[i - 1] +
      distanciaKm(coords[i - 1].lat, coords[i - 1].lon, coords[i].lat, coords[i].lon));
  }
  return distancias;
}

// ====== PROCESAMIENTO PARA LA SECCIÓN (igual que transecto_ctd.html) ======
// Promedia el perfil cada PASO_VERTICAL_M metros. El índice k corresponde a la profundidad k·PASO_VERTICAL_M;
// los huecos internos se rellenan por interpolación lineal.
function promediarPerfil(profundidades, valores) {
  const suma = [], cuenta = [];
  profundidades.forEach((d, i) => {
    const v = valores[i];
    if (d === null || v === null || d < 0) return;
    const k = Math.round(d / PASO_VERTICAL_M);
    suma[k] = (suma[k] || 0) + v;
    cuenta[k] = (cuenta[k] || 0) + 1;
  });

  const perfil = [];
  for (let k = 0; k < suma.length; k++) perfil[k] = cuenta[k] ? suma[k] / cuenta[k] : null;

  const conDatos = perfil.map((v, k) => v !== null ? k : -1).filter(k => k >= 0);
  if (conDatos.length === 0) return null;

  // Sobre el primer dato (cerca de la superficie) se repite el primer valor medido
  for (let k = 0; k < conDatos[0]; k++) perfil[k] = perfil[conDatos[0]];
  // Huecos entre datos: interpolación lineal
  for (let j = 1; j < conDatos.length; j++) {
    const k0 = conDatos[j - 1], k1 = conDatos[j];
    for (let k = k0 + 1; k < k1; k++) {
      perfil[k] = perfil[k0] + (perfil[k1] - perfil[k0]) * (k - k0) / (k1 - k0);
    }
  }
  return perfil;
}

// Valor del perfil en el nivel k; bajo el último dato se repite el valor más profundo
// (solo para interpolar: esa zona luego queda tapada por el fondo gris)
const valorEn = (perfil, k) => perfil[Math.min(k, perfil.length - 1)];

// Grilla (distancia × profundidad) interpolando linealmente entre estaciones vecinas
function construirGrilla(estaciones) {
  // La grilla va de la primera a la última estación CON datos (nunca se extrapola)
  const distMin = estaciones[0].dist;
  const distMax = estaciones[estaciones.length - 1].dist;
  const nivelMax = Math.max(...estaciones.map(e => e.perfil.length - 1));

  // Columnas regulares más la posición exacta de cada estación
  const xs = [];
  for (let i = 0; i <= COLUMNAS_HORIZONTALES; i++) xs.push(distMin + (distMax - distMin) * i / COLUMNAS_HORIZONTALES);
  estaciones.forEach(e => xs.push(e.dist));
  xs.sort((a, b) => a - b);
  const x = xs.filter((v, i) => i === 0 || v - xs[i - 1] > 1e-9);

  const y = [];
  for (let k = 0; k <= nivelMax; k++) y.push(k * PASO_VERTICAL_M);

  const z = y.map(() => new Array(x.length).fill(null));
  const fondo = [];

  let s = 0;   // índice de la estación a la izquierda
  x.forEach((xi, j) => {
    while (s < estaciones.length - 2 && xi > estaciones[s + 1].dist) s++;
    const a = estaciones[s], b = estaciones[s + 1];
    const t = (xi - a.dist) / (b.dist - a.dist);

    // El "fondo" (profundidad máxima medida) también se interpola entre estaciones
    const nivelFondo = Math.round((a.perfil.length - 1) + t * ((b.perfil.length - 1) - (a.perfil.length - 1)));
    fondo.push(nivelFondo * PASO_VERTICAL_M);

    for (let k = 0; k <= nivelFondo; k++) {
      z[k][j] = valorEn(a.perfil, k) + t * (valorEn(b.perfil, k) - valorEn(a.perfil, k));
    }
  });

  return { x, y, z, fondo, profMax: nivelMax * PASO_VERTICAL_M };
}

// ====== CÁLCULO (cuando cambia la variable) ======
async function calcularSeccion() {
  const estado = document.getElementById("secEstado");
  const mensaje = document.getElementById("secMensaje");
  mensaje.textContent = "";
  document.getElementById("secResumen").textContent = "";

  const variable = document.getElementById("secVariable").value;
  const grupo = grupoActual;
  const ids = estacionesTransecto();
  const clave = `${grupo}|${variable}`;
  document.getElementById("secGrupo").textContent = "· " + GRUPOS[grupo === null ? 0 : grupo].nombre;

  // Si esta sección ya se calculó antes, se reutiliza (cambiar de grupo o variable y volver es instantáneo)
  if (cacheSecciones[clave]) {
    seccion = cacheSecciones[clave];
    dibujarSeccion();
    return;
  }
  const distancias = distanciasAcumuladas(ids);

  // Carga de los Excel del transecto (los ya leídos por el perfil no se descargan de nuevo)
  const tablas = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    estado.textContent = `Cargando datos… estación ${nombreEstacion(id)} (${i + 1} de ${ids.length})`;
    const archivo = campana.archivos[id];
    try {
      tablas.push(archivo ? await cargarTabla(archivo.ruta) : null);
    } catch (e) {
      tablas.push(null);
    }
  }
  estado.textContent = "";

  // Si la variable o el grupo cambiaron mientras cargaba, no dibujar una sección vieja
  if (variable !== document.getElementById("secVariable").value || grupo !== grupoActual) return;

  // Perfil promediado de cada estación con datos de esta variable
  const estaciones = [], sinDatos = [];
  ids.forEach((id, i) => {
    const tabla = tablas[i];
    const perfil = tabla && tabla.columnas[variable]
      ? promediarPerfil(tabla.columnas[COLUMNA_PROFUNDIDAD], tabla.columnas[variable])
      : null;
    if (perfil) estaciones.push({ id, dist: distancias[i], perfil });
    else sinDatos.push(nombreEstacion(id));
  });

  if (estaciones.length < 2) {
    seccion = null;
    Plotly.purge("secGrafico");
    mensaje.textContent = "No hay suficientes estaciones con datos de esta variable para dibujar la sección.";
    return;
  }

  seccion = { variable, grupo, grilla: construirGrilla(estaciones), estaciones, sinDatos, distancias, primera: ids[0] };
  cacheSecciones[clave] = seccion;
  dibujarSeccion();
}

// Lee las casillas de profundidad de la sección. Devuelve null en el lado que esté vacío.
function leerRangoSeccion() {
  const leer = id => {
    const texto = document.getElementById(id).value.trim();
    const numero = parseFloat(texto.replace(",", "."));
    return texto === "" || !isFinite(numero) ? null : numero;
  };
  let desde = leer("secDesde"), hasta = leer("secHasta");
  if (desde !== null && hasta !== null && desde > hasta) [desde, hasta] = [hasta, desde];
  return { desde, hasta };
}

// ====== DIBUJO (cuando cambia la variable o la profundidad) ======
function dibujarSeccion() {
  if (!seccion) return;
  const { variable, grupo, grilla, estaciones, sinDatos, distancias, primera } = seccion;
  const nombreGrupo = GRUPOS[grupo === null ? 0 : grupo].nombre;
  const mensaje = document.getElementById("secMensaje");
  mensaje.textContent = "";

  // Recorte por profundidad: solo las filas de la grilla dentro del rango,
  // así los colores y las isolíneas se ajustan al tramo que se ve
  const { desde, hasta } = leerRangoSeccion();
  const hayRango = desde !== null || hasta !== null;
  const yMin = desde !== null ? Math.max(0, desde) : 0;
  const yMax = hasta !== null ? Math.min(hasta, grilla.profMax) : grilla.profMax;
  const filas = [];
  grilla.y.forEach((yk, k) => { if (yk >= yMin && yk <= yMax) filas.push(k); });

  if (filas.length < 2 || !filas.some(k => grilla.z[k].some(v => v !== null))) {
    Plotly.purge("secGrafico");
    document.getElementById("secResumen").textContent = "";
    mensaje.textContent = "No hay datos en ese rango de profundidad.";
    return;
  }
  const yRec = filas.map(k => grilla.y[k]);
  const zRec = filas.map(k => grilla.z[k]);

  // Límites del eje vertical (la profundidad aumenta hacia abajo)
  const ejeArriba = yMin;
  const ejeAbajo = hayRango && hasta !== null && hasta < grilla.profMax ? yMax : grilla.profMax + 5;

  const nombreVar = etiqueta(variable);                       // con unidad: para la barra de color
  const nombreSinUnidad = nombreVar.replace(/\s*\[[^\]]*\]\s*$/, "");   // sin unidad: para el título

  // Rango de valores visibles (para amarrar los colores del oxígeno a sus umbrales)
  let zmin = Infinity, zmax = -Infinity;
  zRec.forEach(fila => fila.forEach(v => {
    if (v !== null) { if (v < zmin) zmin = v; if (v > zmax) zmax = v; }
  }));
  // Oxígeno: escala de colores fija (paleta oxy amarrada a los umbrales) e isolíneas
  // repartidas en el rango de los datos visibles, para que se note la variación
  const oxigeno = UMBRALES_OXIGENO[variable];
  const anclas = oxigeno ? oxigeno.anclas : null;
  let colores = { colorscale: escalaColor(variable) };
  let lineasContorno = {};
  if (oxigeno && zmax > zmin) {
    colores = {
      colorscale: escalaUmbrales(anclas, oxigeno.minimo, oxigeno.maximo),
      zmin: oxigeno.minimo, zmax: oxigeno.maximo, zauto: false
    };
    const paso = pasoRedondo(zmax - zmin, 10);
    lineasContorno = { start: Math.ceil(zmin / paso) * paso, end: Math.floor(zmax / paso) * paso, size: paso };
  }

  const trazos = [
    // Sección coloreada con líneas de contorno
    {
      type: "contour",
      x: grilla.x, y: yRec, z: zRec,
      ...colores,
      ncontours: 20,
      autocontour: !lineasContorno.size,   // oxígeno: isolíneas fijadas arriba; resto: automáticas
      contours: {
        ...lineasContorno,
        coloring: "heatmap", showlabels: true,
        // Números de las isolíneas: oscuros en el oxígeno (su paleta es gris claro y amarillo),
        // blancos en las demás variables (paletas más oscuras)
        labelfont: { family: LETRA_GRAFICO.family, size: 11, color: anclas ? "#0e1a22" : "#ffffff" }
      },
      line: { width: 0.5, color: "rgba(0,0,0,0.35)" },
      connectgaps: false,
      colorbar: {
        title: { text: nombreVar, side: "right", font: LETRA_EJE },
        tickfont: LETRA_NUMEROS,
        thickness: 16, outlinewidth: 0,
        // Oxígeno: números fijos en la barra, con los umbrales incluidos
        ...(oxigeno ? { tickmode: "array", tickvals: oxigeno.marcas } : {})
      },
      hovertemplate: `Distancia: %{x:.1f} km<br>Profundidad: %{y:.0f} m<br>${nombreVar}: %{z:.3f}<extra></extra>`
    },
    // Zona bajo la profundidad máxima medida
    {
      type: "scatter",
      x: [...grilla.x, grilla.x[grilla.x.length - 1], grilla.x[0]],
      y: [...grilla.fondo, grilla.profMax + 5, grilla.profMax + 5],
      fill: "toself",
      fillcolor: COLOR_FONDO,
      line: { color: "#7d7a73", width: 1 },
      hoverinfo: "skip",
      showlegend: false
    },
    // Línea punteada de cada estación (desde la superficie hasta su último dato)
    ...estaciones.map(e => ({
      type: "scatter",
      mode: "lines",
      x: [e.dist, e.dist],
      y: [0, (e.perfil.length - 1) * PASO_VERTICAL_M],
      line: { color: "rgba(0,0,0,0.55)", width: 1, dash: "dot" },
      hovertemplate: `Estación ${nombreEstacion(e.id)} ·${e.dist.toFixed(1)} km · ${((e.perfil.length - 1) * PASO_VERTICAL_M).toFixed(0)} m<extra></extra>`,
      showlegend: false
    }))
  ];

  // Nombre de cada estación sobre la sección
  const nombresEstaciones = estaciones.map(e => ({
    x: e.dist, y: 1, xref: "x", yref: "paper", yanchor: "bottom",
    text: nombreEstacion(e.id), showarrow: false, textangle: -90,
    font: { family: LETRA_GRAFICO.family, size: 12, color: "#0e3b52" }
  }));

  const sufijo = hayRango ? `_${desde !== null ? desde : 0}-${hasta !== null ? hasta : "fondo"}m` : "";
  // Para el botón "Descargar imagen": en el PNG el título incluye el grupo y la campaña
  seccionDescarga = {
    titulo: `${nombreSinUnidad} · ${nombreGrupo} · ${campana.nombre}`,
    nombreArchivo: `seccion_${campana.id}_${nombreGrupo.replace(/\s+/g, "")}_${variable.replace(/[^A-Za-z0-9]+/g, "_")}${sufijo}`
  };

  Plotly.react("secGrafico", trazos, {
    title: {
      text: nombreSinUnidad,
      font: LETRA_TITULO,
      y: 0.98, yanchor: "top"
    },
    margin: { l: 72, r: 20, t: 95, b: 62 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    xaxis: {
      title: { text: `Distancia desde la estación ${nombreEstacion(primera)} [km]`, font: LETRA_EJE },
      tickfont: LETRA_NUMEROS,
      range: [0, distancias[distancias.length - 1]],   // siempre de la primera a la última estación del grupo
      zeroline: false, showgrid: false, ticks: "outside", ticklen: 4,
      fixedrange: true                // sin zoom con el mouse
    },
    yaxis: {
      title: { text: "Profundidad [m]", font: LETRA_EJE },
      tickfont: LETRA_NUMEROS,
      range: [ejeAbajo, ejeArriba],   // invertido: la profundidad aumenta hacia abajo
      zeroline: false, showgrid: false, ticks: "outside", ticklen: 4,
      fixedrange: true
    },
    annotations: nombresEstaciones,
    hoverlabel: { font: { family: LETRA_GRAFICO.family, size: 13 } },
    font: LETRA_GRAFICO
  }, {
    responsive: true,
    displayModeBar: false,            // sin barra de herramientas (zoom, casita, etc.)
    locale: "es"
  });

  const textoRango = hayRango
    ? ` · entre ${desde !== null ? desde : "superficie"} y ${hasta !== null ? hasta + " m" : "fondo"}` : "";
  document.getElementById("secResumen").textContent =
    `${estaciones.length} estaciones · ${(grilla.x[grilla.x.length - 1] - grilla.x[0]).toFixed(1)} km de transecto · ` +
    `profundidad máxima ${grilla.profMax.toFixed(0)} m${textoRango}` +
    (sinDatos.length ? ` · Sin datos de esta variable: ${sinDatos.join(", ")}` : "");
}

// ====== DESCARGA DE LA SECCIÓN EN PNG ======
// Se exporta tal como se ve, pero con el título "Variable · Campaña"
let seccionDescarga = null;   // { titulo, nombreArchivo } de la sección dibujada

async function descargarSeccion() {
  const grafico = document.getElementById("secGrafico");
  if (!seccion || !seccionDescarga || !grafico.data) return;   // sin gráfico dibujado (ej. rango sin datos)
  const url = await Plotly.toImage({
    data: grafico.data,
    layout: {
      ...grafico.layout,
      title: { ...grafico.layout.title, text: seccionDescarga.titulo }
    }
  }, { format: "png", width: grafico._fullLayout.width, height: grafico._fullLayout.height, scale: 3 });
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = seccionDescarga.nombreArchivo + ".png";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}

// ====== INICIO (lo llama visor_campana.js cuando ya cargó el índice) ======
async function iniciarSeccion() {
  // Variables del menú: las de VARIABLES_MOSTRADAS (definidas en visor_campana.js), en el mismo orden,
  // revisadas en un Excel del transecto (todos tienen las mismas columnas)
  const primera = estacionesTransecto().find(id => campana.archivos[id]);
  const tabla = await cargarTabla(campana.archivos[primera].ruta);
  const selVariable = document.getElementById("secVariable");
  variablesDisponibles(tabla).forEach(n => selVariable.add(new Option(etiqueta(n), n)));
  selVariable.value = VARIABLES_MOSTRADAS[0];

  selVariable.addEventListener("change", calcularSeccion);
  document.getElementById("secDesde").addEventListener("input", dibujarSeccion);
  document.getElementById("secHasta").addEventListener("input", dibujarSeccion);
  document.getElementById("secDescargar").addEventListener("click", descargarSeccion);
  document.getElementById("secTodo").addEventListener("click", () => {
    document.getElementById("secDesde").value = "";
    document.getElementById("secHasta").value = "";
    dibujarSeccion();
  });

  seccionIniciada = true;   // desde aquí, cambiar de grupo (mostrarGrupo en visor.js) recalcula la sección
  calcularSeccion();
}
