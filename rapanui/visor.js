// ====== VISOR CTD DE UNA CAMPAÑA ======
// Copia para Rapa Nui del visor de las campañas de Puyuhuapi. La página define antes:
//   const CAMPANA_ID = "1_septiembre_2023";   (el id de la campaña en datos/indice.json)
// Es el mismo visor de visor_ctd.html, pero con la campaña fija: solo se eligen estación, variable y profundidad.

// ====== AJUSTES (puedes cambiarlos) ======
const RAIZ = "";                                   // la página y sus datos están en la misma carpeta (rapanui/)
const ARCHIVO_INDICE = RAIZ + "datos/indice.json";
const COLUMNA_PROFUNDIDAD = "Depth";
const COLUMNAS_EXCLUIDAS = ["Time", COLUMNA_PROFUNDIDAD];   // no aparecen en el menú de variables

// Variables que aparecen en los menús del perfil y de la sección, en este orden.
// Para agregar o quitar una, edita solo esta lista (usa el nombre de la columna del Excel).
// "Temperature" es la primera columna de temperatura (no la del sensor de oxígeno).
const VARIABLES_MOSTRADAS = [
  "Temperature",
  "Chlorophyll a",
  "Dissolved O₂ concentration",
  "Salinity",
  "Dissolved O₂ saturation"
];
// Variables de la lista que tienen al menos un dato en una tabla
const variablesDisponibles = tabla =>
  VARIABLES_MOSTRADAS.filter(n => tabla.columnas[n] && tabla.columnas[n].some(v => v !== null));
const COLOR_PERFIL = "#c0502f";   // rojo escoria (acento de la página de Rapa Nui)

// Letras de los gráficos (perfil y sección), con la tipografía Outfit de la página.
// Nota: al descargar el PNG, si el navegador no incluye la fuente Outfit, el título sale en Arial.
const LETRA_TITULO = { family: "Outfit, Arial, sans-serif", size: 19, color: "#0b3954" };
const LETRA_GRAFICO = { family: "'Segoe UI', Roboto, Arial, Helvetica, sans-serif", size: 13, color: "#22262b" };
const LETRA_EJE = { size: 14, color: "#22262b" };      // nombre de cada eje
const LETRA_NUMEROS = { size: 12, color: "#4a5158" };  // números de los ejes

// Nombres en español con unidades para cada columna del Excel (iguales a visor_ctd.html).
// "Temperature (2)" es la segunda columna llamada "Temperature" del Excel (sensor de oxígeno).
const NOMBRES = {
  "Conductivity": "Conductividad [mS/cm]",
  "Temperature": "Temperatura [°C]",
  "Temperature (2)": "Temperatura del sensor de oxígeno [°C]",
  "Pressure": "Presión [dbar]",
  "Chlorophyll a": "Clorofila a [µg/L]",
  "Dissolved O₂ concentration": "Oxígeno disuelto [µmol/L]",
  "Dissolved O₂ saturation": "Saturación de oxígeno [%]",
  "Sea pressure": "Presión del mar [dbar]",
  "Depth": "Profundidad [m]",
  "Salinity": "Salinidad [PSU]",
  "Speed of sound": "Velocidad del sonido [m/s]",
  "Specific conductivity": "Conductividad específica [µS/cm]",
  "Density anomaly": "Anomalía de densidad [kg/m³]"
};
const etiqueta = nombre => NOMBRES[nombre] || nombre;

// Nombre que se muestra de cada estación: solo el número, sin la "E" del id ("E55" → "55").
// Si la estación tiene "nombre" en el índice, se usa ese ("HangaOTeo" → "Hanga O Teo", "T2" → "T2/P1").
// El id se sigue usando por dentro (índice y archivos), así los datos no cambian.
const nombreEstacion = id => {
  const est = indice && indice.estaciones.find(e => e.id === id);
  return (est && est.nombre) || id.replace(/^E/, "");
};

