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
  const estrellas = r => r ? '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '') : '';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const COLORES = ['var(--mostaza)', 'var(--tomate)', 'var(--menta)', 'var(--cielo)', 'var(--chicle)', 'var(--papel)'];
  const semilla = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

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
  function llenarPoster(caja, p, w, h, ansioso) {
    const tapa = el('div', 'tapa');
    tapa.append(el('b', '', p.t), el('i', '', p.y ?? ''));
    caja.style.setProperty('--color', COLORES[semilla(p.t) % COLORES.length]);
    caja.replaceChildren(tapa);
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
    $('likes-caja').hidden = vista !== 'vistas';
    $('random').hidden = vista !== 'watchlist';

    actuales = ordenar(filtrar(vista, q), VISTAS[vista].orden);
    mostradas = 0; ultimoMes = '';
    lista.replaceChildren(el('div', vista === 'diario' ? 'diario' : 'grilla'));
    if (!actuales.length) {
      lista.replaceChildren(el('p', 'vacio', VISTAS[vista].datos.length ? 'Con eso no encontré nada. Probá con otra palabra.' : 'Acá todavía no hay nada.'));
    }
    $('random').disabled = !actuales.length;
    dibujarAviso();
    masTarjetas();
    bolsas.lista = [];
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
    if (usaTmdb) pie.append(' Algunos pósters vienen de TMDB; esta página usa la API de TMDB pero no está avalada ni certificada por TMDB.');
  }

  // ---------- Random: una ruleta de pósters que frena en la elegida
  // Tres pozos: mi lista (con el género y los filtros puestos) y dos de afuera, que trae TMDB.
  const dlg = $('dlg-random'), caja = $('r-caja'), tira = $('r-tira');
  const SORPRESAS = D.sorpresas || {};
  const FRASES = {
    lista: ['Hoy toca', 'Salió esta', 'Te tocó', 'Preparen los pochoclos', 'La suerte dice'],
    buenas: ['No la tenías anotada', 'De afuera de tu lista', 'Probá con esta'],
    bizarras: ['Después no digas que no avisé', 'La rareza del día', 'Esto existe'],
  };
  const bolsas = { lista: [], buenas: [], bizarras: [] };
  let modo = 'lista';
  let elegida = null;
  let giro = null;

  for (const [id, m] of [['sorpresa-buena', 'buenas'], ['sorpresa-bizarra', 'bizarras']]) {
    $(id).hidden = !(SORPRESAS[m] || []).length;
    $(id).addEventListener('click', () => tirar(m));
  }

  function dibujarChips() {
    const chip = (texto, n, activo, cls, alClic) => {
      const b = el('button', 'chip' + (cls ? ' ' + cls : ''), texto);
      b.type = 'button';
      if (n != null) b.append(el('small', '', nf.format(n)));
      b.setAttribute('aria-pressed', activo);
      b.addEventListener('click', alClic);
      return b;
    };
    const nodos = [chip('Toda mi lista', VISTAS.watchlist.datos.length, modo === 'lista' && !genero.value, '', () => elegirGenero(''))];
    for (const [g, n] of GENEROS_LISTA) nodos.push(chip(GENEROS[g], n, modo === 'lista' && genero.value === g, '', () => elegirGenero(g)));
    if ((SORPRESAS.buenas || []).length) nodos.push(chip('Sorprendeme', null, modo === 'buenas', 'afuera', () => tirar('buenas')));
    if ((SORPRESAS.bizarras || []).length) nodos.push(chip('Algo bizarro', null, modo === 'bizarras', 'rara', () => tirar('bizarras')));
    $('r-chips').replaceChildren(...nodos);
  }
  function elegirGenero(g) {
    if (vista !== 'watchlist') { vista = 'watchlist'; llenarDecadas(); llenarOrden(); }
    genero.value = g;
    dibujar();
    tirar('lista');
  }

  function confeti() {
    const cont = $('confeti');
    const v = document.querySelector('.ventana').getBoundingClientRect(), c = caja.getBoundingClientRect();
    const x0 = v.left - c.left + v.width / 2, y0 = v.top - c.top + v.height / 2;
    for (let i = 0; i < 34; i++) {
      const s = el('span');
      const lado = 8 + azar(10);
      s.style.cssText = 'width:' + lado + 'px;height:' + (azar(2) ? lado : lado / 2.5) + 'px;background:' + COLORES[azar(5)] + ';border-radius:' + (azar(3) ? 2 : 50) + 'px';
      cont.append(s);
      const ang = Math.random() * Math.PI * 2, dist = 180 + Math.random() * 420;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 120;
      s.animate([
        { transform: 'translate(' + x0 + 'px,' + y0 + 'px) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + (x0 + dx) + 'px,' + (y0 + dy + 260) + 'px) rotate(' + (azar(900) - 450) + 'deg)', opacity: 0 },
      ], { duration: 900 + azar(700), easing: 'cubic-bezier(.15,.6,.4,1)' }).onfinish = () => s.remove();
    }
  }
  function revelar() {
    giro = null;
    caja.classList.remove('girando');
    caja.classList.add('revelada');
    $('r-ante').textContent = FRASES[modo][azar(FRASES[modo].length)];
    if (quieto) return;
    document.querySelector('.ventana').animate([{ transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    confeti();
  }
  function nadaQueMostrar() {
    tira.replaceChildren();
    tira.style.transform = '';
    $('r-ante').textContent = 'Uy';
    $('r-titulo').textContent = 'No hay ninguna así';
    $('r-anio').textContent = '';
    $('r-ficha').replaceChildren();
    $('r-sinopsis').hidden = true;
    $('r-entre').textContent = 'Con esa combinación no quedó nada en tu lista. Probá con otra categoría.';
    $('r-link').hidden = true;
    $('r-otra').hidden = true;
    caja.classList.remove('girando');
    caja.classList.add('revelada');
    if (!dlg.open) dlg.showModal();
  }
  function tirar(nuevoModo) {
    if (typeof nuevoModo === 'string') modo = nuevoModo;
    if (modo === 'lista' && vista !== 'watchlist') { vista = 'watchlist'; llenarDecadas(); llenarOrden(); dibujar(); }
    const pozo = modo === 'lista' ? actuales : (SORPRESAS[modo] || []);
    if (giro) { giro.onfinish = null; giro.cancel(); giro = null; }
    dibujarChips();
    if (!pozo.length) { nadaQueMostrar(); return; }

    let bolsa = bolsas[modo];
    if (!bolsa.length) {
      bolsa = bolsas[modo] = pozo.slice();
      for (let i = bolsa.length - 1; i > 0; i--) {
        const j = azar(i + 1);
        [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]];
      }
      if (bolsa.length > 1 && bolsa[bolsa.length - 1] === elegida) bolsa.unshift(bolsa.pop());
    }
    elegida = bolsa.pop();

    $('r-titulo').textContent = elegida.t;
    $('r-anio').textContent = elegida.y ?? '';
    $('r-link').href = enlace(elegida);
    $('r-link').hidden = false;
    $('r-otra').hidden = false;
    const ficha = $('r-ficha');
    ficha.replaceChildren(nombresGenero(elegida));
    if (elegida.n) {
      if (ficha.textContent) ficha.append(' · ');
      ficha.append(el('span', 'estrellas', '★'), ' ' + elegida.n.toFixed(1).replace('.', ',') + ' en TMDB');
    }
    $('r-sinopsis').textContent = elegida.o || '';
    $('r-sinopsis').hidden = !elegida.o;
    const total = VISTAS.watchlist.datos.length;
    const soloGenero = genero.value && !decada.value && !buscar.value.trim();
    $('r-entre').textContent =
      modo === 'buenas' ? 'No está en tu lista ni la viste. En TMDB le va bien.'
      : modo === 'bizarras' ? 'No está en tu lista ni la viste. Rareza asegurada; la calidad, veremos.'
      : pozo.length === total ? 'Salió entre las ' + nf.format(total) + ' que tenés pendientes.'
      : soloGenero ? 'Salió entre las ' + nf.format(pozo.length) + ' de ' + GENEROS[genero.value].toLowerCase() + ' que tenés pendientes.'
      : 'Salió entre las ' + nf.format(pozo.length) + ' que filtraste.';

    // La tira: unas cuantas de relleno y, al final, la elegida.
    const relleno = quieto ? 0 : Math.min(9, pozo.length - 1);
    const celdas = [];
    for (let i = 0; i < relleno; i++) {
      const c = el('div', 'poster');
      llenarPoster(c, pozo[azar(pozo.length)], 230, 345, true);
      celdas.push(c);
    }
    const ultima = el('div', 'poster');
    llenarPoster(ultima, elegida, 460, 690, true);
    celdas.push(ultima);
    tira.replaceChildren(...celdas);

    caja.classList.remove('revelada');
    if (!dlg.open) dlg.showModal();
    $('r-otra').focus();
    if (!relleno) { tira.style.transform = ''; revelar(); return; }
    caja.classList.add('girando');
    $('r-ante').textContent = 'Mezclando…';
    giro = tira.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-' + (relleno * 100 / (relleno + 1)) + '%)' }],
      { duration: 1500, easing: 'cubic-bezier(.12,.72,.14,1)', fill: 'forwards' });
    // Si el navegador frena la animación (pestaña en segundo plano), igual se revela.
    const este = giro;
    const fin = () => { if (giro !== este) return; try { este.finish(); } catch (e) { /* ya terminó */ } revelar(); };
    giro.onfinish = fin;
    setTimeout(fin, 1750);
  }
  $('random').addEventListener('click', () => tirar('lista'));
  $('random-hero').addEventListener('click', () => tirar('lista'));
  $('r-otra').addEventListener('click', () => tirar());
  dlg.addEventListener('keydown', e => { if (e.key === 'r' || e.key === 'R') tirar(); });
  dlg.addEventListener('close', () => { if (giro) { giro.onfinish = null; giro.cancel(); giro = null; } });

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
  let espera;
  buscar.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(dibujar, 120); });
  decada.addEventListener('change', dibujar);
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
