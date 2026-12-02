(() => {
  'use strict';
  const D = window.LB_DATA;
  const $ = id => document.getElementById(id);
  const lista = $('lista');

  if (!D) {
    lista.innerHTML = '<p class="vacio">Todavía no hay películas cargadas. Abrí <b>Actualizar.bat</b> y volvé.</p>';
    document.querySelector('.barra').hidden = true;
    document.querySelector('.hero-acciones').hidden = true;
    return;
  }

  // ---------- utilidades
  const nf = new Intl.NumberFormat('es-AR');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const clave = (t, y) => (t + '|' + (y ?? '')).toLowerCase();
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const azar = n => Math.floor(Math.random() * n);
  // Íconos pixelados del sprite que está al principio de la página.
  const SVG = 'http://www.w3.org/2000/svg';
  const ico = id => {
    const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
    s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
    u.setAttribute('href', '#i-' + id);
    s.append(u);
    return s;
  };
  const rotular = (nodo, icono, texto) => nodo.replaceChildren(ico(icono), texto);
  // Los desplegables y el buscador no aceptan un ícono adentro: va dibujado de fondo.
  function fondoIcono(nodo, id) {
    const simbolo = document.getElementById('i-' + id);
    if (!simbolo) return;
    const dibujo = '<svg xmlns="' + SVG + '" viewBox="0 0 16 16" fill="#39ff14" shape-rendering="crispEdges">' + simbolo.innerHTML + '</svg>';
    nodo.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(dibujo) + '")';
    nodo.classList.add('con-icono');
  }
  const estrellas = r => r ? '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '') : '';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const COLORES = ['var(--mostaza)', 'var(--tomate)', 'var(--menta)', 'var(--cielo)', 'var(--chicle)', 'var(--papel)'];
  const semilla = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const dura = m => !m ? '' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
  const enumerar = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  // Lo que se recuerda entre visitas (de a uno o de a dos, y los nombres) queda solo en este aparato.
  const guardado = {
    leer(k, def) { try { const v = JSON.parse(localStorage.getItem('pelis.' + k)); return v ?? def; } catch (e) { return def; } },
    poner(k, v) { try { localStorage.setItem('pelis.' + k, JSON.stringify(v)); } catch (e) { /* sin memoria igual funciona */ } },
  };
  // Dónde está cada película (plataformas con abono o gratis en Argentina).
  const PLATS = D.plataformas || [];
  const enDonde = p => (p.w || []).map(i => PLATS[i]).filter(Boolean);
  const trailer = p => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(p.t + (p.y ? ' ' + p.y : '') + ' trailer');

  function posterInfo(p) {
    if (p.p) return [p.p, p.v];
    if (p.tp) return p.tp;
    return D.posters[clave(p.t, p.y)] || null;
  }
  // Un póster puede venir de Letterboxd ([ruta, versión]) o de TMDB (texto "/archivo.jpg").
  const TMDB_ANCHO = { 70: 'w92', 140: 'w185', 230: 'w342', 460: 'w500', 1000: 'w780' };
  function posterUrl(info, w, h) {
    if (typeof info === 'string') {
      return /^\/[\w\-]+\.(jpg|png)$/.test(info) ? 'https://image.tmdb.org/t/p/' + (TMDB_ANCHO[w] || 'w342') + info : '';
    }
    if (!info || !/^[\w\-\/.]+$/.test(info[0])) return '';
    return 'https://a.ltrbxd.com/resized/' + info[0] + '-0-' + w + '-0-' + h + '-crop.jpg' +
      (info[1] && /^\w+$/.test(info[1]) ? '?v=' + info[1] : '');
  }
  function enlace(p) {
    if (p.s) return 'https://letterboxd.com/film/' + p.s + '/';
    if (p.id) return 'https://letterboxd.com/tmdb/' + p.id + '/';
    if (p.u && /^https:\/\/(letterboxd\.com|boxd\.it)\//.test(p.u)) return p.u;
    return 'https://letterboxd.com/search/films/' + encodeURIComponent(p.t) + '/';
  }
  // Cada caja lleva una tapa de color con el título; si hay póster, va encima.
  function ponerTapa(caja, p) {
    const tapa = el('div', 'tapa');
    tapa.append(el('b', '', p.t), el('i', '', p.y ?? ''));
    caja.style.setProperty('--color', COLORES[semilla(p.t) % COLORES.length]);
    caja.replaceChildren(tapa);
  }
  function llenarPoster(caja, p, w, h, ansioso) {
    ponerTapa(caja, p);
    const info = posterInfo(p);
    if (!info) return;
    const img = new Image();
    if (!ansioso) img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.alt = '';
    img.onerror = () => img.remove();
    const [w2, h2] = w === 460 ? [1000, 1500] : [w * 2, h * 2];
    img.srcset = posterUrl(info, w, h) + ' 1x, ' + posterUrl(info, w2, h2) + ' 2x';
    img.src = posterUrl(info, w, h);
    caja.append(img);
  }

  // ---------- estado
  const VISTAS = {
    watchlist: {
      datos: D.watchlist.map((p, i) => ({ ...p, i })),
      ordenes: [['i', 'Recién agregadas'], ['t', 'Título A–Z'], ['-y', 'Las más nuevas'], ['y', 'Las más viejas']],
    },
    vistas: {
      datos: D.vistas.map((p, i) => ({ ...p, i })),
      ordenes: [['i', 'Últimas que vi'], ['-r', 'Mis mejores notas'], ['r', 'Mis peores notas'], ['t', 'Título A–Z'], ['-y', 'Las más nuevas'], ['y', 'Las más viejas']],
    },
    diario: {
      datos: D.diario.map((p, i) => ({ ...p, i })),
      ordenes: [['i', 'Fecha']],
    },
  };
  for (const v of Object.values(VISTAS)) {
    for (const p of v.datos) p._b = norm(p.t) + ' ' + (p.y ?? '');
    v.orden = v.ordenes[0][0];
  }
  let vista = 'watchlist';
  let actuales = [];
  let mostradas = 0;
  let ultimoMes = '';
  const TANDA = 160;

  // ---------- portada
  const nombre = D.nombre || D.usuario;
  $('perfil').href = 'https://letterboxd.com/' + encodeURIComponent(D.usuario) + '/';
  // Marca de la casa: logo, contador como los de visitas, la hora de Buenos Aires y la marquesina.
  const apodo = norm(nombre).replace(/[^a-z0-9]+/g, '') || 'nano';
  $('logo').replaceChildren(apodo + '://videoclub ', el('small', '', 'est. on earth'));
  $('logo').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' }); });
  $('contador').textContent = String(D.watchlist.length).padStart(6, '0');
  {
    const hora = () => {
      try { $('reloj').textContent = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' }); }
      catch (e) { $('reloj').textContent = new Date().toTimeString().slice(0, 5); }
    };
    hora(); setInterval(hora, 20000);
    const frases = ['pasen al videoclub de ' + nombre.toLowerCase(), nf.format(D.watchlist.length) + ' pelis esperando turno', 'ningún póster fue maltratado',
      'se ve mejor a oscuras', 'no hace falta rebobinar', 'prohibido spoilear', 'puede causar exceso de pochoclo', 'una sucursal de nano\'s internet',
      'buenos aires → tu sillón', 'best viewed at 1024×768 (mentira, en el celu también anda)'];
    for (let vuelta = 0; vuelta < 2; vuelta++) for (const f of frases) $('tira').append(el('span', '', '★ ' + f));
  }
  {
    const h = new Date().getHours();
    $('saludo').textContent = (h < 6 ? '¿Trasnochando, ' + nombre + '?' : h < 13 ? 'Buen día, ' + nombre + '.' : h < 20 ? 'Buenas, ' + nombre + '.' : 'Buenas noches, ' + nombre + '.');

    const totalVistas = D.totales.vistas ?? D.vistas.length;
    const porVer = el('b', '', '0'), vistas = el('b', '', '0');
    const r = $('resumen');
    r.append(porVer, ' esperando turno · ', vistas, ' ya vistas');
    const conNota = D.vistas.filter(p => p.r);
    if (D.export && conNota.length) {
      const prom = conNota.reduce((a, p) => a + p.r, 0) / conNota.length;
      r.append(' · les ponés ', el('b', '', '★ ' + prom.toFixed(1).replace('.', ',')), ' en promedio');
    }
    // Los números suben contando.
    const contar = (nodo, hasta) => {
      if (quieto) { nodo.textContent = nf.format(hasta); return; }
      const t0 = performance.now(), dur = 900;
      const paso = t => {
        const k = Math.min(1, (t - t0) / dur);
        nodo.textContent = nf.format(Math.round(hasta * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    };
    contar(porVer, D.watchlist.length);
    contar(vistas, totalVistas);

    if (D.watchlist.length) {
      const fin = new Date();
      fin.setDate(fin.getDate() + D.watchlist.length);
      $('dato').textContent = 'A una por día, terminás la lista en ' + MESES[fin.getMonth()] + ' de ' + fin.getFullYear() + '.';
    }

    // Abanico: cinco de la lista, distintas cada vez.
    const conPoster = VISTAS.watchlist.datos.filter(p => p.p || p.tp);
    const giros = [-13, -6, 1, 7, 13];
    const elegidas = [];
    while (elegidas.length < Math.min(5, conPoster.length)) {
      const p = conPoster[azar(conPoster.length)];
      if (!elegidas.includes(p)) elegidas.push(p);
    }
    elegidas.forEach((p, n) => {
      const a = el('a', 'carta');
      a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
      a.title = p.t + (p.y ? ' (' + p.y + ')' : '');
      a.style.setProperty('--n', n);
      a.style.setProperty('--r', giros[n] + 'deg');
      a.style.setProperty('--z', n === 2 ? 3 : 2 - Math.abs(2 - n) + 1);
      const caja = el('div', 'poster');
      llenarPoster(caja, p, 230, 345, true);
      caja.style.borderRadius = '0';
      a.style.setProperty('--color', caja.style.getPropertyValue('--color'));
      a.append(caja);
      $('abanico').append(a);
    });
  }

  // ---------- filtros
  const buscar = $('buscar'), genero = $('genero'), decada = $('decada'), nota = $('nota'), likes = $('likes'), orden = $('orden');
  const duracion = $('duracion'), plataforma = $('plataforma');
  const plats = new Set();   // plataformas elegidas (posiciones en PLATS); vacío = da igual dónde esté
  // Duración y plataforma: valen para mi lista y también para las sorpresas.
  function pasaExtras(p) {
    const d = duracion.value;
    if (d === 'larga' ? !(p.m > 120) : d && !(p.m && p.m <= +d)) return false;
    if (plats.size && !(p.w || []).some(i => plats.has(i))) return false;
    return true;
  }

  function filtrar(v, q) {
    const palabras = norm(q).split(/\s+/).filter(Boolean);
    const dec = decada.value ? +decada.value : null;
    const n = v === 'watchlist' ? '' : nota.value;
    const soloLikes = v === 'vistas' && likes.checked;
    const gen = v === 'watchlist' && genero.value ? +genero.value : null;
    return VISTAS[v].datos.filter(p => {
      if (palabras.length && !palabras.every(w => p._b.includes(w))) return false;
      if (dec != null && !(p.y >= dec && p.y < dec + 10)) return false;
      if (soloLikes && !p.l) return false;
      if (gen != null && !(p.g || []).includes(gen)) return false;
      if (v === 'watchlist' && !pasaExtras(p)) return false;
      if (n !== '') {
        const x = +n;
        if (x === 0) { if (p.r) return false; }
        else if (x < 0) { if (!p.r || p.r > -x) return false; }
        else if (!p.r || p.r < x) return false;
      }
      return true;
    });
  }
  function ordenar(arr, o) {
    const cmpT = (a, b) => a.t.localeCompare(b.t, 'es', { sensitivity: 'base' });
    const num = (campo, signo) => (a, b) => {
      const x = a[campo], y = b[campo];
      if (x == null && y == null) return a.i - b.i;
      if (x == null) return 1;
      if (y == null) return -1;
      return signo * (x - y) || a.i - b.i;
    };
    if (o === 't') arr.sort(cmpT);
    else if (o === 'y') arr.sort(num('y', 1));
    else if (o === '-y') arr.sort(num('y', -1));
    else if (o === 'r') arr.sort(num('r', 1));
    else if (o === '-r') arr.sort(num('r', -1));
    return arr;
  }
  // Géneros de mi lista, del más repetido al menos.
  const GENEROS = D.generos || {};
  const GENEROS_LISTA = (() => {
    const cuenta = {};
    for (const p of D.watchlist) for (const g of p.g || []) if (GENEROS[g]) cuenta[g] = (cuenta[g] || 0) + 1;
    return Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
  })();
  const nombresGenero = p => (p.g || []).map(g => GENEROS[g]).filter(Boolean).slice(0, 3).join(', ');
  genero.replaceChildren(new Option('Todos los géneros', ''), ...GENEROS_LISTA.map(([g]) => new Option(GENEROS[g], g)));
  // Plataformas con al menos tres películas de mi lista, de la que más tiene a la que menos.
  const PLATS_LISTA = (() => {
    const cuenta = {};
    for (const p of D.watchlist) for (const i of p.w || []) if (PLATS[i]) cuenta[i] = (cuenta[i] || 0) + 1;
    return Object.entries(cuenta).map(([i, n]) => [+i, n]).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]);
  })();
  const HAY_DURACION = D.watchlist.some(p => p.m);
  function llenarPlataformas() {
    plataforma.replaceChildren(new Option('Esté donde esté', ''),
      ...(plats.size > 1 ? [new Option('En varias plataformas', '*')] : []),
      ...PLATS_LISTA.map(([i]) => new Option('En ' + PLATS[i], i)));
    plataforma.value = !plats.size ? '' : plats.size === 1 ? String([...plats][0]) : '*';
  }
  llenarPlataformas();

  function llenarDecadas() {
    const previo = decada.value;
    const ds = [...new Set(VISTAS[vista].datos.map(p => p.y && Math.floor(p.y / 10) * 10).filter(Boolean))].sort((a, b) => b - a);
    decada.replaceChildren(new Option('Todas las décadas', ''), ...ds.map(d => new Option('Los ' + d, d)));
    decada.value = ds.includes(+previo) ? previo : '';
  }
  function llenarOrden() {
    const v = VISTAS[vista];
    orden.replaceChildren(...v.ordenes.map(([k, t]) => new Option(t, k)));
    orden.value = v.orden;
    orden.hidden = v.ordenes.length < 2;
  }
  function moverPildora() {
    const b = document.querySelector('.pestanas button[aria-selected="true"]');
    const pil = document.querySelector('.pildora');
    pil.style.width = b.offsetWidth + 'px';
    pil.style.transform = 'translateX(' + (b.offsetLeft) + 'px)';
  }

  // ---------- dibujo
  function tarjeta(p, n) {
    const a = el('a', 'tarjeta');
    a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
    const s = semilla(p.t);
    a.style.setProperty('--i', Math.min(n, 36));
    a.style.setProperty('--giro', (s % 2 ? 1 : -1) * (1 + (s % 3) * 0.6) + 'deg');
    const caja = el('div', 'poster');
    llenarPoster(caja, p, 230, 345);
    a.style.setProperty('--color', COLORES[s % COLORES.length]);
    a.append(caja, el('div', 'titulo', p.t));
    const meta = el('div', 'meta');
    if (p.y) meta.append(el('span', '', p.y));
    if (p.m) meta.append(el('span', '', dura(p.m)));
    if (p.r) meta.append(el('span', 'estrellas', estrellas(p.r)));
    if (p.l) meta.append(el('span', 'like', '♥'));
    a.append(meta);
    return a;
  }
  function entrada(p) {
    const a = el('a', 'entrada');
    a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
    const caja = el('div', 'poster');
    llenarPoster(caja, p, 70, 105);
    const t = el('div', 't', p.t);
    if (p.y) t.append(el('small', '', p.y));
    const der = el('div', 'der');
    if (p.rw) der.append(el('span', 'otra-vez', 'otra vez'));
    der.append(el('span', 'estrellas', estrellas(p.r)));
    a.append(el('div', 'dia cartel', p.d ? String(+p.d.slice(8, 10)) : ''), caja, t, der);
    return a;
  }

  function masTarjetas() {
    if (mostradas >= actuales.length) return;
    const cont = lista.firstElementChild;
    const frag = document.createDocumentFragment();
    const hasta = Math.min(actuales.length, mostradas + TANDA);
    for (let i = mostradas; i < hasta; i++) {
      const p = actuales[i];
      if (vista === 'diario') {
        const mes = (p.d || '').slice(0, 7);
        if (mes !== ultimoMes) {
          ultimoMes = mes;
          frag.append(el('div', 'mes cartel', mes ? MESES[+mes.slice(5, 7) - 1] + ' ' + mes.slice(0, 4) : 'Sin fecha'));
        }
        frag.append(entrada(p));
      } else frag.append(tarjeta(p, i - mostradas));
    }
    cont.append(frag);
    mostradas = hasta;
    observador.unobserve($('centinela'));
    if (mostradas < actuales.length) observador.observe($('centinela'));
  }
  const observador = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) masTarjetas(); }, { rootMargin: '1400px' });

  function dibujar() {
    const q = buscar.value;
    for (const b of document.querySelectorAll('.pestanas button')) {
      const v = b.dataset.vista;
      b.setAttribute('aria-selected', v === vista);
      b.querySelector('small').textContent = nf.format(filtrar(v, q).length);
    }
    moverPildora();
    nota.hidden = vista === 'watchlist';
    genero.hidden = vista !== 'watchlist' || !GENEROS_LISTA.length;
    duracion.hidden = vista !== 'watchlist' || !HAY_DURACION;
    plataforma.hidden = vista !== 'watchlist' || !PLATS_LISTA.length;
    $('likes-caja').hidden = vista !== 'vistas';
    {
      const enUso = [decada.value, vista === 'watchlist' ? genero.value : '', vista === 'watchlist' ? duracion.value : '',
        vista === 'watchlist' && plats.size ? '1' : '', vista !== 'watchlist' ? nota.value : '', vista === 'vistas' && likes.checked ? '1' : ''].filter(Boolean).length;
      rotular($('ver-filtros'), 'embudo', 'Filtros' + (enUso ? ' (' + enUso + ')' : ''));
      $('limpiar').hidden = !enUso && !q.trim();
    }
    $('random').hidden = vista !== 'watchlist';

    actuales = ordenar(filtrar(vista, q), VISTAS[vista].orden);
    mostradas = 0; ultimoMes = '';
    {
      const total = VISTAS[vista].datos.length;
      const carpeta = { watchlist: 'por_ver', vistas: 'vistas', diario: 'diario' }[vista];
      $('indice').replaceChildren('// c:\\' + apodo + '\\pelis\\' + carpeta + '\\ · ',
        el('b', '', actuales.length === total ? nf.format(total) : nf.format(actuales.length) + ' de ' + nf.format(total)),
        vista === 'diario' ? ' entradas' : ' archivos');
    }
    lista.replaceChildren(el('div', vista === 'diario' ? 'diario' : 'grilla'));
    if (!actuales.length) {
      const nada = el('p', 'vacio');
      nada.append(el('b', '', 'error 404: peli not found'), VISTAS[vista].datos.length ? 'Con eso no encontré nada. Probá con otra palabra o sacá algún filtro.' : 'Acá todavía no hay nada.');
      lista.replaceChildren(nada);
    }
    $('random').disabled = !actuales.length;
    dibujarAviso();
    masTarjetas();
  }

  function dibujarAviso() {
    const a = $('aviso');
    a.hidden = true;
    if (D.export || vista === 'watchlist') return;
    a.hidden = false;
    const total = D.totales.vistas;
    const b = el('b', '', vista === 'vistas'
      ? 'Acá están solo las últimas ' + nf.format(D.vistas.length) + ' que viste' + (total ? ', de ' + nf.format(total) + '.' : '.')
      : 'El diario llega solo hasta tus últimas entradas.');
    const ol = el('ol');
    const li1 = el('li', '', 'Entrá a ');
    const link = el('a', '', 'letterboxd.com/settings/data');
    link.href = 'https://letterboxd.com/settings/data/'; link.target = '_blank'; link.rel = 'noopener';
    li1.append(link, ' y tocá “Export Your Data”.');
    ol.append(li1, el('li', '', 'Dejá el ZIP en Z:\\Downloads, sin abrirlo.'), el('li', '', 'Abrí Actualizar.bat.'));
    a.replaceChildren(b, 'Para traer todo el historial:', ol);
  }

  // ---------- pie
  {
    const pie = $('pie');
    const alDia = (n, total) => total == null || n === total;
    const f = new Date(D.actualizado);
    const fecha = isNaN(f) ? '' : f.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
    if (alDia(D.watchlist.length, D.totales.watchlist) && alDia(D.vistas.length, D.totales.vistas)) {
      pie.append(el('span', 'ok', '✓ '), 'Igual que en Letterboxd' + (fecha ? ' al ' + fecha : '') + '.');
    } else {
      pie.append(el('span', 'mal', 'Letterboxd tiene películas que acá todavía no están. '), 'Entran solas a las 19, o ya mismo si abrís Actualizar.bat.');
    }
    pie.append(' Pósters y datos de Letterboxd.');
    const usaTmdb = D.watchlist.some(p => p.tp) || Object.values(D.posters).some(v => typeof v === 'string');
    if (usaTmdb) pie.append(' Algunos pósters y fichas vienen de TMDB. Esta página usa la API de TMDB pero no está avalada ni certificada por TMDB.');
    if (PLATS.length) pie.append(' Lo de las plataformas sale de JustWatch para Argentina y puede venir atrasado unos días.');
  }

  // ---------- Random: una cinta de película que se agarra, se tira y frena sola
  // La película que sale es la que queda bajo el puntero cuando la cinta se detiene:
  // depende de cómo quedó mezclada y de la fuerza con que la tiraste.
  const dlg = $('dlg-random'), caja = $('r-caja'), cinta = $('r-cinta'), puntero = $('r-puntero');
  const SORPRESAS = D.sorpresas || {};
  const FRASES = {
    lista: ['Hoy toca', 'Salió esta', 'Te tocó', 'Preparen los pochoclos', 'No se discute'],
    buenas: ['No la tenías anotada', 'De afuera de tu lista', 'Probá con esta'],
    bizarras: ['Después no digas que no avisé', 'Mirá lo que encontré', 'Esto existe'],
    estrenos: ['Recién salida', 'De las nuevas', 'Todavía calentita'],
  };
  // De a dos: tira uno, tira el otro y al final se quedan con una (o decide la suerte).
  const duo = { activo: !!guardado.leer('duo', false), nombres: guardado.leer('nombres', null), turno: 0, finalistas: [], fase: 'tiros', trabada: false, sorteo: null };
  const nom = i => (duo.nombres && duo.nombres[i]) || '';
  const laDe = i => nom(i) ? 'la de ' + nom(i) : i ? 'la del segundo tiro' : 'la del primer tiro';
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
  const finalistas = [...document.querySelectorAll('.finalista')];
  const NCELDAS = 13, MITAD = 6;
  const TAM_CINTA = devicePixelRatio > 1.2 ? [460, 690] : [230, 345];
  const huecos = [];
  for (let j = 0; j < NCELDAS; j++) {
    const e = el('div', 'celda');
    $('r-celdas').append(e);
    huecos.push({ el: e, i: null, img: false });
  }
  let modo = 'lista';
  let mezcla = [];       // el pozo, mezclado
  let pozoTotal = 0;
  let pos = 0;          // qué celda está bajo el puntero (con decimales mientras se mueve)
  let paso = 216;       // ancho de una celda más la separación, en px
  let elegida = null;
  let giro = null;      // la corrida en curso
  let arrastre = null;  // el agarre en curso
  let pista = null;     // el meneo que invita a agarrarla
  let celdaTic = 0, ultimoTic = 0;

  const peli = i => mezcla[((i % mezcla.length) + mezcla.length) % mezcla.length];
  const hueco = i => huecos[((i % NCELDAS) + NCELDAS) % NCELDAS];
  const limitar = (x, a, b) => Math.max(a, Math.min(b, x));

  for (const [id, m] of [['sorpresa-buena', 'buenas'], ['sorpresa-bizarra', 'bizarras'], ['sorpresa-estrenos', 'estrenos']]) {
    $(id).hidden = !(SORPRESAS[m] || []).length;
    $(id).addEventListener('click', () => preparar(m));
  }

  function dibujarChips() {
    const corrida = [...document.querySelectorAll('#r-chips, #r-extras .grupo')].map(e => e.scrollLeft);
    const chip = (texto, n, activo, cls, alClic, icono) => {
      const b = el('button', 'chip' + (cls ? ' ' + cls : ''), texto);
      if (icono) b.prepend(ico(icono));
      b.type = 'button';
      if (n != null) b.append(el('small', '', nf.format(n)));
      b.setAttribute('aria-pressed', activo);
      b.addEventListener('click', alClic);
      return b;
    };
    const nodos = [chip('Toda mi lista', VISTAS.watchlist.datos.length, modo === 'lista' && !genero.value, '', () => elegirGenero(''), 'pelicula')];
    for (const [g, n] of GENEROS_LISTA) nodos.push(chip(GENEROS[g], n, modo === 'lista' && genero.value === g, '', () => elegirGenero(g)));
    if ((SORPRESAS.estrenos || []).length) nodos.push(chip('Estrenos', null, modo === 'estrenos', 'nueva', () => preparar('estrenos'), 'claqueta'));
    if ((SORPRESAS.buenas || []).length) nodos.push(chip('Sorprendeme', null, modo === 'buenas', 'afuera', () => preparar('buenas'), 'regalo'));
    if ((SORPRESAS.bizarras || []).length) nodos.push(chip('Algo bizarro', null, modo === 'bizarras', 'rara', () => preparar('bizarras'), 'ovni'));
    $('r-chips').replaceChildren(...nodos);

    // Segunda fila: cuánto dura y dónde está. Se combinan con lo de arriba.
    const grupo = (rotulo, icono, chips) => { const g = el('div', 'grupo'), r = el('span', 'rotulo', rotulo); r.prepend(ico(icono)); g.append(r, ...chips); return g; };
    const extras = [];
    if (HAY_DURACION) {
      extras.push(grupo('Que dure', 'reloj', [['90', 'Hasta 1 h 30'], ['120', 'Hasta 2 h'], ['larga', 'Más de 2 h']].map(([v, t]) =>
        chip(t, null, duracion.value === v, '', () => { duracion.value = duracion.value === v ? '' : v; cambiarExtras(); }))));
    }
    if (PLATS_LISTA.length) {
      extras.push(grupo('Que esté en', 'tv', PLATS_LISTA.slice(0, 9).map(([i]) =>
        chip(PLATS[i], null, plats.has(i), '', () => { if (!plats.delete(i)) plats.add(i); cambiarExtras(); }))));
    }
    $('r-extras').replaceChildren(...extras);
    // En el celu las filas se deslizan de costado: que no vuelvan al principio al tocar un chip.
    document.querySelectorAll('#r-chips, #r-extras .grupo').forEach((e, k) => { e.scrollLeft = corrida[k] || 0; });
  }
  function cambiarExtras() {
    llenarPlataformas();
    dibujar();
    if (dlg.open) preparar();
  }
  function elegirGenero(g) {
    if (vista !== 'watchlist') { vista = 'watchlist'; llenarDecadas(); llenarOrden(); }
    genero.value = g;
    dibujar();
    preparar('lista');
  }

  function medir() {
    const cs = getComputedStyle(cinta);
    paso = (parseFloat(cs.getPropertyValue('--pw')) || 200) + (parseFloat(cs.getPropertyValue('--hueco')) || 16);
  }
  function imagenCinta(h, p) {
    const info = posterInfo(p);
    if (!info) return;
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.alt = '';
    img.draggable = false;
    img.onerror = () => img.remove();
    img.src = posterUrl(info, TAM_CINTA[0], TAM_CINTA[1]);
    h.el.append(img);
  }
  // Acomoda las celdas según `pos`. Cuando la cinta va rápido se ven solo las tapas de color;
  // los pósters aparecen cuando afloja (lento = true).
  function pintar(lento) {
    const c = Math.round(pos);
    for (let j = 0; j < NCELDAS; j++) {
      const i = c - MITAD + j;
      const h = hueco(i);
      if (h.i !== i) { h.i = i; h.img = false; h.el.classList.remove('gano'); ponerTapa(h.el, peli(i)); }
      if (lento && !h.img) { h.img = true; imagenCinta(h, peli(i)); }
      const d = i - pos;
      h.el.style.transform = 'translateX(' + (d * paso).toFixed(1) + 'px) scale(' + (1 - Math.min(1, Math.abs(d)) * 0.12).toFixed(3) + ')';
      h.el.style.opacity = (1 - Math.min(1, Math.abs(d) / 4) * 0.55).toFixed(2);
    }
    cinta.style.setProperty('--corre', (-((pos * paso) % 34)).toFixed(1) + 'px');
    const ct = Math.floor(pos + 0.5);
    if (ct !== celdaTic) { tic(ct > celdaTic ? 1 : -1); celdaTic = ct; }
  }
  // El puntero se sacude cada vez que pasa una película, como la lengüeta de una ruleta.
  function tic(dir) {
    const ahora = performance.now();
    if (quieto || ahora - ultimoTic < 45) return;
    ultimoTic = ahora;
    puntero.animate([{ transform: 'rotate(' + (dir * -26) + 'deg)' }, { transform: 'rotate(0deg)' }], { duration: 170, easing: 'ease-out' });
  }
  function pararPista() { if (pista) { pista.cancel(); pista = null; } }
  function frenar() {
    pararPista();
    if (!giro) return false;
    cancelAnimationFrame(giro.raf); clearTimeout(giro.reloj);
    giro = null;
    return true;
  }

  function confeti(desde) {
    const cont = $('confeti');
    const v = (desde || cinta).getBoundingClientRect(), c = caja.getBoundingClientRect();
    const x0 = v.left - c.left + v.width / 2, y0 = v.top - c.top + v.height / 2;
    for (let i = 0; i < 36; i++) {
      const s = el('span');
      const lado = 8 + azar(10);
      s.style.cssText = 'width:' + lado + 'px;height:' + (azar(2) ? lado : lado / 2.5) + 'px;background:' + COLORES[azar(5)] + ';border-radius:' + (azar(3) ? 2 : 50) + 'px';
      cont.append(s);
      const ang = Math.random() * Math.PI * 2, dist = 160 + Math.random() * 460;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 120;
      s.animate([
        { transform: 'translate(' + x0 + 'px,' + y0 + 'px) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + (x0 + dx) + 'px,' + (y0 + dy + 260) + 'px) rotate(' + (azar(900) - 450) + 'deg)', opacity: 0 },
      ], { duration: 900 + azar(700), easing: 'cubic-bezier(.15,.6,.4,1)' }).onfinish = () => s.remove();
    }
  }

  // Deja escritos los datos de la película (quedan ocultos hasta que la cinta frena).
  function anunciar(p) {
    elegida = p;
    $('r-titulo').textContent = p.t;
    $('r-link').href = enlace(p);
    $('r-trailer').href = trailer(p);
    const ficha = $('r-ficha');
    ficha.replaceChildren();
    const sumar = (...cosas) => { if (ficha.childNodes.length) ficha.append(' · '); ficha.append(...cosas); };
    if (p.y) sumar(el('span', 'anio', p.y));
    if (nombresGenero(p)) sumar(nombresGenero(p));
    if (p.m) sumar(dura(p.m) + (p.m < 60 ? '' : p.m % 60 ? ' min' : ''));
    if (p.n) sumar(el('span', 'estrellas', '★'), ' ' + p.n.toFixed(1).replace('.', ',') + ' en TMDB');
    const sitios = enDonde(p);
    const donde = $('r-donde');
    donde.hidden = !PLATS.length || (!sitios.length && !p.id);
    donde.className = 'donde oculto' + (sitios.length ? '' : ' no');
    rotular(donde, 'tv', sitios.length ? 'Está en ' + enumerar(sitios) + '.' : 'No la encontré en ninguna plataforma.');
    $('r-sinopsis').textContent = p.o || '';
    $('r-sinopsis').hidden = !p.o;
    const total = VISTAS.watchlist.datos.length;
    const soloGenero = genero.value && !decada.value && !buscar.value.trim() && !duracion.value && !plats.size;
    const salio = /^\d{4}-\d{2}/.test(p.f || '') ? 'Se estrenó en ' + MESES[+p.f.slice(5, 7) - 1] + '. ' : 'Salió hace poco. ';
    $('r-entre').textContent =
      modo === 'buenas' ? 'No está en tu lista ni la viste. En TMDB le va bien.'
      : modo === 'bizarras' ? 'No está en tu lista ni la viste. Rara es seguro. Buena, no prometo nada.'
      : modo === 'estrenos' ? salio + 'No está en tu lista ni la viste.'
      : pozoTotal === total ? 'Frenó ahí, entre las ' + nf.format(total) + ' que tenés pendientes.'
      : soloGenero ? 'Frenó ahí, entre las ' + nf.format(pozoTotal) + ' de ' + GENEROS[genero.value].toLowerCase() + ' que tenés pendientes.'
      : 'Frenó ahí, entre las ' + nf.format(pozoTotal) + ' que filtraste.';
  }
  function aterrizar() {
    frenar();
    pos = Math.round(pos);
    pintar(true);
    const h = hueco(pos);
    h.el.classList.add('gano');
    caja.className = 'elegida revelada';
    $('r-link').hidden = $('r-trailer').hidden = false;
    if (duo.activo) {
      // Queda anotada como la candidata de quien tiró, y la cinta se traba hasta el turno siguiente.
      duo.finalistas[duo.turno] = elegida;
      duo.trabada = true;
      $('r-ante').textContent = mayus(laDe(duo.turno));
      rotular($('r-otra'), duo.turno ? 'dos' : 'uno', duo.turno ? 'Al desempate' : nom(1) ? 'Le toca a ' + nom(1) : 'Segundo tiro');
      cinta.classList.add('trabada');
    } else {
      $('r-ante').textContent = FRASES[modo][azar(FRASES[modo].length)];
      rotular($('r-otra'), 'flechas', 'Tirar otra vez');
    }
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { /* no importa */ } }
    if (quieto) return;
    h.el.animate([{ scale: '1.18' }, { scale: '1' }], { duration: 440, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    confeti();
  }
  // Lleva la cinta hasta `destino` en T milisegundos, frenando de a poco.
  function correrHasta(destino, T) {
    frenar();
    if (duo.activo && duo.nombres == null) tomarNombres();   // tiraron sin tocar "Listo": valen los nombres escritos
    anunciar(peli(destino));
    for (const h of huecos) h.el.classList.remove('gano');
    caja.className = 'elegida girando';
    $('r-ante').textContent = 'Girando…';
    for (let k = -3; k <= 3; k++) {   // deja listos los pósters de la zona donde va a frenar
      const info = posterInfo(peli(destino + k));
      if (info) { const pre = new Image(); pre.referrerPolicy = 'no-referrer'; pre.src = posterUrl(info, TAM_CINTA[0], TAM_CINTA[1]); }
    }
    if (quieto || T <= 0) { pos = destino; aterrizar(); return; }
    const g = giro = { x0: pos, d: destino - pos, t0: performance.now(), T };
    const cuadro = ahora => {
      if (giro !== g) return;
      const t = limitar((ahora - g.t0) / g.T, 0, 1);
      const antes = pos;
      pos = g.x0 + g.d * (1 - Math.pow(1 - t, 4));
      pintar(Math.abs(pos - antes) < 0.16);
      if (t < 1) g.raf = requestAnimationFrame(cuadro); else aterrizar();
    };
    g.raf = requestAnimationFrame(cuadro);
    // Si el navegador frena la animación (pestaña en segundo plano), igual termina.
    g.reloj = setTimeout(() => { if (giro === g) { pos = destino; aterrizar(); } }, T + 350);
  }
  // Tira la cinta con velocidad v (px por milisegundo; positiva = corre hacia la izquierda).
  // Arranca a esa velocidad y va frenando: cuanto más fuerte el tirón, más lejos llega.
  function lanzar(v) {
    if (!mezcla.length) return;
    const T = limitar(1100 + 430 * Math.abs(v), 1300, 4400);
    let destino = Math.round(pos + (v * T / 4) / paso);
    if (destino === Math.round(pos)) destino += v < 0 ? -1 : 1;
    correrHasta(destino, T);
  }
  const tirarPorMi = () => lanzar((3.4 + Math.random() * 4.2) * (Math.random() < 0.5 ? -1 : 1));

  function nadaQueMostrar() {
    mezcla = [];
    cinta.hidden = true;
    $('r-ante').textContent = 'Uy';
    $('r-titulo').textContent = 'No hay ninguna así';
    $('r-ficha').replaceChildren();
    $('r-donde').hidden = true;
    $('r-sinopsis').hidden = true;
    $('r-entre').textContent = 'Con esa combinación no quedó nada. Probá sacando algún filtro.';
    $('r-otra').hidden = true;
    caja.className = 'elegida revelada';
    if (!dlg.open) dlg.showModal();
  }
  // Mezcla el pozo y deja la cinta quieta en el principio.
  function mezclar(pozo) {
    mezcla = pozo.slice();
    for (let i = mezcla.length - 1; i > 0; i--) {
      const j = azar(i + 1);
      [mezcla[i], mezcla[j]] = [mezcla[j], mezcla[i]];
    }
    pos = 0; celdaTic = 0;
    elegida = null;
    for (const h of huecos) { h.i = null; h.el.classList.remove('gano'); }
    cinta.classList.remove('trabada');
    cinta.hidden = false;
    $('r-final').hidden = true;
    $('r-otra').hidden = false;
    rotular($('r-otra'), 'flechas', 'Tirar por mí');
    $('r-link').hidden = $('r-trailer').hidden = $('r-nuevo').hidden = true;
    caja.className = 'elegida espera';
    escribirPista();
  }
  function escribirPista() {
    let t = 'Agarrá la cinta y tirala', s = 'Para cualquier lado, con la fuerza que quieras. Donde frene, esa es.';
    if (duo.activo && duo.fase === 'final') {
      t = '¿Con cuál se quedan?';
      s = 'Toquen la que quieran. Si no hay acuerdo, que decida la suerte.';
    } else if (duo.activo && duo.turno === 0) {
      t = nom(0) ? 'Tira ' + nom(0) : 'Primer tiro';
      s = 'Agarrá la cinta y tirala. Después tira ' + (nom(1) || 'la otra persona') + ' y al final se quedan con una de las dos.';
    } else if (duo.activo) {
      t = nom(1) ? 'Ahora tira ' + nom(1) : 'Segundo tiro';
      s = mayus(laDe(0)) + ' es ' + duo.finalistas[0].t + '. Falta la tuya.';
    }
    $('r-pista-t').textContent = t;
    $('r-pista-s').textContent = s;
    const pedir = duo.activo && duo.nombres == null && duo.fase === 'tiros' && duo.turno === 0;
    $('r-nombres').hidden = !pedir;
    $('r-pista').hidden = pedir;
  }
  // Abre el Random con la cinta mezclada y quieta, esperando que la tiren.
  function preparar(nuevoModo) {
    if (typeof nuevoModo === 'string') modo = nuevoModo;
    if (modo === 'lista' && vista !== 'watchlist') { vista = 'watchlist'; llenarDecadas(); llenarOrden(); dibujar(); }
    frenar();
    clearTimeout(duo.sorteo);
    Object.assign(duo, { turno: 0, finalistas: [], fase: 'tiros', trabada: false, sorteo: null });
    const pozo = modo === 'lista' ? actuales : (SORPRESAS[modo] || []).filter(pasaExtras);
    dibujarChips();
    pintarModo();
    elegida = null;
    $('r-link').hidden = $('r-trailer').hidden = $('r-nuevo').hidden = true;
    $('r-final').hidden = true;
    $('r-nombres').hidden = true;
    if (!pozo.length) { nadaQueMostrar(); return; }
    pozoTotal = pozo.length;
    mezclar(pozo);
    if (!dlg.open) dlg.showModal();
    medir();
    pintar(true);
    ($('r-nombres').hidden ? $('r-otra') : $('n-0')).focus({ preventScroll: true });
    invitar();
  }

  // ---------- De a dos
  function pintarModo() {
    $('m-uno').setAttribute('aria-pressed', !duo.activo);
    $('m-dos').setAttribute('aria-pressed', duo.activo);
    $('m-nombres').hidden = !duo.activo;
    $('r-ganas').textContent = duo.activo ? '¿De qué tienen ganas?' : '¿De qué tenés ganas?';
    $('talon').textContent = duo.activo ? '2 tiros' : '1 peli';
  }
  function cambiarModo(dos) {
    duo.activo = dos;
    guardado.poner('duo', dos);
    preparar();
  }
  $('m-uno').addEventListener('click', () => cambiarModo(false));
  $('m-dos').addEventListener('click', () => cambiarModo(true));
  $('m-nombres').addEventListener('click', () => {
    $('n-0').value = nom(0); $('n-1').value = nom(1);
    duo.nombres = null;
    preparar();
  });
  function tomarNombres() {
    duo.nombres = [$('n-0').value.trim(), $('n-1').value.trim()];
    guardado.poner('nombres', duo.nombres);
    escribirPista();
  }
  $('r-nombres').addEventListener('submit', e => {
    e.preventDefault();
    tomarNombres();
    $('r-otra').focus({ preventScroll: true });
  });
  function segundoTurno() {
    duo.turno = 1; duo.trabada = false;
    const resto = mezcla.filter(p => p !== duo.finalistas[0]);
    mezclar(resto.length ? resto : mezcla);
    pintar(true);
    invitar();
  }
  function irALaFinal() {
    frenar();
    duo.fase = 'final';
    cinta.hidden = true;
    $('r-final').hidden = false;
    finalistas.forEach((b, n) => {
      const p = duo.finalistas[n];
      b.className = 'finalista';
      b.querySelector('.de').textContent = mayus(laDe(n));
      b.setAttribute('aria-label', mayus(laDe(n)) + ': ' + p.t);
      llenarPoster(b.querySelector('.poster'), p, 230, 345, true);
    });
    caja.className = 'elegida desempate';
    escribirPista();
    rotular($('r-otra'), 'estrella', 'Que decida la suerte');
    $('r-link').hidden = $('r-trailer').hidden = true;
    $('r-nuevo').hidden = false;
  }
  // La suerte: la luz salta de una a la otra, cada vez más lento, hasta quedarse en una.
  function sortear() {
    if (duo.sorteo) return;
    const gana = azar(2);
    if (quieto) { coronar(gana, true); return; }
    const saltos = 11 + 2 * azar(3) + gana;   // impar termina en la primera, par en la segunda
    let k = 0;
    const salto = () => {
      finalistas.forEach((b, n) => b.classList.toggle('luz', n === k % 2));
      k++;
      duo.sorteo = k < saltos ? setTimeout(salto, 70 + 18 * k) : setTimeout(() => coronar(gana, true), 420);
    };
    salto();
  }
  function coronar(n, porSuerte) {
    clearTimeout(duo.sorteo);
    duo.sorteo = null;
    duo.fase = 'ganadora';
    finalistas.forEach((b, k) => { b.className = 'finalista ' + (k === n ? 'gano' : 'perdio'); });
    anunciar(duo.finalistas[n]);
    caja.className = 'elegida revelada';
    $('r-ante').textContent = (porSuerte ? 'La suerte eligió ' : 'Se quedan con ') + laDe(n);
    $('r-entre').textContent = duo.finalistas[1 - n].t + ' queda para otra noche.';
    rotular($('r-otra'), 'flechas', 'Jugar otra vez');
    $('r-nuevo').hidden = true;
    $('r-link').hidden = $('r-trailer').hidden = false;
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { /* no importa */ } }
    if (!quieto) confeti(finalistas[n]);
  }
  finalistas.forEach((b, n) => b.addEventListener('click', () => { if (!duo.sorteo && duo.fase !== 'tiros') coronar(n, false); }));
  $('r-nuevo').addEventListener('click', () => preparar());
  // El botón amarillo hace lo que toca en cada momento.
  function botonPrincipal() {
    if (!duo.activo || !duo.trabada && duo.fase === 'tiros') tirarPorMi();
    else if (duo.fase === 'ganadora') preparar();
    else if (duo.fase === 'final') sortear();
    else if (duo.turno === 0) segundoTurno();
    else irALaFinal();
  }
  const cintaLibre = () => mezcla.length && !(duo.activo && (duo.trabada || duo.fase !== 'tiros'));
  // Un meneo cada tanto, para que se note que la cinta se puede agarrar.
  function invitar() {
    pararPista();
    if (quieto) return;
    pista = $('r-celdas').animate(
      [{ transform: 'translateX(0)', offset: 0 }, { transform: 'translateX(-34px)', offset: 0.07 }, { transform: 'translateX(18px)', offset: 0.15 },
       { transform: 'translateX(0)', offset: 0.22 }, { transform: 'translateX(0)', offset: 1 }],
      { duration: 3600, delay: 500, iterations: Infinity, easing: 'ease-in-out' });
  }

  // Agarrar y tirar, con mouse o con el dedo.
  cinta.addEventListener('pointerdown', e => {
    if (e.button || !cintaLibre()) return;
    const giraba = frenar();
    try { cinta.setPointerCapture(e.pointerId); } catch (err) { /* sin captura igual funciona */ }
    cinta.classList.add('agarrada');
    arrastre = { id: e.pointerId, x: e.clientX, pos0: pos, muestras: [[e.timeStamp, e.clientX]], movido: 0, giraba, clase: caja.className };
  });
  cinta.addEventListener('pointermove', e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const a = arrastre;
    a.movido = Math.max(a.movido, Math.abs(e.clientX - a.x));
    a.muestras.push([e.timeStamp, e.clientX]);
    if (a.muestras.length > 8) a.muestras.shift();
    if (a.movido < 6) return;
    if (!caja.classList.contains('girando')) {
      for (const h of huecos) h.el.classList.remove('gano');
      caja.className = 'elegida girando';
      $('r-ante').textContent = 'Soltala…';
    }
    pos = a.pos0 - (e.clientX - a.x) / paso;
    pintar(true);
  });
  const soltar = e => {
    if (!arrastre || e.pointerId !== arrastre.id) return;
    const a = arrastre;
    arrastre = null;
    cinta.classList.remove('agarrada');
    if (a.movido < 6) {                       // fue un toque, no un tirón
      if (a.giraba) correrHasta(Math.round(pos), 260);
      else if (!elegida) invitar();
      return;
    }
    const fin = a.muestras[a.muestras.length - 1];
    const ini = a.muestras.find(m => fin[0] - m[0] <= 90) || fin;
    const dt = fin[0] - ini[0];
    const v = limitar(dt > 0 ? -(fin[1] - ini[1]) / dt * 1.7 : 0, -8, 8);
    if (Math.abs(v) < 0.25) correrHasta(Math.round(pos), 260);   // la soltaste despacio: queda la más cercana
    else lanzar(v);
  };
  cinta.addEventListener('pointerup', soltar);
  cinta.addEventListener('pointercancel', soltar);

  $('random').addEventListener('click', () => preparar('lista'));
  $('random-hero').addEventListener('click', () => preparar('lista'));
  $('r-otra').addEventListener('click', botonPrincipal);
  dlg.addEventListener('keydown', e => {
    if (!cintaLibre() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input')) return;
    if (e.key === 'r' || e.key === 'R') tirarPorMi();
    else if (e.key === 'ArrowRight') correrHasta(Math.round(pos) + 1, 240);
    else if (e.key === 'ArrowLeft') correrHasta(Math.round(pos) - 1, 240);
  });
  dlg.addEventListener('close', () => { frenar(); arrastre = null; clearTimeout(duo.sorteo); duo.sorteo = null; });
  pintarModo();
  addEventListener('resize', () => { if (dlg.open && mezcla.length) { medir(); pintar(true); } });

  // ---------- eventos
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-cerrar]')) d.close(); });
  }
  $('abrir-ayuda').addEventListener('click', () => $('dlg-ayuda').showModal());
  // La ayuda habla de archivos de la compu: en la versión de internet (celular) no va.
  if (/^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) $('abrir-ayuda').hidden = true;
  document.querySelector('.pestanas').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.dataset.vista === vista) return;
    vista = b.dataset.vista;
    llenarDecadas(); llenarOrden();
    dibujar();
    const barra = document.querySelector('.barra');
    if (barra.getBoundingClientRect().top <= 0) window.scrollTo({ top: barra.offsetTop });
  });
  for (const [nodo, id] of [[buscar, 'lupa'], [genero, 'pelicula'], [duracion, 'reloj'], [plataforma, 'tv'], [decada, 'calendario'], [nota, 'estrella'], [orden, 'orden']]) fondoIcono(nodo, id);
  let espera;
  buscar.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(dibujar, 120); });
  decada.addEventListener('change', dibujar);
  duracion.addEventListener('change', dibujar);
  plataforma.addEventListener('change', () => {
    if (plataforma.value === '*') return;
    plats.clear();
    if (plataforma.value !== '') plats.add(+plataforma.value);
    llenarPlataformas();
    dibujar();
  });
  $('limpiar').addEventListener('click', () => {
    buscar.value = genero.value = decada.value = duracion.value = nota.value = '';
    likes.checked = false;
    plats.clear();
    llenarPlataformas();
    dibujar();
  });
  $('ver-filtros').addEventListener('click', () => {
    const abierta = document.querySelector('.barra').classList.toggle('abierta');
    $('ver-filtros').setAttribute('aria-expanded', abierta);
  });
  genero.addEventListener('change', dibujar);
  nota.addEventListener('change', dibujar);
  likes.addEventListener('change', dibujar);
  orden.addEventListener('change', () => { VISTAS[vista].orden = orden.value; dibujar(); });
  addEventListener('resize', moverPildora);

  llenarDecadas(); llenarOrden();
  dibujar();
  // La píldora se acomoda otra vez cuando terminan de cargar las fuentes.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moverPildora);
})();