let indice = null;            // contenido de indice.json
let campana = null;           // la campaña de esta página
let estacionActual = null;    // ej. "E05"
const marcadores = {};        // marcador del mapa por estación
const cacheTablas = {};       // Excel ya leídos, para no descargarlos de nuevo

// ====== MAPA ======
const mapa = L.map("mapa");

// Imagen satelital de fondo (Esri World Imagery)
L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
  maxZoom: 18,
  attribution: "Imágenes: Esri"
}).addTo(mapa);
L.control.scale({ imperial: false }).addTo(mapa);

// Pin de ubicación pequeño, con el número de la estación debajo. La punta del pin marca el punto exacto.
// Rojo escoria; al elegirlo (clic) se agranda y se pone turquesa; sin lance, gris.
const COLOR_PIN = { normal: "#c0502f", elegido: "#1a8a8a", sinDatos: "#9aa0a6" };

// Color del pin: el normal toma el color del grupo abierto (GRUPOS, más abajo); elegido y sin datos no cambian
const colorPin = tipo => (tipo === "normal" && grupoActual !== null) ? GRUPOS[grupoActual].color : COLOR_PIN[tipo];

function crearPin(id, tipo) {
  const grande = tipo === "elegido";
  const ancho = grande ? 30 : 18, alto = grande ? 40 : 24;   // tamaño del pin [px]
  return L.divIcon({
    className: "pin-estacion" + (grande ? " elegido" : ""),
    iconSize: [ancho, alto],
    iconAnchor: [ancho / 2, alto - 1],     // la punta del pin, abajo al centro
    html: `<svg viewBox="0 0 30 40" width="${ancho}" height="${alto}" aria-hidden="true">
             <path d="M15 1.5C7.5 1.5 1.5 7.4 1.5 14.8 1.5 24.6 15 38.5 15 38.5S28.5 24.6 28.5 14.8C28.5 7.4 22.5 1.5 15 1.5Z"
                   fill="${colorPin(tipo)}" stroke="#ffffff" stroke-width="2.5"/>
             <circle cx="15" cy="14.5" r="5" fill="#ffffff"/>
           </svg>
           <span class="pin-numero">${nombreEstacion(id)}</span>`
  });
}

// ====== GRUPOS DE ESTACIONES ======
// Cada grupo es un botón en la columna izquierda. Al elegirlo, el mapa muestra solo sus estaciones
// y se abre la lista de ese grupo. Para cambiar un grupo, edita solo esta lista (usa los id del índice).
// T2 y P1 son el mismo punto: aparece en los dos transectos (y toma el color del grupo abierto).
// "color": pines del mapa y botón del grupo; "tinta": color del texto sobre ese color (que se lea bien).
const GRUPOS = [
  { nombre: "Estaciones",  color: "#c0502f", tinta: "#ffffff",
    estaciones: ["E55", "E54", "E33", "E35", "E39", "E40", "E41", "HangaOTeo", "E48"] },
  { nombre: "Transecto P", color: "#e69f00", tinta: "#14222b",
    estaciones: ["T2", "P2", "P3", "P4", "P5"] },
  { nombre: "Transecto T", color: "#8e6bbf", tinta: "#ffffff",
    estaciones: ["T0", "T1", "T2", "T3", "T4", "T5", "T6", "T7"] }
];
let grupoActual = null;   // posición en GRUPOS del grupo abierto (null: todos cerrados)

function dibujarEstaciones() {
  const limites = [];
  indice.estaciones.forEach(est => {
    const tieneDatos = Boolean(campana.archivos[est.id]);
    const marcador = L.marker([est.lat, est.lon], {
      icon: crearPin(est.id, tieneDatos ? "normal" : "sinDatos"),
      title: "Estación " + nombreEstacion(est.id),
      interactive: tieneDatos
    });   // no se agrega al mapa aquí: lo hace mostrarGrupo
    if (tieneDatos) marcador.on("click", () => elegirEstacion(est.id));
    marcadores[est.id] = marcador;
    limites.push([est.lat, est.lon]);
  });
  // El zoom del mapa se fija una sola vez, abarcando todas las estaciones, y no cambia al abrir grupos
  mapa.fitBounds(limites, { padding: [30, 30] });
  dibujarListaEstaciones();
  mostrarGrupo(0);   // al inicio: abierto el primer grupo ("Estaciones"), con el perfil de su primera estación (55)
}

