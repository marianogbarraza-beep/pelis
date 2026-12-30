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
  // Las reseñas vienen con las marcas de Letterboxd (*cursiva*, **negrita**, _subrayado_): acá se muestran sin ellas.
  {
    const sinMarcas = s => s.replace(/(^|[^\w*_])([*_]{1,3})(\S(?:.*?\S)?)\2(?![\w*_])/g, '$1$3');
    for (const grupo of [D.vistas, D.diario, D.festejos]) for (const p of grupo || []) if (p.x && /[*_]/.test(p.x)) p.x = sinMarcas(p.x);
  }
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
    const dibujo = '<svg xmlns="' + SVG + '" viewBox="0 0 16 16" fill="#ffcc00" shape-rendering="crispEdges">' + simbolo.innerHTML + '</svg>';
    nodo.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(dibujo) + '")';
    nodo.classList.add('con-icono');
  }
  const estrellas = r => r ? '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '') : '';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const COLORES = ['var(--mostaza)', 'var(--tomate)', 'var(--menta)', 'var(--cielo)', 'var(--chicle)', 'var(--papel)'];
  const semilla = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const dura = m => !m ? '' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
  const enumerar = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Lo que se recuerda entre visitas (de a uno o de a dos, y los nombres) queda solo en este aparato.
  const guardado = {
    leer(k, def) { try { const v = JSON.parse(localStorage.getItem('pelis.' + k)); return v ?? def; } catch (e) { return def; } },
    poner(k, v) { try { localStorage.setItem('pelis.' + k, JSON.stringify(v)); } catch (e) { /* sin memoria igual funciona */ } },
  };
  // Los sonidos se fabrican en sonidos.js. Si ese archivo falta, la página anda igual, callada.
  const son = (...a) => { if (window.SONIDO) window.SONIDO.tocar(...a); };
  // La primera vez del día la página arranca como un VHS: pantalla azul, PLAY y la barra de tracking.
  // Es un segundo y no tapa los clics. Con ?vhs en la dirección sale siempre (para probarla).
  {
    const dia = new Date().toDateString();
    if (!quieto && (/[?&]vhs\b/.test(location.search) || guardado.leer('vhs', '') !== dia)) {
      guardado.poner('vhs', dia);
      const v = el('div', 'vhs'), play = el('b', '', 'PLAY');
      play.append(ico('play'));
      v.append(play, el('span', '', 'SP 0:00:00'));
      v.setAttribute('aria-hidden', 'true');
      v.addEventListener('animationend', e => { if (e.animationName === 'vhs-sale') v.remove(); });
      document.body.append(v);
      son('vhs');   // solo suena si el navegador ya deja (casi siempre pide un clic antes)
      setTimeout(() => v.remove(), 2600);
    }
  }
  // Dónde está cada película (plataformas con abono o gratis en Argentina).
  const PLATS = D.plataformas || [];
  const enDonde = p => (p.w || []).map(i => PLATS[i]).filter(Boolean);
  // Mis plataformas: las que pagás. Se marcan una vez (adentro del Random) y quedan guardadas en este aparato, por nombre.
  // Mientras estén puestas, el Random y la estantería de la portada sacan solo pelis que estén en alguna de ellas.
  const MIAS = new Set((v => Array.isArray(v) ? v : [])(guardado.leer('misplats', [])).map(n => PLATS.indexOf(n)).filter(i => i >= 0));
  let soloMias = guardado.leer('solomias', true) !== false;
  let editandoMias = false;
  const esMia = p => (p.w || []).some(i => MIAS.has(i));
  const guardarMias = () => guardado.poner('misplats', [...MIAS].map(i => PLATS[i]));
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
    // Si va en estuche de VHS, le toca uno de plástico blanco, de plástico negro o de cartón (igual que en la estantería).
    if (caja.classList.contains('estuche')) {
      caja.classList.remove('negra', 'carton');
      const estuche = ['', '', '', 'negra', 'negra', 'carton'][(semilla(p.t) >>> 3) % 6];
      if (estuche) caja.classList.add(estuche);
    }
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

  // ---------- cosas de nano: frases, chistes y referencias. Se editan acá.
  // Debajo de la nota de una película que viste va tu reseña, si la escribiste. Si no, algo de otros y
  // dicho de quién es: una reseña en castellano de TMDB cuando hay, o la frase del afiche. Y cuánto le
  // puso el público. Nunca palabras tuyas sobre otra película: parecían comentarios que no hiciste.
  const CITAS = D.citas || {};
  const CURIOSOS = (D.curiosos && D.curiosos.p) || {};   // {clave: {d: [frases], w: artículo de Wikipedia}}: datos curiosos de las últimas que cargaste
  function loQueSeDijo(p, dijo, de) {
    const c = CITAS[clave(p.t, p.y)] || {};
    const ajena = c.r && c.r.x && /^https:\/\/www\.themoviedb\.org\/review\/[0-9a-f]+$/.test(c.r.u || '') ? c.r : null;
    const texto = p.x || (ajena ? ajena.x : c.f) || '';
    dijo.textContent = texto ? '«' + texto + '»' : '';
    dijo.hidden = !texto;
    dijo.classList.toggle('ajena', !p.x && !!texto);
    de.replaceChildren();
    if (p.x) de.append('tu reseña');
    else if (ajena) {
      const a = el('a', '', ajena.a + ' en TMDB →');
      a.href = ajena.u; a.target = '_blank'; a.rel = 'noopener';
      de.append('reseña de ', a);
    } else if (c.f) de.append('la frase del afiche');
    if (p.r && c.n) {
      const publico = c.n / 2, dif = Math.round((p.r - publico) * 10) / 10;
      const coma = x => x.toFixed(1).replace('.', ',');
      de.append((de.childNodes.length ? ' · ' : '') + 'el público le puso ' + coma(publico) + ' de 5. '
        + (Math.abs(dif) < 0.3 ? 'Casi lo mismo que vos.' : 'Vos, ' + coma(Math.abs(dif)) + (dif > 0 ? ' más.' : ' menos.')));
    }
    de.hidden = !de.childNodes.length;
  }
  // Datos que no salen de los números: tu perfil, tus listas y un par de reseñas memorables.
  const DATOS_DE_NANO = D.usuario !== 'nanogbarraza' ? [] : [
    'Tu bio de Letterboxd sigue pidiendo "One human alcohol beer, please."',
    'Tenés una lista que se llama "Terror falopa". Arranca con Demons y termina con Popeye.',
    'Otra lista tuya: "cool sagas to be seen on the couch while eating chips". Harry Potter, Rápido y Furioso y Chucky.',
    'Tenés una lista entera de Chucky que se llama "I Like to be Hugged".',
    'El día que abriste la cuenta, en junio de 2014, cargaste 14 reseñas de un saque.',
    'Tu colección de 4K tiene siete títulos. Uno es Howard the Duck.',
    'Tu reseña de Arthur the King es una receta de albóndigas.',
    'Tu reseña de The Wolverine es "Japanese people" hasta el cansancio, con un "WOLVERINE" en el medio.',
    'Le pusiste cinco estrellas a un adelanto del GTA VI. Prioridades claras.',
    'Regla de la casa: si suena Elliott Smith, una estrella más.',
    'Seguimos esperando la peli del Nokia 1100.',
    'Ver a Steve Carell siempre te alegra un poco el corazón. Lo escribiste vos en 2021.',
    'The Office no es una peli. Igual la vas a volver a ver.',
    'Esta pestaña cuenta para tu cantidad irrazonable de pestañas abiertas.',
  ];
  const MARQUESINA_DE_NANO = D.usuario !== 'nanogbarraza' ? [] : ['one human alcohol beer, please', 'terror falopa los viernes', 'the office, otra vez',
    'en letterboxd desde 2014', 'cool sagas to be seen on the couch while eating chips', 'si suena elliott smith, una estrella más',
    'no se aceptan devoluciones de dragonball evolution', 'costo de este videoclub: una entrada de cine y mucho mate', '↑ ↑ ↓ ↓ ← → ← → b a'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  // Tu historia en números: sale del diario y de las notas.
  const H = (() => {
    const fechas = D.diario.map(p => p.d).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || ''));
    if (fechas.length < 60) return null;
    const contar = (arr, f) => { const c = new Map(); for (const x of arr) { const k = f(x); c.set(k, (c.get(k) || 0) + 1); } return c; };
    const tope = m => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    const dia = d => new Date(d + 'T12:00:00');
    const unicos = [...new Set(fechas)].sort();
    let racha = 1, desde = unicos[0], corrida = 1, inicio = unicos[0];
    for (let i = 1; i < unicos.length; i++) {
      if (Math.round((dia(unicos[i]) - dia(unicos[i - 1])) / 864e5) === 1) corrida++; else { corrida = 1; inicio = unicos[i]; }
      if (corrida > racha) { racha = corrida; desde = inicio; }
    }
    const conNota = D.vistas.filter(p => p.r);
    return {
      porAnio: contar(fechas, d => d.slice(0, 4)),
      anioTope: tope(contar(fechas, d => d.slice(0, 4))),
      diaTope: tope(contar(fechas, d => dia(d).getDay()))[0],
      diaFlojo: [...contar(fechas, d => dia(d).getDay()).entries()].sort((a, b) => a[1] - b[1])[0][0],
      finde: Math.round(100 * fechas.filter(d => [0, 6].includes(dia(d).getDay())).length / fechas.length),
      veces: contar(D.diario, p => clave(p.t, p.y)),
      racha, desde,
      primera: D.diario.filter(p => p.d === unicos[0])[0],
      conNota: conNota.length,
      promedio: conNota.length ? conNota.reduce((a, p) => a + p.r, 0) / conNota.length : 0,
      cincos: conNota.filter(p => p.r === 5).length,
      medias: conNota.filter(p => p.r === 0.5),
      decada: tope(contar(D.vistas.filter(p => p.y), p => Math.floor(p.y / 10) * 10)),
    };
  })();
  const FAVORITAS = new Set(D.favoritas || []);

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
  $('perfil').href = $('pie-perfil').href = 'https://letterboxd.com/' + encodeURIComponent(D.usuario) + '/';
  // Los cartelitos del pie que son botón: cada uno hace lo que dice.
  {
    const hace = {
      random: () => $('random-hero').click(),
      noche: () => $(document.documentElement.classList.contains('noche') ? 'tema-dia' : 'tema-noche').click(),
      bizarro: () => preparar('bizarras'),
      arriba: () => scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' }),
    };
    for (const b of document.querySelectorAll('.blinkie[data-hace]')) b.addEventListener('click', () => hace[b.dataset.hace]());
  }
  // Marca de la casa: el logo y la marquesina.
  const apodo = norm(nombre).replace(/[^a-z0-9]+/g, '') || 'nano';
  {
    // El logo lleva tu nombre; si es largo se aprieta para entrar en el ticket.
    const n = $('logo-nombre');
    n.textContent = apodo.toUpperCase() + '’S';
    if (n.getComputedTextLength() > 240) { n.setAttribute('textLength', '240'); n.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
  }
  $('logo').addEventListener('click', e => { e.preventDefault(); son('timbre'); scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' }); });
  // Ajustes: el menú de arriba con lo que se toca de vez en cuando. Se cierra al tocar afuera o con Escape.
  {
    const boton = $('ajustes'), panel = $('aj-panel');
    const abrir = si => { panel.hidden = !si; boton.setAttribute('aria-expanded', si); };
    boton.addEventListener('click', () => abrir(panel.hidden));
    document.addEventListener('pointerdown', e => { if (!panel.hidden && !$('aj').contains(e.target)) abrir(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { abrir(false); boton.focus(); } });
    // La ayuda y los recuerdos abren otra cosa: el menú se guarda. Noche, sonido y adornos se pueden ir probando.
    for (const id of ['abrir-ayuda', 'recuerdos']) $(id).addEventListener('click', () => abrir(false));
  }
  // Día o noche: arriba hay un sol y una luna, y queda marcado el modo que estás viendo. El que elegís queda fijo.
  // En ajustes, "día y noche" la devuelve al reloj (de 20 a 7, noche). Se guarda como "auto", "si" (noche) o "no" (día).
  // Cómo arranca la página lo decide tema.js, que se carga antes que todo. Los colores de cada modo están en el CSS ("DÍA Y NOCHE").
  {
    const N = window.PELIS_NOCHE || { modo: 'auto', esDeNoche: false };
    let modoNoche = ['auto', 'si', 'no'].includes(N.modo) ? N.modo : 'auto';
    const oscuro = () => modoNoche === 'si' || (modoNoche !== 'no' && N.esDeNoche);
    const pintarNoche = () => {
      const o = oscuro(), raiz = document.documentElement;
      raiz.classList.toggle('noche', o);
      raiz.classList.toggle('dia', !o);
      document.querySelector('meta[name="theme-color"]').content = o ? '#050b38' : '#0b2fc0';
      $('tema-dia').setAttribute('aria-pressed', !o);
      $('tema-noche').setAttribute('aria-pressed', o);
      rotular($('tema-auto'), 'reloj', 'día y noche: ' + (modoNoche === 'auto' ? 'cambia sola' : 'fija'));
      $('tema-auto').title = modoNoche === 'auto' ? 'De 20 a 7 se pone de noche sola. Tocá para dejarla fija como está ahora.' : 'Tocá para que vuelva a cambiar sola (de 20 a 7, noche).';
    };
    const elegir = m => { modoNoche = m; guardado.poner('noche', m); pintarNoche(); son(oscuro() ? 'noche' : 'dia'); };
    $('tema-dia').addEventListener('click', () => elegir('no'));
    $('tema-noche').addEventListener('click', () => elegir('si'));
    $('tema-auto').addEventListener('click', () => elegir(modoNoche === 'auto' ? (oscuro() ? 'si' : 'no') : 'auto'));
    pintarNoche();
  }
  // El parlante: prende y apaga todos los sonidos. Queda guardado en este aparato.
  {
    const S = window.SONIDO, b = $('sonido');
    if (!S || !S.hay) b.hidden = true;
    else {
      const rotularSonido = () => {
        rotular(b, S.prendido ? 'parlante' : 'mudo', 'sonido: ' + (S.prendido ? 'sí' : 'no'));
        b.title = S.prendido ? 'Apagar los sonidos' : 'Prender los sonidos';
      };
      b.addEventListener('click', () => { S.cambiar(); rotularSonido(); });
      rotularSonido();
    }
  }
  {
    const frases = ['pasen al videoclub de ' + nombre.toLowerCase(), nf.format(D.watchlist.length) + ' pelis esperando turno', 'ningún póster fue maltratado',
      'se ve mejor a oscuras', 'no hace falta rebobinar', 'prohibido spoilear', 'puede causar exceso de pochoclo', 'una sucursal de nano\'s internet',
      'buenos aires → tu sillón', 'best viewed at 1024×768 (mentira, en el celu también anda)'];
    // Las tuyas van intercaladas con las del videoclub.
    MARQUESINA_DE_NANO.forEach((f, n) => frases.splice(Math.min(frases.length, 1 + n * 2), 0, f));
    for (let vuelta = 0; vuelta < 2; vuelta++) for (const f of frases) $('tira').append(el('span', '', '★ ' + f));
    $('tira').style.animationDuration = frases.length * 6 + 's';
  }
  {
    const ahora = new Date(), h = ahora.getHours();
    const saludos = [h < 6 ? '¿Trasnochando, ' + nombre + '?' : h < 13 ? 'Buen día, ' + nombre + '.' : h < 20 ? 'Buenas, ' + nombre + '.' : 'Buenas noches, ' + nombre + '.'];
    // A veces el saludo sabe qué día es.
    if (DATOS_DE_NANO.length) {
      if (ahora.getMonth() === 11) saludos.push('Diciembre. Toca Love Actually, vengan de a uno.');
      if (ahora.getDay() === 5 && h >= 19) saludos.push('Viernes a la noche. ¿Terror falopa?');
    }
    if (H && ahora.getDay() === H.diaTope) saludos.push(mayuscula(DIAS[H.diaTope]) + ': según tu diario, el día que más pelis ves.');
    $('saludo').textContent = saludos[azar(2) ? 0 : azar(saludos.length)];
    $('saludo').dataset.base = saludos[0];   // si hay una fiesta cerca, el saludo es este más el aviso de la fiesta

    const totalVistas = D.totales.vistas ?? D.vistas.length;
    const porVer = el('b', '', '0'), vistas = el('b', '', '0');
    const r = $('resumen');
    // Los dos números son botones: abren la colección en "por ver" o en "vistas" y te llevan ahí.
    const irA = (cual, titulo, ...nodos) => {
      const b = el('button', 'resumen-ir');
      b.type = 'button';
      b.title = titulo;
      b.append(...nodos);
      b.addEventListener('click', () => { abrirArchivo(cual); barra.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' }); });
      return b;
    };
    r.append(irA('watchlist', 'Abrir las que tenés por ver', porVer, ' por ver'), ' · ', irA('vistas', 'Abrir las que ya viste', vistas, ' vistas'));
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

    // Datos inútiles: salen de tu historial, de tu perfil y de tus propias reseñas. Cambian solos o con un clic.
    const datos = [], citas = [];
    const dato = t => datos.push(t);
    const mesDe = d => MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4);
    if (D.watchlist.length) {
      const fin = new Date();
      fin.setDate(fin.getDate() + D.watchlist.length);
      dato('A una por día, terminás la lista en ' + MESES[fin.getMonth()] + ' de ' + fin.getFullYear() + '.');
      if (D.watchlist.length > 50) dato('Al fondo de la lista sigue ' + D.watchlist[D.watchlist.length - 1].t + '. Fue la primera que anotaste.');
      const vieja = D.watchlist.filter(p => p.y).reduce((a, p) => !a || p.y < a.y ? p : a, null);
      if (vieja) dato('Lo más viejo que tenés pendiente es ' + vieja.t + ', de ' + vieja.y + '.');
    }
    if (H) {
      const anio = String(new Date().getFullYear()), pasado = String(anio - 1);
      dato('Tu nota promedio es ★ ' + H.promedio.toFixed(1).replace('.', ',') + '.' + (H.promedio < 3.2 ? ' Público difícil.' : ''));
      dato('Solo ' + nf.format(H.cincos) + ' de las ' + nf.format(H.conNota) + ' que puntuaste tienen cinco estrellas.');
      if (H.medias.length) {
        const conResena = H.medias.filter(p => p.x && p.x.length < 50);
        const una = conResena[azar(conResena.length)];
        dato('Le pusiste media estrella a ' + H.medias.length + ' pelis.' + (una ? ' De ' + una.t + ' dijiste: «' + una.x + '»' : ''));
      }
      const repetida = [...H.veces.entries()].sort((a, b) => b[1] - a[1])[0];
      const peliRepetida = repetida && D.diario.find(p => clave(p.t, p.y) === repetida[0]);
      if (peliRepetida && repetida[1] > 2) dato(peliRepetida.t + ' aparece ' + repetida[1] + ' veces en tu diario. Es la que más repetiste.');
      dato('El ' + H.finde + '% de lo que ves cae sábado o domingo.');
      dato('Tu año récord fue ' + H.anioTope[0] + ', con ' + H.anioTope[1] + ' pelis.' + (H.anioTope[0] === '2020' ? ' Algo habrá pasado.' : ''));
      if (H.racha > 4) dato('Tu racha más larga: ' + H.racha + ' días seguidos viendo algo, en ' + mesDe(H.desde) + '.');
      if (H.porAnio.get(anio) && H.porAnio.get(pasado)) dato('Este año van ' + H.porAnio.get(anio) + '. El año pasado cerraste en ' + H.porAnio.get(pasado) + '.');
      if (H.primera) dato('Tu diario arranca en ' + mesDe(H.primera.d) + ' con ' + H.primera.t + '.');
      if (H.decada) dato('De los ' + H.decada[0] + ' viste ' + H.decada[1] + '. Es tu década.');
      const favs = D.vistas.filter(p => FAVORITAS.has(clave(p.t, p.y))).map(p => p.t);
      if (favs.length > 2) dato('Tus favoritas del perfil: ' + enumerar(favs) + '. Coherencia cero, gusto intacto.');
    }
    datos.push(...DATOS_DE_NANO);
    for (const p of D.vistas) if (p.x && p.x.length <= 90) citas.push(p);
    const mezclados = arr => arr.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const numero = new Map(datos.map((t, n) => [t, n + 1]));
    const filaDatos = mezclados(datos), filaCitas = mezclados(citas);
    let turnoDato = azar(2), nDato = 0, nCita = 0, relojDato;
    const otroDato = () => {
      const nodo = $('dato');
      const toca = filaCitas.length && (turnoDato++ % 2 || !filaDatos.length);
      if (toca) {
        const p = filaCitas[nCita++ % filaCitas.length];
        nodo.replaceChildren(el('small', '', apodo + ' dijo'), '«' + p.x + '» ', el('i', '', 'sobre ' + p.t + (p.r ? ' ' + estrellas(p.r) : '')));
      } else if (filaDatos.length) {
        const t = filaDatos[nDato++ % filaDatos.length];
        nodo.replaceChildren(el('small', '', 'dato inútil nº ' + String(numero.get(t)).padStart(2, '0')), t);
      } else { nodo.hidden = true; return; }
      nodo.classList.remove('cambia'); void nodo.offsetWidth; nodo.classList.add('cambia');
      clearTimeout(relojDato);
      if (!quieto) relojDato = setTimeout(() => { if (document.hidden || document.querySelector('dialog[open]')) relojDato = setTimeout(otroDato, 5000); else otroDato(); }, 14000);
    };
    $('dato').addEventListener('click', otroDato);
    otroDato();
  }

  // ---------- la estantería de la portada
  // Un exhibidor de videoclub con tres estantes llenos, seis cajas en cada uno, con la tapa de frente y distintas
  // cada vez. Arriba, las de tu lista que más esperan; en el medio, recomendadas de afuera de la lista (con algún
  // estreno); abajo, el especial de la fiesta que toca o, si no hay ninguna cerca, las que más te gustaron.
  // Se arma más abajo, cuando ya se sabe si hay una fiesta cerca.
  function armarEstanteria() {
    const POR_ESTANTE = 6;
    const usadas = new Set();   // ninguna sale en dos estantes
    const sacar = (pozo, n) => {
      const quedan = pozo.filter(p => posterInfo(p)), salen = [];
      while (salen.length < n && quedan.length) {
        const p = quedan.splice(azar(quedan.length), 1)[0], k = clave(p.t, p.y);
        if (!usadas.has(k)) { usadas.add(k); salen.push(p); }
      }
      return salen;
    };
    // Cada caja: la peli, qué dice el lector de pantalla, qué dice la faja en el celu y, si lleva, la pegatina.
    const estantes = [];
    const poner = (rotulo, detalle, cajas) => { if (cajas.length >= 3) estantes.push({ rotulo, detalle, cajas }); };

    // Si marcaste tus plataformas, de tu lista van solo las que podés ver ahí (si alcanzan para elegir).
    const enLista = VISTAS.watchlist.datos, enLasMias = soloMias && MIAS.size ? enLista.filter(esMia) : [];
    const candidatas = enLasMias.length >= 15 ? enLasMias : enLista;
    // No salen al azar de toda la lista: salen de las cien que más hace que esperan.
    const conFecha = candidatas.filter(p => /^\d{4}-/.test(p.a || '')).sort((a, b) => a.a < b.a ? -1 : a.a > b.a ? 1 : b.i - a.i);
    const esperan = conFecha.length >= 15;
    poner('de tu lista', (esperan ? 'las que más esperan' : 'cambian cada vez que entrás') + (candidatas === enLasMias ? ' · en tus plataformas' : ''),
      sacar(esperan ? conFecha.slice(0, 100) : candidatas, POR_ESTANTE).map(p => esperan
        ? { p, dice: 'en tu lista desde ' + p.a.slice(0, 4), corto: 'desde ' + p.a.slice(0, 4), sello: ['espera desde', p.a.slice(0, 4)] }
        : { p, dice: 'de tu lista', corto: 'de tu lista' }));

    const estrenos = sacar(SORPRESAS.estrenos || [], 2).map(p => ({ p, dice: 'estreno', corto: 'estreno',
      sello: ['estreno', /^\d{4}-\d\d/.test(p.f || '') ? p.f.slice(5, 7) + '/' + p.f.slice(2, 4) : String(p.y ?? '★')] }));
    const deAfuera = sacar(SORPRESAS.buenas || [], POR_ESTANTE - estrenos.length).map(p => ({ p, dice: 'recomendada', corto: 'recomendada' }));
    for (const c of estrenos) deAfuera.splice(azar(deAfuera.length + 1), 0, c);
    poner('recomendadas', 'no las tenés anotadas', deAfuera);

    if (FIESTA) {
      const fiesta = FIESTA.nombre.toLowerCase();
      poner('especial ' + fiesta, cuentaFiesta().toLowerCase(), sacar(POZO_FIESTA, POR_ESTANTE).map(p => ({ p, dice: 'del especial de ' + FIESTA.nombre, corto: fiesta })));
    }
    if (estantes.length < 3) {
      const cincos = D.vistas.filter(p => p.r === 5), mejores = cincos.length >= POR_ESTANTE * 2 ? cincos : D.vistas.filter(p => p.r >= 4);
      poner('para volver a ver', mejores === cincos ? 'les pusiste 5 estrellas' : 'las que más te gustaron',
        sacar(mejores, POR_ESTANTE).map(p => ({ p, dice: 'ya la viste', corto: mejores === cincos ? '5 estrellas' : 'te gustó' })));
    }

    const cuerpo = $('est-cuerpo');
    let puestas = 0;
    for (const e of estantes) {
      const repisa = el('div', 'repisa'), rotulo = el('p', 'rep-rotulo');
      rotulo.append(el('b', '', e.rotulo), el('span', '', e.detalle));
      repisa.append(rotulo, ...e.cajas.map(c => armarCaja(c, puestas++)));
      cuerpo.append(repisa);
    }
    if (!estantes.length) $('escena').hidden = true;
    function armarCaja(c, n) {
      const p = c.p, a = el('a', 'carta'), info = posterInfo(p), s = semilla(p.t);
      a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
      a.setAttribute('aria-label', p.t + (p.y ? ' (' + p.y + ')' : '') + ', ' + c.dice);   // sin cartelito del navegador: tapaba la tapa
      a.style.setProperty('--n', n);
      a.style.setProperty('--z', -azar(9) + 'px');   // no todas quedan igual de metidas
      // El estuche: de plástico blanco, de plástico negro o de cartón, para que no sean todas iguales.
      a.classList.add(['blanca', 'blanca', 'blanca', 'negra', 'negra', 'carton'][(s >>> 3) % 6]);
      // La tapa: el póster entero, con la faja de alquiler abajo y, si lleva, la pegatina.
      const tapa = el('span', 'c-tapa'), caja = el('div', 'poster'), faja = el('span', 't-faja');
      ponerTapa(caja, p);
      if (info) {
        const img = new Image();
        img.loading = 'lazy';   // en el celu el mueble no se muestra: así no se bajan sus pósters
        img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.alt = '';
        img.onerror = () => img.remove();
        img.src = posterUrl(info, 230, 345);
        caja.append(img);
      }
      faja.append(el('b', '', 'VHS'), el('span', 't-barras'));
      tapa.append(caja, faja);
      if (c.sello) {
        const pegatina = el('span', 't-pegatina' + ((s >>> 11) % 2 ? ' roja' : ''), c.sello[0]);
        pegatina.append(el('b', '', c.sello[1]));
        tapa.append(pegatina);
      }
      a.style.setProperty('--color', caja.style.getPropertyValue('--color'));
      const caras = [tapa, el('span', 'c-arr'), el('span', 'c-izq'), el('span', 'c-der')];
      for (const cara of caras) cara.setAttribute('aria-hidden', 'true');
      const bulto = el('span', 'c3d');   // lo que se mueve; el enlace se queda en su lugar para que el clic no se escape
      bulto.append(...caras);
      a.append(bulto);
      return a;
    }
    // En celu y tablet el mueble no entra: en su lugar va una fila de cajas que se desliza con el dedo,
    // con un poco de cada estante.
    {
      const unas = [];
      for (let i = 0; i < 4; i++) for (const e of estantes) if (e.cajas[i]) unas.push(e.cajas[i]);
      for (const c of unas) {
        const p = c.p, a = el('a', 'cs-caja');
        a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
        a.setAttribute('aria-label', p.t + (p.y ? ' (' + p.y + ')' : '') + ', ' + c.dice);
        a.style.setProperty('--giro', ((semilla(p.t) % 5) - 2) * 0.6 + 'deg');
        const caja = el('div', 'poster'), faja = el('span', 'cs-faja');
        llenarPoster(caja, p, 140, 210);
        faja.append(el('b', '', 'VHS'), el('span', '', c.corto));
        faja.setAttribute('aria-hidden', 'true');
        a.append(caja, faja);
        $('cintas-fila').append(a);
      }
      $('cintas-cab').textContent = estantes.slice(0, 2).map(e => e.rotulo).join(', ') + (estantes.length > 2 ? ' y más' : '') + ' →';
      $('cintas').hidden = !unas.length;
    }
    // El mueble queda quieto, de frente; con el mouse solo se corre el brillo de las tapas.
    if (estantes.length && !quieto && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const mueble = $('abanico'), escena = $('escena'), hero = document.querySelector('.hero');
      let pendiente = 0;
      hero.addEventListener('pointermove', e => {
        if (pendiente) return;
        pendiente = requestAnimationFrame(() => {
          pendiente = 0;
          const c = escena.getBoundingClientRect();
          if (!c.width) return;
          mueble.style.setProperty('--luz', Math.max(-1, Math.min(1, (e.clientX - (c.left + c.width / 2)) / (innerWidth * 0.5))).toFixed(2));
        });
      });
      hero.addEventListener('pointerleave', () => mueble.style.removeProperty('--luz'));
    }
  }

  // ---------- filtros
  const buscar = $('buscar'), genero = $('genero'), decada = $('decada'), nota = $('nota'), likes = $('likes'), orden = $('orden');
  const duracion = $('duracion'), plataforma = $('plataforma'), resenas = $('resenas');
  const plats = new Set();   // plataformas elegidas (posiciones en PLATS); vacío = da igual dónde esté
  // "Las mías" manda en el Random mientras no elijas a mano una plataforma puntual.
  const filtraMias = () => soloMias && MIAS.size > 0 && !plats.size;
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
    const soloResenas = v === 'vistas' && resenas.checked;
    const gen = v === 'watchlist' && genero.value ? +genero.value : null;
    return VISTAS[v].datos.filter(p => {
      if (palabras.length && !palabras.every(w => p._b.includes(w))) return false;
      if (dec != null && !(p.y >= dec && p.y < dec + 10)) return false;
      if (soloLikes && !p.l) return false;
      if (soloResenas && !p.x) return false;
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
    const sonMias = MIAS.size > 0 && plats.size === MIAS.size && [...plats].every(i => MIAS.has(i));
    plataforma.replaceChildren(new Option('Esté donde esté', ''),
      ...(MIAS.size ? [new Option('En mis plataformas', 'm')] : []),
      ...(plats.size > 1 && !sonMias ? [new Option('En varias plataformas', '*')] : []),
      ...PLATS_LISTA.map(([i]) => new Option('En ' + PLATS[i], i)));
    plataforma.value = !plats.size ? '' : sonMias ? 'm' : plats.size === 1 ? String([...plats][0]) : '*';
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
    const caja = el('div', 'poster estuche');
    llenarPoster(caja, p, 230, 345);
    a.style.setProperty('--color', COLORES[s % COLORES.length]);
    a.append(caja, el('div', 'titulo', p.t));
    const meta = el('div', 'meta');
    if (p.y) meta.append(el('span', '', p.y));
    if (p.m) meta.append(el('span', '', dura(p.m)));
    if (p.r) meta.append(el('span', 'estrellas', estrellas(p.r)));
    if (p.l) meta.append(el('span', 'like', '♥'));
    a.append(meta);
    // Lo tuyo: la reseña que le escribiste y la marca de favorita del perfil.
    if (p.x) { const dijo = el('div', 'dijo', '«' + p.x + '»'); dijo.title = p.x; a.append(dijo); }
    if (vista === 'vistas' && FAVORITAS.has(clave(p.t, p.y))) caja.append(el('span', 'fav', '★ favorita'));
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
    if (mostradas >= actuales.length && mostradas > TANDA * 2 && vista === 'watchlist' && VISTAS.watchlist.orden === 'i' && actuales.length === VISTAS.watchlist.datos.length) {
      decirUnaVez('fondo', 'Llegaste al fondo de la lista. ' + actuales[actuales.length - 1].t + ' fue la primera que anotaste y sigue esperando.');
    }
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
    $('resenas-caja').hidden = vista !== 'vistas' || !D.vistas.some(p => p.x);
    {
      const enUso = [decada.value, vista === 'watchlist' ? genero.value : '', vista === 'watchlist' ? duracion.value : '',
        vista === 'watchlist' && plats.size ? '1' : '', vista !== 'watchlist' ? nota.value : '', vista === 'vistas' && likes.checked ? '1' : '',
        vista === 'vistas' && resenas.checked ? '1' : ''].filter(Boolean).length;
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
    lista.firstElementChild.style.setProperty('--n', actuales.length);   // con pocas películas el mueble se achica a lo que ocupan
    if (!actuales.length) {
      const nada = el('p', 'vacio');
      nada.append(el('b', '', 'error 404: peli not found'), VISTAS[vista].datos.length ? 'Con eso no encontré nada. Probá con otra palabra o sacá algún filtro.' : 'Acá todavía no hay nada.');
      // Si lo que buscás está en otro pasillo, te lo ofrece ahí mismo.
      if (q.trim()) {
        const otros = el('span', 'vacio-otros');
        for (const [v, nombre] of [['watchlist', 'por ver'], ['vistas', 'vistas'], ['diario', 'el diario']]) {
          const n = v === vista ? 0 : filtrar(v, q).length;
          if (!n) continue;
          const b = el('button', '', (n === 1 ? 'hay 1 en ' : 'hay ' + nf.format(n) + ' en ') + nombre + ' →');
          b.type = 'button';
          b.addEventListener('click', () => abrirArchivo(v));
          otros.append(b);
        }
        if (otros.childElementCount) nada.append(otros);
      }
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
      pie.append(el('span', 'mal', 'Letterboxd tiene películas que acá todavía no están. '), 'Entran solas en un rato (se revisa cada media hora), o ya mismo si abrís Actualizar.bat.');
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
  // Las sorpresas son de afuera: lo que ya viste o ya anotaste no entra. actualizar.py ya las filtra; acá se repasa
  // por si cargaste algo después (mismo título sin signos ni tildes, y el año con uno de margen).
  const pelado = t => String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
  const MIAS_YA = new Set([...D.vistas, ...D.watchlist].flatMap(p => p.y ? [-1, 0, 1].map(d => pelado(p.t) + '|' + (p.y + d)) : [pelado(p.t) + '|']));
  const SORPRESAS = Object.fromEntries(Object.entries(D.sorpresas || {}).map(([k, bolsa]) =>
    [k, (Array.isArray(bolsa) ? bolsa : []).filter(p => p && p.t && !MIAS_YA.has(pelado(p.t) + '|' + (p.y || '')))]));
  // Las de afuera de la lista no se repiten: lo que ya salió queda anotado en este aparato
  // y no vuelve a la cinta hasta que se agota la bolsa. Ahí se olvida y arranca de nuevo.
  const YA_SALIO = new Set(guardado.leer('yasalio', []));
  const idDe = p => p.id ? 'i' + p.id : clave(p.t, p.y);
  const esDeAfuera = (p, m) => m !== 'lista' && (m !== 'fiesta' || p.de === 'afuera');
  function sinRepetir(pozo, m) {
    if (m === 'lista') return pozo;
    const nuevas = pozo.filter(p => !esDeAfuera(p, m) || !YA_SALIO.has(idDe(p)));
    if (nuevas.length >= Math.min(8, pozo.length)) return nuevas;
    for (const p of pozo) YA_SALIO.delete(idDe(p));
    guardado.poner('yasalio', [...YA_SALIO]);
    return pozo;
  }
  function anotarSalida(p, m) {
    if (!esDeAfuera(p, m)) return;
    YA_SALIO.add(idDe(p));
    guardado.poner('yasalio', [...YA_SALIO].slice(-2000));
  }
  const FRASES = {
    lista: ['Hoy toca', 'Salió esta', 'Te tocó', 'Preparen los pochoclos', 'No se discute', 'Es por acá'],
    buenas: ['No la tenías anotada', 'De afuera de tu lista', 'Probá con esta', 'Capaz es una joya'],
    bizarras: ['Después no digas que no avisé', 'Mirá lo que encontré', 'Esto existe', 'Terror falopa', 'Una hermosa bizarreada'],
    estrenos: ['Recién salida', 'De las nuevas', 'Todavía calentita'],
  };

  // ---------- fiestas: cuando se acerca una fecha, el Random se pone temático y avisa una vez por día
  // Acá va cuándo cae cada una y qué dice. Qué películas trae se decide en actualizar.py (FIESTAS),
  // con el mismo id. antes = cuántos días antes empieza el especial. Si dos coinciden, gana la de más arriba.
  // efecto = [qué cae ('nieve' o un ícono), cuántos, 'sube' si en vez de caer sube].
  const elDia = (mes, d) => a => [new Date(a, mes - 1, d, 12)];
  const tercerDomingo = mes => a => [new Date(a, mes - 1, 15 + (7 - new Date(a, mes - 1, 15).getDay()) % 7, 12)];
  const viernes13 = a => [...Array(12).keys()].map(m => new Date(a, m, 13, 12)).filter(d => d.getDay() === 5);
  const FIESTAS = [
    { id: 'viernes-13', nombre: 'Viernes 13', exe: 'viernes13.exe', icono: 'cuchillo', efecto: ['cuchillo', 14], fondo: 'var(--tomate)', sombra: 'var(--violeta)',
      dias: viernes13, antes: 2, tipo: 'de asesinos sueltos', hoy: 'Es hoy',
      frases: ['No vayas al campamento', 'No abras esa puerta', 'Corré', 'Terror falopa de viernes'], repetir: 'Los slashers se repiten, como sus secuelas.' },
    { id: 'navidad', nombre: 'Navidad', exe: 'navidad.exe', icono: 'arbol', efecto: ['nieve', 60], fondo: 'var(--tomate)', sombra: 'var(--menta)',
      dias: elDia(12, 25), antes: 24, tipo: 'navideñas', hoy: 'Feliz Navidad', vispera: 'Hoy es Nochebuena',
      frases: ['Con pan dulce', 'Jo jo jo', 'Clásico de diciembre', 'Para ver con turrón', 'Navidad con 30 grados'], repetir: 'En diciembre se repite sin culpa.' },
    { id: 'anio-nuevo', nombre: 'Año Nuevo', exe: 'fin_de_anio.exe', icono: 'copa', efecto: ['estrella', 30], fondo: 'var(--mostaza)', sombra: 'var(--chicle)',
      dias: elDia(1, 1), antes: 6, tipo: 'de fin de año', hoy: 'Feliz año', vispera: 'Hoy se termina el año',
      frases: ['Para cerrar el año', 'Con sidra', 'La última del año', 'Brindis y peli'], repetir: 'Cerrar el año con una conocida también vale.' },
    { id: 'san-valentin', nombre: 'San Valentín', exe: 'san_valentin.exe', icono: 'corazon', efecto: ['corazon', 24, 'sube'], fondo: 'var(--chicle)', sombra: 'var(--tomate)',
      dias: elDia(2, 14), antes: 7, tipo: 'románticas', hoy: 'Es hoy',
      frases: ['Para ver de a dos', 'Con bombones', 'Cursi y a mucha honra', 'Lovely'], repetir: 'Las románticas aguantan otra vuelta.' },
    { id: 'amigo', nombre: 'Día del Amigo', exe: 'dia_del_amigo.exe', icono: 'dos', efecto: ['estrella', 22], fondo: 'var(--cielo)', sombra: 'var(--chicle)',
      dias: elDia(7, 20), antes: 6, tipo: 'de amigos', hoy: 'Es hoy',
      frases: ['Para ver con la banda', 'Avisá por el grupo', 'Peli y picada'], repetir: 'Con amigos rinde el doble.' },
    { id: 'nino', nombre: 'Día del Niño', exe: 'dia_del_nino.exe', icono: 'globo', efecto: ['globo', 20, 'sube'], fondo: 'var(--menta)', sombra: 'var(--cielo)',
      dias: tercerDomingo(8), antes: 7, tipo: 'para toda la familia', hoy: 'Es hoy',
      frases: ['Para el nene que llevás adentro', 'Con chocolatada', 'Suaveeeee'], repetir: 'A cualquier edad.' },
    { id: 'halloween', nombre: 'Halloween', exe: 'halloween.exe', icono: 'calabaza', efecto: ['calabaza', 18], fondo: '#ff8a00', sombra: 'var(--violeta)',
      dias: elDia(10, 31), antes: 16, tipo: 'de terror', hoy: 'Es hoy',
      frases: ['Dulce o truco', 'Apagá la luz', 'No mires atrás', 'Terror falopa'], repetir: 'El susto ya lo conocés. Igual funciona.' },
  ];
  // Para probar o espiar: ?hoy=2027-10-20 simula esa fecha y ?fiesta=halloween abre esa aunque falte.
  const HOY = (() => {
    const m = /[?&]hoy=(\d{4})-(\d{2})-(\d{2})\b/.exec(location.search);
    const d = m ? new Date(+m[1], m[2] - 1, +m[3]) : new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  })();
  const PEDIDA = (/[?&]fiesta=([\w-]+)/.exec(location.search) || [])[1];
  const FIESTA = (() => {
    for (const f of FIESTAS) {
      const b = (D.fiestas || {})[f.id];
      if (!b || !((b.l || []).length + (b.v || []).length + (b.e || []).length)) continue;
      const cae = [...f.dias(HOY.getFullYear()), ...f.dias(HOY.getFullYear() + 1)].find(d => d >= HOY);
      const faltan = Math.round((cae - HOY) / 864e5);
      if (PEDIDA ? PEDIDA === f.id : faltan <= f.antes) return { ...f, faltan, temporada: f.id + '-' + cae.getFullYear(), bolsas: b };
    }
    return null;
  })();
  const POZO_FIESTA = !FIESTA ? [] : (() => {
    const enLista = new Map(D.watchlist.map(p => [clave(p.t, p.y), p]));
    return [
      ...(FIESTA.bolsas.l || []).map(k => enLista.get(k)).filter(Boolean).map(p => ({ ...p, de: 'lista' })),
      ...(FIESTA.bolsas.v || []).map(p => ({ ...p, de: 'vista' })),
      ...(FIESTA.bolsas.e || []).map(p => ({ ...p, de: 'afuera' })),
    ];
  })();
  const deFiesta = de => POZO_FIESTA.filter(p => p.de === de).length;
  const cuentaFiesta = () => FIESTA.faltan === 0 ? FIESTA.hoy : FIESTA.faltan === 1 ? FIESTA.vispera || 'Es mañana' : 'Faltan ' + FIESTA.faltan + ' días';
  let fiestaDe = '';   // de dónde salen: '' (de todos lados), 'lista', 'vista' o 'afuera'
  if (FIESTA) FRASES.fiesta = FIESTA.frases;
  armarEstanteria();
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
  let tiros = 0;        // cuántas veces seguidas tiraste sin cerrar la ventana
  let pasito = false;   // la última corrida fue de una sola celda

  const peli = i => mezcla[((i % mezcla.length) + mezcla.length) % mezcla.length];
  const hueco = i => huecos[((i % NCELDAS) + NCELDAS) % NCELDAS];
  const limitar = (x, a, b) => Math.max(a, Math.min(b, x));

  // En la portada manda el ticket del Random. Los otros modos van en un renglón tranquilo debajo: siguen a un clic,
  // pero no le pelean. Si hay una fiesta cerca, su especial se suma primero (más abajo).
  {
    const tambien = $('tambien');
    for (const [m, nombre] of [['buenas', 'sorprendeme'], ['bizarras', 'algo bizarro'], ['estrenos', 'estrenos']]) {
      if (!(SORPRESAS[m] || []).length) continue;
      const b = el('button', 'salon-ir', nombre);
      b.type = 'button';
      b.addEventListener('click', () => { son('ticket'); preparar(m); });
      if (!tambien.hidden) tambien.append(' · ');
      tambien.append(b);
      tambien.hidden = false;
    }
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
    if (FIESTA) nodos.unshift(chip(FIESTA.nombre, POZO_FIESTA.length, modo === 'fiesta', 'fiesta', () => { fiestaDe = ''; preparar('fiesta'); }, FIESTA.icono));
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
    if (PLATS_LISTA.length && editandoMias) {
      // Marcando las que pagás: acá los chips no filtran, anotan.
      extras.push(grupo('Marcá las que pagás', 'lapiz', [
        ...PLATS_LISTA.map(([i]) => chip(PLATS[i], null, MIAS.has(i), '', () => { if (!MIAS.delete(i)) MIAS.add(i); guardarMias(); dibujarChips(); })),
        chip('Listo', null, false, 'listo', () => {
          editandoMias = false;
          soloMias = MIAS.size > 0;
          guardado.poner('solomias', soloMias);
          plats.clear();
          cambiarExtras();
        }, 'tilde')]));
    } else if (PLATS_LISTA.length) {
      const editar = () => { editandoMias = true; dibujarChips(); };
      const mias = !MIAS.size ? [chip('Elegir las mías', null, false, 'mias', editar, 'lapiz')]
        : [chip('Las mías', VISTAS.watchlist.datos.filter(esMia).length, filtraMias(), 'mias', () => {
          soloMias = plats.size ? true : !soloMias;
          guardado.poner('solomias', soloMias);
          plats.clear();
          cambiarExtras();
        }, 'estrella')];
      extras.push(grupo('Que esté en', 'tv', [...mias,
        ...PLATS_LISTA.slice(0, 9).map(([i]) => chip(PLATS[i], null, plats.has(i), '', () => { if (!plats.delete(i)) plats.add(i); cambiarExtras(); })),
        ...(MIAS.size ? [chip('Cambiar las mías', null, false, 'mias', editar, 'lapiz')] : [])]));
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
    if (ahora - ultimoTic < 45) return;
    son('tic', ahora - ultimoTic);
    ultimoTic = ahora;
    if (quieto) return;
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

  function confeti(desde, capa) {
    const cont = capa || $('confeti');
    const v = (desde || cinta).getBoundingClientRect(), c = cont.getBoundingClientRect();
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
  // Las sinopsis vienen en un archivo aparte (sinopsis.js) que carga después de la página, para que arranque más rápido.
  // Si todavía no llegó cuando sale una película, se pone sola apenas llega.
  function ponerSinopsis() {
    const p = elegida, o = !p ? '' : p.o || (window.LB_SINOPSIS || {})[p.id ? 'i' + p.id : 's' + p.s] || '';
    $('r-sinopsis').textContent = o;
    $('r-sinopsis').hidden = !o;
  }
  if (!window.LB_SINOPSIS && $('sinopsis-js')) $('sinopsis-js').addEventListener('load', () => { if ($('r-sinopsis').hidden && $('dlg-random').open) ponerSinopsis(); });
  function anunciar(p) {
    elegida = p;
    anotarSalida(p, modo);
    $('r-titulo').textContent = p.t;
    $('r-link').href = enlace(p);
    $('r-trailer').href = trailer(p);
    const ficha = $('r-ficha');
    ficha.replaceChildren();
    const sumar = (...cosas) => { if (ficha.childNodes.length) ficha.append(' · '); ficha.append(...cosas); };
    if (p.y) sumar(el('span', 'anio', p.y));
    if (nombresGenero(p)) sumar(nombresGenero(p));
    if (p.m) sumar(dura(p.m) + (p.m < 60 ? '' : p.m % 60 ? ' min' : ''));
    if (p.n) {
      // Letterboxd no deja leer su promedio desde afuera: va el de TMDB, pasado a la escala de 5.
      const publico = el('span', '', ' ' + (p.n / 2).toFixed(1).replace('.', ',') + ' de 5 según el público');
      publico.title = 'Promedio de la gente en TMDB (una base de datos de películas), pasado a la escala de 5. No es el promedio de Letterboxd.';
      sumar(el('span', 'estrellas', '★'), publico);
    }
    const sitios = enDonde(p);
    const donde = $('r-donde');
    donde.hidden = !PLATS.length || (!sitios.length && !p.id);
    donde.className = 'donde oculto' + (sitios.length ? '' : ' no');
    const mios = sitios.filter(n => MIAS.has(PLATS.indexOf(n))), ajenos = sitios.filter(n => !MIAS.has(PLATS.indexOf(n)));
    rotular(donde, 'tv', mios.length ? 'La tenés en ' + enumerar(mios) + '.' + (ajenos.length ? ' También está en ' + enumerar(ajenos) + '.' : '')
      : sitios.length ? 'Está en ' + enumerar(sitios) + '.' + (MIAS.size ? ' En las tuyas no.' : '') : 'No la encontré en ninguna plataforma.');
    ponerSinopsis();
    $('r-sinopsis').classList.remove('entera');   // cada peli arranca con la sinopsis recortada; se abre al tocarla
    const total = VISTAS.watchlist.datos.length;
    const soloGenero = genero.value && !decada.value && !buscar.value.trim() && !duracion.value && !plats.size;
    const salio = /^\d{4}-\d{2}/.test(p.f || '') ? 'Se estrenó en ' + MESES[+p.f.slice(5, 7) - 1] + '. ' : 'Salió hace poco. ';
    $('r-entre').textContent =
      modo === 'fiesta' ? (p.de === 'lista' ? 'Está en tu lista' + (/^\d{4}/.test(p.a || '') ? ' desde ' + p.a.slice(0, 4) : '') + '.'
        : p.de === 'vista' ? (FAVORITAS.has(clave(p.t, p.y)) ? 'Es una de tus favoritas. ' : 'Ya la viste' + (p.r ? ' y le pusiste ' + estrellas(p.r) : '') + '. ') + FIESTA.repetir
        : 'No está en tu lista ni la viste.')
      : modo === 'buenas' ? 'No está en tu lista ni la viste. ' + (p.por ? 'Te la recomiendo porque le pusiste ' + (estrellas(p.pr) || 'buena nota') + ' a ' + p.por + '.' : 'Al público le gustó.')
      : modo === 'bizarras' ? 'No está en tu lista ni la viste. ' + (DATOS_DE_NANO.length && !azar(3) ? 'Como dijiste de Killer Sofa: véanla con amigos después de comer galletas.' : 'Rara es seguro. Buena, no prometo nada.')
      : modo === 'estrenos' ? salio + 'No está en tu lista ni la viste.'
      : pozoTotal === total ? 'Frenó ahí, entre las ' + nf.format(total) + ' que tenés pendientes.'
      : soloGenero ? 'Frenó ahí, entre las ' + nf.format(pozoTotal) + ' de ' + GENEROS[genero.value].toLowerCase() + ' que tenés pendientes.'
      : 'Frenó ahí, entre las ' + nf.format(pozoTotal) + ' que filtraste.';
  }
  $('r-sinopsis').title = 'Tocá para leerla entera';
  $('r-sinopsis').addEventListener('click', e => e.currentTarget.classList.toggle('entera'));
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
      tiros++;
      $('r-ante').textContent = tiros === 4 ? 'Van 4 tiros. La indecisión también es un género'
        : tiros === 8 ? 'Van 8. Cerrá los ojos y quedate con esta'
        : tiros === 13 ? 'Van 13. Clippy estaría orgulloso'
        : FRASES[modo][azar(FRASES[modo].length)];
      rotular($('r-otra'), 'flechas', 'Tirar otra vez');
    }
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { /* no importa */ } }
    // El premio suena según lo que salió: el género de la peli, o la fiesta si es del especial.
    son('premio', pasito ? 'corto' : modo === 'fiesta' && FIESTA ? FIESTA.id : (elegida.g || [])[0]);
    if (quieto) return;
    h.el.animate([{ scale: '1.18' }, { scale: '1' }], { duration: 440, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    confeti();
  }
  // Lleva la cinta hasta `destino` en T milisegundos, frenando de a poco.
  function correrHasta(destino, T) {
    frenar();
    pasito = T < 600;   // un toque o una flechita: suena la caja sola, sin la fanfarria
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
    son('tiron', Math.abs(v));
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
    son('nada');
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
    if (modo === 'fiesta') s = 'Acá hay solo pelis ' + FIESTA.tipo + (fiestaDe ? '' : ': de tu lista, de las que ya viste y de afuera de tu lista') + '. Arriba elegís de dónde salen.';
    if (filtraMias()) s += ' Salen solo las que están en tus plataformas.';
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
    if (typeof nuevoModo === 'string') {
      // Cada sorpresa tiene su entrada: la cortina de la fiesta, el regalo, el plato volador, la claqueta.
      if (nuevoModo !== modo || !dlg.open) {
        if (nuevoModo === 'fiesta' && FIESTA) son('fiesta', FIESTA.id);
        else if (nuevoModo !== 'lista') son({ buenas: 'regalo', bizarras: 'ovni', estrenos: 'claqueta' }[nuevoModo]);
      }
      modo = nuevoModo;
    }
    if (modo === 'lista' && vista !== 'watchlist') { vista = 'watchlist'; llenarDecadas(); llenarOrden(); dibujar(); }
    frenar();
    clearTimeout(duo.sorteo);
    Object.assign(duo, { turno: 0, finalistas: [], fase: 'tiros', trabada: false, sorteo: null });
    const todas = modo === 'lista' ? actuales
      : modo === 'fiesta' ? POZO_FIESTA.filter(p => (!fiestaDe || p.de === fiestaDe) && pasaExtras(p))
      : (SORPRESAS[modo] || []).filter(pasaExtras);
    const pozo = sinRepetir(filtraMias() ? todas.filter(esMia) : todas, modo);
    if (!dlg.open) editandoMias = false;
    dibujarChips();
    pintarModo();
    pintarFiesta();
    elegida = null;
    $('r-link').hidden = $('r-trailer').hidden = $('r-nuevo').hidden = true;
    $('r-final').hidden = true;
    $('r-nombres').hidden = true;
    if (!pozo.length) { nadaQueMostrar(); pararEfecto(); return; }
    pozoTotal = pozo.length;
    mezclar(pozo);
    if (!dlg.open) dlg.showModal();
    if (modo !== 'fiesta') pararEfecto(); else if (!efecto.length) arrancarEfecto();
    medir();
    pintar(true);
    ($('r-nombres').hidden ? $('r-otra') : $('n-0')).focus({ preventScroll: true });
    invitar();
  }

  // ---------- El especial de la fiesta que toca: la banda de arriba y el sticker de la portada
  function pintarFiesta() {
    const es = modo === 'fiesta' && !!FIESTA;
    $('r-banda').hidden = !es;
    $('r-barra').textContent = es ? FIESTA.exe + ' · ' + cuentaFiesta().toLowerCase() : 'random.exe · donde frene, esa es';
    if (!es) return;
    $('r-banda-t').replaceChildren(ico(FIESTA.icono), 'Especial ' + FIESTA.nombre, ico(FIESTA.icono));
    $('r-banda-s').textContent = cuentaFiesta() + '. Que salgan:';
    const opciones = [['', 'Todas', POZO_FIESTA.length, 'Mezcla las tres'], ['lista', 'De mi lista', deFiesta('lista'), 'Las que tenés anotadas para ver'],
      ['vista', 'Para repetir', deFiesta('vista'), 'Las que ya viste y te gustaron'], ['afuera', 'De afuera', deFiesta('afuera'), 'Pelis en general: ni están en tu lista ni las viste']];
    $('r-de').replaceChildren(...opciones.filter(([de, , n]) => !de || n).map(([de, texto, n, ayuda]) => {
      const b = el('button', '', texto);
      b.type = 'button';
      b.title = ayuda;
      b.append(el('small', '', nf.format(n)));
      b.setAttribute('aria-pressed', fiestaDe === de);
      b.addEventListener('click', () => { fiestaDe = de; preparar(); });
      return b;
    }));
  }
  // Mientras el especial está abierto nieva (o caen calabazas, o suben corazones: lo que toque).
  // La nieve: copos redondos de distinto tamaño. Los de cerca son grandes, borrosos y caen rápido; los de
  // lejos, chiquitos, nítidos y lentos. Todos se hamacan mientras bajan. "hasta" es cuánto caen ('106vh', '500px').
  function nevar(capa, total, hasta) {
    const anims = [], viento = (azar(2) ? 1 : -1) * (40 + azar(70));   // toda la nevada se va un poco para el mismo lado
    for (let i = 0; i < total; i++) {
      const cerca = Math.random(), lado = 3 + cerca * cerca * 11, s = el('span', 'copo-n');
      s.style.cssText = 'left:' + (Math.random() * 108 - 4).toFixed(1) + '%;width:' + lado.toFixed(1) + 'px;height:' + lado.toFixed(1) + 'px;opacity:' + (0.95 - cerca * 0.45).toFixed(2)
        + (cerca > 0.72 ? ';filter:blur(' + ((cerca - 0.6) * 3.4).toFixed(1) + 'px)' : '');
      capa.append(s);
      const T = 17000 - cerca * 10000 + azar(3000), vaiven = 8 + cerca * 30;
      anims.push(s.animate([{ translate: '0 -24px' }, { translate: (viento * (0.4 + cerca)).toFixed(0) + 'px ' + hasta }], { duration: T, delay: -Math.random() * T, iterations: Infinity }));
      anims.push(s.animate([{ transform: 'translateX(-' + vaiven.toFixed(0) + 'px)' }, { transform: 'translateX(' + vaiven.toFixed(0) + 'px)' }],
        { duration: 2200 + azar(2800), delay: -azar(3000), iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    }
    return anims;
  }
  let efecto = [];
  function pararEfecto() {
    for (const a of efecto) a.cancel();
    efecto = [];
    $('r-efecto').replaceChildren();
  }
  function arrancarEfecto() {
    pararEfecto();
    if (quieto || !FIESTA || modo !== 'fiesta' || !dlg.open) return;
    const capa = $('r-efecto'), marco = capa.getBoundingClientRect();
    const [forma, cuantos, sube] = FIESTA.efecto;
    const total = Math.round(cuantos * Math.min(1, 0.45 + marco.width / 1800));   // en pantallas chicas, menos
    if (forma === 'nieve') { efecto = nevar(capa, Math.round(total * 1.3), Math.round(marco.height + 30) + 'px'); return; }
    for (let i = 0; i < total; i++) {
      const nieve = forma === 'nieve';
      const s = nieve ? el('span') : ico(forma);
      const lado = nieve ? 3 + azar(6) : 12 + azar(14);
      if (!nieve) s.setAttribute('class', 'ico copo');
      s.style.cssText = 'width:' + lado + 'px;height:' + lado + 'px;opacity:' + (0.4 + Math.random() * 0.55).toFixed(2) + ';' +
        (nieve ? 'background:#fff' : 'color:' + [FIESTA.fondo, FIESTA.sombra, 'var(--papel)'][azar(3)]);
      capa.append(s);
      const x = Math.random() * marco.width, T = (nieve ? 7000 : 9000) + azar(7000);
      const arriba = 'translate(' + x + 'px,-30px)', abajo = 'translate(' + (x + azar(140) - 70) + 'px,' + (marco.height + 30) + 'px)';
      // El retraso negativo hace que arranquen ya repartidos por toda la ventana.
      efecto.push(s.animate(sube ? [{ transform: abajo }, { transform: arriba }] : [{ transform: arriba }, { transform: abajo }],
        { duration: T, delay: -Math.random() * T, iterations: Infinity }));
    }
  }
  function abrirFiesta() {
    fiestaDe = '';
    preparar('fiesta');
  }
  if (FIESTA) {
    dlg.style.setProperty('--f-fondo', FIESTA.fondo);
    const tambien = $('tambien'), b = el('button', 'salon-ir');
    b.type = 'button';
    b.title = cuentaFiesta() + ' · ' + nf.format(POZO_FIESTA.length) + ' pelis';
    b.append(ico(FIESTA.icono), 'especial ' + FIESTA.nombre.toLowerCase());
    b.addEventListener('click', () => { son('ticket'); abrirFiesta(); });
    tambien.firstChild.after(...(tambien.hidden ? [b] : [b, ' · ']));
    tambien.hidden = false;
    // El especial no se abre solo: tapaba la portada todos los días. Se entra por el renglón de la portada o la banda de arriba.
    // Con ?fiesta=<id> en la dirección sí se abre de entrada, para probarlo.
    if (PEDIDA) setTimeout(() => { if (!document.querySelector('dialog[open]')) abrirFiesta(); }, 950);
  }

  // ---------- adornos de fiesta: mientras dura el especial, toda la página se disfraza, bien 2001
  // Qué lleva cada fiesta: "para" (cómo se la nombra), "tinte" (color de sus íconos), "gota" (lo que
  // chorrea de los carteles: nieve, sangre, baba; vacío = nada) y "luces" (colores de la guirnalda).
  // Se apagan con el botón "sacar adornos" de arriba; queda guardado en este aparato.
  const ADORNOS = {
    'viernes-13': { para: 'el viernes 13', tinte: '#ff3b2f', gota: '#c4001d', luces: ['#ff3b2f', '#ffffff', '#b79bff', '#ff3b2f'] },
    navidad: { para: 'Navidad', tinte: '#19c45a', gota: '#ffffff', luces: ['#ff3b2f', '#35e06f', '#ffcc00', '#8adaff'] },
    'anio-nuevo': { para: 'Año Nuevo', tinte: '#ffcc00', gota: '', luces: ['#ffcc00', '#ffffff', '#ff5fa8', '#8adaff'] },
    'san-valentin': { para: 'San Valentín', tinte: '#ff3b6b', gota: '#ff8fc2', luces: ['#ff3b6b', '#ff8fc2', '#ffffff', '#ff5fa8'] },
    amigo: { para: 'el Día del Amigo', tinte: '#8adaff', gota: '', luces: ['#8adaff', '#ffcc00', '#ff5fa8', '#35e06f'] },
    nino: { para: 'el Día del Niño', tinte: '#ff5fa8', gota: '', luces: ['#ff3b2f', '#ffcc00', '#35e06f', '#8adaff'] },
    halloween: { para: 'Halloween', tinte: '#ff8a00', gota: '#7dff3a', luces: ['#ff8a00', '#b79bff', '#7dff3a', '#ff8a00'] },
  };
  if (FIESTA && ADORNOS[FIESTA.id]) {
    const A = ADORNOS[FIESTA.id], colores = A.luces, cuerpo = document.body, hero = document.querySelector('.hero');
    const puestos = guardado.leer('adornos', true) !== false;
    const boton = $('adornos');
    rotular(boton, FIESTA.icono, puestos ? 'sacar adornos' : 'poner adornos');
    boton.hidden = false;
    boton.addEventListener('click', () => { guardado.poner('adornos', !puestos); location.reload(); });
    if (puestos) {
      const anuncio = FIESTA.faltan === 0 ? FIESTA.hoy : FIESTA.faltan === 1 ? FIESTA.vispera || 'Mañana es ' + A.para : 'Faltan ' + FIESTA.faltan + ' días para ' + A.para;
      const figura = (clase, lado) => {
        const s = ico(FIESTA.icono);
        s.setAttribute('class', 'ico ' + clase);
        if (lado) s.style.width = s.style.height = lado + 'px';
        return s;
      };
      const mudo = n => { n.setAttribute('aria-hidden', 'true'); return n; };
      const fijar = n => { if (getComputedStyle(n).position === 'static') n.style.position = 'relative'; };
      const dibujo = color => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="' + SVG + '" viewBox="0 0 16 16" fill="' + color + '" shape-rendering="crispEdges">'
        + document.getElementById('i-' + FIESTA.icono).innerHTML + '</svg>') + '")';
      cuerpo.classList.add('fiesta', 'f-' + FIESTA.id);
      for (const [k, v] of [['fondo', FIESTA.fondo], ['sombra', FIESTA.sombra], ['tinte', A.tinte], ['gota', A.gota || 'transparent'],
        ['c1', colores[0]], ['c2', colores[1]], ['c3', colores[2]], ['c4', colores[3]], ['tira-a', dibujo(A.tinte)], ['tira-b', dibujo(colores[2])]]) cuerpo.style.setProperty('--f-' + k, v);
      document.title = '★ ' + FIESTA.nombre + ' ★ ' + document.title;

      // 1. Arriba de todo, un cartel que pasa con lo que falta, y la guirnalda de luces colgando.
      const tope = mudo(el('div', 'f-tope')), cinta = el('div', 'f-cinta');
      const dichos = [anuncio, ...FIESTA.frases, 'especial ' + FIESTA.nombre + ' en el random'];
      for (let vuelta = 0; vuelta < 6; vuelta++) for (const d of dichos) cinta.append(el('span', '', d), figura('', 0));
      tope.append(cinta);
      const luces = mudo(el('div', 'f-luces'));
      for (let i = 0, n = Math.ceil(Math.min(innerWidth, 2600) / 38); i < n; i++) {
        const b = el('i');
        b.style.setProperty('--c', colores[i % colores.length]);
        b.style.setProperty('--k', i % 4);
        luces.append(b);
      }
      hero.prepend(tope, luces);
      // 2. El aviso de la fiesta va en el mismo renglón del saludo: "Buen día, Nano. Faltan 17 días para Navidad."
      $('saludo').replaceChildren($('saludo').dataset.base + ' ', el('span', 'f-saludo', anuncio + (/[.!?]$/.test(anuncio) ? '' : '.')));
      // 3. Un ícono pegado en cada cartel y, si la fiesta chorrea algo (nieve, sangre, baba), el chorreado.
      for (const n of document.querySelectorAll('h1 .hoy, #random-hero, .uv-etiqueta, .estante-cab h2')) { fijar(n); n.append(mudo(figura('adorno', 0))); }
      if (A.gota) for (const n of document.querySelectorAll('h1 .hoy, .uv-etiqueta, .estante-cab h2, .pestanas button')) { fijar(n); n.append(mudo(el('i', 'f-gota'))); }
      // 4. Uno grande que baila al lado de "Recién anotadas", guardas que desfilan y tres blinkies más.
      const bailarin = mudo(figura('f-figura', 0));
      bailarin.addEventListener('click', () => son('fiesta', FIESTA.id));   // tocalo y canta
      document.querySelector('.estante-cab').append(bailarin);
      for (const sigue of [document.querySelector('.barra'), document.querySelector('footer')]) sigue.before(mudo(el('div', 'f-cenefa')));
      // El primero abre el especial; los otros dos son calcomanías.
      document.querySelector('.blinkies').prepend(...[FIESTA.nombre, anuncio, FIESTA.frases[0]].map((t, i) => {
        const b = el(i ? 'span' : 'button', 'blinkie b-f', t);
        if (i) b.setAttribute('aria-hidden', 'true');
        else { b.type = 'button'; b.title = 'Abrir el especial'; b.addEventListener('click', abrirFiesta); }
        return b;
      }));
      // 5. Íconos sueltos que titilan en los bordes de la portada y del salón.
      for (const caja of [hero, $('salon')]) {
        for (let i = 0; i < 12; i++) {
          const s = mudo(figura('f-suelto', 14 + azar(16)));
          s.style.cssText += ';top:' + (6 + azar(86)) + '%;' + (i % 2 ? 'left:' : 'right:') + (0.3 + Math.random() * 2.2).toFixed(1) + 'vw;--c:' + colores[azar(colores.length)] + ';--d:-' + (Math.random() * 1.4).toFixed(2) + 's';
          caja.append(s);
        }
      }
      if (!quieto) {
        // 6. Lo mismo que cae en el especial del Random, pero por toda la página.
        const cielo = mudo(el('div', 'f-cielo'));
        cuerpo.append(cielo);
        const [forma, cuantos, sube] = FIESTA.efecto, nieve = forma === 'nieve';
        // Poca cantidad: es un fondo, no tiene que competir con la página (ni gastar batería en el celu).
        const total = Math.round(cuantos * Math.min(1, 0.3 + innerWidth / 2400) * 0.4);
        if (nieve) nevar(cielo, Math.min(110, Math.max(22, Math.round(innerWidth * innerHeight / 20000))), '106vh');   // según el tamaño de la pantalla
        for (let i = 0; !nieve && i < total; i++) {
          const s = figura('', 0), lado = 12 + azar(14);
          s.style.cssText = 'width:' + lado + 'px;height:' + lado + 'px;opacity:' + (0.35 + Math.random() * 0.5).toFixed(2) + ';color:' + colores[azar(colores.length)];
          cielo.append(s);
          const x = Math.random() * 100, T = 10000 + azar(8000);
          const arriba = 'translate(' + x.toFixed(1) + 'vw,-30px)', abajo = 'translate(' + (x + Math.random() * 8 - 4).toFixed(1) + 'vw,105vh)';
          s.animate(sube ? [{ transform: abajo }, { transform: arriba }] : [{ transform: arriba }, { transform: abajo }], { duration: T, delay: -Math.random() * T, iterations: Infinity });
        }
        // 7. Y la estela del mouse, como en las páginas de antes.
        if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
          let ultima = 0, vivas = 0;
          addEventListener('pointermove', e => {
            const t = performance.now();
            if (t - ultima < 55 || vivas > 26) return;
            ultima = t; vivas++;
            const copo = nieve && azar(3) > 0;   // con nieve, la mayoría de la estela son copos
            const s = copo ? el('span', 'f-estela copo-n') : figura('f-estela', 0);
            const lado = copo ? 4 + azar(6) : 8 + azar(11);
            s.style.cssText = 'width:' + lado + 'px;height:' + lado + 'px;left:' + e.clientX + 'px;top:' + e.clientY + 'px;color:' + colores[azar(colores.length)];
            cielo.append(s);
            s.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(' + (azar(50) - 25) + 'px,' + (26 + azar(40)) + 'px) rotate(' + (azar(180) - 90) + 'deg)', opacity: 0 }],
              { duration: 650 + azar(400), easing: 'ease-in' }).onfinish = () => { s.remove(); vivas--; };
          }, { passive: true });
        }
      }
    }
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
    son(dos ? 'dos' : 'uno');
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
      son('salto', k);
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
    son('corona');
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
    son('agarrar');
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

  // El botón grande es un vale: al tocarlo se corta el ticket.
  $('random').addEventListener('click', () => { son('ticket'); preparar('lista'); });
  $('random-hero').addEventListener('click', () => { son('ticket'); preparar('lista'); });
  $('r-otra').addEventListener('click', botonPrincipal);
  dlg.addEventListener('keydown', e => {
    if (!cintaLibre() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input')) return;
    if (e.key === 'r' || e.key === 'R') tirarPorMi();
    else if (e.key === 'ArrowRight') correrHasta(Math.round(pos) + 1, 240);
    else if (e.key === 'ArrowLeft') correrHasta(Math.round(pos) - 1, 240);
  });
  dlg.addEventListener('close', () => { frenar(); arrastre = null; clearTimeout(duo.sorteo); duo.sorteo = null; tiros = 0; pararEfecto(); });
  pintarModo();
  addEventListener('resize', () => { if (dlg.open && mezcla.length) { medir(); pintar(true); if (efecto.length) arrancarEfecto(); } });

  // ---------- clip.exe: primo del de nano's internet. Habla poco y se calla con la ×.
  const clip = $('clip');
  let relojClip;
  function decir(texto, ms) {
    $('clip-t').textContent = texto;
    clip.hidden = false;
    son('clip');
    clip.style.animation = 'none'; void clip.offsetWidth; clip.style.animation = '';
    clearTimeout(relojClip);
    relojClip = setTimeout(() => { clip.hidden = true; }, ms || 10000);
  }
  // Para lo que no hace falta repetir: cada aviso sale a lo sumo una vez por día en este aparato.
  const hoyISO = new Date().toLocaleDateString('sv');
  function decirUnaVez(cual, texto) {
    const dichos = guardado.leer('clip', {});
    if (dichos[cual] === hoyISO) return;
    dichos[cual] = hoyISO;
    guardado.poner('clip', dichos);
    decir(typeof texto === 'function' ? texto() : texto);
  }
  $('clip-x').addEventListener('click', () => { clip.hidden = true; clearTimeout(relojClip); });
  {
    // Si te quedás un minuto sin tocar nada, se asoma.
    const ocio = ['¿Seguís ahí? Yo estoy acá desde 1997.', 'Parece que querés elegir una peli. ¿Te ayudo? (No puedo. Para eso está el Random.)',
      'Dato: ↑ ↑ ↓ ↓ ← → ← → B A.', 'Hacé clic en el logo cinco veces. Rápido.', 'Antes interrumpía monografías. Ahora interrumpo maratones. Crecimiento personal.'];
    let reloj;
    const despertar = () => {
      clearTimeout(reloj);
      reloj = setTimeout(() => {
        if (document.hidden || document.querySelector('dialog[open]')) { despertar(); return; }
        decirUnaVez('ocio', () => ocio[azar(ocio.length)]);
      }, 60000);
    };
    for (const ev of ['pointermove', 'keydown', 'scroll', 'touchstart']) addEventListener(ev, despertar, { passive: true });
    despertar();
  }

  // ---------- huevos de pascua, como en nano's internet
  {
    const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    const palabras = {
      shrek: () => { const n = H && H.veces.get('shrek 2|2004'); return n > 1 ? 'Shrek 2 ya va ' + n + ' veces en el diario. Dale, una más.' : 'Shrek es amor, Shrek es vida.'; },
      office: () => 'The Office, otra vez. No es una peli, pero quién soy yo para frenarte.',
      chucky: () => 'I like to be hugged.',
    };
    let paso = 0, escrito = '';
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      paso = k === KONAMI[paso] ? paso + 1 : k === KONAMI[0] ? 1 : 0;
      if (paso === KONAMI.length) {
        paso = 0;
        const crt = document.documentElement.classList.toggle('crt');
        son('crt');
        decir(crt ? 'MODO CRT ACTIVADO. 640×480, 60 Hz, dolor de cabeza incluido.' : 'Modo CRT apagado. Tus ojos agradecen.');
      }
      if (e.key.length !== 1) return;
      escrito = (escrito + k).slice(-10);
      for (const [palabra, frase] of Object.entries(palabras)) if (escrito.endsWith(palabra)) { escrito = ''; decir(frase()); }
    });
    // Cinco clics rápidos en el logo: videoclub.exe dejó de funcionar.
    let clics = 0, ultimo = 0;
    $('logo').addEventListener('click', () => {
      const t = Date.now();
      clics = t - ultimo < 700 ? clics + 1 : 1;
      ultimo = t;
      if (clics >= 5) { clics = 0; $('dlg-error').showModal(); }
    });
    $('e-enviar').addEventListener('click', () => { $('dlg-error').close(); decir('Informe enviado a nadie. El de verdad pasó en 2003, la noche antes de una entrega.'); });
  }

  // ---------- felicitaciones.exe: lo que cargaste en Letterboxd desde la última actualización
  {
    const festejos = (D.festejos || []).filter(f => f && f.t);
    const idDe = f => clave(f.t, f.y) + '|' + (f.d || '');
    const iso = x => x.toLocaleDateString('sv');
    const cuando = d => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return '';
      const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
      return d === hoyISO ? 'hoy' : d === iso(ayer) ? 'ayer' : 'el ' + +d.slice(8, 10) + ' de ' + MESES[+d.slice(5, 7) - 1];
    };
    const dlgF = $('dlg-festejo');
    let cola = [], n = 0;
    function pintarFestejo() {
      const f = cola[n], k = clave(f.t, f.y);
      const veces = D.diario.filter(x => clave(x.t, x.y) === k).length;
      $('f-barra').textContent = 'felicitaciones.exe' + (cola.length > 1 ? ' · ' + (n + 1) + ' de ' + cola.length : '');
      $('f-ante').textContent = f.rw ? (veces > 1 ? 'Otra vez. Ya van ' + veces : 'Otra vez') : f.wl ? 'Una menos en la lista' : 'Esta ni estaba en la lista';
      $('f-titulo').textContent = f.t;
      llenarPoster($('f-poster'), f, 230, 345, true);
      const ficha = $('f-ficha');
      ficha.replaceChildren();
      const sumar = (...cosas) => { if (ficha.childNodes.length) ficha.append(' · '); ficha.append(...cosas); };
      if (f.y) sumar(el('span', 'anio', f.y));
      if (cuando(f.d)) sumar('la viste ' + cuando(f.d));
      if (f.l) sumar(el('span', 'like', '♥'));
      // La nota que le pusiste, bien grande.
      const nota = $('f-nota');
      if (f.r) nota.replaceChildren('tu nota', el('b', 'estrellas', estrellas(f.r)), String(f.r).replace('.', ',') + ' de 5');
      else nota.replaceChildren('todavía sin nota');
      loQueSeDijo(f, $('f-veredicto'), $('f-de'));
      const quedan = $('f-quedan');
      quedan.replaceChildren();
      // Desde cuándo estaba anotada y cuánto esperó.
      if (f.wl && /^\d{4}-\d{2}-\d{2}$/.test(f.a || '')) {
        const dias = Math.round((new Date(f.d + 'T12:00:00') - new Date(f.a + 'T12:00:00')) / 864e5);
        const meses = Math.round(dias / 30.44);
        const espero = !(dias >= 0) ? '' : dias === 0 ? ' La viste ese mismo día.'
          : dias < 60 ? ' Esperó ' + dias + (dias === 1 ? ' día.' : ' días.')
          : meses < 24 ? ' Esperó ' + meses + ' meses.'
          : ' Esperó ' + Math.floor(meses / 12) + ' años' + (meses % 12 ? ' y ' + meses % 12 + (meses % 12 === 1 ? ' mes' : ' meses') : '') + '.';
        quedan.append('La anotaste el ' + +f.a.slice(8, 10) + ' de ' + MESES[+f.a.slice(5, 7) - 1] + ' de ' + f.a.slice(0, 4) + '.' + espero, el('br'));
      }
      quedan.append(f.wl && !f.rw ? 'Quedan ' : 'La lista sigue en ', el('b', '', String(D.watchlist.length).padStart(6, '0')), f.wl && !f.rw ? ' por ver.' : '.');
      const anio = (f.d || '').slice(0, 4);
      const delAnio = anio && D.diario.filter(x => (x.d || '').slice(0, 4) === anio && x.d <= f.d).length;
      if (delAnio > 1) quedan.append(el('br'), 'Es la nº ' + delAnio + ' de ' + anio + '.');
      // Datos curiosos de la película (no de tus listas): los trae actualizar.py de TMDB, Wikidata y Wikipedia,
      // ordenados del más llamativo al menos. Hasta seis, para que el cartel no se haga eterno.
      const curiosos = CURIOSOS[k] || {};
      const datos = (Array.isArray(curiosos.d) ? curiosos.d : []).filter(x => typeof x === 'string' && x).slice(0, 6);
      $('f-datos').replaceChildren(...datos.map(x => el('li', '', x)));
      const fuente = $('f-fuente');
      fuente.replaceChildren('datos de tmdb y wikidata');
      if (/^https:\/\/es\.wikipedia\.org\/wiki\//.test(curiosos.w || '')) {   // si hay texto de Wikipedia, va el enlace al artículo
        const a = el('a', '', 'wikipedia');
        a.href = curiosos.w; a.target = '_blank'; a.rel = 'noopener';
        fuente.append(' · anécdotas de ', a, ' (cc by-sa)');
      }
      $('f-curiosos').hidden = !datos.length;
      $('f-link').href = enlace(f);
      rotular($('f-ok'), n < cola.length - 1 ? 'play' : 'tilde', n < cola.length - 1 ? 'Siguiente' : 'Buenísimo');
    }
    function abrirFestejo(lista) {
      if (!lista.length) return;
      cola = lista; n = 0;
      pintarFestejo();
      if (!dlgF.open) dlgF.showModal();
      const hechos = new Set(guardado.leer('festejados', []));
      for (const f of lista) hechos.add(idDe(f));
      guardado.poner('festejados', [...hechos].slice(-80));
      $('f-ok').focus({ preventScroll: true });
      if (!quieto) setTimeout(() => { if (dlgF.open) confeti($('f-poster'), $('f-confeti')); }, 380);
    }
    $('f-ok').addEventListener('click', () => {
      if (n < cola.length - 1) { n++; pintarFestejo(); son('papelitos'); if (!quieto) confeti($('f-poster'), $('f-confeti')); }
      else dlgF.close();
    });
    $('f-random').addEventListener('click', () => { dlgF.close(); preparar('lista'); });

    // Lo último que cargaste en Letterboxd queda destacado en la portada, con las anteriores al lado.
    const ult = D.diario.find(x => x.d) || D.vistas[0];
    if (ult) {
      const k = clave(ult.t, ult.y);
      const ficha = D.vistas.find(v => clave(v.t, v.y) === k) || {};
      const p = { ...ficha, ...ult, r: ult.r || ficha.r };   // del diario: fecha y nota; de las vistas: reseña y ♥
      const dias = /^\d{4}-\d{2}-\d{2}$/.test(p.d || '') ? Math.round((HOY - new Date(p.d + 'T12:00:00')) / 864e5) : 0;
      // Es el comprobante de devolución del videoclub: número (las entradas del diario), sello y recargo.
      $('uv-cab').textContent = 'comprobante n.º ' + String(D.diario.length).padStart(6, '0') + ' · socio n.º 0001';
      $('uv-cuando').textContent = (cuando(p.d) ? 'la viste ' + cuando(p.d) : 'la última que cargaste') + (p.rw ? ' · otra vez' : '');
      $('uv-pie').textContent = dias >= 10 ? 'recargo por atraso: ' + dias + ' días sin cargar nada. zafaste, acá no se cobra.'
        : 'recargo por atraso: $ 0,00 · gracias por rebobinar';
      $('uv-sello').replaceChildren(p.rw ? 'Reincidente' : 'Devuelta',
        el('small', '', /^\d{4}-\d{2}-\d{2}$/.test(p.d || '') ? p.d.slice(8) + '.' + p.d.slice(5, 7) + '.' + p.d.slice(2, 4) : 'sin fecha'));
      $('uv-titulo').textContent = p.t;
      $('uv-poster').href = $('uv-link').href = enlace(p);
      llenarPoster($('uv-poster'), p, 230, 345, true);
      const nota = $('uv-nota');
      if (p.r) nota.replaceChildren(el('b', 'estrellas', estrellas(p.r)), String(p.r).replace('.', ',') + ' de 5');
      else nota.replaceChildren('todavía sin nota');
      if (p.y) nota.append(' · ' + p.y);
      if (p.l) nota.append(' · ', el('span', 'like', '♥'));
      loQueSeDijo(p, $('uv-dijo'), $('uv-de'));
      const suyos = festejos.filter(f => clave(f.t, f.y) === k);
      $('uv-festejo').hidden = !suyos.length;
      $('uv-festejo').addEventListener('click', () => abrirFestejo(suyos.slice(0, 1)));
      // Las cinco anteriores del diario, sin repetir película.
      const antes = [], ya = new Set([k]);
      for (const e of D.diario) {
        const ke = clave(e.t, e.y);
        if (ya.has(ke)) continue;
        ya.add(ke);
        antes.push(e);
        if (antes.length === 5) break;
      }
      $('uv-antes').replaceChildren(...antes.map(e => {
        const a = el('a'), caja = el('div', 'poster estuche');
        a.href = enlace(e); a.target = '_blank'; a.rel = 'noopener';
        a.title = e.t + (cuando(e.d) ? ' · ' + cuando(e.d) : '');
        a.setAttribute('aria-label', e.t + (e.r ? ', ' + String(e.r).replace('.', ',') + ' de 5' : ''));
        llenarPoster(caja, e, 230, 345);
        a.append(caja, el('span', 'estrellas', estrellas(e.r)));
        return a;
      }));
      $('uv-antes-caja').hidden = !antes.length;
      $('uv').hidden = false;
    }

    if (festejos.length) {
      // Sale solo una vez por aparato, y solo si la carga es de estos días.
      const hechos = new Set(guardado.leer('festejados', []));
      const forzar = /[?&]festejo\b/.test(location.search);
      const nuevos = festejos.filter(x => forzar || (!hechos.has(idDe(x)) && Date.now() - new Date(x.c) < 5 * 864e5)).slice(0, 5);
      if (nuevos.length) setTimeout(() => { if (!document.querySelector('dialog[open]')) abrirFestejo(nuevos); }, 700);
    }
  }

  // ---------- recuerdos: lo que pasó un día como hoy, sacado de las fechas de tu Letterboxd
  // Sale solo una vez por día (una foto vieja, abajo a la derecha) y después queda el botón "recuerdos" arriba.
  // Para probar: ?recuerdo lo abre siempre y ?hoy=2026-06-07 simula otra fecha.
  {
    const esFecha = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
    const iso = x => x.toLocaleDateString('sv');
    const dia = d => new Date(d + 'T12:00:00');
    const hoy = iso(HOY), anio = HOY.getFullYear(), md = hoy.slice(5);
    const largo = d => +d.slice(8) + ' de ' + MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4);
    const conDia = d => DIAS[dia(d).getDay()] + ' ' + largo(d);
    const hace = n => n === 1 ? 'hace un año' : 'hace ' + n + ' años';
    const sello = d => d.slice(8) + ' ' + d.slice(5, 7) + ' ’' + d.slice(2, 4);   // como la fecha naranja de las fotos viejas
    const nota = p => p.r ? [el('span', 'estrellas', estrellas(p.r))] : ['sin nota'];
    // Todo lo visto con fecha: las vistas (desde que abriste la cuenta) más el diario, que suma las repetidas.
    const fichas = new Map(D.vistas.map(p => [clave(p.t, p.y), p]));
    const visto = new Map();
    for (const p of D.vistas) if (esFecha(p.d)) visto.set(clave(p.t, p.y) + '|' + p.d, p);
    for (const p of D.diario) if (esFecha(p.d)) {
      const k = clave(p.t, p.y), f = fichas.get(k) || {};
      visto.set(k + '|' + p.d, { ...f, ...p, r: p.r || f.r });
    }
    const todo = [...visto.values()].filter(p => p.d < hoy).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
    const porDia = new Map();
    for (const p of todo) { if (!porDia.has(p.d)) porDia.set(p.d, []); porDia.get(p.d).push(p); }
    const despues = d => todo.filter(p => p.d > d).length;
    const alta = D.vistas.map(p => p.d).filter(esFecha).sort()[0];   // el día que abriste la cuenta: la primera carga
    // Un día con muchas cargadas juntas no es una función: es una tarde pasando en limpio lo ya visto.
    const SAQUE = 6;
    const valor = p => (p.x ? 10 : 0) + (p.r || 0) + (p.l ? 1 : 0);
    const mejores = lista => [...lista].sort((a, b) => valor(b) - valor(a));
    const semillaHoy = semilla(hoy);

    const recuerdos = [], usadas = new Set();
    const sumar = r => {
      const k = clave(r.p.t, r.p.y);
      if (usadas.has(k) || recuerdos.length >= 6) return false;
      usadas.add(k); recuerdos.push(r);
      return true;
    };
    const deVista = (p, ante) => ({
      p, ante, sello: sello(p.d), verbo: p.rw ? 'volviste a ver' : 'viste',
      mas: [conDia(p.d), ...nota(p), ...(p.l ? [el('span', 'like', '♥')] : [])],
      pie: despues(p.d) ? 'Desde entonces viste ' + nf.format(despues(p.d)) + ' más.' : '',
      cita: p.x || '',
    });

    // 1. Un día como hoy: lo que viste en esta misma fecha, de más cerca a más lejos.
    const primerAnio = todo.length ? +todo[0].d.slice(0, 4) : anio;
    for (let y = anio - 1; y >= primerAnio; y--) {
      const d = y + '-' + md, lista = porDia.get(d) || [];
      if (lista.length >= SAQUE) {
        const p = mejores(lista)[0];
        sumar({ p, sello: sello(d), ante: 'Un día como hoy, ' + hace(anio - y), verbo: 'cargaste ' + lista.length + ' pelis de un saque. Una fue',
          mas: [conDia(d), ...nota(p)], pie: d === alta ? 'Ese día abriste la cuenta.' : 'Tarde de pasar en limpio.', cita: '' });
      } else for (const p of mejores(lista).slice(0, 2)) sumar(deVista(p, 'Un día como hoy, ' + hace(anio - y)));
    }
    const hayDeHoy = recuerdos.length > 0;

    // 2. Lo que anotaste en la lista en esta fecha y sigue esperando.
    {
      const porAnio = new Map();
      for (const p of D.watchlist) if (esFecha(p.a) && p.a.slice(5) === md && p.a < hoy) {
        if (!porAnio.has(p.a)) porAnio.set(p.a, []);
        porAnio.get(p.a).push(p);
      }
      let puestas = 0;
      for (const [d, lista] of [...porAnio.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1)) {
        if (puestas >= 2) break;
        const p = lista[semillaHoy % lista.length], n = anio - +d.slice(0, 4);
        const varias = lista.length > 1;
        if (sumar({ p, sello: sello(d), ante: 'Un día como hoy, ' + hace(n),
          verbo: varias ? 'anotaste ' + lista.length + ' pelis que todavía no viste. Una es' : 'anotaste',
          mas: [conDia(d)], pie: varias ? 'Siguen todas esperando turno.' : 'Sigue esperando turno en tu lista.', cita: '' })) puestas++;
      }
    }

    // 3. Si hoy no hay nada, lo de estos días (tres para atrás y tres para adelante) en otros años.
    if (!hayDeHoy) {
      const cerca = [];
      for (let y = anio - 1; y >= primerAnio; y--) for (const corre of [-3, -2, -1, 1, 2, 3]) {
        const x = new Date(y, HOY.getMonth(), HOY.getDate() + corre, 12);
        const lista = porDia.get(iso(x)) || [];
        if (lista.length && lista.length < SAQUE) cerca.push(...lista);
      }
      for (const p of mejores(cerca).slice(0, 2)) sumar(deVista(p, 'Por estos días, ' + hace(anio - +p.d.slice(0, 4))));
    }

    // 4. Días redondos: hace exactamente 100, 500, 1.000...
    for (const n of [100, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000]) {
      const x = new Date(HOY); x.setDate(x.getDate() - n);
      const lista = porDia.get(iso(x)) || [];
      if (lista.length && lista.length < SAQUE && sumar(deVista(mejores(lista)[0], 'Hace exactamente ' + nf.format(n) + ' días'))) break;
    }

    // 5. Y para cerrar, un dato: va uno por día, siempre el mismo ese día.
    {
      const datos = [];
      const cumple = D.vistas.filter(p => p.y && p.r >= 4 && [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100].includes(anio - p.y));
      if (cumple.length) {
        const p = cumple[semillaHoy % cumple.length];
        datos.push({ p, sello: String(p.y), ante: 'Este año cumple ' + (anio - p.y) + ' años', verbo: '', mas: ['salió en ' + p.y, ...nota(p)],
          pie: esFecha(p.d) ? 'La viste el ' + largo(p.d) + '.' : '', cita: p.x || '' });
      }
      const enOrden = D.vistas.filter(p => esFecha(p.d)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
      const cientos = Math.floor(enOrden.length / 100);
      if (cientos >= 2) {
        const m = (2 + semillaHoy % (cientos - 1)) * 100, p = enOrden[m - 1];
        datos.push({ p, sello: sello(p.d), ante: 'La n.º ' + nf.format(m) + ' que marcaste como vista', verbo: 'fue', mas: [conDia(p.d), ...nota(p)],
          pie: 'Ya vas ' + nf.format(D.totales.vistas ?? D.vistas.length) + '.', cita: p.x || '' });
      }
      const corte = (anio - 1) + '-' + md;
      const antes = todo.filter(p => p.d.slice(0, 4) === String(anio - 1) && p.d <= corte), ahora = todo.filter(p => p.d.slice(0, 4) === String(anio));
      if (antes.length && ahora.length) {
        const p = antes[antes.length - 1], dif = ahora.length - antes.length;
        datos.push({ p, sello: sello(p.d), ante: 'A esta altura del año pasado',
          verbo: 'llevabas ' + antes.length + ' pelis y este año vas ' + ahora.length + '. La última de aquel entonces era',
          mas: [conDia(p.d), ...nota(p)], pie: dif > 0 ? 'Venís ' + dif + ' arriba.' : dif < 0 ? 'Venís ' + (-dif) + ' abajo.' : 'Venís igualito.', cita: '' });
      }
      for (let i = 0; i < datos.length; i++) if (sumar(datos[(semillaHoy + i) % datos.length])) break;
    }

    const caja = $('recuerdo'), boton = $('recuerdos');
    if (recuerdos.length) {
      let n = 0;
      const pintar = () => {
        const r = recuerdos[n];
        $('rc-n').textContent = recuerdos.length > 1 ? (n + 1) + ' de ' + recuerdos.length : '';
        llenarPoster($('rc-poster'), r.p, 230, 345, true);
        $('rc-foto').href = enlace(r.p);
        $('rc-foto').title = r.p.t + ' en Letterboxd';
        $('rc-sello').textContent = r.sello;
        $('rc-ante').textContent = r.ante;
        $('rc-titulo').replaceChildren(r.verbo ? r.verbo + ' ' : '', el('b', '', r.p.t));
        const mas = $('rc-mas');
        mas.replaceChildren();
        for (const x of r.mas) { if (mas.childNodes.length) mas.append(' · '); mas.append(x); }
        $('rc-pie').textContent = r.pie;
        $('rc-pie').hidden = !r.pie;
        const cita = r.cita.length > 150 ? r.cita.slice(0, 147).replace(/\s+\S*$/, '') + '…' : r.cita;
        $('rc-cita').textContent = cita ? '«' + cita + '»' : '';
        $('rc-cita').hidden = !cita;
        $('rc-otro').hidden = recuerdos.length < 2;
        caja.style.setProperty('--giro', ((semilla(r.p.t) % 7) - 3) * 0.8 + 'deg');
        caja.classList.remove('cambia'); void caja.offsetWidth; caja.classList.add('cambia');
      };
      const marcar = () => guardado.poner('recuerdo', hoy);
      // La polaroid es un pop up: flota abajo a la derecha, sobre la página.
      let sola = false;   // salió sin que la pidas: en ese caso también se va sola
      const mostrar = () => { n = 0; pintar(); caja.classList.remove('cambia'); caja.hidden = false; boton.setAttribute('aria-expanded', 'true'); son('recuerdo'); };
      const cerrar = () => { caja.hidden = true; sola = false; boton.setAttribute('aria-expanded', 'false'); marcar(); };
      caja.addEventListener('click', () => { sola = false; });   // si la tocás, se queda hasta que la cierres
      rotular(boton, 'calendario', 'recuerdos: ' + recuerdos.length);
      boton.title = 'Lo que pasó un día como hoy';
      boton.setAttribute('aria-expanded', 'false');
      boton.hidden = false;
      boton.addEventListener('click', () => { if (caja.hidden) mostrar(); else cerrar(); });
      $('rc-x').addEventListener('click', cerrar);
      $('rc-otro').addEventListener('click', () => { n = (n + 1) % recuerdos.length; pintar(); son('foto', n); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !caja.hidden && !document.querySelector('dialog[open]')) cerrar(); });
      if (/[?&]recuerdo\b/.test(location.search) || guardado.leer('recuerdo', '') !== hoy) {
        // Espera a que termine la entrada de la página. De a una cosa por visita: si hay una ventana abierta
        // (un festejo, el Random), el recuerdo queda para la próxima vez que entres.
        // No te sigue por la página: a los 12 segundos se guarda sola, y también si bajás. Queda en el botón de ajustes.
        const irse = () => {
          if (!sola || caja.hidden) return;
          if (caja.matches(':hover, :focus-within')) { setTimeout(irse, 4000); return; }
          cerrar();
        };
        const alBajar = () => {
          if (scrollY < innerHeight * 0.5) return;
          removeEventListener('scroll', alBajar);
          irse();
        };
        setTimeout(() => {
          if (document.querySelector('dialog[open]')) return;
          mostrar();
          sola = true;
          setTimeout(() => { if (!caja.hidden) marcar(); }, 4000);
          setTimeout(irse, 12000);
          addEventListener('scroll', alBajar, { passive: true });
        }, 2900);
      }
    }
  }

  // ---------- el resumen del año: tu año en el videoclub, sacado del diario. Durante enero muestra el año que terminó.
  {
    const enero = HOY.getMonth() === 0;
    const A = HOY.getFullYear() - (enero ? 1 : 0);
    const esFecha = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
    const hoyIso = HOY.toLocaleDateString('sv');
    const del = D.diario.filter(p => esFecha(p.d) && +p.d.slice(0, 4) === A && p.d <= hoyIso);
    if (del.length >= 10) {
      const dia = d => new Date(d + 'T12:00:00');
      const fecha = d => +d.slice(8) + ' de ' + MESES[+d.slice(5, 7) - 1];
      const contar = (arr, f) => { const c = new Map(); for (const x of arr) { const k = f(x); c.set(k, (c.get(k) || 0) + 1); } return c; };
      const deMayor = m => [...m.entries()].sort((a, b) => b[1] - a[1]);
      const meses = Array(12).fill(0);
      for (const p of del) meses[+p.d.slice(5, 7) - 1]++;
      const mesTope = meses.indexOf(Math.max(...meses));
      const diaTope = deMayor(contar(del, p => dia(p.d).getDay()))[0][0];
      const [maraton, enUnDia] = deMayor(contar(del, p => p.d))[0];
      const unicos = [...new Set(del.map(p => p.d))].sort();
      let racha = 1, desde = unicos[0], corrida = 1, inicio = unicos[0];
      for (let i = 1; i < unicos.length; i++) {
        if (Math.round((dia(unicos[i]) - dia(unicos[i - 1])) / 864e5) === 1) corrida++; else { corrida = 1; inicio = unicos[i]; }
        if (corrida > racha) { racha = corrida; desde = inicio; }
      }
      // Una ficha por película: si la viste dos veces en el año, vale la última nota.
      const porPeli = new Map();
      for (const p of [...del].sort((a, b) => a.d < b.d ? -1 : 1)) porPeli.set(clave(p.t, p.y), p);
      const pelis = [...porPeli.values()];
      const conNota = pelis.filter(p => p.r);
      const promedio = conNota.length ? conNota.reduce((a, p) => a + p.r, 0) / conNota.length : 0;
      const reciente = (a, b) => a.d < b.d ? 1 : -1;
      const mejores = [...conNota].sort((a, b) => b.r - a.r || reciente(a, b)).slice(0, 5);
      const peores = [...conNota].sort((a, b) => a.r - b.r || reciente(a, b)).filter(p => !mejores.includes(p)).slice(0, 5);
      const repes = del.filter(p => p.rw).length;
      const estrenos = pelis.filter(p => p.y === A).length;
      const vieja = pelis.filter(p => p.y).reduce((a, p) => !a || p.y < a.y ? p : a, null);
      const decada = deMayor(contar(pelis.filter(p => p.y), p => Math.floor(p.y / 10) * 10))[0];
      const G = (D.anio || {}).g || {};
      const generos = deMayor(contar(pelis.flatMap(p => (G[clave(p.t, p.y)] || []).filter(g => GENEROS[g])), g => g)).slice(0, 5);
      const conGenero = pelis.filter(p => (G[clave(p.t, p.y)] || []).length).length;
      const corazones = D.vistas.filter(p => p.l && esFecha(p.d) && +p.d.slice(0, 4) === A).length;
      const antes = D.diario.filter(p => esFecha(p.d) && +p.d.slice(0, 4) === A - 1 && (enero || p.d.slice(5) <= hoyIso.slice(5))).length;

      // ---- datos curiosos: todo sale del diario, no hace falta pedir nada más
      const coma = (n, d = 1) => n.toFixed(d).replace('.', ',');
      const finAnio = enero ? A + '-12-31' : hoyIso;
      const diasCorridos = Math.round((dia(finAnio) - dia(A + '-01-01')) / 864e5) + 1;
      const diasDelAnio = Math.round((dia(A + '-12-31') - dia(A + '-01-01')) / 864e5) + 1;
      let sequia = 0, sequiaDesde = '';
      for (let i = 1; i < unicos.length; i++) {
        const hueco = Math.round((dia(unicos[i]) - dia(unicos[i - 1])) / 864e5) - 1;
        if (hueco > sequia) { sequia = hueco; sequiaDesde = unicos[i - 1]; }
      }
      const porDiaSemana = Array(7).fill(0);
      for (const p of del) porDiaSemana[dia(p.d).getDay()]++;
      const diaFlojo = porDiaSemana.indexOf(Math.min(...porDiaSemana));
      const finde = porDiaSemana[5] + porDiaSemana[6] + porDiaSemana[0];
      const dobles = [...contar(del, p => p.d).values()].filter(n => n >= 2).length;
      const viernes13 = del.filter(p => { const x = dia(p.d); return x.getDate() === 13 && x.getDay() === 5; });
      const notaModa = conNota.length ? deMayor(contar(conNota, p => p.r))[0] : null;
      const bodrios = conNota.filter(p => p.r <= 1.5).length;
      const sinNota = pelis.length - conNota.length;
      const masVista = deMayor(contar(del, p => clave(p.t, p.y)))[0];
      const peliMasVista = masVista && masVista[1] > 1 ? porPeli.get(masVista[0]) : null;
      const conAnio = pelis.filter(p => p.y);
      const anioMedio = conAnio.length ? Math.round(conAnio.reduce((a, p) => a + p.y, 0) / conAnio.length) : 0;
      const largo = pelis.reduce((a, p) => !a || p.t.length > a.t.length ? p : a, null);
      const corto = pelis.reduce((a, p) => !a || p.t.length < a.t.length ? p : a, null);
      const secuelas = pelis.filter(p => /\s(?:[2-9]|1\d)(?=$|:|\s)|\b(?:II|III|IV|Part|Parte|Chapter|Vol)\b/.test(p.t)).length;
      const VACIAS = new Set('the and for with from that this part una uno las los del con por para que como into your what when'.split(' '));
      const palabra = deMayor(contar(pelis.flatMap(p => [...new Set(p.t.toLowerCase().split(/[^a-záéíóúñü]+/).filter(w => w.length > 3 && !VACIAS.has(w)))]), w => w))[0];
      // Con qué mes y con qué género fuiste más generoso y más duro (solo donde hay varias notas para comparar).
      const promedios = (grupos, minimo) => [...grupos.entries()].filter(([, l]) => l.length >= minimo)
        .map(([k, l]) => [k, l.reduce((a, r) => a + r, 0) / l.length]).sort((a, b) => b[1] - a[1]);
      const agrupar = pares => { const m = new Map(); for (const [k, r] of pares) { if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
      const notasMes = promedios(agrupar(del.filter(p => p.r).map(p => [+p.d.slice(5, 7) - 1, p.r])), 4);
      const notasGenero = promedios(agrupar(conNota.flatMap(p => (G[clave(p.t, p.y)] || []).filter(g => GENEROS[g]).map(g => [g, p.r]))), 5);
      const tibios = D.vistas.filter(p => p.l && p.r && p.r < 3 && esFecha(p.d) && +p.d.slice(0, 4) === A).length;
      const primera = [...del].sort((a, b) => a.d < b.d ? -1 : 1)[0];

      const caja = $('an-caja');
      const titulo = t => el('h3', '', t);
      const linea = (rotulo, valor) => { const f = el('div', 'an-linea'); f.append(el('span', '', rotulo), el('i'), el('b', '', valor)); return f; };
      const mini = p => {
        const a = el('a', 'an-peli'), c = el('div', 'poster estuche');
        a.href = enlace(p); a.target = '_blank'; a.rel = 'noopener';
        llenarPoster(c, p, 230, 345, true);   // Letterboxd solo sirve algunos tamaños; este es el de las tarjetas
        a.append(c, el('span', 'estrellas', estrellas(p.r)), el('small', '', p.t));
        return a;
      };
      const fila = lista => { const f = el('div', 'an-fila'); f.append(...lista.map(mini)); return f; };
      function pintar() {
        const h = el('h2', 'cartel', 'Tu ' + A + ' en el videoclub');
        h.id = 'an-titulo';
        const numeros = el('div', 'an-numeros');
        for (const [n, t] of [[nf.format(del.length), 'pelis en el diario'], ['★ ' + promedio.toFixed(1).replace('.', ','), 'les pusiste en promedio'],
          [nf.format(conNota.filter(p => p.r === 5).length), 'con cinco estrellas']]) {
          const c = el('div');
          c.append(el('b', 'cartel', n), el('span', '', t));
          numeros.append(c);
        }
        const barras = el('div', 'an-meses'), max = Math.max(...meses);
        barras.setAttribute('role', 'img');
        barras.setAttribute('aria-label', 'Pelis por mes: ' + meses.map((n, i) => MESES[i] + ' ' + n).join(', ') + '.');
        meses.forEach((n, i) => {
          const c = el('div', i === mesTope ? 'tope' : ''), b = el('i');
          b.style.height = Math.round(96 * n / max) + 'px';
          c.append(el('small', '', n ? String(n) : ''), b, el('span', '', MESES[i].slice(0, 3)));
          barras.append(c);
        });
        const lineas = el('div', 'an-lineas');
        lineas.append(
          linea('Mes récord', MESES[mesTope] + ', con ' + meses[mesTope]),
          linea('Día preferido', DIAS[diaTope]),
          ...(racha > 1 ? [linea('Racha más larga', racha + ' días seguidos, desde el ' + fecha(desde))] : []),
          ...(enUnDia > 2 ? [linea('Maratón', enUnDia + ' en un día, el ' + fecha(maraton))] : []),
          linea('Estrenos de ' + A, nf.format(estrenos)),
          ...(vieja ? [linea('La más vieja', vieja.t + ' (' + vieja.y + ')')] : []),
          ...(decada ? [linea('Década más visitada', 'los ' + decada[0])] : []),
          ...(repes ? [linea('Repetidas', nf.format(repes))] : []),
          ...(corazones ? [linea('Con ♥', nf.format(corazones))] : []),
          linea(enero ? 'En ' + (A - 1) + ' fueron' : 'A esta altura de ' + (A - 1), nf.format(antes)));
        const partes = [
          el('p', 'an-cab', apodo + '’s videoclub · resumen de cuenta · socio n.º 0001'), h,
          el('p', 'an-baja', enero ? 'Del 1 de enero al 31 de diciembre.' : 'Del 1 de enero al ' + fecha(hoyIso) + '. El año todavía no cerró.'),
          numeros, titulo('Alquileres por mes'), barras, titulo('El detalle'), lineas];
        const curiosos = el('div', 'an-lineas');
        const si = (cond, rotulo, valor) => { if (cond) curiosos.append(linea(rotulo, valor)); };
        si(true, 'Ritmo', 'una peli cada ' + coma(diasCorridos / del.length) + ' días');
        si(!enero && diasCorridos > 30, 'Si seguís así, cerrás el año con', nf.format(Math.round(del.length / diasCorridos * diasDelAnio)));
        si(true, 'Días con peli', unicos.length + ' de ' + diasCorridos);
        si(sequia > 6, 'La sequía', sequia + ' días sin ver nada, desde el ' + fecha(sequiaDesde));
        si(dobles > 0, 'Doble programa', dobles === 1 ? '1 día con dos o más' : dobles + ' días con dos o más');
        si(true, 'De viernes a domingo', Math.round(100 * finde / del.length) + ' % de lo que viste');
        si(porDiaSemana[diaFlojo] < porDiaSemana[diaTope], 'El día que menos', DIAS[diaFlojo] + ', con ' + porDiaSemana[diaFlojo]);
        si(viernes13.length > 0, 'En viernes 13', viernes13.length === 1 ? viernes13[0].t : viernes13.length + ' pelis');
        si(primera, 'La primera del año', primera && primera.t + ', el ' + fecha(primera.d));
        si(notaModa, 'Tu nota de siempre', notaModa && estrellas(notaModa[0]) + ', ' + notaModa[1] + ' veces');
        si(bodrios > 0, 'Bodrios (★½ o menos)', nf.format(bodrios));
        si(sinNota > 0, 'Sin nota', nf.format(sinNota));
        si(tibios > 0, 'Con ♥ y menos de ★★★', nf.format(tibios));
        si(notasMes.length > 1, 'El mes más generoso', notasMes.length && MESES[notasMes[0][0]] + ', ★ ' + coma(notasMes[0][1]));
        si(notasMes.length > 1, 'El mes más exigente', notasMes.length && MESES[notasMes[notasMes.length - 1][0]] + ', ★ ' + coma(notasMes[notasMes.length - 1][1]));
        si(notasGenero.length > 1, 'El género que mejor puntuás', notasGenero.length && GENEROS[notasGenero[0][0]] + ', ★ ' + coma(notasGenero[0][1]));
        si(notasGenero.length > 1, 'El que peor', notasGenero.length && GENEROS[notasGenero[notasGenero.length - 1][0]] + ', ★ ' + coma(notasGenero[notasGenero.length - 1][1]));
        si(peliMasVista, 'La que más repetiste', peliMasVista && peliMasVista.t + ', ' + masVista[1] + ' veces');
        si(anioMedio, 'Año promedio de lo que viste', anioMedio + ' (hace ' + (A - anioMedio) + ' años)');
        si(vieja && vieja.y < A, 'De la más vieja a la más nueva', vieja && (A - vieja.y) + ' años de cine');
        si(secuelas > 0, 'Secuelas y partes', nf.format(secuelas));
        si(palabra && palabra[1] > 2, 'La palabra que más se repite en los títulos', palabra && '“' + palabra[0] + '”, ' + palabra[1] + ' veces');
        si(largo && corto && largo !== corto, 'El título más largo', largo && largo.t);
        si(largo && corto && largo !== corto, 'El más corto', corto && corto.t);
        if (curiosos.childElementCount) partes.push(titulo('Datos curiosos'), curiosos);
        if (generos.length) {
          const lista = el('div', 'an-generos');
          for (const [g, n] of generos) {
            const f = el('div', 'an-genero'), b = el('i');
            b.style.width = Math.max(3, Math.round(100 * n / generos[0][1])) + '%';
            f.append(el('span', '', GENEROS[g]), b, el('b', '', String(n)));
            lista.append(f);
          }
          partes.push(titulo('Lo que más alquilaste'), lista);
          if (conGenero < pelis.length) partes.push(el('p', 'an-nota', 'Los géneros salen de TMDB: encontré los de ' + conGenero + ' de las ' + pelis.length + ' pelis.'));
        }
        if (mejores.length) partes.push(titulo('Las que más te gustaron'), fila(mejores));
        if (peores.length) partes.push(titulo('Las que menos'), fila(peores));
        partes.push(el('p', 'an-pie', 'recargo por atraso: $ 0,00 · gracias por rebobinar'));
        caja.replaceChildren(...partes);
      }
      $('an-barra').textContent = 'resumen_' + A + '.exe';
      const abrir = () => { if (!caja.childElementCount) pintar(); $('dlg-anio').showModal(); caja.parentNode.scrollTop = 0; };
      const boton = el('button', 'salon-ir an-abrir', 'tu ' + A + ' →');
      boton.type = 'button';
      boton.addEventListener('click', abrir);
      $('resumen').append(' · ', boton);
      $('uv-anio').textContent = 'tu ' + A + ' en números →';
      $('uv-anio').hidden = false;
      $('uv-anio').addEventListener('click', abrir);
      if (/[?&]anio\b/.test(location.search)) abrir();   // para probar: ?anio lo abre de entrada
    }
  }

  // ---------- eventos
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-cerrar]')) d.close(); });
    // Cada ventana suena al abrirse y al cerrarse: el festejo con corneta, el error con su acorde.
    new MutationObserver(() => son(!d.open ? 'cerrar' : { 'dlg-festejo': 'festejo', 'dlg-error': 'error' }[d.id] || 'abrir')).observe(d, { attributes: true, attributeFilter: ['open'] });
  }
  // El resto de los clics: las cajas de las pelis hacen ruido a estuche, los filtros dan cada uno su nota
  // y cualquier otro botón o enlace, un clic de plástico. Si ya sonó algo por ese clic, no se pisa.
  document.addEventListener('click', e => {
    const n = e.target.closest ? e.target.closest('a, button, summary, select') : null;
    if (!n || n.id === 'sonido' || !window.SONIDO || window.SONIDO.reciente(60)) return;
    if (n.matches('.chip, #r-de button')) son('chip', semilla(n.textContent));
    else son(n.matches('a') && n.querySelector('.poster') ? 'estuche' : 'clic');
  });
  document.addEventListener('change', e => { if (e.target.matches('select, input[type=checkbox]')) son('chip', semilla(e.target.value || 'x')); });
  // Con mouse, además: los botones grandes hacen un roce al pasarles por arriba (como en los sitios
  // en Flash) y la guirnalda se toca como un xilofón. Las cajas de la estantería salen calladas.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('pointerover', e => {
      const n = e.target.closest ? e.target.closest('#random-hero, .pestanas button, .f-luces i') : null;
      if (!n || (e.relatedTarget && n.contains(e.relatedTarget))) return;
      if (n.matches('.f-luces i')) son('luz', [...n.parentNode.children].indexOf(n), FIESTA ? FIESTA.id : '');
      else son('roce');
    }, { passive: true });
  }
  $('abrir-ayuda').addEventListener('click', () => $('dlg-ayuda').showModal());
  // La ayuda habla de archivos de la compu: en la versión de internet (celular) no va.
  if (/^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) $('abrir-ayuda').hidden = true;
  // ---------- el archivo: la lista completa (por ver, vistas y diario) queda cerrada hasta que la pedís
  const barra = document.querySelector('.barra');
  const archivoCerrado = () => document.body.classList.contains('archivo-cerrado');
  $('carpetas').textContent = nf.format(D.watchlist.length + D.vistas.length) + ' pelis entre las que esperan y las que ya viste · elegí un pasillo:';
  function abrirArchivo(cual, llevar) {
    const cerrado = archivoCerrado();
    if (!cerrado && (!cual || cual === vista)) return;
    document.body.classList.remove('archivo-cerrado');
    son('pasillo');
    if (cual && cual !== vista) {
      vista = cual;
      llenarDecadas(); llenarOrden();
      dibujar();
    } else moverPildora();
    if (H && vista === 'vistas') decirUnaVez('vistas', 'Promedio ★ ' + H.promedio.toFixed(1).replace('.', ',') + '. Las que tienen reseña tuya la muestran abajo, en verde.');
    if (H && vista === 'diario') decirUnaVez('diario', 'El ' + H.finde + '% del diario cae sábado o domingo. El día más flojo es el ' + DIAS[H.diaFlojo] + '.');
    if (cerrado && llevar) barra.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    else if (!cerrado && barra.getBoundingClientRect().top <= 0) window.scrollTo({ top: barra.offsetTop });
  }
  function cerrarArchivo() {
    document.body.classList.add('archivo-cerrado');
    barra.classList.remove('abierta');
    $('ver-filtros').setAttribute('aria-expanded', 'false');
    barra.scrollIntoView({ behavior: 'auto', block: 'end' });
  }
  // El buscador de arriba (y la tecla /) abren la colección, te llevan a la barra y dejan el cursor en el campo.
  function irABuscar() {
    if (archivoCerrado()) abrirArchivo(vista);
    barra.scrollIntoView({ behavior: 'instant', block: 'start' });   // de un salto: si empezás a tipear en el camino, no queda a medio llegar
    buscar.focus({ preventScroll: true });
    buscar.select();
  }
  $('ir-buscar').addEventListener('click', irABuscar);
  addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    irABuscar();
  });
  // En el celular el Random flotante se guarda mientras el ticket grande está en pantalla.
  {
    const ticket = $('random-hero');
    let yAntes = scrollY;
    const verTicket = () => {
      const r = ticket.getBoundingClientRect();
      document.body.classList.toggle('ticket-a-la-vista', r.bottom > 0 && r.top < innerHeight);
      // "bajando": el Random flotante se achica al ícono mientras bajás y vuelve entero cuando subís.
      if (Math.abs(scrollY - yAntes) > 8) { document.body.classList.toggle('bajando', scrollY > yAntes && scrollY > 200); yAntes = scrollY; }
      // Con la colección abierta y ya lejos del principio, aparece la flecha para volver arriba.
      $('ir-arriba').hidden = archivoCerrado() || principal.getBoundingClientRect().top > -500;
      // En el celu los filtros abiertos se guardan solos cuando seguís bajando: pegados arriba tapaban media pantalla.
      if (barra.classList.contains('abierta') && celu.matches && Math.abs(scrollY - yFiltros) > 320) cerrarFiltros();
    };
    // Lo que no está en pantalla no se mueve: cada bloque pausa sus animaciones cuando sale de la vista.
    if ('IntersectionObserver' in window) {
      const vigia = new IntersectionObserver(es => { for (const e of es) e.target.classList.toggle('fuera', !e.isIntersecting); }, { rootMargin: '80px' });
      for (const n of document.querySelectorAll('.hero, #salon, .barra, footer, .f-cenefa')) vigia.observe(n);
    }
    const principal = document.querySelector('main'), celu = matchMedia('(max-width: 700px)');
    let yFiltros = 0;
    const cerrarFiltros = () => { barra.classList.remove('abierta'); $('ver-filtros').setAttribute('aria-expanded', 'false'); };
    $('ver-filtros').addEventListener('click', () => { yFiltros = scrollY; });
    $('ir-arriba').addEventListener('click', () => scrollTo({ top: 0, behavior: quieto ? 'auto' : 'smooth' }));
    // Cuánto sube la barra al pegarse en el celu: justo el alto de las pestañas, para que quede solo el buscador.
    const medirBarra = () => { if (!archivoCerrado()) barra.style.setProperty('--sube', Math.max(0, Math.round(buscar.getBoundingClientRect().top - barra.getBoundingClientRect().top - 8)) + 'px'); };
    addEventListener('resize', medirBarra);
    new MutationObserver(medirBarra).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    addEventListener('scroll', verTicket, { passive: true });
    addEventListener('resize', verTicket);
    verTicket();
  }
  document.querySelector('.pestanas').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) abrirArchivo(b.dataset.vista, true);
  });
  $('cerrar-archivo').addEventListener('click', cerrarArchivo);
  $('uv-diario').addEventListener('click', () => abrirArchivo('diario', true));
  $('ver-lista').addEventListener('click', () => abrirArchivo('watchlist', true));

  // ---------- recién anotadas: una sola fila con lo último que sumaste a la lista
  function pintarEstante() {
    const fila = $('recien');
    $('estante').hidden = !D.watchlist.length;
    if (!D.watchlist.length) return;
    $('ver-lista').textContent = 'ver las ' + nf.format(D.watchlist.length) + ' →';
    // Entran las que caben en una fila; solo se vuelve a armar si cambia cuántas caben.
    const columnas = Math.max(2, getComputedStyle(fila).gridTemplateColumns.split(' ').filter(s => /px$/.test(s)).length);
    const cuantas = Math.min(columnas <= 3 ? columnas * 2 : columnas, D.watchlist.length);   // en el celu, dos filas cortas
    if (fila.childElementCount === cuantas) return;
    fila.replaceChildren(...VISTAS.watchlist.datos.slice(0, cuantas).map((p, n) => tarjeta(p, n)));
  }
  let esperaEstante;
  addEventListener('resize', () => { clearTimeout(esperaEstante); esperaEstante = setTimeout(pintarEstante, 150); });
  pintarEstante();

  // ---------- cartelera: arriba, lo que hay hoy en los cines de Capital; abajo, lo que se estrena los dos jueves que vienen.
  // Si falta el dato de hoy (los cines no respondieron), queda como era antes: de jueves a domingo manda la semana
  // que arrancó ese jueves; de lunes a miércoles, el jueves que viene; y abajo el jueves siguiente.
  {
    const C = D.cartelera || {}, iso = x => x.toLocaleDateString('sv'), hoy = iso(HOY);
    const viejo = !/^\d{4}-\d{2}-\d{2}$/.test(C.actualizado || '') || (HOY - new Date(C.actualizado + 'T12:00:00')) / 864e5 > 21;
    const esteJueves = new Date(HOY); esteJueves.setDate(esteJueves.getDate() - (HOY.getDay() + 3) % 7);   // el jueves de esta semana de cine
    const desde = [4, 5, 6, 0].includes(HOY.getDay()) ? iso(esteJueves) : hoy;
    const semanas = viejo ? [] : (C.semanas || []).filter(s => s && /^\d{4}-\d{2}-\d{2}$/.test(s.jueves || '') && (s.pelis || []).length && s.jueves >= desde).slice(0, 2);
    const largo = d => +d.slice(8) + ' de ' + MESES[+d.slice(5, 7) - 1];
    const porId = new Map(D.watchlist.filter(p => p.id).map(p => [p.id, p]));
    const porTitulo = new Map();
    for (const v of D.vistas) { const k = v.t.toLowerCase(); porTitulo.set(k, porTitulo.has(k) ? null : v); }   // null: hay dos con ese título, no se arriesga
    const fichas = new Map(D.vistas.map(v => [clave(v.t, v.y), v]));
    // Dónde sacar entradas en Capital. De cada cine: cómo viene en los datos (p.en), el nombre, los barrios,
    // la forma que tiene que tener el dato y la dirección que se arma con él. Los datos los junta actualizar.py.
    const guiones = /^[a-z0-9-]{2,90}$/;
    const CINES = [
      ['cm', 'Cinemark · Hoyts', 'Palermo, Puerto Madero, Caballito, Abasto, Dot', guiones, x => 'https://www.cinemark.com.ar/pelicula/' + x],
      ['at', 'Atlas', 'Alcorta, Patio Bullrich, Caballito, Flores, Liniers', guiones, x => 'https://www.atlascines.com/pelicula/' + x],
      ['mx', 'Multiplex', 'Belgrano, Lavalle', guiones, x => 'https://multiplex.com.ar/peliculas/' + x],
      ['sh', 'Showcase', 'Belgrano', /^\d{1,7}\.\d{1,7}$/, x => 'https://entradas.todoshowcase.com/showcase/pelicula?filmid=' + x.split('.')[0] + '&house_id=' + x.split('.')[1]],
      ['dv', 'Cinema Devoto', 'Villa Devoto', guiones, x => 'https://cinemadevoto.com.ar/' + x + '/'],
    ];
    const cinesDe = p => {
      const en = p.en || (p.cm ? { cm: p.cm } : {});   // p.cm: como se guardaba cuando solo estaba Cinemark
      return CINES.filter(c => c[3].test(en[c[0]] || '')).map(c => ({ nombre: c[1], barrios: c[2], href: c[4](en[c[0]]) }));
    };
    const renglon = (c, aparte) => {
      const a = el('a', aparte ? 'ct-cine aparte' : 'ct-cine');
      a.href = c.href; a.target = '_blank'; a.rel = 'noopener';
      a.append(el('b', '', c.nombre), el('span', '', c.barrios));
      return a;
    };
    let cartelitos = 0;
    // El botón de entradas abre un cartelito con los cines que ya tienen la película. Abajo va siempre Cinépolis,
    // que no publica sus películas de una forma que se pueda leer: ahí el enlace es a su cartelera.
    const entradas = (p, cines) => {
      const titulo = p.tl || p.t;
      if (!('popover' in HTMLElement.prototype)) {   // navegador viejo: directo al primer cine
        const e = renglon(cines[0]); e.className = 'ct-entradas'; e.replaceChildren(ico('ticket'), 'entradas');
        return [e];
      }
      const b = el('button', 'ct-entradas'), caja = el('div', 'ct-cines');
      b.type = 'button'; b.title = 'Entradas para ' + titulo + ' en ' + (cines.length > 1 ? cines.length + ' cines' : '1 cine') + ' de Capital';
      b.append(ico('ticket'), 'entradas');
      caja.id = 'ct-cines-' + (++cartelitos); caja.popover = 'auto'; b.setAttribute('popovertarget', caja.id);
      caja.append(el('p', 'ct-cines-t', 'entradas en capital'), ...cines.map(c => renglon(c)),
        renglon({ nombre: 'Cinépolis', barrios: 'Recoleta, Houssay · fijate en su cartelera', href: 'https://cinepolis.com/ar' }, true));
      const ubicar = () => {   // pegado al botón: abajo si entra, si no arriba; nunca fuera de la pantalla
        const r = b.getBoundingClientRect(), ancho = caja.offsetWidth || Math.min(280, innerWidth - 16), alto = caja.offsetHeight || 44 + 50 * (cines.length + 1);
        caja.style.left = Math.max(8, Math.min(r.left, innerWidth - ancho - 14)) + 'px';
        caja.style.top = Math.max(8, r.bottom + alto + 14 > innerHeight && r.top - alto - 10 > 0 ? r.top - alto - 10 : r.bottom + 8) + 'px';
      };
      const cerrar = () => { if (caja.matches(':popover-open')) caja.hidePopover(); };
      caja.addEventListener('beforetoggle', e => { if (e.newState === 'open') ubicar(); });
      caja.addEventListener('toggle', e => {
        if (e.newState !== 'open') return;
        ubicar(); son('chip', semilla(titulo));
        addEventListener('scroll', cerrar, { passive: true, once: true, capture: true });   // si la página se mueve, el cartelito quedaría colgado
        addEventListener('resize', cerrar, { once: true });
      });
      caja.addEventListener('click', e => { if (e.target.closest('a')) cerrar(); });
      return [b, caja];
    };
    // jueves: el de su semana (si la película arranca otro día, lo dice); sin jueves es una de "hoy en cartelera".
    const cartel = (p, n, jueves, estreno) => {
      const mia = fichas.get(clave(p.t, p.y)) || (p.re ? porTitulo.get(p.t.toLowerCase()) : null);
      const a = tarjeta({ id: p.id, tp: p.tp, t: p.tl || p.t, m: p.m }, n);
      const caja = a.querySelector('.poster'), meta = a.querySelector('.meta');
      a.title = (p.o || p.t) + (p.dist ? ' · ' + p.dist : '');
      if (mia) caja.append(el('span', 'ct-marca vista', 'ya la viste ' + estrellas(mia.r)));
      else if (porId.has(p.id)) caja.append(el('span', 'ct-marca', 'en tu lista'));
      if (p.re) caja.append(el('span', 'ct-marca re', 'reestreno' + (p.y ? ' · ' + p.y : '')));
      if (p.tl) a.querySelector('.titulo').after(el('div', 'original', p.t));
      const genero = (D.generos || {})[(p.g || [])[0]];
      if (genero) meta.prepend(el('span', '', genero));
      if (estreno) meta.prepend(el('span', 'ct-estreno', 'estreno'));
      if (jueves && p.f && p.f !== jueves) meta.append(el('span', '', 'desde el ' + DIAS[new Date(p.f + 'T12:00:00').getDay()].slice(0, 3) + ' ' + +p.f.slice(8)));
      // Abajo de cada una: las entradas (si algún cine de Capital ya la tiene en su página) y el tráiler.
      const celda = el('div', p.re ? 'ct-celda re' : 'ct-celda'), botones = el('div', 'ct-botones');
      const cines = cinesDe(p);
      if (cines.length) botones.append(...entradas(p, cines));
      // El tráiler que tiene TMDB (en castellano si hay); si no tiene, la búsqueda en YouTube.
      const v = el('a', 'ct-trailer');
      v.href = /^[\w-]{6,20}$/.test(p.yt || '') ? 'https://www.youtube.com/watch?v=' + p.yt : trailer(p);
      v.target = '_blank'; v.rel = 'noopener';
      v.title = 'Tráiler de ' + (p.tl || p.t) + ' en YouTube';
      v.append(ico('play'), 'tráiler');
      botones.append(v);
      celda.append(a, botones);
      return celda;
    };
    // Una semana que viene: su renglón ("el jueves 17 de diciembre llegan") y su mueble.
    const proxima = (s, primera) => {
      const caja = el('div', 'ct-luego'), t = el('div', 'salon-r'), fila = el('div', 'grilla');
      t.append(primera ? 'el jueves ' : 'y el jueves ', el('b', '', largo(s.jueves)), ' llega' + (s.pelis.length > 1 ? 'n' : ''));
      fila.append(...s.pelis.map((p, n) => cartel(p, n, s.jueves)));
      fila.style.setProperty('--n', s.pelis.length);
      caja.append(t, fila);
      return caja;
    };
    // Lo que hay hoy en los cines de Capital (lo arma actualizar.py con lo que publican los cines). Vale mientras el
    // dato sea de estos días. Se le suman los estrenos de la semana de cine en curso, que van primero.
    const todas = viejo ? [] : (C.semanas || []).filter(s => s && /^\d{4}-\d{2}-\d{2}$/.test(s.jueves || '') && (s.pelis || []).length);
    // Fresco: de hace pocos días y de esta semana de cine (o de la víspera del jueves: los jueves cambia la cartelera).
    const vispera = new Date(esteJueves); vispera.setDate(vispera.getDate() - 1);
    const fresco = !viejo && (HOY - new Date(C.actualizado + 'T12:00:00')) / 864e5 < 4 && C.actualizado >= iso(vispera);
    const estrenos = (todas.find(s => s.jueves === iso(esteJueves)) || { pelis: [] }).pelis;
    const deEstreno = new Set(estrenos.map(p => p.id));
    let enCines = fresco ? (C.hoy || []).filter(p => p && p.id && p.t && p.tp && (!p.d || p.d <= hoy)) : [];
    if (enCines.length >= 4) {
      enCines = enCines.concat(estrenos.filter(p => !enCines.some(x => x.id === p.id)));
      const lugar = p => (cinesDe(p).length ? (deEstreno.has(p.id) ? 0 : 1) : 2);   // primero los estrenos que ya tienen cine; al fondo, lo que no está en ninguno
      enCines = enCines.map((p, n) => [lugar(p), n, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    }
    const pie = () => {
      const fuente = el('a', '', 'Cines Argentinos');
      fuente.href = 'https://www.cinesargentinos.com.ar/proximos/'; fuente.target = '_blank'; fuente.rel = 'noopener';
      $('ct-fuente').replaceChildren(...(enCines.length >= 4 ? ['lo de hoy sale de las páginas de los cines de capital · '] : []),
        'fechas de TMDB', ...(C.ca ? [' y ', fuente] : []), ' · actualizado el ' + largo(C.actualizado) + ' · pueden cambiar a último momento');
      $('cartelera').hidden = false;
    };
    if (enCines.length >= 4) {
      $('ct-titulo').textContent = 'Hoy en cartelera';
      $('ct-dia').replaceChildren(el('b', '', String(HOY.getDate())), MESES[HOY.getMonth()].slice(0, 3));
      $('ct-nota').textContent = 'en los cines de capital · ' + enCines.filter(p => cinesDe(p).length).length + ' películas con entradas';
      $('ct-fila').replaceChildren(...enCines.map((p, n) => cartel(p, n, null, deEstreno.has(p.id))));
      $('ct-fila').style.setProperty('--n', enCines.length);   // el mueble se achica a las películas que hay
      $('ct-proximas').replaceChildren(...todas.filter(s => s.jueves > hoy).slice(0, 2).map((s, n) => proxima(s, !n)));
      pie();
    } else if (semanas.length) {   // sin el dato de hoy: los estrenos de la semana, como antes
      const [una, otra] = semanas;
      // De viernes a domingo el jueves ya pasó: son los estrenos que hay para ver ese finde (no "la semana pasada").
      const yaEsta = una.jueves < hoy;
      $('ct-titulo').textContent = una.jueves === hoy ? 'Hoy se estrena' : yaEsta ? 'En cines este finde' : 'Se estrena el jueves';
      $('ct-dia').replaceChildren(el('b', '', String(+una.jueves.slice(8))), MESES[+una.jueves.slice(5, 7) - 1].slice(0, 3));
      $('ct-nota').textContent = yaEsta ? 'los estrenos de esta semana en argentina · entraron el jueves ' + largo(una.jueves)
        : 'en los cines de argentina · jueves ' + largo(una.jueves);
      $('ct-fila').replaceChildren(...una.pelis.map((p, n) => cartel(p, n, una.jueves)));
      $('ct-fila').style.setProperty('--n', una.pelis.length);   // el mueble se achica a las películas que hay
      $('ct-proximas').replaceChildren(...(otra ? [proxima(otra, false)] : []));
      pie();
    }
  }
  for (const [nodo, id] of [[buscar, 'lupa'], [genero, 'pelicula'], [duracion, 'reloj'], [plataforma, 'tv'], [decada, 'calendario'], [nota, 'estrella'], [orden, 'orden']]) fondoIcono(nodo, id);
  let espera;
  buscar.addEventListener('input', () => { son('tecla'); clearTimeout(espera); espera = setTimeout(() => { dibujar(); if (buscar.value.trim()) abrirArchivo(); }, 120); });
  decada.addEventListener('change', dibujar);
  duracion.addEventListener('change', dibujar);
  plataforma.addEventListener('change', () => {
    if (plataforma.value === '*') return;
    plats.clear();
    if (plataforma.value === 'm') for (const i of MIAS) plats.add(i);
    else if (plataforma.value !== '') plats.add(+plataforma.value);
    llenarPlataformas();
    dibujar();
  });
  $('limpiar').addEventListener('click', () => {
    buscar.value = genero.value = decada.value = duracion.value = nota.value = '';
    likes.checked = resenas.checked = false;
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
  resenas.addEventListener('change', dibujar);
  orden.addEventListener('change', () => { VISTAS[vista].orden = orden.value; dibujar(); });
  addEventListener('resize', moverPildora);

  llenarDecadas(); llenarOrden();
  dibujar();

  // ---------- la app del celular: la página se instala desde Chrome y abre aunque no haya señal (sw.js guarda la copia)
  {
    // Solo en la versión de internet. En la pestaña nueva de la compu no hace falta. Para probar acá: ?sw
    const dePrueba = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]sw\b/.test(location.search);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || dePrueba)) navigator.serviceWorker.register('sw.js').catch(() => {});
    // El botón "instalar app" aparece cuando Chrome avisa que se puede, y se va apenas queda instalada.
    const boton = $('instalar');
    let invitacion = null;
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitacion = e; boton.hidden = false; });
    addEventListener('appinstalled', () => { invitacion = null; boton.hidden = true; });
    boton.addEventListener('click', () => {
      if (!invitacion) return;
      invitacion.prompt();
      invitacion.userChoice.then(() => { invitacion = null; boton.hidden = true; }, () => {});
    });
    // Los atajos del ícono (mantenerlo apretado): Random y Buscar.
    if (/[?&]random\b/.test(location.search)) preparar('lista');
    else if (/[?&]buscar\b/.test(location.search)) {
      irABuscar();
      // Lo de arriba se termina de acomodar después (fuentes, estantes): se vuelve a apuntar a la barra.
      const otraVez = () => { if (document.activeElement === buscar && !buscar.value) barra.scrollIntoView({ behavior: 'instant', block: 'start' }); };
      addEventListener('load', otraVez, { once: true });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(otraVez);
      setTimeout(otraVez, 900);
    }
  }
  // La píldora se acomoda otra vez cuando terminan de cargar las fuentes.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moverPildora);
})();
