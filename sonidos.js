// Los sonidos del videoclub. No hay ningún archivo de audio: cada sonido se fabrica acá mismo,
// con osciladores y ruido (Web Audio), así que son todos propios.
// El navegador no deja sonar nada hasta el primer clic o tecla; desde ahí suena todo.
// Se apagan con el botón del parlante, arriba. Queda guardado en este aparato como pelis.sonido.
// Desde app.js se piden con SONIDO.tocar('nombre', ...datos).
(() => {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  let prendido = true;
  try { prendido = JSON.parse(localStorage.getItem('pelis.sonido')) !== false; } catch (e) { /* sin memoria queda prendido */ }
  let ctx = null, salida = null, eco = null, soplo = null;
  let siesta = 0, ultimo = -1e9;
  let nivel = 1;            // cuánto se sube el sonido que se está armando (ver NIVEL, más abajo)

  function armar() {
    if (ctx || !AC) return;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = null; return; }
    const tope = ctx.createDynamicsCompressor();   // para que dos sonidos juntos no saturen
    tope.threshold.value = -14; tope.ratio.value = 6; tope.attack.value = 0.003; tope.release.value = 0.2;
    salida = ctx.createGain();
    salida.gain.value = 0.7;
    salida.connect(tope);
    tope.connect(ctx.destination);
    // Un eco cortito, para campanas y rayos láser.
    eco = ctx.createGain();
    const demora = ctx.createDelay(0.5), vuelta = ctx.createGain(), opaco = ctx.createBiquadFilter();
    demora.delayTime.value = 0.13; vuelta.gain.value = 0.34; opaco.type = 'lowpass'; opaco.frequency.value = 2600;
    eco.connect(demora); demora.connect(opaco); opaco.connect(vuelta); vuelta.connect(demora); opaco.connect(salida);
    // Dos segundos de ruido blanco: de ahí salen soplidos, golpes, platillos y explosiones.
    const largo = ctx.sampleRate * 2;
    soplo = ctx.createBuffer(1, largo, ctx.sampleRate);
    const datos = soplo.getChannelData(0);
    for (let i = 0; i < largo; i++) datos[i] = Math.random() * 2 - 1;
  }
  const destrabar = () => {
    if (!prendido) return;
    armar();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown', 'click']) addEventListener(ev, destrabar, { capture: true, passive: true });

  // ---------- las piezas
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);   // de número de nota (60 = do central) a frecuencia
  // El volumen de cada sonido: sube rápido y se apaga solo. Con "plano" se sostiene y corta al final.
  function sobre(t, d, vol, o) {
    const g = ctx.createGain(), a = Math.min(o.a ?? 0.004, d * 0.8);
    vol *= nivel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (o.plano) g.gain.setValueAtTime(vol, t + Math.max(a, d - (o.cola ?? 0.06)));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    g.connect(salida);
    if (o.eco) { const m = ctx.createGain(); m.gain.value = o.eco; g.connect(m); m.connect(eco); }
    return g;
  }
  // Una nota. tipo: forma de onda · hasta/en: se desliza a otra frecuencia · luego: y después a otra ·
  // vib: [veces por segundo, cuánto] · filtro/cierra: le saca brillo · fino: desafinación.
  function tono(f, t, d, o = {}) {
    const osc = ctx.createOscillator();
    osc.type = o.tipo || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.hasta) osc.frequency.exponentialRampToValueAtTime(o.hasta, t + (o.en ?? d));
    if (o.luego) osc.frequency.exponentialRampToValueAtTime(o.luego, t + d);
    if (o.fino) osc.detune.value = o.fino;
    if (o.vib) {
      const l = ctx.createOscillator(), p = ctx.createGain();
      l.frequency.value = o.vib[0]; p.gain.value = o.vib[1];
      l.connect(p); p.connect(osc.frequency);
      l.start(t); l.stop(t + d + 0.05);
    }
    let nodo = osc;
    if (o.filtro) {
      const fl = ctx.createBiquadFilter();
      fl.type = 'lowpass'; fl.Q.value = o.q ?? 0.7;
      fl.frequency.setValueAtTime(o.filtro, t);
      if (o.cierra) fl.frequency.exponentialRampToValueAtTime(o.cierra, t + d);
      osc.connect(fl); nodo = fl;
    }
    nodo.connect(sobre(t, d, o.vol ?? 0.15, o));
    osc.start(t); osc.stop(t + d + 0.05);
  }
  // Un soplido de ruido pasado por un filtro. tipo: bandpass, lowpass o highpass · f/hasta: dónde suena.
  function ruido(t, d, o = {}) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter();
    src.buffer = soplo; src.loop = true;
    fl.type = o.tipo || 'bandpass'; fl.Q.value = o.q ?? 0.8;
    fl.frequency.setValueAtTime(o.f || 1200, t);
    if (o.hasta) fl.frequency.exponentialRampToValueAtTime(o.hasta, t + d);
    src.connect(fl); fl.connect(sobre(t, d, o.vol ?? 0.15, o));
    src.start(t, Math.random() * 1.5); src.stop(t + d + 0.05);
  }
  // ---------- los instrumentos
  function campana(m, t, d, vol, conEco) {
    const f = hz(m);
    for (const [k, fuerza, largo] of [[1, 1, 1], [2.76, 0.45, 0.6], [5.4, 0.22, 0.35], [8.93, 0.1, 0.2]]) {
      if (f * k < 15000) tono(f * k, t, d * largo, { vol: vol * fuerza, eco: conEco });
    }
  }
  function cascabel(t, vol) {
    for (let i = 0; i < 5; i++) tono(2700 + Math.random() * 4600, t + Math.random() * 0.012, 0.07 + Math.random() * 0.08, { vol: vol * (0.5 + Math.random() * 0.5) });
    ruido(t, 0.05, { tipo: 'highpass', f: 6500, vol: vol * 0.7 });
  }
  const punteo = (m, t, d, vol, o) => tono(hz(m), t, d, { tipo: 'triangle', vol, ...o });
  function bronce(m, t, d, vol) {   // trompeta de cotillón
    tono(hz(m), t, d, { tipo: 'sawtooth', filtro: 2400, cierra: 1100, vol, plano: true, a: 0.02, cola: 0.07 });
    tono(hz(m), t, d, { tipo: 'square', filtro: 1500, vol: vol * 0.35, plano: true, a: 0.02, cola: 0.07, fino: 7 });
  }
  function cuerdas(m, t, d, vol, a) {
    for (const fino of [-9, 8]) tono(hz(m), t, d, { tipo: 'sawtooth', filtro: 1400, vol: vol * 0.6, plano: true, a: a ?? 0.25, cola: Math.min(0.5, d * 0.4), fino });
  }
  function bombo(t, vol, f = 150) { tono(f, t, 0.22, { hasta: f * 0.33, vol }); ruido(t, 0.03, { tipo: 'lowpass', f: 900, vol: vol * 0.5 }); }
  const golpe = (t, vol, f = 1800) => ruido(t, 0.03, { f, q: 2.5, vol });
  const platillo = (t, d, vol) => ruido(t, d, { tipo: 'highpass', f: 6000, vol });
  const papelitos = (t, d, cuantos) => { for (let i = 0; i < cuantos; i++) ruido(t + Math.random() * d, 0.02, { tipo: 'highpass', f: 4000 + Math.random() * 4000, vol: 0.05 }); };
  // La caja registradora: el cajón, la campanita y las monedas. Es el arranque de todos los premios.
  function registradora(t) {
    ruido(t, 0.05, { tipo: 'lowpass', f: 700, vol: 0.3 });
    tono(140, t, 0.08, { hasta: 70, vol: 0.25 });
    campana(96, t + 0.07, 0.9, 0.16, 0.3);
    campana(100, t + 0.16, 1.1, 0.14, 0.3);
    for (let i = 0; i < 6; i++) tono(3200 + Math.random() * 3000, t + 0.2 + i * 0.045 + Math.random() * 0.02, 0.06, { vol: 0.04 });
  }

  // ---------- la firma de cada género: lo que suena cuando la cinta frena, según qué peli salió.
  // Los números son los de los géneros en datos.js (28 acción, 27 terror, etcétera).
  const FIRMAS = {
    28: t => {      // acción: explosión y acorde de guitarra
      ruido(t, 0.9, { tipo: 'lowpass', f: 1400, hasta: 60, vol: 0.5 });
      tono(120, t, 0.6, { hasta: 30, vol: 0.4 });
      for (const m of [40, 47, 52]) tono(hz(m), t + 0.32, 0.45, { tipo: 'sawtooth', filtro: 1800, cierra: 500, vol: 0.09 });
    },
    12: t => {      // aventura: llamada de trompetas
      [[67, 0], [72, 0.13], [76, 0.26], [79, 0.39]].forEach(([m, d], i) => bronce(m, t + d, i === 3 ? 0.55 : 0.12, 0.1));
      bombo(t + 0.39, 0.25, 110);
    },
    16: t => {      // animación: silbato que sube, resorte y pop
      tono(380, t, 0.3, { hasta: 1500, tipo: 'triangle', vol: 0.14, plano: true, cola: 0.03 });
      tono(520, t + 0.34, 0.5, { hasta: 160, vib: [26, 60], vol: 0.2 });
      tono(1300, t + 0.9, 0.06, { hasta: 2600, vol: 0.14 });
    },
    35: t => {      // comedia: redoble de chiste
      bombo(t, 0.3, 190); bombo(t + 0.13, 0.3, 130);
      platillo(t + 0.3, 0.6, 0.12);
      ruido(t + 0.3, 0.05, { f: 2200, q: 1, vol: 0.2 });
    },
    80: t => {      // crimen: contrabajo, chasquidos y un acorde turbio
      [[45, 0], [48, 0.2], [52, 0.4], [51, 0.6]].forEach(([m, d]) => punteo(m, t + d, 0.3, 0.26, { filtro: 900 }));
      golpe(t + 0.1, 0.12, 2400); golpe(t + 0.5, 0.12, 2400);
      for (const m of [69, 72, 76, 78]) tono(hz(m), t + 0.8, 0.7, { tipo: 'triangle', vol: 0.045, eco: 0.3 });
    },
    99: t => {      // documental: máquina de escribir y campanita del carro
      for (let i = 0; i < 5; i++) { golpe(t + i * 0.085 + Math.random() * 0.02, 0.16, 3200); tono(260, t + i * 0.085, 0.03, { vol: 0.08 }); }
      campana(98, t + 0.52, 0.9, 0.14, 0.2);
      ruido(t + 0.62, 0.25, { f: 1800, hasta: 700, q: 3, vol: 0.06 });
    },
    18: t => {      // drama: cuerdas tristes y dos notas de piano
      for (const m of [57, 60, 64]) cuerdas(m, t, 1.5, 0.055, 0.45);
      punteo(88, t + 0.5, 0.9, 0.09, { eco: 0.4 });
      punteo(84, t + 0.8, 1.1, 0.08, { eco: 0.4 });
    },
    10751: t => {   // familia: xilofón
      [72, 76, 79, 84, 88].forEach((m, i) => { tono(hz(m), t + i * 0.085, 0.3, { vol: 0.15 }); tono(hz(m) * 4, t + i * 0.085, 0.08, { vol: 0.05 }); });
    },
    14: t => {      // fantasía: varita mágica
      [72, 74, 76, 79, 81, 84, 86, 88, 91].forEach((m, i) => campana(m, t + i * 0.055, 0.7, 0.07, 0.5));
      ruido(t, 0.8, { tipo: 'highpass', f: 5000, hasta: 11000, vol: 0.04, a: 0.3 });
    },
    36: t => {      // historia: gong
      campana(43, t, 2.4, 0.3, 0.2);
      tono(hz(31), t, 1.6, { vol: 0.3 });
      ruido(t, 0.5, { tipo: 'lowpass', f: 500, vol: 0.2 });
    },
    27: t => {      // terror: violines que chillan sobre un zumbido grave
      for (let i = 0; i < 4; i++) for (const f of [2100, 2230, 2990]) tono(f, t + i * 0.16, 0.13, { tipo: 'sawtooth', filtro: 5000, vol: 0.045, plano: true, a: 0.01, cola: 0.04, hasta: f * 0.985 });
      for (const [m, vol] of [[29, 0.2], [35, 0.14]]) tono(hz(m), t, 1.4, { tipo: 'sawtooth', filtro: 300, vol, plano: true, a: 0.1, cola: 0.6 });
    },
    10402: t => {   // música: rasguido de guitarra y pandereta
      [52, 59, 64, 68, 71, 76].forEach((m, i) => tono(hz(m), t + i * 0.028, 1.1, { tipo: 'sawtooth', filtro: 3200, cierra: 500, vol: 0.07 }));
      for (let i = 0; i < 3; i++) cascabel(t + 0.35 + i * 0.12, 0.035);
    },
    9648: t => {    // misterio: tres notas graves y una duda en el aire
      [[48, 0, 0.22], [48, 0.26, 0.22], [42, 0.52, 1.1]].forEach(([m, d, l]) => {
        tono(hz(m), t + d, l, { tipo: 'sawtooth', filtro: 700, vol: 0.2, plano: true, a: 0.015, cola: l * 0.5 });
        tono(hz(m - 12), t + d, l, { vol: 0.2 });
      });
      tono(hz(78), t + 0.52, 1.1, { vib: [6, 14], vol: 0.03, a: 0.3, plano: true, cola: 0.5 });
    },
    10749: t => {   // romance: arpa y dos latidos
      [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84].forEach((m, i) => punteo(m, t + i * 0.032, 0.6, 0.09, { eco: 0.35 }));
      for (const d of [0.62, 0.8]) tono(70, t + d, 0.16, { hasta: 42, vol: 0.4 });
    },
    878: t => {     // ciencia ficción: plato volador y dos rayos láser
      tono(300, t, 0.8, { hasta: 1100, vib: [14, 120], vol: 0.1, plano: true, cola: 0.2, eco: 0.4 });
      for (const d of [0.55, 0.72]) tono(2400, t + d, 0.16, { hasta: 180, tipo: 'sawtooth', filtro: 4000, vol: 0.09, eco: 0.5 });
    },
    10770: t => {   // película de TV: lluvia de la tele y cortina de canal
      ruido(t, 0.22, { tipo: 'highpass', f: 2500, vol: 0.14, plano: true, cola: 0.02 });
      tono(hz(86), t + 0.26, 0.5, { vol: 0.14, eco: 0.2 });
      tono(hz(81), t + 0.5, 0.8, { vol: 0.14, eco: 0.2 });
    },
    53: t => {      // suspenso: el corazón se acelera y las cuerdas suben
      [0, 0.34, 0.6, 0.8, 0.95].forEach((d, i) => { tono(75, t + d, 0.13, { hasta: 45, vol: 0.32 + i * 0.03 }); tono(60, t + d + 0.09, 0.12, { hasta: 40, vol: 0.2 }); });
      for (const [f, fin] of [[220, 466], [233, 494]]) tono(f, t, 1.25, { hasta: fin, tipo: 'sawtooth', filtro: 1600, vol: 0.06, a: 0.8, plano: true, cola: 0.08 });
    },
    10752: t => {   // bélica: redoble de tambor y corneta
      let d = 0;
      for (let i = 0; i < 12; i++) { ruido(t + d, 0.05, { f: 1900, q: 0.8, vol: 0.1 + i * 0.012 }); d += Math.max(0.03, 0.09 - i * 0.006); }
      bronce(67, t + d, 0.16, 0.09); bronce(74, t + d + 0.18, 0.5, 0.1);
    },
    37: t => {      // western: cascos de caballo y un tiro que rebota
      for (let i = 0; i < 4; i++) { tono(i % 2 ? 620 : 820, t + i * 0.16, 0.05, { vol: 0.16 }); ruido(t + i * 0.16, 0.02, { f: 1500, q: 2, vol: 0.1 }); }
      tono(2600, t + 0.66, 0.5, { hasta: 420, en: 0.4, vol: 0.12, eco: 0.5 });
      ruido(t + 0.66, 0.06, { tipo: 'highpass', f: 3000, vol: 0.12 });
    },
  };

  // ---------- la cortina de cada fiesta: suena al abrir su especial y cuando sale una peli de ahí
  const FIESTAS = {
    navidad: t => {            // cascabeles al trote y una melodía de campanitas
      for (let i = 0; i < 12; i++) cascabel(t + i * 0.16, i % 2 ? 0.035 : 0.06);
      [[76, 0], [79, 1], [84, 2], [83, 3], [79, 4], [81, 5], [77, 6], [81, 7], [86, 8], [84, 10]].forEach(([m, k]) => campana(m, t + k * 0.16, k === 10 ? 1.6 : 0.5, 0.11, 0.3));
      for (const [m, k] of [[48, 0], [53, 6], [48, 10]]) tono(hz(m), t + k * 0.16, 0.9, { tipo: 'triangle', vol: 0.12 });
    },
    'anio-nuevo': t => {       // dos cañitas voladoras y el brindis
      for (const [d, f] of [[0, 500], [0.5, 650]]) {
        tono(f, t + d, 0.5, { hasta: f * 3.2, vib: [18, 30], vol: 0.07, plano: true, cola: 0.05 });
        ruido(t + d + 0.5, 0.7, { tipo: 'lowpass', f: 2600, hasta: 200, vol: 0.4 });
        papelitos(t + d + 0.6, 0.8, 14);
      }
      campana(91, t + 1.5, 1.2, 0.1, 0.3); campana(96, t + 1.56, 1.4, 0.1, 0.3);
    },
    'san-valentin': t => {     // arpa, latidos y tres campanitas
      FIRMAS[10749](t);
      [[76, 0.95], [79, 1.1], [84, 1.25]].forEach(([m, d]) => campana(m, t + d, 0.9, 0.08, 0.4));
    },
    amigo: t => {              // chin chin y un acorde
      for (const [d, f] of [[0, 2350], [0.04, 3120]]) { tono(f, t + d, 0.9, { vol: 0.12, eco: 0.2 }); tono(f * 2.3, t + d, 0.4, { vol: 0.05 }); }
      [60, 64, 67, 72, 76].forEach((m, i) => punteo(m, t + 0.3 + i * 0.07, 0.8, 0.1, { eco: 0.2 }));
    },
    nino: t => {               // juguetes: silbato, resorte, chifle y xilofón
      FIRMAS[16](t);
      for (const d of [1.0, 1.14]) tono(900, t + d, 0.1, { hasta: 1500, tipo: 'square', filtro: 3000, vol: 0.06 });
      [72, 76, 79, 84].forEach((m, i) => tono(hz(m), t + 1.3 + i * 0.07, 0.25, { vol: 0.12 }));
    },
    halloween: t => {          // órgano de castillo y un lobo
      [[50, 0, 0.16], [53, 0.14, 0.16], [57, 0.28, 0.16], [56, 0.42, 1.3]].forEach(([m, d, l]) => {
        for (const octava of [0, 12]) tono(hz(m + octava), t + d, l, { tipo: 'square', filtro: 1800, vol: 0.06, plano: true, a: 0.01, cola: l > 1 ? 0.6 : 0.04, eco: 0.3 });
      });
      tono(330, t + 0.7, 1.4, { hasta: 760, en: 0.5, luego: 500, vib: [5.5, 12], vol: 0.07, a: 0.15, eco: 0.5 });
    },
    'viernes-13': t => {       // los violines del terror y un trueno
      FIRMAS[27](t);
      ruido(t + 0.7, 1.4, { tipo: 'lowpass', f: 400, hasta: 60, vol: 0.4, a: 0.05 });
    },
  };

  // ---------- todos los sonidos, por nombre
  const SONIDOS = {
    // botones y ventanas
    clic: t => { ruido(t, 0.018, { tipo: 'highpass', f: 2800, vol: 0.1 }); tono(1500, t, 0.03, { hasta: 700, tipo: 'square', filtro: 3000, vol: 0.035 }); },
    roce: t => tono(1900, t, 0.035, { hasta: 2500, vol: 0.022 }),
    chip: (t, n = 0) => { const f = hz(72 + [0, 2, 4, 7, 9][Math.abs(n) % 5]); tono(f, t, 0.09, { hasta: f * 1.5, en: 0.05, vol: 0.11 }); },
    tecla: t => { ruido(t, 0.012, { tipo: 'highpass', f: 3500, vol: 0.05 }); tono(900 + Math.random() * 500, t, 0.02, { vol: 0.03 }); },
    abrir: t => { tono(hz(69), t, 0.09, { tipo: 'triangle', vol: 0.12 }); tono(hz(76), t + 0.07, 0.16, { tipo: 'triangle', vol: 0.12, eco: 0.2 }); ruido(t, 0.16, { f: 600, hasta: 2400, q: 1.2, vol: 0.05 }); },
    cerrar: t => { tono(hz(76), t, 0.08, { tipo: 'triangle', vol: 0.1 }); tono(hz(69), t + 0.06, 0.14, { tipo: 'triangle', vol: 0.1 }); ruido(t, 0.14, { f: 2200, hasta: 500, q: 1.2, vol: 0.04 }); },
    error: t => { for (const m of [51, 57, 60]) tono(hz(m), t, 0.5, { tipo: 'square', filtro: 1200, vol: 0.08, plano: true, cola: 0.3 }); ruido(t, 0.04, { tipo: 'lowpass', f: 800, vol: 0.2 }); },
    listo: t => { campana(84, t, 0.5, 0.1, 0.2); campana(91, t + 0.1, 0.9, 0.1, 0.3); },
    clip: t => { tono(1200, t, 0.05, { vol: 0.07 }); tono(1800, t + 0.06, 0.09, { vol: 0.07, eco: 0.2 }); },
    // la ruleta del Random
    ticket: t => { for (let i = 0; i < 9; i++) ruido(t + i * 0.017, 0.014, { tipo: 'highpass', f: 2200 + i * 260, vol: 0.1 + Math.random() * 0.06 }); tono(1250, t + 0.17, 0.05, { vol: 0.05 }); },
    agarrar: t => { ruido(t, 0.035, { tipo: 'lowpass', f: 1100, vol: 0.2 }); tono(190, t, 0.06, { hasta: 110, vol: 0.14 }); },
    tiron: (t, fuerza = 4) => { const k = Math.min(1, fuerza / 8); ruido(t, 0.3 + k * 0.3, { f: 500, hasta: 1800 + k * 2200, q: 0.9, vol: 0.06 + k * 0.1, a: 0.05 }); },
    // Cada peli que pasa por el puntero: cuanto más rápido va la cinta, más agudo.
    tic: (t, ritmo = 100) => {
      const k = 1 - Math.min(1, Math.max(0, (ritmo - 45) / 380));
      tono(820 + k * 700, t, 0.035, { hasta: 500 + k * 400, tipo: 'triangle', vol: 0.1 });
      ruido(t, 0.014, { f: 2300 + k * 1500, q: 2, vol: 0.11 });
    },
    // El premio: la caja registradora y después la firma del género de la peli (o la cortina de la fiesta).
    premio: (t, firma) => {
      registradora(t);
      if (firma === 'corto') return;
      const f = FIRMAS[firma] || FIESTAS[firma];
      if (f) f(t + 0.34); else SONIDOS.tada(t + 0.34);
    },
    tada: t => { [[72, 0], [76, 0.09], [79, 0.18]].forEach(([m, d]) => bronce(m, t + d, 0.1, 0.07)); for (const m of [72, 76, 79, 84]) bronce(m, t + 0.3, 0.6, 0.055); platillo(t + 0.3, 0.5, 0.06); },
    nada: t => {
      tono(hz(58), t, 0.22, { hasta: hz(57), tipo: 'sawtooth', filtro: 900, vol: 0.14, plano: true, cola: 0.06 });
      tono(hz(53), t + 0.24, 0.5, { hasta: hz(50), tipo: 'sawtooth', filtro: 800, vib: [7, 8], vol: 0.14, plano: true, cola: 0.2 });
    },
    // de a dos
    uno: t => tono(hz(76), t, 0.14, { tipo: 'triangle', vol: 0.12 }),
    dos: t => { tono(hz(76), t, 0.16, { tipo: 'triangle', vol: 0.1 }); tono(hz(79), t + 0.08, 0.2, { tipo: 'triangle', vol: 0.1 }); tono(hz(84), t + 0.08, 0.2, { tipo: 'triangle', vol: 0.07 }); },
    salto: (t, k = 0) => tono(k % 2 ? 660 : 880, t, 0.07, { tipo: 'square', filtro: 2500, vol: 0.06 }),
    corona: t => { SONIDOS.tada(t); for (let i = 0; i < 6; i++) cascabel(t + 0.3 + i * 0.09, 0.03); [84, 88, 91, 96].forEach((m, i) => campana(m, t + 0.5 + i * 0.08, 0.8, 0.07, 0.4)); },
    // las sorpresas y las fiestas
    regalo: t => { for (let i = 0; i < 4; i++) ruido(t + i * 0.07, 0.03, { f: 900 + Math.random() * 500, q: 1.5, vol: 0.12 }); [79, 84, 88].forEach((m, i) => campana(m, t + 0.32 + i * 0.07, 0.7, 0.08, 0.4)); },
    ovni: t => FIRMAS[878](t),
    claqueta: t => { ruido(t, 0.03, { f: 1500, q: 0.7, vol: 0.35 }); tono(900, t, 0.04, { hasta: 300, tipo: 'square', filtro: 2500, vol: 0.12 }); ruido(t + 0.03, 0.12, { f: 900, q: 0.6, vol: 0.06, eco: 0.3 }); },
    fiesta: (t, id) => { const f = FIESTAS[id]; if (f) f(t); },
    // La guirnalda se toca como un xilofón: cada bombita, una nota.
    luz: (t, i = 0, id) => {
      const escala = /halloween|viernes/.test(id || '') ? [0, 3, 5, 6, 10] : [0, 2, 4, 7, 9];
      campana(72 + escala[i % 5] + 12 * (Math.floor(i / 5) % 2), t, 0.7, 0.07, 0.3);
    },
    festejo: t => {            // corneta de cumpleaños, tachán y papelitos
      tono(310, t, 0.5, { hasta: 590, en: 0.12, tipo: 'sawtooth', filtro: 2200, vib: [30, 14], vol: 0.09, plano: true, cola: 0.06 });
      SONIDOS.tada(t + 0.42);
      papelitos(t + 0.4, 0.9, 16);
    },
    papelitos: t => { ruido(t, 0.05, { f: 1200, q: 0.6, vol: 0.3 }); papelitos(t + 0.05, 0.6, 14); [79, 84, 88].forEach((m, i) => campana(m, t + 0.05 + i * 0.06, 0.6, 0.06, 0.3)); },
    // el local
    caja: t => { ruido(t, 0.09, { f: 1100, hasta: 2700, q: 1.4, vol: 0.05, a: 0.02 }); tono(330, t + 0.07, 0.03, { vol: 0.04 }); },
    estuche: t => { ruido(t, 0.025, { f: 1300, q: 1, vol: 0.22 }); tono(210, t, 0.06, { hasta: 120, vol: 0.14 }); ruido(t + 0.05, 0.02, { f: 2600, q: 2, vol: 0.1 }); },
    pasillo: t => { ruido(t, 0.16, { f: 500, hasta: 1500, q: 1.1, vol: 0.09, a: 0.03 }); ruido(t + 0.16, 0.03, { tipo: 'lowpass', f: 1200, vol: 0.22 }); tono(150, t + 0.16, 0.07, { hasta: 80, vol: 0.16 }); },
    timbre: t => { campana(88, t, 1.1, 0.13, 0.3); campana(84, t + 0.32, 1.5, 0.13, 0.3); },
    crt: t => { tono(55, t, 0.9, { tipo: 'sawtooth', filtro: 500, vib: [50, 20], vol: 0.25 }); ruido(t, 0.5, { tipo: 'highpass', f: 5000, vol: 0.05, a: 0.1 }); tono(9000, t, 0.7, { hasta: 14000, vol: 0.012, plano: true, cola: 0.2 }); },
    // La llave de luz y el neón que parpadea hasta prender; de día, la llave y todo que se apaga.
    noche: t => {
      ruido(t, 0.02, { f: 2500, q: 1, vol: 0.25 }); tono(300, t, 0.03, { vol: 0.1 });
      for (const [d, l] of [[0.08, 0.04], [0.17, 0.06], [0.3, 0.9]]) { tono(100, t + d, l, { tipo: 'sawtooth', filtro: 2600, vol: 0.05, plano: l < 0.1, cola: 0.01 }); tono(3100, t + d, l * 0.5, { vol: 0.012 }); }
    },
    dia: t => { ruido(t, 0.02, { f: 2500, q: 1, vol: 0.25 }); tono(300, t, 0.03, { vol: 0.1 }); tono(520, t + 0.03, 0.35, { hasta: 70, tipo: 'triangle', vol: 0.1 }); },
    // El casete que entra, el motor que arranca y el soplido de la cinta.
    vhs: t => {
      ruido(t, 0.05, { tipo: 'lowpass', f: 600, vol: 0.35 }); tono(95, t, 0.12, { hasta: 55, vol: 0.3 });
      tono(70, t + 0.15, 1.0, { hasta: 240, en: 0.5, tipo: 'sawtooth', filtro: 500, vol: 0.07, plano: true, cola: 0.4 });
      ruido(t + 0.2, 1.3, { tipo: 'highpass', f: 4500, vol: 0.035, a: 0.2 });
      ruido(t + 0.6, 0.12, { f: 3000, q: 4, vol: 0.06 });
    },
    // Los recuerdos: el disparo de la cámara, el motorcito que saca la foto y una cajita de música de cinta gastada (tiembla un poco).
    recuerdo: t => {
      ruido(t, 0.03, { tipo: 'highpass', f: 3200, vol: 0.18 }); tono(180, t, 0.05, { hasta: 90, vol: 0.12 });
      ruido(t + 0.06, 0.4, { f: 650, hasta: 1500, q: 2.6, vol: 0.07, a: 0.05 });
      for (const [m, d] of [[76, 0.5], [72, 0.68], [79, 0.86], [84, 1.1]]) {
        tono(hz(m), t + d, 1.2, { vol: 0.08, eco: 0.3, vib: [4.5, hz(m) * 0.007] });
        tono(hz(m) * 2.76, t + d, 0.5, { vol: 0.028 });
      }
    },
    // Pasar a otro recuerdo: la foto que se desliza y una notita.
    foto: (t, i = 0) => { ruido(t, 0.07, { tipo: 'highpass', f: 1600, hasta: 4400, vol: 0.12, a: 0.015 }); tono(hz([84, 79, 88, 81][i % 4]), t + 0.05, 0.6, { vol: 0.06, eco: 0.25, vib: [4.5, 8] }); },
  };

  // Los sonidos cortitos (clics, tics, roces) se suben para que no los tapen las fanfarrias.
  const NIVEL = { clic: 2, roce: 3, chip: 2, tecla: 2, tic: 2.5, agarrar: 2.5, tiron: 3, caja: 2.2, estuche: 3, salto: 3, uno: 2.5, dos: 1.4, claqueta: 3,
    noche: 2.5, dia: 2.5, abrir: 1.5, cerrar: 1.5, clip: 1.6, luz: 2, ticket: 1.5, vhs: 1.6, crt: 1.3, papelitos: 1.3, pasillo: 1.2, foto: 1.8 };

  function tocar(nombre, a, b) {
    ultimo = performance.now();
    const f = SONIDOS[nombre];
    if (!prendido || !f) return;
    armar();
    if (!ctx) return;
    const ya = () => {
      clearTimeout(siesta);   // si pasa medio minuto sin sonar nada, el audio se duerme solo
      siesta = setTimeout(() => { if (ctx.state === 'running') ctx.suspend().catch(() => {}); }, 30000);
      nivel = NIVEL[nombre] || 1;
      try { f(ctx.currentTime + 0.012, a, b); } catch (e) { /* un sonido que falla no rompe la página */ }
    };
    if (ctx.state === 'running') { ya(); return; }
    // Todavía dormido: se despierta y suena, salvo que tarde tanto que el sonido ya no venga a cuento.
    const pedido = ultimo;
    ctx.resume().then(() => { if (ctx.state === 'running' && performance.now() - pedido < 400) ya(); }).catch(() => {});
  }

  window.SONIDO = {
    tocar,
    get prendido() { return prendido; },
    hay: !!AC,
    get estado() { return ctx ? ctx.state : 'sin armar'; },
    // ¿Sonó algo hace menos de tantos milisegundos? (para no pisar un sonido con el clic de siempre)
    reciente: ms => performance.now() - ultimo < ms,
    cambiar() {
      prendido = !prendido;
      try { localStorage.setItem('pelis.sonido', JSON.stringify(prendido)); } catch (e) { /* sin memoria igual funciona */ }
      if (prendido) tocar('listo');
      else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
      return prendido;
    },
  };
})();