// Abre un grupo: deja en el mapa solo sus estaciones (sin mover el zoom), despliega su lista
// y muestra el perfil de su primera estación. Siempre hay un grupo abierto.
function mostrarGrupo(posicion) {
  if (posicion === grupoActual) return;   // ya está abierto: no se cierra
  grupoActual = posicion;
  const ids = GRUPOS[posicion].estaciones.filter(id => marcadores[id]);
  Object.entries(marcadores).forEach(([id, marcador]) => {
    if (!ids.includes(id)) { marcador.remove(); return; }
    // Se vuelve a dibujar el pin con el color del grupo (la estación elegida sigue en turquesa)
    marcador.setIcon(crearPin(id, id === estacionActual ? "elegido" : "normal")).addTo(mapa);
  });

  document.querySelectorAll(".grupo-boton").forEach((b, i) => {
    b.classList.toggle("abierto", i === posicion);
    b.setAttribute("aria-expanded", i === posicion);
  });
  document.querySelectorAll(".grupo-lista").forEach((l, i) => { l.hidden = i !== posicion; });

  if (!ids.includes(estacionActual)) elegirEstacion(ids[0]);
  // La sección transversal (seccion.js) cambia al recorrido del grupo abierto
  if (typeof seccionIniciada !== "undefined" && seccionIniciada) calcularSeccion();
}

// ====== LISTA DE ESTACIONES (tarjeta de arriba) ======
// Arriba, una fila con un botón por grupo; debajo, las estaciones del grupo abierto (fecha y hora del lance).
// Hacer clic en una estación funciona igual que hacer clic en el mapa.
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const diaCorto = f => { const [, m, d] = f.split("-"); return `${Number(d)} ${MESES_CORTOS[Number(m) - 1]}`; };

function dibujarListaEstaciones() {
  const lista = document.getElementById("listaEstaciones");
  if (!lista) return;
  const filaBotones = document.createElement("div");     // los 3 botones, uno al lado del otro
  filaBotones.className = "grupos-botones";
  const zonaListas = document.createElement("div");      // aquí se muestra la lista del grupo abierto
  zonaListas.className = "grupos-listas";
  lista.append(filaBotones, zonaListas);
  GRUPOS.forEach((grupo, posicion) => {
    const ids = grupo.estaciones.filter(id => campana.archivos[id]);

    const botonGrupo = document.createElement("button");
    botonGrupo.type = "button";
    botonGrupo.className = "grupo-boton";
    botonGrupo.style.setProperty("--color-grupo", grupo.color);   // estilo.css pinta el botón con este color
    botonGrupo.style.setProperty("--tinta-grupo", grupo.tinta);
    botonGrupo.innerHTML = `<span>${grupo.nombre}</span><span class="grupo-cantidad">${ids.length}</span>`;
    botonGrupo.addEventListener("click", () => mostrarGrupo(posicion));
    filaBotones.appendChild(botonGrupo);

    const listaGrupo = document.createElement("div");
    listaGrupo.className = "grupo-lista";
    listaGrupo.style.setProperty("--color-grupo", grupo.color);   // borde izquierdo de cada estación
    listaGrupo.hidden = true;
    ids.forEach(id => {
      const archivo = campana.archivos[id];
      const fechaHora = [archivo.fecha ? diaCorto(archivo.fecha) : "", archivo.hora || ""].filter(Boolean).join(" · ");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "estacion-item";
      boton.dataset.id = id;
      boton.innerHTML = `<span class="estacion-id">${nombreEstacion(id)}</span><span class="estacion-hora">${fechaHora}</span>`;
      boton.addEventListener("click", () => elegirEstacion(id));
      listaGrupo.appendChild(boton);
    });
    zonaListas.appendChild(listaGrupo);
  });
}

