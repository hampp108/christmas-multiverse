/* CHRISTMAS MULTIVERSE
   A canvas-first arcade game. Everything visual in the arena is drawn below;
   the DOM is used only for menus and HUD controls. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  const ui = {
    hud: $('hud'), menu: $('menuScreen'), select: $('selectScreen'), pause: $('pauseScreen'),
    over: $('gameOverScreen'), how: $('howScreen'), board: $('leaderboardScreen'),
    playerName: $('playerName'), heroCards: $('heroCards'), selectedInfo: $('selectedHeroInfo'),
    modeButtons: $('modeButtons'), leaderboard: $('leaderboardList'), toast: $('toast')
  };
  let cw = innerWidth, ch = innerHeight, dpr = 1, last = 0, toastTimer = 0;
  let selectedHero = 'web', selectedMode = 'survival', soundEnabled = true;
  let keys = Object.create(null), pointer = { x: 0, y: 0, active: false, down: false }, manualAim = false, mouseMoveEnabled = true;
  let snow = [], stars = [], skyline = [], time = 0, cityLayer = null;
  const STORAGE = { scores: 'cmv-scores-v1', best: 'cmv-best-v1', unlocks: 'cmv-unlocks-v1', sound: 'cmv-sound-v1' };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const chance = (v) => Math.random() < v;
  const dist2 = (a, b) => { const x = a.x - b.x, y = a.y - b.y; return x * x + y * y; };
  const safeGet = (key, fallback) => { try { const saved = localStorage.getItem(key); return saved === null ? fallback : JSON.parse(saved); } catch { return fallback; } };
  const safeSet = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode can block storage */ } };

  const HEROES = {
    web: { name: 'WEB PHANTOM', color: '#ff596b', accent: '#58baff', speed: 305, health: 100, defence: 0, damage: 13, unlock: 0, special: 'WEB STORM', short: 'Energy webs slow enemies; storm pulls them close.', ability: 'Slowing Web Shot · Web Storm', projectile: 'web' },
    ring: { name: 'RING MASTER', color: '#ffd166', accent: '#ef594d', speed: 280, health: 125, defence: .09, damage: 16, unlock: 0, special: 'COSMIC RING BLAST', short: 'Ten orbiting rings turn defence into force.', ability: 'Ring Volley · Ring Shield · Cosmic Blast', projectile: 'ring' },
    sky: { name: 'SKY GUARDIAN', color: '#62dfff', accent: '#e7f5ff', speed: 350, health: 90, defence: 0, damage: 15, unlock: 0, special: 'METEOR STRIKE', short: 'Jet-powered armor with a devastating dive.', ability: 'Arc Bolt · Jet Boost · Meteor Strike', projectile: 'bolt' },
    frost: { name: 'FROST NOVA', color: '#aeefff', accent: '#6bc7ff', speed: 270, health: 150, defence: .17, damage: 14, unlock: 2500, special: 'ABSOLUTE ZERO', short: 'Ice crystals freeze an entire invasion.', ability: 'Ice Shard · Frost Shield · Absolute Zero', projectile: 'ice' },
    star: { name: 'STAR BLAZE', color: '#b6ec69', accent: '#ffd166', speed: 295, health: 110, defence: .05, damage: 18, unlock: 6500, special: "SANTA'S STARFALL", short: 'Festive magic turns the sky into a weapon.', ability: 'Star Shot · Starfall', projectile: 'star' }
  };
  const MODES = {
    survival: { name: 'SURVIVAL', description: 'Endless waves. Beat your best.', target: 14 },
    story: { name: 'STORY MODE', description: 'Six rescue missions and a finale.', target: 11 },
    boss: { name: 'BOSS RUSH', description: 'Face all three invasion commanders.', target: 0 },
    time: { name: 'TIME ATTACK', description: '90 seconds. Make every shot count.', target: 99 }
  };
  const ENEMY_TYPES = {
    snowbot: { name: 'OLAF SNOWMAN', color: '#a8e8ff', hp: 28, speed: 76, radius: 15, score: 65, damage: 11, weight: 45 },
    soldier: { name: 'SNOW SCOUT', color: '#ef5261', hp: 39, speed: 112, radius: 14, score: 95, damage: 13, weight: 28 },
    drone: { name: 'FLYING SNOWMAN', color: '#b899ff', hp: 34, speed: 92, radius: 13, score: 105, damage: 10, weight: 14, flying: true },
    guardian: { name: 'ICE GUARDIAN', color: '#4e9ed1', hp: 92, speed: 56, radius: 23, score: 210, damage: 19, weight: 8 },
    shadow: { name: 'SHADOW SNOWMAN', color: '#9251cc', hp: 58, speed: 130, radius: 16, score: 165, damage: 15, weight: 5 }
  };
  const POWERUPS = {
    health: { icon: '✚', color: '#ff6d78', label: 'HEALTH GIFT' }, shield: { icon: '✦', color: '#6ee9ff', label: 'SHIELD STAR' },
    speed: { icon: '⚡', color: '#abf18b', label: 'SPEED BOOST' }, double: { icon: '×2', color: '#ffbd5b', label: 'DOUBLE DAMAGE' },
    life: { icon: '♥', color: '#ff83aa', label: 'EXTRA LIFE' }, energy: { icon: '◇', color: '#c19cff', label: 'ENERGY CRYSTAL' },
    gold: { icon: '★', color: '#ffe36f', label: 'GOLDEN CHRISTMAS STAR' }, mystery: { icon: '?', color: '#fb9cff', label: 'MYSTERY GIFT' }
  };

  const game = {
    running: false, paused: false, ended: false, mode: 'survival', heroKey: 'web', player: null,
    enemies: [], bullets: [], enemyBullets: [], particles: [], pickups: [], texts: [], meteors: [],
    boss: null, score: 0, level: 1, kills: 0, waveKills: 0, waveTarget: 14, elapsed: 0,
    spawnTick: 0, powerTick: 0, santaTick: 0, uiTick: 0, combo: 1, comboTimer: 0,
    christmas: 0, goldenStars: 0, screenShake: 0, bannerTimer: 0, banner: '', bossDefeated: 0,
    timeLimit: 0, transition: null, result: '', runBest: 0, recordAnnounced: false, scoreParts: { enemies: 0, bosses: 0, stars: 0 }, stats: { destroyed: 0, gifts: 0, specials: 0 }
  };

  // -------- responsive canvas and ambient city ----------
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    cw = Math.max(1, rect.width); ch = Math.max(1, rect.height);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeSky();
  }
  function makeSky() {
    stars = Array.from({ length: Math.max(45, Math.floor(cw / 14)) }, () => ({ x: Math.random() * cw, y: Math.random() * ch * .57, r: rand(.3, 1.75), phase: rand(0, 8) }));
    snow = Array.from({ length: Math.max(90, Math.floor(cw / 7)) }, () => ({ x: Math.random() * cw, y: Math.random() * ch, r: rand(.5, 2.6), speed: rand(16, 55), sway: rand(0, 6), phase: rand(0, 8) }));
    skyline = []; let x = -30;
    while (x < cw + 50) { const w = rand(45, 116), h = rand(ch * .12, ch * .38); skyline.push({ x, w, h, hue: chance(.5) ? 205 : 222, seed: Math.random() * 99 }); x += w + rand(4, 18); }
  }
  addEventListener('resize', resize, { passive: true }); resize();

  // Cache the illustrated city on resize so its many details are not rebuilt every frame.
  function buildCityLayer() {
    cityLayer = document.createElement('canvas');
    const scale = Math.min(dpr, 1.5); cityLayer.width = Math.ceil(cw * scale); cityLayer.height = Math.ceil(ch * scale);
    const g = cityLayer.getContext('2d'); g.setTransform(scale, 0, 0, scale, 0, 0);
    const horizon = ch * .43, shopBottom = horizon + Math.min(38, ch * .06);
    // Distant towers: quieter colors make the closer storefronts stand out.
    skyline.forEach((b, i) => {
      const x = b.x, w = b.w * .9, height = Math.min(ch * .29, b.h * .72), y = horizon - height;
      g.fillStyle = i % 2 ? '#173a56' : '#1b425c'; g.fillRect(x, y, w, height);
      g.fillStyle = '#8fc4d5'; g.globalAlpha = .6; g.fillRect(x - 2, y - 3, w + 4, 4); g.globalAlpha = 1;
      if (i % 3 === 0) { g.fillStyle = '#244a62'; g.fillRect(x + w*.35, y - 13, w*.3, 13); g.fillStyle = '#b6e1e9'; g.fillRect(x + w*.34, y - 15, w*.32, 3); }
      for (let yy = y + 11; yy < horizon - 8; yy += 16) for (let xx = x + 8; xx < x + w - 7; xx += 13) { const lit = (Math.floor((xx + yy + b.seed) / 6) % 4 !== 0); g.fillStyle = lit ? 'rgba(255,211,133,.58)' : 'rgba(127,196,219,.19)'; g.fillRect(xx, yy, 4, 6); }
    });
    // A continuous row of cozy shopfronts, with windows, awnings and garlands.
    let x = -10, i = 0; const shopW = clamp(cw / 6.5, 96, 168);
    while (x < cw + shopW) {
      const w = shopW, height = Math.min(ch*.17, 120) * (i % 3 === 1 ? .88 : 1), top = shopBottom - height;
      g.fillStyle = ['#284f61','#574557','#235949','#70434b','#36566c','#534a65'][i % 6]; g.fillRect(x, top, w - 3, height);
      // Different roof shapes give the shops their own silhouettes.
      if (i % 3 === 0) { g.fillStyle = '#365465'; g.beginPath(); g.moveTo(x+w*.13,top); g.lineTo(x+w*.5,top-20); g.lineTo(x+w*.87,top); g.closePath(); g.fill(); g.strokeStyle='#c3e7e9';g.lineWidth=3;g.beginPath();g.moveTo(x+w*.13,top);g.lineTo(x+w*.5,top-20);g.lineTo(x+w*.87,top);g.stroke(); }
      g.fillStyle = '#a9d6df'; g.fillRect(x - 2, top - 4, w + 1, 5); g.fillStyle = 'rgba(234,253,255,.9)'; g.fillRect(x, top - 7, w - 4, 4);
      g.fillStyle = '#132c3d'; g.fillRect(x + 8, top + 24, w - 18, height - 33);
      const glass = g.createLinearGradient(0, top + 28, 0, shopBottom - 10); glass.addColorStop(0, ['#f0c187','#efad8a','#e4ba75','#edc299','#ead393','#d8bca0'][i%6]); glass.addColorStop(1, '#795f59'); g.fillStyle = glass; g.fillRect(x + 12, top + 28, w - 26, height - 41);
      // Layered silhouettes suggest toys, gifts and decorations behind glass.
      if (height > 65) {
        const base = shopBottom - 13, center = x + w*.5; g.save(); g.beginPath(); g.rect(x+12,top+29,w-26,height-42); g.clip();
        g.fillStyle = 'rgba(34,43,48,.5)'; g.fillRect(x+14,base-4,w-30,4);
        if (i%3 === 0) { g.fillStyle='#ca5960';g.fillRect(x+20,base-19,16,15);g.fillStyle='#f3d385';g.fillRect(x+26,base-19,3,15);g.fillRect(x+20,base-14,16,2); g.fillStyle='#527e6c';g.fillRect(x+40,base-25,13,21);g.fillStyle='#f5dca8';g.fillRect(x+45,base-25,3,21); }
        else if (i%3 === 1) { g.fillStyle='#e9ddd0';g.fillRect(x+20,base-16,12,11);g.strokeStyle='#e9ddd0';g.lineWidth=2;g.beginPath();g.arc(x+33,base-11,4,-Math.PI/2,Math.PI/2);g.stroke();g.strokeStyle='rgba(255,247,230,.6)';g.beginPath();g.moveTo(x+24,base-20);g.quadraticCurveTo(x+19,base-26,x+25,base-29);g.stroke(); g.fillStyle='#d75c62';g.fillRect(x+43,base-12,11,8); }
        else { g.fillStyle='#31745d';g.beginPath();g.moveTo(x+29,base-32);g.lineTo(x+14,base-5);g.lineTo(x+44,base-5);g.closePath();g.fill();for(let j=0;j<4;j++){g.fillStyle=['#ffe39b','#ff8585'][j%2];g.beginPath();g.arc(x+22+(j%2)*12,base-10-Math.floor(j/2)*8,2,0,7);g.fill();} }
        g.fillStyle='rgba(240,250,255,.16)';g.beginPath();g.moveTo(x+18,top+29);g.lineTo(x+25,top+29);g.lineTo(x+16,base-4);g.lineTo(x+12,base-4);g.closePath();g.fill();g.restore();
      }
      g.strokeStyle = '#593f40'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w*.5, top + 28); g.lineTo(x + w*.5, shopBottom - 10); g.moveTo(x + 12, top + height*.58); g.lineTo(x + w - 14, top + height*.58); g.stroke();
      // Alternating canvas awnings and snow on the sill.
      g.fillStyle = i % 2 ? '#a64c55' : '#246856'; g.fillRect(x + 5, top + 12, w - 13, 10);
      for (let stripe = x + 9; stripe < x + w - 10; stripe += 18) { g.fillStyle = '#f7e9d9'; g.fillRect(stripe, top + 12, 7, 10); }
      g.fillStyle = '#dff9ff'; g.fillRect(x + 7, top + 9, w - 17, 3); g.fillRect(x + 7, shopBottom - 9, w - 17, 3);
      g.strokeStyle = '#3e8067'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 7, top + 24); g.quadraticCurveTo(x + w*.5, top + 33, x + w - 10, top + 24); g.stroke();
      for (let k=0;k<5;k++) { g.fillStyle = ['#ffdd81','#ff8990','#9ae8ca'][k%3]; g.beginPath(); g.arc(x+15+k*(w-34)/4,top+26+Math.sin(k/4*Math.PI)*3,1.6,0,Math.PI*2); g.fill(); }
      if (height > 65) { g.save(); g.fillStyle = '#1b303d'; g.fillRect(x+w*.29, top+37, w*.42, 11); g.strokeStyle='#e2bf83';g.lineWidth=1;g.strokeRect(x+w*.29,top+37,w*.42,11);g.fillStyle = '#ffe3a4'; g.font = 'bold 7px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['TOYS','COCOA','GIFTS','BAKERY','LIGHTS','SKATES'][i%6], x+w*.5, top+42.5); g.restore(); }
      x += w - 2; i++;
    }
    // Snowy plaza: muted cool tones and fine paving keep game pieces readable.
    const floor = g.createLinearGradient(0, shopBottom, 0, ch); floor.addColorStop(0,'#2a5668'); floor.addColorStop(.23,'#173e53'); floor.addColorStop(1,'#0b293f'); g.fillStyle = floor; g.fillRect(0, shopBottom, cw, ch - shopBottom);
    g.fillStyle = '#c1e6ec'; g.fillRect(0,shopBottom-2,cw,5); g.fillStyle = 'rgba(235,252,255,.6)'; g.fillRect(0,shopBottom+3,cw,2);
    g.strokeStyle = 'rgba(175,224,230,.065)'; g.lineWidth = 1; for (let row=0;row<8;row++) { const t=(row+1)/8, y=shopBottom + (ch-shopBottom)*t*t; g.beginPath(); g.moveTo(0,y); g.lineTo(cw,y); g.stroke(); }
    for (let col=-5;col<=5;col++) { g.beginPath(); g.moveTo(cw*.5+col*22,shopBottom); g.lineTo(cw*.5+col*cw*.18,ch); g.stroke(); }
    // Reflections and snow patches add depth without obscuring the action.
    for(let n=0;n<20;n++){const px=((n*173+47)%Math.max(1,Math.floor(cw))),py=shopBottom+(ch-shopBottom)*(.08+((n*53)%83)/100);g.fillStyle=n%3===0?'rgba(255,220,151,.065)':'rgba(203,240,248,.055)';g.beginPath();g.ellipse(px,py,7+(n%4)*5,1.5+(n%3),0,0,Math.PI*2);g.fill();}
    g.fillStyle='rgba(226,248,251,.3)';g.beginPath();g.moveTo(0,shopBottom);g.quadraticCurveTo(cw*.04,shopBottom-12,cw*.12,shopBottom+1);g.lineTo(0,shopBottom+8);g.closePath();g.fill();g.beginPath();g.moveTo(cw,shopBottom);g.quadraticCurveTo(cw*.96,shopBottom-12,cw*.88,shopBottom+1);g.lineTo(cw,shopBottom+8);g.closePath();g.fill();
    // Warm street lamps and candy-cane posts frame the boulevard.
    for (const side of [0,1]) {
      const lx = side ? cw - 75 : 75; const ly = shopBottom - 4;
      g.fillStyle = '#14313c'; g.fillRect(lx-2,ly-47,4,47); g.fillRect(lx-7,ly-4,14,4); g.fillStyle = 'rgba(255,215,136,.14)'; g.beginPath(); g.arc(lx,ly-51,18,0,Math.PI*2); g.fill(); g.fillStyle = '#ffe8a9'; g.fillRect(lx-5,ly-57,10,12); g.fillStyle = '#27475a'; g.fillRect(lx-6,ly-59,12,3); g.fillRect(lx-6,ly-46,12,3);
      const caneX = side ? cw-17 : 17; g.lineWidth = 6; g.strokeStyle = '#f6f7ef'; g.beginPath(); g.moveTo(caneX,ly); g.lineTo(caneX,ly-21); g.quadraticCurveTo(caneX+(side?-8:8),ly-28,caneX+(side?-11:11),ly-20); g.stroke(); g.strokeStyle = '#d84f59'; g.lineWidth = 2; g.beginPath(); g.moveTo(caneX-3,ly-5); g.lineTo(caneX+3,ly-10); g.moveTo(caneX-3,ly-14); g.lineTo(caneX+3,ly-19); g.stroke();
    }
    // Decorative trees and presents stay at the far edges of the arena.
    for (const side of [0,1]) {
      const tx = side ? cw-32 : 32, ty = shopBottom-5, unit = clamp(cw/30,18,30); g.fillStyle = '#785544'; g.fillRect(tx-4,ty-2,8,13);
      for (let tier=0;tier<3;tier++) { const y=ty-8-tier*unit*.65, r=unit*(1-tier*.18); g.fillStyle = tier%2 ? '#16634f' : '#125642'; g.beginPath(); g.moveTo(tx,y-unit); g.lineTo(tx-r,y+5); g.lineTo(tx+r,y+5); g.closePath(); g.fill(); g.strokeStyle='rgba(217,249,247,.8)';g.lineWidth=2;g.beginPath();g.moveTo(tx-r*.7,y);g.quadraticCurveTo(tx,y+5,tx+r*.7,y);g.stroke(); }
      for(let light=0;light<8;light++){g.fillStyle=['#ffdc79','#ff7784','#98e7ff'][light%3];g.beginPath();g.arc(tx+Math.sin(light*4)*unit*.55,ty-15-light*unit*.22,2,0,Math.PI*2);g.fill();}
      g.fillStyle='#c84352';g.fillRect(tx+(side?-24:12),ty+2,15,12);g.fillStyle='#ffd878';g.fillRect(tx+(side?-18:18),ty+2,3,12);g.fillRect(tx+(side?-24:12),ty+6,15,2);
    }
  }

  function drawBackground(dt, dangerous = false) {
    // The supplied image sits behind the transparent game canvas. Clear each
    // frame and add a light contrast veil so white snowmen remain visible.
    ctx.save(); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,cw,ch);
    const veil = ctx.createLinearGradient(0,0,0,ch);
    veil.addColorStop(0, dangerous ? 'rgba(37,12,31,.42)' : 'rgba(11,29,43,.20)');
    veil.addColorStop(1, dangerous ? 'rgba(24,10,29,.57)' : 'rgba(7,27,43,.38)');
    ctx.fillStyle = veil; ctx.fillRect(0,0,cw,ch); ctx.restore();
    // Northern lights.
    ctx.save(); ctx.globalAlpha = dangerous ? .1 : .12; ctx.filter = 'blur(20px)';
    for (let i = 0; i < 3; i++) { const y = 80 + i * 50 + Math.sin(time * .0003 + i) * 28; const g = ctx.createLinearGradient(0, y, cw, y + 110); g.addColorStop(0, 'transparent'); g.addColorStop(.28, i % 2 ? '#56dfff' : '#36d488'); g.addColorStop(.62, '#9b71ff'); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(cw * .28, y - 50, cw * .62, y + 90, cw, y - 25); ctx.lineTo(cw, y + 90); ctx.bezierCurveTo(cw * .6, y + 170, cw * .25, y + 25, 0, y + 100); ctx.fill(); } ctx.restore();
    stars.forEach(s => { ctx.globalAlpha = .34 + Math.sin(time * .002 + s.phase) * .28; ctx.fillStyle = '#e5f9ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1;
    // Illuminated festive garlands hang above the skyline.
    ctx.save(); ctx.strokeStyle = 'rgba(165,235,255,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 28); ctx.quadraticCurveTo(cw * .25, 100, cw * .5, 35); ctx.quadraticCurveTo(cw * .75, 100, cw, 28); ctx.stroke();
    for (let i = 0; i < 28; i++) { const x = cw * i / 27, u = (i % 14) / 13, y = 30 + 31 * Math.sin(u * Math.PI); ctx.fillStyle = ['#ff667d','#ffe18a','#75f0c1','#80dfff'][i % 4]; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12 + 5 * Math.sin(time / 400 + i); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } ctx.restore();
    drawSnow(dt, dangerous);
  }
  function drawTree(x, y, scale) { ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.fillStyle = '#104a47'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, -54 + i * 17); ctx.lineTo(-27 + i * 4, -10 + i * 7); ctx.lineTo(27 - i * 4, -10 + i * 7); ctx.fill(); } ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(Math.sin(i * 4.1) * (8 + i), -17 - i * 7, 2, 0, 7); ctx.fill(); } ctx.restore(); }
  function drawSnow(dt, dangerous) { snow.forEach(s => { s.y += s.speed * dt * (dangerous ? 2.2 : 1); s.x += Math.sin(time * .001 + s.phase) * s.sway * dt; if (s.y > ch + 4) { s.y = -4; s.x = Math.random() * cw; } if (s.x < -5) s.x = cw + 5; if (s.x > cw + 5) s.x = -5; ctx.fillStyle = '#f5fcff'; ctx.globalAlpha = .35 + s.r / 5; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1; }
  function drawSanta() { const cycle = (game.santaTick / 1000) % 16; if (cycle > 4.5) return; const x = -100 + (cycle / 4.5) * (cw + 200), y = ch * .18 + Math.sin(cycle * 3) * 15; ctx.save(); ctx.translate(x, y); ctx.globalAlpha = .75; ctx.strokeStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 11; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, 6); ctx.lineTo(22, 0); ctx.stroke(); ctx.fillStyle = '#dd3949'; ctx.fillRect(-17, -5, 27, 11); ctx.fillStyle = '#f5fbff'; ctx.fillRect(-18, 4, 28, 3); for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(18 + i * 14, -3 + Math.sin(time / 120 + i) * 4, 5, 0, 7); ctx.fill(); } ctx.restore(); }

  // -------- menus and persistence ----------
  function bestScore() { return Number(safeGet(STORAGE.best, 0)) || 0; }
  function unlocked(key) { return HEROES[key].unlock === 0 || bestScore() >= HEROES[key].unlock || !!safeGet(STORAGE.unlocks, {})[key]; }
  function format(n) { return Math.floor(n).toLocaleString(); }
  function setScreen(screen, on) { screen.classList.toggle('active', on); screen.setAttribute('aria-hidden', String(!on)); }
  function showOnly(screen) { [ui.menu, ui.select, ui.pause, ui.over, ui.how, ui.board].forEach(s => setScreen(s, s === screen)); }
  function showToast(message, ms = 1600) { clearTimeout(toastTimer); ui.toast.textContent = message; ui.toast.classList.add('show'); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms); }
  function renderMenu() { $('menuBest').textContent = format(bestScore()); $('soundButton').textContent = `SOUND: ${soundEnabled ? 'ON' : 'OFF'}`; }
  // The selection portraits use local SVG shapes so every hero has a recognizable costume.
  function heroPortrait(key) {
    // Each portrait shows the same playable Santa with a different guardian power.
    const effects = {
      web: `<g fill="none" stroke="#a4eaff" stroke-width="2" opacity=".85"><path d="M7 64Q80 3 153 64M7 85Q80 24 153 85M7 106Q80 45 153 106M8 63l26 47M32 45l17 72M56 34l8 84M104 34l-8 84M128 45l-17 72M152 63l-26 47"/><circle cx="18" cy="61" r="3"/><circle cx="143" cy="67" r="3"/></g><path d="M25 102q-8 13-13 24m123-24q8 13 13 24" fill="none" stroke="#77d6ff" stroke-width="3"/>`,
      ring: `<ellipse cx="80" cy="87" rx="69" ry="48" fill="none" stroke="#ffd77d" stroke-width="1.5" opacity=".5"/><g fill="#663d27" stroke="#ffe08b" stroke-width="4"><circle cx="16" cy="63" r="6"/><circle cx="10" cy="86" r="6"/><circle cx="17" cy="108" r="6"/><circle cx="35" cy="126" r="6"/><circle cx="57" cy="135" r="6"/><circle cx="103" cy="135" r="6"/><circle cx="125" cy="126" r="6"/><circle cx="143" cy="108" r="6"/><circle cx="150" cy="86" r="6"/><circle cx="144" cy="63" r="6"/></g>`,
      sky: `<path d="M50 71 10 82l9 32 35-20M110 71l40 11-9 32-35-20" fill="#719dbb" stroke="#d7f8ff" stroke-width="4" stroke-linejoin="round"/><path d="M23 105 14 142l30-29m93-8 9 37-30-29" fill="#61dfff" opacity=".85"/><path d="M28 84 48 78M132 84 112 78" stroke="#f4ffff" stroke-width="3"/>`,
      frost: `<g fill="#80d7ef" stroke="#eaffff" stroke-width="3" stroke-linejoin="round"><path d="M46 77 13 64l18-3-15-24 26 13-2-27 22 27Z"/><path d="m114 77 33-13-18-3 15-24-26 13 2-27-22 27Z"/></g><g fill="none" stroke="#eaffff" stroke-width="2"><path d="M16 112v22m-11-11h22m-19-8 16 16m0-16-16 16M144 112v22m-11-11h22m-19-8 16 16m0-16-16 16"/></g>`,
      star: `<path d="M43 68 10 139l70-20 70 20-33-71" fill="#145840" stroke="#f7d279" stroke-width="3"/><g fill="#ffe27e"><path d="m17 46 3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1ZM143 40l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z"/><circle cx="25" cy="91" r="3"/><circle cx="135" cy="88" r="3"/></g><rect x="9" y="119" width="22" height="19" rx="2" fill="#218f68" stroke="#ffe395" stroke-width="2"/><path d="M20 119v19m-11-10h22" stroke="#ffe395" stroke-width="2"/>`
    };
    const accent = { web:'#7ddfff', ring:'#ffd473', sky:'#9aeaff', frost:'#c2f6ff', star:'#ffe07e' }[key];
    const heldPower = {
      web: `<circle r="10" fill="#243f68" stroke="#b8efff" stroke-width="2"/><path d="M-10 0H10M0-10V10M-7-7 7 7M7-7-7 7M-7-4Q0-1 7-4M-7 4Q0 1 7 4" fill="none" stroke="#b8efff" stroke-width="1"/>`,
      ring: `<circle r="8" fill="#fff0b0" fill-opacity=".3" stroke="#ffdb71" stroke-width="3"/><ellipse rx="14" ry="5" fill="none" stroke="#fff0aa" stroke-width="2" transform="rotate(-25)"/>`,
      sky: `<path d="M-7 8Q-15 1-10-8L-3-3 2-13 5-5 12-8Q17 2 7 9Z" fill="#ffb14b" stroke="#ffe9a4" stroke-width="2"/><circle r="6" fill="#80e9ff" stroke="#e9ffff" stroke-width="2"/>`,
      frost: `<path d="M0-13V13M-11-6 11 6M-11 6 11-6M-4-9 0-6 4-9M-4 9 0 6 4 9" fill="none" stroke="#d9faff" stroke-width="2.8" stroke-linecap="round"/><circle r="3" fill="#a9f4ff"/>`,
      star: `<path d="M0-13 3.5-4 13-4 5 2 8 12 0 6-8 12-5 2-13-4-3.5-4Z" fill="#ffe076" stroke="#fff4bb" stroke-width="2" stroke-linejoin="round"/>`
    };
    return `<svg class="hero-art santa-art" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      <defs><radialGradient id="coat-${key}" cx="35%" cy="25%" r="75%"><stop stop-color="#ff7b7e"/><stop offset=".5" stop-color="#dc2638"/><stop offset="1" stop-color="#851427"/></radialGradient><linearGradient id="beard-${key}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#f1f8fc"/><stop offset="1" stop-color="#a8c4d3"/></linearGradient><radialGradient id="face-${key}"><stop stop-color="#ffe1cd"/><stop offset="1" stop-color="#e6937c"/></radialGradient></defs>
      <ellipse cx="80" cy="148" rx="54" ry="7" fill="#020f20" opacity=".55"/>${effects[key]}
      <svg x="24" y="26" width="112" height="120" viewBox="0 0 887 887" overflow="hidden"><image href="${$('characterSprites').src}" x="0" y="0" width="1774" height="887"/></svg>
      <g class="held-power" transform="translate(123 105)" aria-hidden="true">${heldPower[key]}</g>
    </svg>`;
  }
  function renderHeroCards() {
    ui.heroCards.innerHTML = '';
    Object.entries(HEROES).forEach(([key, h], index) => {
      const available = unlocked(key); const card = document.createElement('button');
      card.className = `hero-card ${key === selectedHero ? 'selected' : ''} ${available ? '' : 'locked'}`; card.style.setProperty('--hero', h.color); card.type = 'button';
      card.innerHTML = `<div class="card-top"><div class="card-num">GUARDIAN 0${index + 1}</div><h3>${h.name}</h3></div><div class="portrait">${heroPortrait(key)}</div><div class="ability">${h.special}</div><p class="desc">${h.short}</p><div class="mini-stats"><span>SPD <b>${Math.round(h.speed / 10)}</b></span><span>HULL <b>${h.health}</b></span><span>DMG <b>${h.damage}</b></span></div>${available ? '' : `<div class="lock-stamp">🔒<br>UNLOCK AT ${format(h.unlock)}</div>`}`;
      if (available) card.addEventListener('click', () => { selectedHero = key; renderHeroCards(); renderSelectionDetails(); beep(520, .04, 'sine'); });
      ui.heroCards.appendChild(card);
    });
  }
  function renderSelectionDetails() { const h = HEROES[selectedHero]; ui.selectedInfo.innerHTML = `<strong>${h.name} // ${h.special}</strong>${h.ability}<br><span>Speed ${h.speed} · Hull ${h.health} · Defence ${Math.round(h.defence * 100)}%</span>`; }
  function renderModes() { ui.modeButtons.innerHTML = ''; Object.entries(MODES).forEach(([key, m]) => { const b = document.createElement('button'); b.className = `mode-button ${key === selectedMode ? 'active' : ''}`; b.textContent = m.name; b.title = m.description; b.onclick = () => { selectedMode = key; renderModes(); beep(440, .04, 'sine'); }; ui.modeButtons.appendChild(b); }); }
  function openSelect() { renderHeroCards(); renderSelectionDetails(); renderModes(); showOnly(ui.select); }
  function renderLeaderboard() { const scores = safeGet(STORAGE.scores, []); ui.leaderboard.innerHTML = ''; if (!scores.length) { ui.leaderboard.innerHTML = '<li class="empty-board">No missions recorded yet.<br>Be the first guardian on the board.</li>'; return; } scores.slice(0, 10).forEach((s, i) => { const li = document.createElement('li'); li.innerHTML = `<b>#${String(i + 1).padStart(2, '0')}</b><span><span class="board-name"></span><small></small></span><strong>${format(s.score)}</strong><small>${s.mode || 'SURVIVAL'}</small>`; li.querySelector('.board-name').textContent = s.name; li.querySelector('small').textContent = ` · ${s.hero}`; ui.leaderboard.appendChild(li); }); }
  function saveScore() {
    const name = (ui.playerName.value.trim().toUpperCase() || 'GUARDIAN').slice(0, 14); const previous = bestScore(); const score = Math.floor(game.score); const newBest = score > previous;
    if (newBest) safeSet(STORAGE.best, score);
    const unlockState = safeGet(STORAGE.unlocks, {}); Object.entries(HEROES).forEach(([key, h]) => { if (h.unlock && Math.max(previous, score) >= h.unlock) unlockState[key] = true; }); safeSet(STORAGE.unlocks, unlockState);
    const scores = safeGet(STORAGE.scores, []); scores.push({ name, score, hero: HEROES[game.heroKey].name, mode: MODES[game.mode].name, date: Date.now() }); scores.sort((a, b) => b.score - a.score); safeSet(STORAGE.scores, scores.slice(0, 10));
    return { newBest, best: Math.max(previous, score) };
  }

  // -------- Web Audio: intentionally lightweight, no asset files ----------
  let audioContext = null;
  function beep(freq = 400, duration = .06, wave = 'square', rise = 0) {
    if (!soundEnabled) return;
    try { audioContext ||= new (window.AudioContext || window.webkitAudioContext)(); if (audioContext.state === 'suspended') audioContext.resume(); const o = audioContext.createOscillator(), gain = audioContext.createGain(); o.type = wave; o.frequency.setValueAtTime(freq, audioContext.currentTime); if (rise) o.frequency.linearRampToValueAtTime(freq + rise, audioContext.currentTime + duration); gain.gain.setValueAtTime(.035, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration); o.connect(gain).connect(audioContext.destination); o.start(); o.stop(audioContext.currentTime + duration); } catch { /* audio is optional */ }
  }
  function sound(name) { const map = { shoot: [360, .045, 'square', 180], hit: [105, .06, 'sawtooth', 30], power: [330, .22, 'sine', 630], boss: [95, .35, 'sawtooth', -25], pickup: [620, .13, 'sine', 260], victory: [400, .36, 'sine', 420], over: [170, .35, 'sine', -60], button: [470, .04, 'square', 50] }; beep(...map[name]); }

  // -------- game setup ----------
  function resetGame() {
    const h = HEROES[selectedHero];
    Object.assign(game, { running: true, paused: false, ended: false, mode: selectedMode, heroKey: selectedHero, enemies: [], bullets: [], enemyBullets: [], particles: [], pickups: [], texts: [], meteors: [], boss: null, score: 0, level: 1, kills: 0, waveKills: 0, waveTarget: MODES[selectedMode].target, elapsed: 0, spawnTick: 0, powerTick: 0, santaTick: -3000, uiTick: 0, combo: 1, comboTimer: 0, christmas: 0, goldenStars: 0, screenShake: 0, bannerTimer: 4, banner: selectedMode === 'boss' ? 'BOSS RUSH // PREPARE' : `${MODES[selectedMode].name} // MISSION 01`, bossDefeated: 0, timeLimit: selectedMode === 'time' ? 90 : 0, result: '', stats: { destroyed: 0, gifts: 0, specials: 0 } });
    pointer.down = false; pointer.active = false; keys = Object.create(null); game.runBest = bestScore(); game.recordAnnounced = false; game.scoreParts = { enemies: 0, bosses: 0, stars: 0 };
    game.player = { x: cw * .5, y: ch * .64, vx: 0, vy: 0, faceX: 0, faceY: -1, dashX: 0, dashY: -1, r: 16, health: h.health, maxHealth: h.health, lives: 3, energy: 100, fireCD: 0, specialCD: 0, shieldEnd: 0, shieldCD: 0, dashEnd: 0, dashCD: 0, invincible: 0, damageBoostEnd: 0, speedBoostEnd: 0, rings: 0, hitFlash: 0 };
    showOnly(null); ui.hud.classList.remove('hidden'); updateHud(); sound('button');
    game.transition = selectedMode === 'boss' ? { action: 'boss', remaining: .85 } : null;
  }
  function startGame() { if (!unlocked(selectedHero)) return; ui.playerName.value = (ui.playerName.value || 'GUARDIAN').slice(0, 14); resetGame(); }
  function endGame(result = 'defeat') {
    if (game.ended) return; game.ended = true; game.running = false; game.result = result; ui.hud.classList.add('hidden');
    const record = saveScore(); $('resultKicker').textContent = result === 'victory' ? 'CHRISTMAS IS SAFE' : result === 'time' ? 'TIME EXPIRED' : 'GUARDIAN DOWN'; $('resultTitle').textContent = result === 'victory' ? 'MISSION COMPLETE' : result === 'time' ? 'TIME ATTACK COMPLETE' : 'FROZEN INVASION'; $('finalScore').textContent = format(game.score); $('resultBest').textContent = `PERSONAL BEST: ${format(record.best)}`; $('newRecord').classList.toggle('hidden', !record.newBest); $('resultStats').innerHTML = `<span>ENEMIES<b>${game.stats.destroyed}</b></span><span>GIFTS<b>${game.stats.gifts}</b></span><span>SPECIALS<b>${game.stats.specials}</b></span><span>LEVEL<b>${game.level}</b></span>`; $('scoreBreakdown').innerHTML = `<span>ENEMIES <b>${format(game.scoreParts.enemies)}</b></span><span>BOSSES <b>${format(game.scoreParts.bosses)}</b></span><span>STARS <b>${format(game.scoreParts.stars)}</b></span><small>Enemy and star scores include combo and Christmas bonuses.</small>`; setScreen(ui.over, true); renderMenu(); renderLeaderboard(); sound(result === 'victory' ? 'victory' : 'over');
  }
  function pauseGame() { if (!game.running || game.ended) return; game.paused = true; pointer.down = false; pointer.active = false; keys = Object.create(null); setScreen(ui.pause, true); }
  function resumeGame() { game.paused = false; setScreen(ui.pause, false); last = performance.now(); }

  // -------- spawning and combat ----------
  function edgeSpawn(radius = 20) { const side = Math.floor(Math.random() * 4); if (side === 0) return { x: -radius, y: rand(40, ch - 90) }; if (side === 1) return { x: cw + radius, y: rand(40, ch - 90) }; if (side === 2) return { x: rand(30, cw - 30), y: -radius }; return { x: rand(30, cw - 30), y: ch + radius }; }
  function enemyChoice() { const weights = Object.entries(ENEMY_TYPES).filter(([key]) => game.level > 1 || key === 'snowbot' || key === 'soldier').filter(([key]) => game.level > 2 || key !== 'guardian').filter(([key]) => game.level > 3 || key !== 'shadow'); const total = weights.reduce((a, [, e]) => a + e.weight, 0); let pick = Math.random() * total; for (const [key, e] of weights) { pick -= e.weight; if (pick <= 0) return key; } return 'snowbot'; }
  function spawnEnemy(type) {
    type ||= enemyChoice(); const base = ENEMY_TYPES[type], pos = edgeSpawn(base.radius + 10), levelScale = 1 + (game.level - 1) * .12;
    game.enemies.push({ type, x: pos.x, y: pos.y, r: base.radius, hp: Math.round(base.hp * levelScale), maxHp: Math.round(base.hp * levelScale), speed: base.speed * (1 + (game.level - 1) * .025), score: base.score, damage: base.damage * (1 + game.level * .04), color: base.color, angle: Math.random() * 7, shoot: rand(1.1, 2.5), freeze: 0, hit: 0, seed: Math.random() * 7, dead: false });
  }
  function spawnBoss() {
    if (!game.running || game.boss) return; const index = game.bossDefeated % 3; const bosses = [
      { name: 'FROST KING', type: 'king', color: '#80ddff', hp: 950, radius: 58 }, { name: 'DARK TOY COMMANDER', type: 'toy', color: '#ff5868', hp: 1200, radius: 57 }, { name: 'THE DARK CHRISTMAS TREE', type: 'tree', color: '#a86bff', hp: 1550, radius: 70 }
    ]; const b = bosses[index], hp = Math.round(b.hp * (1 + (game.level - 1) * .17)); game.boss = { ...b, x: cw * .5, y: -90, targetY: ch * .25, hp, maxHp: hp, phase: 1, attack: 1.5, spawn: 3.2, age: 0, entering: true, hit: 0, angle: 0 }; game.banner = `⚠ ${b.name} DETECTED ⚠`; game.bannerTimer = 3.1; game.screenShake = 8; showToast(`WARNING — ${b.name}`, 2300); sound('boss'); updateHud();
  }
  function spawnPickup(x, y, forced) { const keys = ['health', 'shield', 'speed', 'double', 'life', 'energy', 'mystery']; const type = forced || (Math.random() < .21 ? 'gold' : keys[Math.floor(Math.random() * keys.length)]); game.pickups.push({ x, y, type, r: 12, age: 0, vy: rand(-10, 10) }); }
  function makeBullet(x, y, dx, dy, options = {}) { const len = Math.hypot(dx, dy) || 1; return { x, y, vx: dx / len * (options.speed || 490), vy: dy / len * (options.speed || 490), r: options.r || 5, damage: options.damage || 10, color: options.color || '#fff', life: options.life || 1.4, kind: options.kind || 'bolt', pierce: options.pierce || 0, homing: options.homing || 0, hero: options.hero || '', hitTargets: new Set() }; }
  function nearestTarget(x, y) { let target = game.boss || null, nearest = target ? dist2({ x, y }, target) : Infinity; game.enemies.forEach(e => { const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < nearest) { nearest = d; target = e; } }); return target; }
  function normalAttack() {
    const p = game.player, h = HEROES[game.heroKey]; if (!p || p.fireCD > 0) return; p.fireCD = game.heroKey === 'sky' ? .11 : .16; const target = manualAim && pointer.active ? pointer : nearestTarget(p.x, p.y); let dx = p.faceX, dy = p.faceY; if (target && dist2(target, p) > 16) { dx = target.x - p.x; dy = target.y - p.y; } p.aimAngle = Math.atan2(dy, dx);
    const boost = game.elapsed * 1000 < p.damageBoostEnd ? 2 : 1, damage = h.damage * boost;
    if (game.heroKey === 'web') { game.bullets.push(makeBullet(p.x, p.y - 11, dx, dy, { damage, color: '#62dcff', kind: 'web', speed: 520, r: 5, pierce: 1, hero: 'web' })); }
    if (game.heroKey === 'ring') { [-.13, 0, .13].forEach(offset => { const a = Math.atan2(dy, dx) + offset; game.bullets.push(makeBullet(p.x, p.y, Math.cos(a), Math.sin(a), { damage, color: '#ffd166', kind: 'ring', speed: 500, r: 6, hero: 'ring' })); }); }
    if (game.heroKey === 'sky') { [-.07, .07].forEach(offset => { const a = Math.atan2(dy, dx) + offset; game.bullets.push(makeBullet(p.x + offset * 80, p.y, Math.cos(a), Math.sin(a), { damage, color: '#a8efff', kind: 'bolt', speed: 610, r: 4, hero: 'sky' })); }); }
    if (game.heroKey === 'frost') { game.bullets.push(makeBullet(p.x, p.y, dx, dy, { damage, color: '#c6f8ff', kind: 'ice', speed: 430, r: 7, pierce: 1, hero: 'frost' })); }
    if (game.heroKey === 'star') { game.bullets.push(makeBullet(p.x, p.y, dx, dy, { damage, color: '#ffe46b', kind: 'star', speed: 470, r: 7, pierce: 1, hero: 'star' })); }
    emit(p.x, p.y, h.color, 3, 34); sound('shoot');
  }
  function defend() { const p = game.player; if (!p || p.shieldCD > 0 || p.energy < 15) return; p.energy -= 15; p.shieldCD = 6; p.shieldEnd = game.elapsed * 1000 + 2650 + (game.heroKey === 'ring' ? 700 : 0); game.banner = `${HEROES[game.heroKey].name} SHIELD ACTIVE`; game.bannerTimer = 1.5; emit(p.x, p.y, HEROES[game.heroKey].color, 23, 110); sound('power'); }
  function dash() { const p = game.player; if (!p || p.dashCD > 0) return; const x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0), length = Math.hypot(x, y); p.dashCD = 3.6; p.dashEnd = game.elapsed * 1000 + 220; p.dashX = length ? x / length : p.faceX; p.dashY = length ? y / length : p.faceY; p.invincible = Math.max(p.invincible, .24); emit(p.x, p.y, '#d9fbff', 20, 110); }
  function special() {
    const p = game.player, hero = game.heroKey; if (!p || p.energy < 50 || p.specialCD > 0) { showToast('SPECIAL ENERGY REQUIRED', 850); return; } p.energy -= 50; p.specialCD = 1.2; game.stats.specials++; game.banner = `✦ ${HEROES[hero].special} ✦`; game.bannerTimer = 2.1; sound('power'); game.screenShake = 7;
    if (hero === 'web') { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; game.bullets.push(makeBullet(p.x, p.y, Math.cos(a), Math.sin(a), { damage: 31, color: '#6ce9ff', kind: 'web', speed: 380, r: 7, pierce: 2, hero })); } game.enemies.forEach(e => { e.x += (p.x - e.x) * .28; e.y += (p.y - e.y) * .28; }); }
    if (hero === 'ring') { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; game.bullets.push(makeBullet(p.x, p.y, Math.cos(a), Math.sin(a), { damage: 36, color: '#ffe07a', kind: 'ring', speed: 430, r: 9, pierce: 3, hero })); } p.shieldEnd = game.elapsed * 1000 + 3000; }
    if (hero === 'sky') { const target = nearestTarget(p.x, p.y) || { x: cw * .5, y: ch * .45 }; game.meteors.push({ x: target.x, y: target.y, timer: .75, r: 130, damage: 105 }); }
    if (hero === 'frost') { game.enemies.forEach(e => { e.freeze = 4.4; hurtEnemy(e, 26, p.x, p.y); }); if (game.boss) hurtBoss(48); emit(p.x, p.y, '#aff6ff', 65, 250); }
    if (hero === 'star') { for (let i = 0; i < 15; i++) game.meteors.push({ x: rand(55, cw - 55), y: rand(ch * .17, ch * .78), timer: rand(.25, 1.25), r: 72, damage: 50, gold: true }); }
  }
  function enemyShoot(e, target = game.player) { if (!target) return; game.enemyBullets.push(makeBullet(e.x, e.y, target.x - e.x, target.y - e.y, { speed: 250, r: 5, damage: e.damage || 10, color: e.color, kind: 'enemy', life: 3 })); }
  function hurtEnemy(e, amount, fromX, fromY) { if (e.dead) return; e.hp -= amount; e.hit = .12; const angle = Math.atan2(e.y - fromY, e.x - fromX); e.x += Math.cos(angle) * 8; e.y += Math.sin(angle) * 8; emit(e.x, e.y, e.color, 4, 45); sound('hit'); if (e.hp <= 0) killEnemy(e); }
  function addScore(amount, category) { const value = Math.round(amount); game.score += value; game.scoreParts[category] += value; if (!game.recordAnnounced && game.score > game.runBest) { game.recordAnnounced = true; if (game.runBest > 0) showToast('★ PERSONAL BEST BROKEN ★', 2300); } }
  function killEnemy(e) { if (e.dead) return; e.dead = true; game.kills++; game.waveKills++; game.stats.destroyed++; game.combo = Math.min(8, game.combo + .16); game.comboTimer = 3.5; const value = Math.round(e.score * game.combo * (game.christmas > 0 ? 2 : 1)); addScore(value, 'enemies'); floatText(e.x, e.y - e.r, `+${value}`, '#ffd166'); emit(e.x, e.y, e.color, 18, 130); if (chance(.14)) spawnPickup(e.x, e.y); checkProgress(); }
  function hurtBoss(amount) { const b = game.boss; if (!b) return; b.hp -= amount; b.hit = .14; emit(b.x, b.y, b.color, 7, 85); sound('hit'); if (b.hp <= 0) bossDefeated(); }
  function bossDefeated() { const b = game.boss; if (!b) return; addScore(1200 * game.level, 'bosses'); game.bossDefeated++; game.stats.destroyed++; game.banner = `BOSS DEFEATED // +${format(1200 * game.level)}`; game.bannerTimer = 3.5; game.screenShake = 13; for (let i = 0; i < 5; i++) fireworks(rand(cw * .18, cw * .82), rand(ch * .15, ch * .48)); game.boss = null; game.enemyBullets = []; sound('victory'); game.transition = { action: 'bossDefeated', remaining: 1.2 }; }
  function checkProgress() { if (game.boss || game.transition || game.mode === 'boss') return; if (game.waveKills >= game.waveTarget) { if (game.mode === 'time') { game.waveKills = 0; game.level++; game.waveTarget += 9; game.banner = `LEVEL ${game.level} // INCOMING`; game.bannerTimer = 2; return; } if (game.level % 2 === 0) { game.transition = { action: 'boss', remaining: .5 }; } else nextLevel(); } }
  function nextLevel() { if (!game.running) return; game.level++; game.waveKills = 0; game.waveTarget = MODES[game.mode].target + game.level * 7; game.banner = `MISSION ${String(game.level).padStart(2, '0')} // THREAT LEVEL UP`; game.bannerTimer = 2.6; game.player.energy = Math.min(100, game.player.energy + 35); game.player.health = Math.min(game.player.maxHealth, game.player.health + 17); if (game.mode === 'boss') { game.transition = { action: 'boss', remaining: .8 }; sound('victory'); return; } if (game.level % 4 === 0) { game.banner = 'BONUS CHRISTMAS ROUND // COLLECT THE STARS'; game.bannerTimer = 3; for (let i = 0; i < 10; i++) spawnPickup(rand(50, cw - 50), rand(100, ch - 120), 'gold'); } sound('victory'); }

  // -------- simulation ----------
  function update(dt) {
    if (!game.running || game.paused) return; const p = game.player; game.elapsed += dt; game.santaTick += dt * 1000; game.uiTick += dt;
    if (game.timeLimit) { game.timeLimit -= dt; if (game.timeLimit <= 0) { game.timeLimit = 0; endGame('time'); return; } }
    if (game.transition) { game.transition.remaining -= dt; if (game.transition.remaining <= 0) { const action = game.transition.action; game.transition = null; if (action === 'boss') spawnBoss(); else if ((game.mode === 'boss' && game.bossDefeated >= 3) || (game.mode === 'story' && game.level >= 6)) { endGame('victory'); return; } else nextLevel(); } }
    if (game.bannerTimer > 0) game.bannerTimer -= dt; if (game.screenShake > 0) game.screenShake = Math.max(0, game.screenShake - dt * 25);
    p.fireCD = Math.max(0, p.fireCD - dt); p.specialCD = Math.max(0, p.specialCD - dt); p.shieldCD = Math.max(0, p.shieldCD - dt); p.dashCD = Math.max(0, p.dashCD - dt); p.invincible = Math.max(0, p.invincible - dt); p.hitFlash = Math.max(0, p.hitFlash - dt); p.energy = Math.min(100, p.energy + dt * 5.8);
    let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    let my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    const manualMovement = !!(mx || my), now = game.elapsed * 1000;
    const followingMouse = mouseMoveEnabled && pointer.active && !manualMovement;
    let targetDistance = 0, strength = 1;
    if (followingMouse) {
      // Ease toward the pointer and slow down near it, avoiding a sudden jump.
      mx = clamp(pointer.x, 25, cw - 25) - p.x; my = clamp(pointer.y, 75, ch - 42) - p.y;
      targetDistance = Math.hypot(mx, my); strength = clamp((targetDistance - 8) / 85, 0, 1);
    }
    const mag = Math.hypot(mx, my) || 1; mx /= mag; my /= mag;
    if ((manualMovement || strength > 0) && (mx || my)) { p.faceX = mx; p.faceY = my; }
    let speed = HEROES[game.heroKey].speed; if (now < p.speedBoostEnd) speed *= 1.42;
    const dashing = now < p.dashEnd;
    if (dashing) { mx = p.dashX; my = p.dashY; speed *= 2.8; strength = 1; }
    const wantedX = mx * speed * strength, wantedY = my * speed * strength;
    if (followingMouse && !dashing) { const ease = 1 - Math.exp(-dt * 12); p.vx += (wantedX - p.vx) * ease; p.vy += (wantedY - p.vy) * ease; }
    else { p.vx = wantedX; p.vy = wantedY; }
    let dx = p.vx * dt, dy = p.vy * dt;
    if (followingMouse && !dashing) { const movement = Math.hypot(dx,dy), limit = Math.max(0,targetDistance - 3); if (movement > limit && movement > 0) { dx *= limit / movement; dy *= limit / movement; } if (targetDistance <= 3) p.vx = p.vy = 0; }
    p.x = clamp(p.x + dx, 25, cw - 25); p.y = clamp(p.y + dy, 75, ch - 42);
    if (Math.hypot(p.vx,p.vy) > 10) emit(p.x - mx * 13, p.y - my * 13, HEROES[game.heroKey].accent, 1, 19);
    if (keys.Space || pointer.down) normalAttack();
    if (game.comboTimer > 0) game.comboTimer -= dt; else game.combo = Math.max(1, game.combo - dt * .4);
    if (!game.boss && !game.transition) { game.spawnTick -= dt; const cap = Math.min(40, 5 + game.level * 2); if (game.spawnTick <= 0 && game.enemies.length < cap) { spawnEnemy(); if (chance(game.level * .025)) spawnEnemy('soldier'); game.spawnTick = Math.max(.26, .85 - game.level * .035); } }
    updateEnemies(dt); updateBullets(dt); updatePickups(dt); updateMeteors(dt); updateParticles(dt);
    if (game.boss) updateBoss(dt);
    if (game.uiTick > .1) { updateHud(); game.uiTick = 0; }
  }
  function updateEnemies(dt) {
    const p = game.player; for (const e of game.enemies) { if (e.dead) continue; e.hit = Math.max(0, e.hit - dt); e.angle += dt * (e.type === 'shadow' ? 3.7 : 1.2); const frozen = e.freeze > 0; e.freeze -= dt; const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1; let speed = frozen ? 0 : e.speed; if (e.type === 'shadow') { e.x += Math.cos(e.angle * 1.8) * 38 * dt; e.y += Math.sin(e.angle * 2.2) * 38 * dt; } if (e.type === 'drone') { e.x += dx / d * speed * .7 * dt + Math.cos(e.angle * 2.5) * 42 * dt; e.y += dy / d * speed * .7 * dt + Math.sin(e.angle * 2.5) * 42 * dt; e.shoot -= dt; if (e.shoot <= 0) { enemyShoot(e); e.shoot = rand(1.3, 2.4); } } else { e.x += dx / d * speed * dt; e.y += dy / d * speed * dt; }
      if (d < e.r + p.r + 2) damagePlayer(e.damage, e.x, e.y); }
    game.enemies = game.enemies.filter(e => !e.dead && e.x > -100 && e.x < cw + 100 && e.y > -100 && e.y < ch + 100);
  }
  function updateBullets(dt) {
    const p = game.player; for (const b of game.bullets) { b.life -= dt; if (b.homing) { const t = nearestTarget(b.x, b.y); if (t) { b.vx += (t.x - b.x) * dt * 1.8; b.vy += (t.y - b.y) * dt * 1.8; } } b.x += b.vx * dt; b.y += b.vy * dt; for (const e of game.enemies) if (!e.dead && !b.hitTargets.has(e) && dist2(b, e) < (b.r + e.r) ** 2) { b.hitTargets.add(e); hurtEnemy(e, b.damage, b.x - b.vx, b.y - b.vy); if (b.kind === 'ice') e.freeze = Math.max(e.freeze, 1.3); if (b.kind === 'web') e.speed *= .92; if (b.pierce-- <= 0) { b.life = 0; break; } }
      if (b.life > 0 && game.boss && !b.hitTargets.has(game.boss) && dist2(b, game.boss) < (b.r + game.boss.radius) ** 2) { b.hitTargets.add(game.boss); hurtBoss(b.damage); if (b.pierce-- <= 0) b.life = 0; } }
    for (const b of game.enemyBullets) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (dist2(b, p) < (b.r + p.r) ** 2) { damagePlayer(b.damage, b.x, b.y); b.life = 0; } }
    game.bullets = game.bullets.filter(b => b.life > 0 && b.x > -50 && b.x < cw + 50 && b.y > -50 && b.y < ch + 50); game.enemyBullets = game.enemyBullets.filter(b => b.life > 0);
  }
  function updateBoss(dt) {
    const b = game.boss, p = game.player; if (!b) return; b.age += dt; b.hit = Math.max(0, b.hit - dt); b.angle += dt; if (b.entering) { b.y += (b.targetY - b.y) * dt * 2; if (Math.abs(b.y - b.targetY) < 3) b.entering = false; return; } b.x = cw * .5 + Math.sin(b.age * .72) * cw * .23; b.attack -= dt; b.spawn -= dt;
    if (b.phase === 1 && b.hp <= b.maxHp * .5) { b.phase = 2; game.banner = `⚠ ${b.name} ENRAGED // EVADE ⚠`; game.bannerTimer = 3; game.screenShake = 8; emit(b.x, b.y, b.color, 45, 160); }
    if (b.attack <= 0) { if (b.type === 'king') { for (let i = 0; i < 7; i++) { const a = Math.atan2(p.y - b.y, p.x - b.x) + (i - 3) * .15; game.enemyBullets.push(makeBullet(b.x, b.y, Math.cos(a), Math.sin(a), { speed: 245, r: 8, damage: 15, color: '#8ddfff', kind: 'ice', life: 4 })); } } else if (b.type === 'toy') { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + b.age; game.enemyBullets.push(makeBullet(b.x, b.y, Math.cos(a), Math.sin(a), { speed: 190, r: 5, damage: 13, color: '#ff6c70', life: 4 })); } } else { for (let i = 0; i < 4; i++) game.meteors.push({ x: rand(45, cw - 45), y: rand(ch * .3, ch * .82), timer: .75 + i * .13, r: 64, damage: 18, hostile: true }); } b.attack = b.type === 'tree' ? 1.05 : 1.45; game.screenShake = 2; }
    if (b.phase === 2 && b.attack > .9) b.attack = .9;
    if (b.spawn <= 0) { if ((b.type !== 'king' || chance(.55)) && game.enemies.length < 30) { spawnEnemy(b.type === 'toy' ? 'soldier' : b.type === 'tree' ? 'shadow' : 'drone'); } b.spawn = b.type === 'toy' ? 2.5 : 3.7; }
    if (dist2(b, p) < (b.radius + p.r) ** 2) damagePlayer(22, b.x, b.y);
  }
  function updateMeteors(dt) { for (const m of game.meteors) { m.timer -= dt; if (m.timer <= 0 && !m.hit) { m.hit = true; emit(m.x, m.y, m.hostile ? '#ff6971' : (m.gold ? '#ffe46e' : '#66eaff'), 38, m.r); game.screenShake = 8; if (m.hostile) { if (dist2(m, game.player) < m.r * m.r) damagePlayer(m.damage, m.x, m.y); } else { game.enemies.forEach(e => { if (!e.dead && dist2(m, e) < m.r * m.r) hurtEnemy(e, m.damage, m.x, m.y); }); if (game.boss && dist2(m, game.boss) < (m.r + game.boss.radius) ** 2) hurtBoss(m.damage); } } } game.meteors = game.meteors.filter(m => !m.hit || m.timer > -.35); }
  function updatePickups(dt) { const p = game.player; for (const item of game.pickups) { item.age += dt; const dx = p.x - item.x, dy = p.y - item.y, distance = Math.hypot(dx, dy); if (distance < 90 && distance > 1) { const pull = (1 - distance / 90) * 240 * dt; item.x += dx / distance * pull; item.y += dy / distance * pull; } else item.y += Math.sin(item.age * 4) * 10 * dt; if (dist2(item, p) < (item.r + p.r + 8) ** 2) { collect(item); item.collected = true; } } game.pickups = game.pickups.filter(i => !i.collected && i.age < 14); }
  function collect(item) { const p = game.player; game.stats.gifts++; let type = item.type; const mystery = type === 'mystery'; if (mystery) { const rewards = ['health', 'shield', 'speed', 'double', 'life', 'energy']; type = rewards[Math.floor(Math.random() * rewards.length)]; } if (type === 'health') p.health = Math.min(p.maxHealth, p.health + 34); if (type === 'shield') p.shieldEnd = Math.max(p.shieldEnd, game.elapsed * 1000 + 3400); if (type === 'speed') p.speedBoostEnd = Math.max(p.speedBoostEnd, game.elapsed * 1000 + 5200); if (type === 'double') p.damageBoostEnd = Math.max(p.damageBoostEnd, game.elapsed * 1000 + 5600); if (type === 'life') p.lives = Math.min(5, p.lives + 1); if (type === 'energy') p.energy = Math.min(100, p.energy + 45); if (type === 'gold') { addScore(250 * game.combo * (game.christmas > 0 ? 2 : 1), 'stars'); game.goldenStars++; if (game.goldenStars >= 10) { game.goldenStars = 0; game.christmas = 12; game.banner = '★ CHRISTMAS MODE ACTIVATED ★'; game.bannerTimer = 3.2; showToast('CHRISTMAS MODE ×2 ENEMY & STAR SCORE!', 2600); } }
    floatText(item.x, item.y - 20, `${mystery ? 'MYSTERY: ' : '+ '}${POWERUPS[type].label}`, POWERUPS[type].color); emit(item.x, item.y, POWERUPS[type].color, 18, 95); sound('pickup');
  }
  function damagePlayer(amount, x, y) { const p = game.player, shielded = game.elapsed * 1000 < p.shieldEnd; if (p.invincible > 0) return; if (shielded) { emit(p.x, p.y, '#72eaff', 5, 80); return; } const actual = amount * (1 - HEROES[game.heroKey].defence); p.health -= actual; p.invincible = .72; p.hitFlash = .3; game.screenShake = 6; emit(p.x, p.y, '#ff5b6b', 13, 100); sound('hit'); if (p.health <= 0) { p.lives--; if (p.lives <= 0) { p.health = 0; endGame('defeat'); } else { p.health = p.maxHealth; p.invincible = 2.2; p.x = cw * .5; p.y = ch * .65; showToast(`HULL RESTORED // ${p.lives} LIVES LEFT`, 1500); } }
  }
  function emit(x, y, color, count, speed = 60) { for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI * 2, v = Math.random() * speed; game.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.22, .72), max: 1, color, size: rand(1.5, 4.8) }); } }
  function fireworks(x, y) { ['#ff596b', '#ffd166', '#57d9ff', '#65e59b'].forEach(c => emit(x + rand(-20, 20), y + rand(-15, 15), c, 28, 150)); }
  function floatText(x, y, text, color) { game.texts.push({ x, y, text, color, life: 1, vy: -27 }); }
  function updateParticles(dt) { game.particles.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .95; p.vy *= .95; }); game.particles = game.particles.filter(p => p.life > 0); game.texts.forEach(t => { t.life -= dt; t.y += t.vy * dt; }); game.texts = game.texts.filter(t => t.life > 0); if (game.christmas > 0) game.christmas -= dt; }

  // -------- canvas renderer ----------
  function render(dt) {
    ctx.save(); if (game.screenShake > 0) ctx.translate(rand(-game.screenShake, game.screenShake), rand(-game.screenShake, game.screenShake)); drawBackground(game.paused ? 0 : dt, !!game.boss); drawSanta();
    if (game.running || game.ended) { game.pickups.forEach(drawPickup); game.meteors.forEach(drawMeteor); game.enemies.forEach(drawEnemy); if (game.boss) { drawBossWarning(game.boss); drawBoss(game.boss); } game.bullets.forEach(b => drawBullet(b, false)); game.enemyBullets.forEach(b => drawBullet(b, true)); if (game.player) drawPlayer(game.player); if (game.running && manualAim && pointer.active) drawCrosshair(); game.particles.forEach(drawParticle); game.texts.forEach(drawText); if (game.christmas > 0) drawChristmasMode(); } ctx.restore();
  }
  function drawCrosshair() { ctx.save(); ctx.translate(pointer.x, pointer.y); ctx.strokeStyle = '#ffe39b'; ctx.lineWidth = 1.5; ctx.globalAlpha = .8; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.moveTo(-17, 0); ctx.lineTo(-7, 0); ctx.moveTo(7, 0); ctx.lineTo(17, 0); ctx.moveTo(0, -17); ctx.lineTo(0, -7); ctx.moveTo(0, 7); ctx.lineTo(0, 17); ctx.stroke(); ctx.restore(); }
  function drawBossWarning(b) { if (b.entering || b.attack > .65 || b.type === 'tree') return; ctx.save(); ctx.globalAlpha = .35 + (1 - b.attack / .65) * .4; ctx.strokeStyle = '#ffb0a0'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.beginPath(); if (b.type === 'king') { ctx.moveTo(b.x, b.y); ctx.lineTo(game.player.x, game.player.y); } else ctx.arc(b.x, b.y, b.radius + 15 + (1 - b.attack / .65) * 30, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  function drawPlayer(p) {
    const hero = HEROES[game.heroKey], now = game.elapsed * 1000;
    const moving = Math.hypot(p.vx, p.vy) > 10;
    const step = moving && !reducedMotion.matches ? Math.sin(time / 110) : 0;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(1,10,24,.42)'; ctx.beginPath(); ctx.ellipse(0,34,25,6,0,0,Math.PI*2); ctx.fill();
    ctx.save(); ctx.strokeStyle = hero.accent; ctx.globalAlpha = .75; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0,34,27,8,0,0,Math.PI*2); ctx.stroke(); ctx.restore();
    if (now < p.shieldEnd) { ctx.save(); ctx.strokeStyle = hero.color; ctx.globalAlpha = .55; ctx.shadowColor = hero.color; ctx.shadowBlur = 16; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0,0,47,0,Math.PI*2); ctx.stroke(); ctx.restore(); }
    // Every selected hero uses the Santa appearance; their powers remain distinct.
    const idleBob = reducedMotion.matches ? 0 : Math.sin(time / 650) * .8;
    ctx.save(); ctx.translate(0, (moving ? -Math.abs(step) : 0) + idleBob); ctx.scale(1.55,1.55); drawSantaCharacter(step,p.hitFlash); ctx.restore();
    drawHeldPower(game.heroKey, idleBob);
    if (game.heroKey === 'ring') { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 7; for (let i=0;i<10;i++) { const a=(reducedMotion.matches?0:time*.003)+i*Math.PI*2/10; ctx.beginPath(); ctx.arc(Math.cos(a)*39,Math.sin(a)*28,3.5,0,Math.PI*2); ctx.stroke(); } }
    ctx.restore();
  }
  function drawHeldPower(key, bob) {
    ctx.save(); ctx.translate(27, 5 + bob); ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const colors = {web:'#b8efff',ring:'#ffda72',sky:'#9aeaff',frost:'#d9faff',star:'#ffe076'};
    ctx.strokeStyle = colors[key]; ctx.fillStyle = colors[key]; ctx.shadowColor = colors[key]; ctx.shadowBlur = 8;
    if (key === 'web') {
      ctx.beginPath(); ctx.arc(0,0,7,0,Math.PI*2); ctx.moveTo(-7,0);ctx.lineTo(7,0);ctx.moveTo(0,-7);ctx.lineTo(0,7);ctx.moveTo(-5,-5);ctx.lineTo(5,5);ctx.moveTo(5,-5);ctx.lineTo(-5,5);ctx.stroke();
    } else if (key === 'ring') {
      ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.stroke();ctx.save();ctx.rotate(-.4);ctx.beginPath();ctx.ellipse(0,0,10,4,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    } else if (key === 'sky') {
      ctx.fillStyle='#ffb14b';ctx.beginPath();ctx.moveTo(-7,7);ctx.lineTo(-6,-5);ctx.lineTo(-2,-2);ctx.lineTo(1,-9);ctx.lineTo(4,-3);ctx.lineTo(7,-5);ctx.lineTo(7,5);ctx.closePath();ctx.fill();ctx.fillStyle=colors.sky;ctx.beginPath();ctx.arc(0,1,4,0,Math.PI*2);ctx.fill();
    } else if (key === 'frost') {
      ctx.beginPath();for(let i=0;i<3;i++){const a=i*Math.PI/3;ctx.moveTo(-8*Math.cos(a),-8*Math.sin(a));ctx.lineTo(8*Math.cos(a),8*Math.sin(a));}ctx.stroke();
    } else if (key === 'star') {
      ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?3.5:8; if(i===0)ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);else ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  // These two figures are drawn locally in Canvas from the supplied references.
  // Their movement and collision sizes remain those of the original enemies.
  function characterGradient(x, y, radius, light, middle, dark) {
    const gradient = ctx.createRadialGradient(x - radius*.32,y - radius*.4,1,x,y,radius);
    gradient.addColorStop(0,light); gradient.addColorStop(.55,middle); gradient.addColorStop(1,dark); return gradient;
  }
  function drawSnowmanCharacter(beat, hit) {
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const sprites = $('characterSprites');
    if (sprites.complete && sprites.naturalWidth) {
      ctx.translate(0, -3); ctx.rotate(beat * .025);
      ctx.drawImage(sprites, 887, 0, 887, 887, -25, -27, 50, 50);
      ctx.restore(); return;
    }
    // Twig arms and round shaded snow, matching the supplied snowman reference.
    ctx.strokeStyle='#66422f';ctx.lineWidth=2;ctx.beginPath();
    ctx.moveTo(-9,4);ctx.lineTo(-17,-1+beat*2);ctx.lineTo(-20,-5+beat*2);ctx.moveTo(-17,-1+beat*2);ctx.lineTo(-21,0+beat*2);
    ctx.moveTo(9,4);ctx.lineTo(17,-1-beat*2);ctx.lineTo(20,-5-beat*2);ctx.moveTo(17,-1-beat*2);ctx.lineTo(21,0-beat*2);ctx.stroke();
    ctx.strokeStyle='#89b4cc';ctx.lineWidth=.8;
    ctx.fillStyle=hit>0?'#fff':characterGradient(0,10,14,'#fff','#e4f6ff','#a3c8dd');
    ctx.beginPath();ctx.ellipse(0,11,12,10,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=hit>0?'#fff':characterGradient(0,-9,11,'#fff','#e9f8ff','#afcfdf');
    ctx.beginPath();ctx.ellipse(0,-9,10,10,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    // Soft teal scarf and hanging end, with black coal buttons.
    ctx.fillStyle='#177c88';ctx.beginPath();ctx.roundRect(-9,-1,18,5,2);ctx.fill();ctx.fillStyle='#299ba5';ctx.beginPath();ctx.roundRect(4,0,5,13,1);ctx.fill();
    ctx.strokeStyle='#b4e4e5';ctx.lineWidth=.45;ctx.beginPath();for(let x=5;x<9;x++) {ctx.moveTo(x,10);ctx.lineTo(x,13);}ctx.stroke();
    ctx.fillStyle='#293642';for(const y of [7,12,17]){ctx.beginPath();ctx.arc(-1,y,1.45,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e4f4ff';ctx.beginPath();ctx.arc(-1.5,y-.5,.4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#293642';}
    // Black top hat, teal band and small holly detail.
    ctx.fillStyle='#162132';ctx.beginPath();ctx.roundRect(-8,-30,16,11,2);ctx.fill();ctx.beginPath();ctx.ellipse(0,-19,12,3,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#2f9aa5';ctx.fillRect(-8,-22,16,2.3);ctx.fillStyle='#f3faff';ctx.fillRect(-5,-28,2,3);
    ctx.fillStyle='#659c54';ctx.beginPath();ctx.ellipse(5,-24,3,1.5,-.5,0,Math.PI*2);ctx.ellipse(7,-22,3,1.5,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d8404a';ctx.beginPath();ctx.arc(6,-23,1.2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#25343e';ctx.beginPath();ctx.arc(-4,-11,1.45,0,Math.PI*2);ctx.arc(4,-11,1.45,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-4.5,-11.5,.45,0,Math.PI*2);ctx.arc(3.5,-11.5,.45,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(236,137,132,.28)';ctx.beginPath();ctx.ellipse(-6,-6.8,2.2,1,0,0,Math.PI*2);ctx.ellipse(6,-6.8,2.2,1,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f38a32';ctx.beginPath();ctx.moveTo(-1,-8);ctx.lineTo(10,-6);ctx.lineTo(0,-5);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#394752';ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(-5,-4);ctx.quadraticCurveTo(0,1,5,-4);ctx.stroke();ctx.restore();
  }
  function drawSantaCharacter(beat, hit) {
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
    const sprites = $('characterSprites');
    if (sprites.complete && sprites.naturalWidth) {
      ctx.translate(0, -3); ctx.rotate(beat * .02);
      ctx.drawImage(sprites, 0, 0, 887, 887, -25, -27, 50, 50);
      ctx.restore(); return;
    }
    // Black boots and red sleeves, with gentle walking motion.
    ctx.strokeStyle='#8b2532';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-6,11);ctx.lineTo(-7+beat*2,19);ctx.moveTo(6,11);ctx.lineTo(7-beat*2,19);ctx.stroke();
    ctx.strokeStyle='#bd2939';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-9,-1);ctx.lineTo(-15,7+beat*2);ctx.moveTo(9,-1);ctx.lineTo(15,7-beat*2);ctx.stroke();
    ctx.fillStyle='#1a1d24';ctx.beginPath();ctx.ellipse(-7+beat*2,20,5,2.5,0,0,Math.PI*2);ctx.ellipse(7-beat*2,20,5,2.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=hit>0?'#fff':characterGradient(0,6,14,'#ff7474','#dd303d','#8f162c');ctx.strokeStyle='#f68b8a';ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(0,6,12,11,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.strokeStyle='#eff9ff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-10,13);ctx.quadraticCurveTo(0,17,10,13);ctx.moveTo(-16,6+beat*2);ctx.lineTo(-12,7+beat*2);ctx.moveTo(12,7-beat*2);ctx.lineTo(16,6-beat*2);ctx.stroke();
    ctx.fillStyle='#25232b';ctx.fillRect(-11,6,22,4);ctx.strokeStyle='#dca669';ctx.lineWidth=1.5;ctx.strokeRect(-3.5,5,7,6);
    // A white candy cane with red stripes beside Santa's mitten.
    ctx.strokeStyle='#fff5eb';ctx.lineWidth=2.7;ctx.beginPath();ctx.moveTo(19,19);ctx.lineTo(19,-4);ctx.quadraticCurveTo(19,-10,14,-10);ctx.quadraticCurveTo(11,-10,11,-6);ctx.stroke();
    ctx.strokeStyle='#e23c49';ctx.lineWidth=1.5;ctx.setLineDash([2.5,3]);ctx.beginPath();ctx.moveTo(19,19);ctx.lineTo(19,-4);ctx.quadraticCurveTo(19,-10,14,-10);ctx.quadraticCurveTo(11,-10,11,-6);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#d93d48';ctx.beginPath();ctx.arc(15,5-beat*2,3,0,Math.PI*2);ctx.fill();
    // Shaded beard, rosy cheeks, blue eyes, fluffy cap and moustache.
    ctx.fillStyle=characterGradient(0,-5,12,'#fff','#e6f5ff','#accbdc');ctx.strokeStyle='#c8e4ef';ctx.lineWidth=.8;
    ctx.beginPath();ctx.moveTo(-10,-11);ctx.quadraticCurveTo(-14,0,0,10);ctx.quadraticCurveTo(14,0,10,-11);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='rgba(130,168,188,.45)';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(-5,-4);ctx.quadraticCurveTo(-4,2,0,7);ctx.moveTo(5,-4);ctx.quadraticCurveTo(4,2,0,7);ctx.stroke();
    ctx.fillStyle=characterGradient(0,-13,9,'#ffe1c9','#f2b19a','#d67e78');ctx.beginPath();ctx.ellipse(0,-13,7.5,6.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(229,103,105,.4)';ctx.beginPath();ctx.ellipse(-5.5,-11,1.6,1,0,0,Math.PI*2);ctx.ellipse(5.5,-11,1.6,1,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d52d3d';ctx.beginPath();ctx.moveTo(-9,-17);ctx.quadraticCurveTo(-7,-30,5,-26);ctx.quadraticCurveTo(12,-24,13,-17);ctx.lineTo(5,-19);ctx.lineTo(-3,-19);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#faffff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-9,-17);ctx.quadraticCurveTo(0,-20,9,-17);ctx.stroke();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(12,-16,2.6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#30849d';ctx.beginPath();ctx.arc(-3.5,-14,1.25,0,Math.PI*2);ctx.arc(3.5,-14,1.25,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(-4,-14.5,.7,.7);ctx.fillRect(3,-14.5,.7,.7);
    ctx.fillStyle='#ef8c80';ctx.beginPath();ctx.arc(0,-11,2.1,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(-4,-9,4,2.2,-.18,0,Math.PI*2);ctx.ellipse(4,-9,4,2.2,.18,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function drawEnemy(e) {
    ctx.save(); ctx.translate(e.x, e.y);
    const beat = e.freeze > 0 || reducedMotion.matches ? 0 : Math.sin(e.angle * 5 + e.seed);
    ctx.fillStyle = 'rgba(0,8,19,.38)'; ctx.beginPath(); ctx.ellipse(0,e.r+7,e.r*1.05,4,0,0,Math.PI*2); ctx.fill();
    ctx.translate(0,e.type === 'drone' ? beat*2 : -Math.abs(beat)); ctx.scale(1.25,1.25);
    // Every enemy is a snowman; these small accessories identify enemy behavior.
    if (e.type === 'drone') { ctx.strokeStyle = '#b699ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0,-31); ctx.lineTo(0,-37); ctx.moveTo(-10,-37); ctx.lineTo(10,-37); ctx.stroke(); }
    if (e.type === 'guardian') { ctx.strokeStyle = '#91dfff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0,0,23,0,Math.PI*2); ctx.stroke(); }
    if (e.type === 'shadow') { ctx.strokeStyle = '#d8a0ff'; ctx.lineWidth = 2; ctx.setLineDash([4,4]); ctx.beginPath(); ctx.arc(0,0,21,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); }
    drawSnowmanCharacter(beat,e.hit);
    if (e.type === 'soldier') { ctx.fillStyle = '#e64b5a'; ctx.beginPath();ctx.arc(6,-23,1.8,0,Math.PI*2);ctx.fill(); }
    if (e.freeze > 0) { ctx.globalAlpha = .55; ctx.strokeStyle = '#e6ffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-e.r,-e.r);ctx.lineTo(e.r,e.r);ctx.moveTo(e.r,-e.r);ctx.lineTo(-e.r,e.r);ctx.stroke(); }
    ctx.restore();
    if (e.hp < e.maxHp) { ctx.save(); ctx.fillStyle='#081526';ctx.fillRect(e.x-e.r,e.y-e.r-39,e.r*2,4);ctx.fillStyle='#a3f2ff';ctx.fillRect(e.x-e.r,e.y-e.r-39,e.r*2*clamp(e.hp/e.maxHp,0,1),4);ctx.restore(); }
  }
  // Boss art is decorative only: the simulation still uses b.radius for collisions.
  function drawBoss(b) {
    const enraged = b.phase === 2;
    const clock = reducedMotion.matches ? 0 : game.elapsed;
    const pulse = .5 + .5 * Math.sin(clock * (enraged ? 5 : 2.5));
    ctx.save(); ctx.translate(b.x, b.y); ctx.scale(b.radius / 60, b.radius / 60);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // An understated halo makes the active phase visible without hiding bullets.
    ctx.save(); ctx.strokeStyle = enraged ? '#ff7182' : b.color; ctx.globalAlpha = .3 + pulse * .18; ctx.lineWidth = enraged ? 3 : 2;
    ctx.setLineDash([7, 9]); ctx.lineDashOffset = -clock * 12; ctx.beginPath(); ctx.arc(0, 0, 70 + pulse * 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    // Keep each boss's distinctive armor as a backdrop around its snowman form.
    ctx.save(); ctx.globalAlpha = .5;
    if (b.type === 'king') drawFrostKing(b, pulse, clock);
    else if (b.type === 'toy') drawToyCommander(b, pulse, clock);
    else drawDarkTree(b, pulse, clock);
    ctx.restore();
    ctx.save(); ctx.translate(0,4); ctx.scale(2.15,2.15); drawSnowmanCharacter(reducedMotion.matches ? 0 : Math.sin(clock*2),b.hit); ctx.restore();
    // White hit flash is brief and does not permanently obscure the artwork.
    if (b.hit > 0) { ctx.save(); ctx.globalAlpha = Math.min(.24, b.hit * 1.8); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 51, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.restore();
  }
  function bossPlate(points, fill, stroke, lineWidth = 2) {
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  function drawFrostKing(b, pulse, clock) {
    const ice = b.phase === 2 ? '#ffb6cf' : '#a8f0ff', rim = b.phase === 2 ? '#fb788f' : '#6bc8ef';
    ctx.save(); ctx.shadowColor = rim; ctx.shadowBlur = 13;
    // Back crystals and layered armor.
    for (const side of [-1, 1]) { ctx.save(); ctx.scale(side, 1); bossPlate([[20,-35],[45,-68],[41,-36],[65,-43],[52,-8],[64,9],[43,14]], '#174362', rim, 2); bossPlate([[34,-31],[43,-52],[40,-23],[54,-28],[41,-8],[28,-7]], '#5da6c0', ice, 1); ctx.restore(); }
    bossPlate([[-36,-36],[0,-51],[36,-36],[50,-4],[36,41],[0,55],[-36,41],[-50,-4]], '#14324e', rim, 3);
    bossPlate([[-28,-30],[0,-42],[28,-30],[35,-2],[23,29],[0,40],[-23,29],[-35,-2]], '#285b77', ice, 2);
    // Crown and faceted helmet.
    bossPlate([[-33,-39],[-30,-62],[-15,-48],[0,-76],[15,-48],[30,-62],[33,-39],[20,-33],[-20,-33]], '#8cd6e9', '#e6fdff', 2);
    bossPlate([[-25,-23],[0,-32],[25,-23],[23,10],[0,26],[-23,10]], '#112943', ice, 2);
    bossPlate([[-21,-13],[-4,-8],[-8,-2],[-21,-6]], '#e6fdff', ice, 1); bossPlate([[21,-13],[4,-8],[8,-2],[21,-6]], '#e6fdff', ice, 1);
    bossPlate([[0,3],[8,12],[0,25],[-8,12]], '#75d7f4', '#d8fbff', 1);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#b9f4ff'; ctx.globalAlpha = .6; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0,-42); ctx.lineTo(0,-31); ctx.moveTo(-27,16); ctx.lineTo(-18,26); ctx.lineTo(-22,36); ctx.moveTo(27,16); ctx.lineTo(18,26); ctx.lineTo(22,36); ctx.stroke();
    ctx.globalAlpha = .6 + pulse * .4; ctx.fillStyle = ice; ctx.beginPath(); ctx.arc(0, -56, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  function drawToyCommander(b, pulse, clock) {
    const glow = b.phase === 2 ? '#ffab75' : '#ffd37c';
    ctx.save(); ctx.shadowColor = '#e94d5e'; ctx.shadowBlur = 10;
    // Moving shoulder cannons, brass rivets and armored torso.
    for (const side of [-1, 1]) { ctx.save(); ctx.scale(side, 1); ctx.translate(0, Math.sin(clock * 2 + side) * 1.5); bossPlate([[38,-26],[62,-30],[68,-18],[65,11],[41,14]], '#702b40', '#f78083', 2); ctx.fillStyle = '#14263c'; ctx.beginPath(); ctx.arc(58,-5,9,0,Math.PI*2); ctx.fill(); ctx.strokeStyle = glow; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(58,-5,3 + pulse*2,0,Math.PI*2); ctx.fill(); ctx.restore(); }
    bossPlate([[-43,-39],[43,-39],[52,-26],[48,36],[35,49],[-35,49],[-48,36],[-52,-26]], '#792d41', '#f16b72', 3);
    bossPlate([[-33,-28],[33,-28],[38,29],[25,39],[-25,39],[-38,29]], '#15283e', '#dca85f', 2);
    // Nutcracker-inspired hat and face.
    ctx.fillStyle = '#9c3044'; ctx.strokeStyle = '#ffd47c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-29,-66,58,27,5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd47c'; ctx.fillRect(-33,-42,66,5); ctx.fillRect(-4,-62,8,20); drawStar(0,-53,5,'#fff0b8');
    bossPlate([[-24,-31],[24,-31],[26,-4],[17,12],[-17,12],[-26,-4]], '#d68473', '#ffce95', 2);
    ctx.fillStyle = '#1a2638'; ctx.fillRect(-20,-22,15,7); ctx.fillRect(5,-22,15,7); ctx.fillStyle = b.phase === 2 ? '#ff755e' : '#e7fbff'; ctx.fillRect(-17,-20,10,3); ctx.fillRect(7,-20,10,3);
    ctx.fillStyle = '#0a1a2c'; ctx.fillRect(-17,-3,34,10); ctx.fillStyle = '#f5e8cc'; for (let x = -14; x <= 12; x += 7) ctx.fillRect(x,-1,4,6);
    ctx.fillStyle = glow; for (const x of [-29,-19,19,29]) { ctx.beginPath(); ctx.arc(x,29,2.5,0,Math.PI*2); ctx.fill(); }
    ctx.fillStyle = '#d64e5e'; ctx.beginPath(); ctx.arc(0,26,9,0,Math.PI*2); ctx.fill(); ctx.strokeStyle = glow; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff0bc'; ctx.beginPath(); ctx.arc(0,26,3 + pulse,0,Math.PI*2); ctx.fill(); ctx.restore();
  }
  function drawDarkTree(b, pulse, clock) {
    const branch = b.phase === 2 ? '#e977a2' : '#a78aff';
    ctx.save(); ctx.shadowColor = branch; ctx.shadowBlur = 12;
    // Three separate armored boughs create a more dramatic tree silhouette.
    ctx.fillStyle = '#1a2233'; ctx.strokeStyle = '#ad84df'; ctx.lineWidth = 2; ctx.fillRect(-15,39,30,18); ctx.strokeRect(-15,39,30,18);
    bossPlate([[-21,-8],[0,-35],[21,-8],[50,40],[34,38],[44,53],[0,49],[-44,53],[-34,38],[-50,40]], '#20394b', branch, 3);
    bossPlate([[-13,-26],[0,-50],[13,-26],[36,12],[24,10],[32,23],[0,19],[-32,23],[-24,10],[-36,12]], '#25505a', branch, 2);
    bossPlate([[0,-62],[23,-25],[15,-26],[24,-14],[0,-17],[-24,-14],[-15,-26],[-23,-25]], '#35646a', '#d0b4ff', 2);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#f3cb76'; ctx.globalAlpha = .8; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-29,30); ctx.quadraticCurveTo(0,42,29,30); ctx.moveTo(-20,3); ctx.quadraticCurveTo(0,14,20,3); ctx.stroke(); ctx.globalAlpha = 1;
    const lights = [[-22,30],[0,36],[22,30],[-15,3],[0,8],[15,3],[-7,-23],[7,-23]];
    lights.forEach(([x,y],i) => { ctx.fillStyle = ['#ff8388','#ffda85','#8bece0'][i%3]; ctx.globalAlpha = .5 + .5 * Math.abs(Math.sin(clock * 2 + i)); ctx.beginPath(); ctx.arc(x,y,2.7,0,Math.PI*2); ctx.fill(); }); ctx.globalAlpha = 1;
    // Mechanical face and core sit above the ornaments for easy recognition.
    bossPlate([[-17,-5],[17,-5],[14,11],[0,17],[-14,11]], '#101d34', '#f2c4fa', 1.5);
    ctx.fillStyle = b.phase === 2 ? '#ff8794' : '#e9faff'; ctx.fillRect(-12,0,8,3.5); ctx.fillRect(4,0,8,3.5);
    ctx.fillStyle = '#f78d9f'; ctx.beginPath(); ctx.arc(0,29,4 + pulse,0,Math.PI*2); ctx.fill(); drawStar(0,-62,10,'#ffe489');
    ctx.restore();
  }
  function drawBullet(b, enemy) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.shadowColor = enemy ? b.color : '#ff5271'; ctx.shadowBlur = 10;
    if (!enemy) {
      // Santa's shots are little red ornaments; their hitboxes remain unchanged.
      const r = b.r * 1.15; ctx.fillStyle = 'rgba(255,73,94,.28)'; ctx.beginPath();ctx.moveTo(-r*4,0);ctx.lineTo(0,-r*.6);ctx.lineTo(0,r*.6);ctx.closePath();ctx.fill();
      ctx.fillStyle = '#a40e2a';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ff8791';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#f04a5c';ctx.beginPath();ctx.arc(-r*.25,-r*.25,r*.45,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffdad1';ctx.beginPath();ctx.arc(-r*.35,-r*.38,Math.max(1,r*.13),0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffd479';ctx.fillRect(-r*.35,-r-2,r*.7,2);ctx.restore();return;
    }
    // Tapered trails leave the playfield clearer than wide rectangular streaks.
    ctx.globalAlpha = .25; ctx.fillStyle = b.color; ctx.beginPath(); ctx.moveTo(-b.r*5,0); ctx.lineTo(0,-b.r*.7); ctx.lineTo(0,b.r*.7); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    if (b.kind === 'star') drawStar(0, 0, b.r, b.color);
    else if (b.kind === 'ring') { ctx.lineWidth = 2.5; ctx.strokeStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI*2); ctx.stroke(); }
    else if (b.kind === 'ice') { ctx.fillStyle = b.color; ctx.strokeStyle = '#e9fdff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.r*1.8,0); ctx.lineTo(0,-b.r*.8); ctx.lineTo(-b.r*1.2,0); ctx.lineTo(0,b.r*.8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath();ctx.moveTo(-b.r,0);ctx.lineTo(b.r*1.5,0);ctx.stroke(); }
    else if (b.kind === 'web') { ctx.strokeStyle = b.color; ctx.lineWidth = 1.5; ctx.beginPath();ctx.arc(0,0,b.r,0,Math.PI*2);ctx.moveTo(-b.r,0);ctx.lineTo(b.r,0);ctx.moveTo(0,-b.r);ctx.lineTo(0,b.r);ctx.stroke(); }
    else { ctx.fillStyle = b.color; ctx.beginPath(); ctx.ellipse(0,0,b.r*1.35,b.r*.7,0,0,Math.PI*2);ctx.fill();ctx.fillStyle=enemy?'#fff1dc':'#f1ffff';ctx.beginPath();ctx.ellipse(b.r*.35,0,b.r*.45,b.r*.28,0,0,Math.PI*2);ctx.fill(); }
    ctx.restore();
  }
  function drawPickup(i) {
    const p = POWERUPS[i.type]; ctx.save(); ctx.translate(i.x, i.y); if (i.age > 11) ctx.globalAlpha = .45 + .4 * Math.sin(i.age * 10); ctx.shadowColor = p.color; ctx.shadowBlur = 14; ctx.strokeStyle = p.color; ctx.fillStyle = '#10263e'; ctx.lineWidth = 2;
    if (i.type === 'health' || i.type === 'mystery') { ctx.beginPath(); ctx.roundRect(-11,-9,22,19,3); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0,-9); ctx.lineTo(0,10); ctx.moveTo(-11,-2); ctx.lineTo(11,-2); ctx.stroke(); }
    else if (i.type === 'gold' || i.type === 'shield') { drawStar(0,0,14,p.color); ctx.fillStyle = '#10263e'; ctx.beginPath(); ctx.arc(0,0,6,0,7); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(0,-14); ctx.lineTo(12,0); ctx.lineTo(0,14); ctx.lineTo(-12,0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.shadowBlur = 0; ctx.fillStyle = i.type === 'mystery' || i.type === 'health' ? '#fff' : p.color; ctx.font = '900 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.icon, 0, 1); ctx.restore();
  }
  function drawMeteor(m) { ctx.save(); ctx.globalAlpha = m.hit ? Math.max(0, 1 + m.timer * 3) : .9; if (!m.hit) { ctx.strokeStyle = m.hostile ? '#ff6874' : (m.gold ? '#ffe46e' : '#63e5ff'); ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = ctx.strokeStyle; ctx.globalAlpha = .55; ctx.fillRect(m.x - 2, 0, 4, m.y); } else { ctx.fillStyle = m.hostile ? '#ff6874' : '#83f4ff'; ctx.globalAlpha *= .3; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * (1 + m.timer * -1.3), 0, 7); ctx.fill(); } ctx.restore(); }
  function drawParticle(p) { ctx.save(); ctx.globalAlpha = clamp(p.life * 2, 0, 1); ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 5; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); ctx.restore(); }
  function drawText(t) { ctx.save(); ctx.globalAlpha = t.life; ctx.fillStyle = t.color; ctx.shadowColor = t.color; ctx.shadowBlur = 5; ctx.font = '900 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(t.text, t.x, t.y); ctx.restore(); }
  function drawStar(x, y, r, color) { ctx.save(); ctx.translate(x, y); ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .44 : r; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); ctx.fill(); ctx.restore(); }
  function drawChristmasMode() { ctx.save(); ctx.globalAlpha = .13 + Math.sin(time / 80) * .06; ctx.fillStyle = '#ffd166'; ctx.fillRect(0, 0, cw, ch); ctx.globalAlpha = 1; ctx.fillStyle = '#ffed9b'; ctx.font = '900 16px system-ui'; ctx.textAlign = 'center'; ctx.shadowColor = '#ffcf4e'; ctx.shadowBlur = 10; ctx.fillText(`★ CHRISTMAS MODE ×2 · ${Math.ceil(game.christmas)}s ★`, cw / 2, ch - 25); ctx.restore(); }
  function updateHud() {
    if (!game.player) return;
    const p = game.player, h = HEROES[game.heroKey], now = game.elapsed * 1000;
    $('hudHero').textContent = h.name; $('hudScore').textContent = format(game.score); $('hudBest').textContent = format(Math.max(game.runBest, game.score));
    $('hudLevel').textContent = game.mode === 'time' ? `${Math.ceil(game.timeLimit)}s · TIME ATTACK` : `${String(game.level).padStart(2, '0')} · ${MODES[game.mode].name}`;
    $('healthFill').style.width = `${clamp(p.health / p.maxHealth * 100, 0, 100)}%`; $('healthText').textContent = Math.ceil(p.health);
    $('energyFill').style.width = `${p.energy}%`; $('energyText').textContent = `${Math.ceil(p.energy)}%`; $('specialLabel').textContent = h.special;
    $('livesText').textContent = p.lives; $('comboText').textContent = game.combo.toFixed(1).replace('.0', ''); $('starsText').textContent = game.goldenStars;
    $('comboFill').style.width = `${clamp(game.comboTimer / 3.5 * 100, 0, 100)}%`;
    $('cooldownText').textContent = `SHIELD ${p.shieldCD > 0 ? Math.ceil(p.shieldCD) + 's' : 'READY'} · DASH ${p.dashCD > 0 ? Math.ceil(p.dashCD) + 's' : 'READY'}`;
    const remaining = Math.max(0, Math.ceil(game.runBest - game.score + 1));
    $('recordTarget').textContent = game.runBest === 0 ? 'SET YOUR FIRST RECORD' : remaining > 0 ? `${format(remaining)} TO BEST` : '★ BEST BROKEN';
    $('progressText').textContent = game.mode === 'boss' ? `BOSSES · ${game.bossDefeated} / 3` : `WAVE ${String(game.level).padStart(2, '0')} · ${Math.min(game.waveKills, game.waveTarget)} / ${game.waveTarget}`;
    $('waveFill').style.width = `${game.mode === 'boss' ? game.bossDefeated / 3 * 100 : clamp(game.waveKills / game.waveTarget * 100, 0, 100)}%`;
    const buffs = []; if (p.shieldEnd > now) buffs.push(`SHIELD ${Math.ceil((p.shieldEnd-now)/1000)}s`); if (p.speedBoostEnd > now) buffs.push(`SPEED ${Math.ceil((p.speedBoostEnd-now)/1000)}s`); if (p.damageBoostEnd > now) buffs.push(`DAMAGE ×2 ${Math.ceil((p.damageBoostEnd-now)/1000)}s`); if (game.christmas > 0) buffs.push(`CHRISTMAS ×2 ${Math.ceil(game.christmas)}s`); $('activePowers').textContent = buffs.join('  ·  ');
    $('missionBanner').textContent = game.bannerTimer > 0 ? game.banner : (game.boss ? 'BOSS ENGAGEMENT' : game.mode === 'boss' ? 'NEXT BOSS APPROACHING' : `ELIMINATE ${Math.max(0, game.waveTarget - game.waveKills)} HOSTILES`);
    const bossOn = !!game.boss; $('bossHud').classList.toggle('hidden', !bossOn); if (bossOn) { $('bossName').textContent = game.boss.name; $('bossFill').style.width = `${Math.max(0, game.boss.hp / game.boss.maxHp * 100)}%`; $('bossHealth').textContent = `${Math.max(0, Math.ceil(game.boss.hp))} / ${game.boss.maxHp}`; }
  }

  // -------- input, buttons, main loop ----------
  addEventListener('keydown', (e) => { if (!game.running || e.target instanceof HTMLInputElement) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) pointer.active = false; keys[e.code] = true; if (e.repeat) return; if (e.code === 'KeyQ' && !game.paused) special(); if (e.code === 'KeyE' && !game.paused) defend(); if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !game.paused) dash(); if (e.code === 'KeyP' || e.code === 'Escape') game.paused ? resumeGame() : pauseGame(); });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = canvas.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.active = true; });
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' && e.button === 0 && game.running && !game.paused) { const r = canvas.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.active = true; pointer.down = true; } });
  canvas.addEventListener('pointerleave', () => { pointer.active = false; pointer.down = false; });
  addEventListener('pointerup', () => { pointer.down = false; });
  $('mouseMoveButton').onclick = () => { mouseMoveEnabled = !mouseMoveEnabled; $('mouseMoveButton').textContent = `MOVE: ${mouseMoveEnabled ? 'MOUSE' : 'KEYS'}`; $('mouseMoveButton').setAttribute('aria-pressed', String(mouseMoveEnabled)); if (game.player) game.player.vx = game.player.vy = 0; };
  $('aimButton').onclick = () => { manualAim = !manualAim; $('aimButton').textContent = `AIM: ${manualAim ? 'MOUSE' : 'AUTO'}`; $('aimButton').setAttribute('aria-pressed', String(manualAim)); };
  addEventListener('blur', () => { keys = Object.create(null); pointer.down = false; if (game.running && !game.paused) pauseGame(); });
  $('playButton').onclick = () => { sound('button'); openSelect(); }; $('howButton').onclick = () => { sound('button'); setScreen(ui.how, true); }; $('leaderboardButton').onclick = () => { renderLeaderboard(); sound('button'); setScreen(ui.board, true); }; document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { setScreen($(b.dataset.close), false); sound('button'); }); document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { showOnly(ui.menu); sound('button'); }); $('startButton').onclick = startGame; $('pauseButton').onclick = pauseGame; $('resumeButton').onclick = resumeGame; $('quitButton').onclick = () => { game.running = false; game.paused = false; ui.hud.classList.add('hidden'); showOnly(ui.menu); renderMenu(); }; $('replayButton').onclick = () => { setScreen(ui.over, false); resetGame(); }; $('resultMenuButton').onclick = () => { setScreen(ui.over, false); showOnly(ui.menu); renderMenu(); }; $('soundButton').onclick = () => { soundEnabled = !soundEnabled; safeSet(STORAGE.sound, soundEnabled); renderMenu(); if (soundEnabled) beep(620, .07, 'sine'); }; ui.playerName.addEventListener('input', () => { ui.playerName.value = ui.playerName.value.toUpperCase().replace(/[^A-Z0-9 _-]/g, ''); });
  // The menu has its own light snowfall canvas and subtle mouse parallax.
  // Reuse the embedded image for a soft edge fill on wide screens; no second asset is needed.
  $('winterBackdropFill').src = $('winterBackdrop').src;
  const menuCanvas = $('menuSnow');
  const menuCtx = menuCanvas.getContext('2d');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let menuFlakes = [], menuWidth = 0, menuHeight = 0;
  function resizeMenuSnow() {
    const box = ui.menu.getBoundingClientRect();
    menuWidth = box.width || innerWidth; menuHeight = box.height || innerHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    menuCanvas.width = Math.round(menuWidth * scale); menuCanvas.height = Math.round(menuHeight * scale);
    menuCtx.setTransform(scale, 0, 0, scale, 0, 0);
    menuFlakes = Array.from({ length: Math.min(145, Math.max(55, Math.round(menuWidth / 9))) }, () => ({ x: Math.random() * menuWidth, y: Math.random() * menuHeight, size: rand(.7, 3), speed: rand(12, 43), phase: rand(0, 7) }));
  }
  function drawMenuSnow(dt) {
    if (!ui.menu.classList.contains('active')) return;
    menuCtx.clearRect(0, 0, menuWidth, menuHeight);
    for (const flake of menuFlakes) {
      if (!reducedMotion.matches) { flake.y += flake.speed * dt; flake.x += Math.sin(time * .001 + flake.phase) * 9 * dt; if (flake.y > menuHeight + 4) { flake.y = -4; flake.x = Math.random() * menuWidth; } }
      menuCtx.globalAlpha = .35 + flake.size * .18; menuCtx.fillStyle = '#f1fbff'; menuCtx.beginPath(); menuCtx.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2); menuCtx.fill();
    }
    menuCtx.globalAlpha = 1;
  }
  ui.menu.addEventListener('pointermove', event => { if (reducedMotion.matches || event.pointerType === 'touch') return; const rect = ui.menu.getBoundingClientRect(); ui.menu.style.setProperty('--px', `${((event.clientX - rect.left) / rect.width - .5) * 18}px`); ui.menu.style.setProperty('--py', `${((event.clientY - rect.top) / rect.height - .5) * 10}px`); });
  ui.menu.addEventListener('pointerleave', () => { ui.menu.style.setProperty('--px', '0px'); ui.menu.style.setProperty('--py', '0px'); });
  addEventListener('resize', resizeMenuSnow, { passive: true }); resizeMenuSnow();
  soundEnabled = safeGet(STORAGE.sound, true) !== false; renderMenu();
  function loop(now) { const dt = Math.min(.033, (now - last || 16) / 1000); last = now; time = now; update(dt); render(dt); drawMenuSnow(dt); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
})();