// ====== LECTURA DEL EXCEL ======
// Convierte la primera hoja en columnas numéricas.
// Si hay nombres repetidos (dos "Temperature"), al segundo le agrega " (2)".
function tablaDesdeExcel(buffer) {
  const libro = XLSX.read(buffer, { type: "array" });
  const hoja = libro.Sheets[libro.SheetNames[0]];
  const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true });

  const vistos = {};
  const nombres = filas[0].map(c => {
    const n = String(c === undefined || c === null ? "" : c).trim();
    vistos[n] = (vistos[n] || 0) + 1;
    return vistos[n] === 1 ? n : `${n} (${vistos[n]})`;
  });

  const columnas = {};
  nombres.forEach((n, i) => {
    columnas[n] = filas.slice(1).map(fila => {
      const v = fila[i];
      return typeof v === "number" && isFinite(v) ? v : null;
    });
  });
  return { nombres, columnas };
}

async function cargarTabla(ruta) {
  if (!cacheTablas[ruta]) {
    const respuesta = await fetch(encodeURI(RAIZ + ruta));
    if (!respuesta.ok) throw new Error("No se encontró el archivo " + ruta);
    cacheTablas[ruta] = tablaDesdeExcel(await respuesta.arrayBuffer());
  }
  return cacheTablas[ruta];
}

// ====== PANEL ======
// Fecha del índice (2023-09-12) en formato chileno (12-09-2023)
const fechaChilena = f => f ? f.split("-").reverse().join("-") : "";

function elegirEstacion(id) {
  if (estacionActual) marcadores[estacionActual].setIcon(crearPin(estacionActual, "normal")).setZIndexOffset(0);
  estacionActual = id;
  marcadores[id].setIcon(crearPin(id, "elegido")).setZIndexOffset(1000);   // queda encima de los demás
  // Marca la estación elegida en la lista
  document.querySelectorAll(".estacion-item").forEach(b => b.classList.toggle("activa", b.dataset.id === id));

  const est = indice.estaciones.find(e => e.id === id);
  const archivo = campana.archivos[id];
  document.getElementById("sinEstacion").hidden = true;
  document.getElementById("conEstacion").hidden = false;
  document.getElementById("tituloEstacion").textContent = "Estación " + nombreEstacion(id);
  document.getElementById("infoEstacion").innerHTML =
    `${Math.abs(est.lat).toFixed(4)}° S, ${Math.abs(est.lon).toFixed(4)}° O` +
    (archivo.fecha ? `<br>Lance: ${fechaChilena(archivo.fecha)}${archivo.hora ? " · " + archivo.hora : ""}` : "");

  actualizarPerfil();
}

async function actualizarPerfil() {
  const mensaje = document.getElementById("mensaje");
  const resumen = document.getElementById("resumen");
  mensaje.textContent = "";
  resumen.textContent = "Cargando datos…";

  const archivo = campana.archivos[estacionActual];
  const estacionPedida = estacionActual;

  let tabla;
  try {
    tabla = await cargarTabla(archivo.ruta);
  } catch (e) {
    resumen.textContent = "";
    mensaje.textContent = e.message;
    return;
  }
  // Si mientras cargaba se eligió otra estación, no dibujar esta
  if (estacionPedida !== estacionActual) return;

  // Menú de variables: solo las de VARIABLES_MOSTRADAS con datos, conservando la elección anterior
  const selVariable = document.getElementById("selVariable");
  const variablePrevia = selVariable.value || VARIABLES_MOSTRADAS[0];
  selVariable.innerHTML = "";
  variablesDisponibles(tabla).forEach(n => selVariable.add(new Option(etiqueta(n), n)));
  if ([...selVariable.options].some(o => o.value === variablePrevia)) selVariable.value = variablePrevia;

  dibujarPerfil(tabla, archivo);
}

// Lee las casillas de profundidad. Devuelve null en el lado que esté vacío.
function leerRango() {
  const leer = id => {
    const texto = document.getElementById(id).value.trim();
    const numero = parseFloat(texto.replace(",", "."));
    return texto === "" || !isFinite(numero) ? null : numero;
  };
  let desde = leer("profDesde"), hasta = leer("profHasta");
  // Si se escribieron al revés (desde 30, hasta 5), se ordenan solos
  if (desde !== null && hasta !== null && desde > hasta) [desde, hasta] = [hasta, desde];
  return { desde, hasta };
}

function dibujarPerfil(tabla, archivo) {
  const variable = document.getElementById("selVariable").value;
  const profundidades = tabla.columnas[COLUMNA_PROFUNDIDAD];
  const valores = tabla.columnas[variable];
  const { desde, hasta } = leerRango();
  const hayRango = desde !== null || hasta !== null;

  // Solo los pares con valor y profundidad dentro del rango elegido
  // (los datos no se modifican: solo se elige qué parte se dibuja)
  const x = [], y = [];
  valores.forEach((v, i) => {
    const p = profundidades[i];
    if (v === null || p === null) return;
    if (desde !== null && p < desde) return;
    if (hasta !== null && p > hasta) return;
    x.push(v); y.push(p);
  });

  // Ej.: "superficie y 50 m", "10 y 50 m", "10 m y fondo"
  const textoDesde = desde === null ? "superficie" : (hasta === null ? `${desde} m` : `${desde}`);
  const textoRango = `${textoDesde} y ${hasta !== null ? hasta + " m" : "fondo"}`;
  const titulo = `Estación ${nombreEstacion(estacionActual)} · ${campana.nombre}`;
  const nombreArchivo = `perfil_${estacionActual}_${campana.id}_${variable.replace(/[^A-Za-z0-9]+/g, "_")}` +
    (hayRango ? `_${desde !== null ? desde : 0}-${hasta !== null ? hasta : "fondo"}m` : "");

  // Sin título en la página (la estación ya aparece en la columna derecha);
  // el título solo se agrega a la imagen descargada (ver descargarPerfil)
  Plotly.react("grafico", [{
    x, y,
    type: "scatter",
    mode: "lines",
    line: { color: COLOR_PERFIL, width: 1.5 },
    hovertemplate: `${etiqueta(variable)}: %{x:.3f}<br>Profundidad: %{y:.2f} m<extra></extra>`
  }], {
    margin: { l: 72, r: 20, t: 62, b: 24 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    xaxis: {
      title: { text: etiqueta(variable), font: LETRA_EJE },
      tickfont: LETRA_NUMEROS,
      side: "top",                 // la variable arriba, como en los perfiles oceanográficos
      gridcolor: "#e6e3db",
      zeroline: false,
      fixedrange: true             // sin zoom con el mouse
    },
    yaxis: {
      title: { text: etiqueta(COLUMNA_PROFUNDIDAD), font: LETRA_EJE },
      tickfont: LETRA_NUMEROS,
      autorange: "reversed",       // la profundidad aumenta hacia abajo
      gridcolor: "#e6e3db",
      zeroline: false,
      fixedrange: true
    },
    hoverlabel: { font: { family: LETRA_GRAFICO.family, size: 13 } },
    font: LETRA_GRAFICO
  }, {
    responsive: true,
    displayModeBar: false,         // sin barra de herramientas (zoom, casita, etc.)
    locale: "es"
  });
  perfilActual = { titulo, nombreArchivo };

  // Resumen centrado, un dato por línea
  const resumen = document.getElementById("resumen");
  if (x.length === 0) {
    resumen.textContent = "";
    perfilActual = null;
    document.getElementById("mensaje").textContent = hayRango
      ? `No hay datos de esta variable entre ${textoRango}.`
      : "Esta variable no tiene datos en este archivo.";
    return;
  }
  const minimo = x.reduce((a, b) => Math.min(a, b));
  const maximo = x.reduce((a, b) => Math.max(a, b));
  const profMax = y.reduce((a, b) => Math.max(a, b));
  // Números con coma (formato chileno): decimales(22.4567, 2) → "22,46"
  const decimales = (v, n) => v.toLocaleString("es-CL", { minimumFractionDigits: n, maximumFractionDigits: n });
  // Unidad de la variable, tomada de su nombre: "Temperatura [°C]" → "°C"
  const unidad = (etiqueta(variable).match(/\[([^\]]*)\]/) || [])[1];
  resumen.textContent = [
    `${x.length.toLocaleString("es-CL")} mediciones`,
    hayRango ? `entre ${textoRango}` : null,
    `Rango ${decimales(minimo, 2)} a ${decimales(maximo, 2)}${unidad ? " " + unidad : ""}`,
    `Profundidad máxima ${decimales(profMax, 1)} m`,
    archivo.nota ? `Nota del archivo: ${archivo.nota}` : null
  ].filter(Boolean).join("\n");
}

// ====== DESCARGA DEL PERFIL EN PNG ======
// Se exporta el gráfico tal como se ve, más un título con la estación y la campaña
let perfilActual = null;   // { titulo, nombreArchivo } del perfil dibujado

async function descargarPerfil() {
  const grafico = document.getElementById("grafico");
  if (!perfilActual || !grafico.data) return;   // sin gráfico dibujado
  const ancho = grafico._fullLayout.width, alto = grafico._fullLayout.height;
  const url = await Plotly.toImage({
    data: grafico.data,
    layout: {
      ...grafico.layout,
      title: { text: perfilActual.titulo, font: LETRA_TITULO, y: 0.985, yanchor: "top" },
      margin: { ...grafico.layout.margin, t: 110 }
    }
  }, { format: "png", width: ancho, height: alto + 48, scale: 3 });
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = perfilActual.nombreArchivo + ".png";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
}

// ====== INICIO ======
document.getElementById("selVariable").addEventListener("change", actualizarPerfil);
// El perfil se redibuja mientras escribes (el Excel ya está guardado en memoria, no se descarga de nuevo)
document.getElementById("profDesde").addEventListener("input", actualizarPerfil);
document.getElementById("profHasta").addEventListener("input", actualizarPerfil);
document.getElementById("btnDescargar").addEventListener("click", descargarPerfil);
document.getElementById("btnTodo").addEventListener("click", () => {
  document.getElementById("profDesde").value = "";
  document.getElementById("profHasta").value = "";
  actualizarPerfil();
});

if (typeof L === "undefined" || typeof XLSX === "undefined" || typeof Plotly === "undefined") {
  document.getElementById("sinEstacion").textContent =
    "No se pudieron cargar las librerías. Revisa tu conexión a internet.";
} else {
  fetch(ARCHIVO_INDICE)
    .then(r => {
      if (!r.ok) throw new Error("No se encontró " + ARCHIVO_INDICE);
      return r.json();
    })
    .then(datos => {
      indice = datos;
      campana = indice.campanas.find(c => c.id === CAMPANA_ID);
      if (!campana) throw new Error(`La campaña "${CAMPANA_ID}" no está en el índice`);
      dibujarEstaciones();
      // Si la página tiene ventana de descarga de datos (descarga_campana.js), se inicia aquí
      if (typeof iniciarDescarga === "function") iniciarDescarga();
      // Si la página también tiene sección vertical (seccion_campana.js), se inicia aquí
      if (typeof iniciarSeccion === "function") {
        iniciarSeccion().catch(err => {
          document.getElementById("secMensaje").textContent = "No se pudo cargar la sección: " + err.message;
        });
      }
    })
    .catch(e => {
      document.getElementById("sinEstacion").textContent =
        e.message + ". Esta página debe abrirse desde GitHub Pages o un servidor local, no con doble clic.";
    });
}
