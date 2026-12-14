/* Story missions: short mini-games taken from Nasrin-Nush's tale, played after a chapter.
   A dome part opens one with `mission: "<id>"` (config.js -> domeParts); the rewards are in
   config.js -> GAME_CONFIG.missions. Closing a mission early keeps it waiting: a scroll button
   on the Dome Scene opens it again.
   State: State.d.missions = { <id>: "done" } */
(function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cfg = () => GAME_CONFIG.missions || {};

  /* ---------- Find the twins: a memory game with talismans ---------- */
  const TREASURES = ["pearl", "rough_gem", "red_brick", "rose_bush", "star_shard", "glazed_red_tile"];
  const EMOJI = { pearl: "⚪", rough_gem: "💎", red_brick: "🧱", rose_bush: "🌹", star_shard: "✨", glazed_red_tile: "🟥" };
  // the item's own icon path from chains.js (it carries the image's ?v=, which is what the art probe knows)
  const itemIcon = (id) => {
    for (const ch of Object.values(window.CHAINS || {})) { const it = ch.items.find((x) => x.id === id); if (it) return it.icon; }
    return `assets/items/${id}.webp`;
  };

  /* done(tries) when every pair is found; fail() when the tries run out first (opts.maxTries). */
  function twins(body, done, fail, opts = {}) {
    const max = opts.maxTries || 0;
    const deck = U.shuffle ? U.shuffle(TREASURES.concat(TREASURES)) : TREASURES.concat(TREASURES).sort(() => Math.random() - 0.5);
    body.innerHTML = `
      <p class="ms-tip">${t("twinsTip")}</p>
      <div class="ms-grid">${deck.map((k, i) => `
        <button class="ms-card" data-i="${i}" aria-label="${U.esc(GAME_CONFIG.talisman.name || "")}">
          <span class="ms-back">${Art.html(GAME_CONFIG.talisman.icon, "🔶", "ms-ic")}</span>
          <span class="ms-front">${Art.html(itemIcon(k), EMOJI[k], "ms-ic")}</span>
        </button>`).join("")}</div>
      <p class="ms-moves">${max ? t("twinsLeft", { n: max }) : t("twinsMoves", { n: 0 })}</p>`;
    const cards = [...body.querySelectorAll(".ms-card")], moves = body.querySelector(".ms-moves");
    let open = [], n = 0, found = 0, lock = false;
    cards.forEach((c) => c.addEventListener("click", async () => {
      if (lock || c.classList.contains("up")) return;
      c.classList.add("up");
      Sfx.play("lift");
      open.push(c);
      if (open.length < 2) return;
      n++;
      moves.textContent = max ? t("twinsLeft", { n: max - n }) : t("twinsMoves", { n });
      moves.classList.toggle("low", !!max && max - n <= 3);
      const [a, b] = open;
      open = [];
      if (deck[a.dataset.i] === deck[b.dataset.i]) {
        found++;
        await sleep(250);
        Sfx.play("shatter");
        a.classList.add("matched"); b.classList.add("matched");
        UI.sparkle(a.getBoundingClientRect(), 8); UI.sparkle(b.getBoundingClientRect(), 8);
        if (found === TREASURES.length) { await sleep(700); return done(n); }
      } else {
        lock = true;
        await sleep(800);
        Sfx.play("error");
        a.classList.remove("up"); b.classList.remove("up");
        lock = false;
      }
      // out of tries: the talismans wake up and close the road
      if (max && n >= max && found < TREASURES.length) {
        lock = true;
        await sleep(400);
        cards.forEach((c) => c.classList.add("closing"));
        Sfx.play("shatter");
        await sleep(700);
        fail();
      }
    }));
  }

  /* ---------- The guardian wakes: a full-screen merge battle ----------
     The prince faces a bronze guardian. Below them is a small board of tools; dragging two of the same
     tool together fires it at once (no levels, no numbers):
       sword -> the prince strikes          shield -> blocks the guardian's next blow
       rose water -> heals the prince       star -> magic: hurts and stuns the guardian for a couple of moves
     The guardian strikes when it likes, without warning. As it weakens it gets harder: it strikes more often,
     its blows crack tools on the board into stone for a while, and at the end it is enraged and hits harder.
     Art: config.js -> missions.guard (poses, tool icons, hit effects); emoji/CSS stand in until the art exists. */
  const TOOLS = {
    sword: { emoji: "🗡️", fx: 2 },   // damage
    shield: { emoji: "🛡️", fx: 1 },  // blows blocked
    rose: { emoji: "🌹", fx: 2 },    // healing
    star: { emoji: "✨", fx: 1 },    // damage, plus the guardian is stunned for 2 moves
  };
  const TOOL_KEYS = Object.keys(TOOLS);
  // the guardian's temper by how much health it has left: chance to strike after each move, the fewest and
  // most moves between blows, damage, and how many tools each blow turns to stone
  const GUARD_PHASES = [
    { hp: 1, chance: 0.3, min: 2, max: 4, dmg: 1, stones: 0 },
    { hp: 0.67, chance: 0.4, min: 2, max: 4, dmg: 1, stones: 1 },
    { hp: 0.34, chance: 0.55, min: 1, max: 3, dmg: 2, stones: 2, angry: true },
  ];

  function guard(body, done, fail, opts = {}) {
    const W = 4, H = 4, LV = 2; // LV only sizes the hit effects now
    const gMax = opts.guardianHp || 12, pMax = opts.princeHp || 6, PH = opts.phases || GUARD_PHASES;
    const pick = (paths) => paths.find((p) => p && Art.has(p)) || paths[paths.length - 1];
    const has = (p) => (p && Art.has(p) ? p : null);
    const P = opts.poses || {}, FX = opts.fx || {};
    const art = {
      bg: pick([opts.bg, opts.bgFallback]),
      guardian: has(P.guardian && P.guardian.idle) || pick([opts.guardianArt, opts.guardianFallback]),
      prince: has(P.prince && P.prince.idle) || pick([opts.princeArt, opts.princeFallback]),
      slash: has(FX.slash), impact: has(FX.impact), wave: has(FX.wave),
    };
    const icon = (k) => {
      const p = opts.tools && opts.tools[k];
      return p && Art.has(p) ? `<img src="${p}" alt="" draggable="false">` : `<span>${TOOLS[k].emoji}</span>`;
    };
    const rnd = () => ({ k: U.pick(["sword", "sword", "sword", "shield", "shield", "rose", "star"]) });

    const mission = body.closest("#mission");
    const layer = document.createElement("div");
    layer.className = "bt";
    layer.innerHTML = `
      <div class="bt-stage" style="background-image:url('${art.bg}')">
        <div class="bt-top">
          <button class="bt-later ms-x" aria-label="${U.esc(t("leaveTitle"))}"></button>
          <div class="bt-title">${t("guardTitle")}</div>
        </div>
        <div class="bt-bars">
          <div class="bt-bar g"><b>${U.esc(t("guardName"))}</b><i><span></span></i></div>
          <div class="bt-bar p"><b>${U.esc(t("princeName"))}</b><i><span></span></i></div>
        </div>
        <div class="bt-fighters">
          <div class="bt-guardian"><img src="${art.guardian}" alt="" draggable="false"><div class="bt-cracks"></div></div>
          <div class="bt-prince"><img src="${art.prince}" alt="" draggable="false"><div class="bt-shield">${icon("shield")}<b></b></div></div>
        </div>
        <div class="bt-fx"></div>
      </div>
      <div class="bt-board-wrap">
        <p class="bt-tip">${t("guardTip")}</p>
        <div class="bt-board"></div>
        <div class="bt-legend">${TOOL_KEYS.map((k) => `<span>${icon(k)}<small>${t("tool_" + k)}</small></span>`).join("")}</div>
      </div>`;
    mission.appendChild(layer);
    setTimeout(() => layer.classList.add("in"), 30);
    // leaving mid-fight asks first; the fight only moves when the player acts, so it simply waits
    layer.querySelector(".bt-later").addEventListener("click", () => mission.askLeave && mission.askLeave(() => { over = true; layer.remove(); }));

    const $ = (s) => layer.querySelector(s);
    const boardEl = $(".bt-board"), fxEl = $(".bt-fx"), gEl = $(".bt-guardian"), pEl = $(".bt-prince");
    let gHp = gMax, pHp = pMax, shield = 0, stun = 0, since = 0, moves = 0, over = false, busy = false, sel = -1, angry = false, queued = null;
    let board = Array.from({ length: W * H }, rnd);
    // make sure the first board has something to merge for every tool
    TOOL_KEYS.forEach((k, i) => { board[i * 2] = { k }; board[i * 2 + 9] = { k }; });
    const phase = () => { let ph = PH[0]; PH.forEach((x) => { if (gHp / gMax <= x.hp) ph = x; }); return ph; };

    /* ---- motion helpers: each fighter moves along x (px) with a little extra transform ---- */
    const pose = (el, who, name) => {
      const img = el.querySelector("img");
      const src = has(P[who] && P[who][name]) || art[who];
      if (img.getAttribute("src") !== src) img.setAttribute("src", src);
      // a pose drawn smaller than the others (e.g. the low lunge) is scaled back up from the feet
      const k = src !== art[who] && opts.poseScale && opts.poseScale[who] && opts.poseScale[who][name];
      img.style.transformOrigin = "50% 100%";
      img.style.scale = k ? String(k) : "";
    };
    const go = (el, x, ms, extra = "", easing = "cubic-bezier(.2,.8,.2,1)") => {
      const from = el._t || "translateX(0px)", to = `translateX(${x}px) ${extra}`;
      if (el._a) el._a.cancel();
      el._t = to;
      el._a = el.animate([{ transform: from }, { transform: to }], { duration: ms, easing, fill: "forwards" });
      return sleep(ms);
    };
    const still = (el) => { if (el._a) el._a.cancel(); el._a = null; el._t = null; };
    // centre-to-centre distance at rest (offsetLeft ignores transforms)
    const dist = () => (pEl.offsetLeft + pEl.offsetWidth / 2) - (gEl.offsetLeft + gEl.offsetWidth / 2);
    const spot = (el, fx, fy) => {
      const r = el.getBoundingClientRect(), s = fxEl.getBoundingClientRect();
      return { x: r.left - s.left + r.width * fx, y: r.top - s.top + r.height * fy };
    };
    const put = (cls, at, html = "", ms = 900, style = "") => {
      const d = document.createElement("div");
      d.className = cls;
      d.innerHTML = html;
      d.style.cssText = `left:${at.x}px;top:${at.y}px;${style}`;
      fxEl.appendChild(d);
      setTimeout(() => d.remove(), ms);
      return d;
    };
    const flash = (el, ms) => {
      const img = el.querySelector("img");
      img.classList.add("whiteout");
      setTimeout(() => img.classList.remove("whiteout"), ms);
    };
    const num = (at, text, cls, lv = 2) => put("bt-num " + cls, at, U.esc(text), 1100, `--fs:${26 + lv * 6}px`);
    const boom = (at, lv, cls = "") => {
      const s = 70 + lv * 26;
      if (art.impact && !cls) return put("bt-impact", at, `<img src="${art.impact}" alt="">`, 400, `--s:${s}px`);
      return put("bt-boom " + cls, at, "", 400, `--s:${s}px`);
    };
    const burst = (at, n, kind = "", up = false) => {
      for (let i = 0; i < n; i++) {
        const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
        const r = 40 + Math.random() * (up ? 90 : 70);
        const ch = kind === "chip" ? "" : kind === "petal" ? "🌸" : Math.random() < 0.5 ? "✦" : "✧";
        put("bt-spark " + kind, at, ch, 800,
          `--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r + (up ? 0 : 14)}px;--rot:${Math.round(Math.random() * 540 - 270)}deg;animation-delay:${Math.random() * 60}ms`);
      }
    };
    const SLASH_SVG = `<svg viewBox="0 0 200 200"><defs><linearGradient id="bt-sg" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#ffd76a" stop-opacity="0"/><stop offset=".45" stop-color="#ffd76a"/><stop offset="1" stop-color="#fffbe8"/></linearGradient></defs>
      <path d="M14 182 Q34 40 190 18 Q74 64 14 182Z" fill="url(#bt-sg)"/>
      <path d="M42 150 Q74 62 172 32" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".95"/></svg>`;
    const slash = (at, lv, flip) => put("bt-slash" + (flip ? " flip" : "") + (lv >= 3 ? " big" : ""), at,
      art.slash ? `<img src="${art.slash}" alt="">` : SLASH_SVG, 420, `--s:${110 + lv * 34}px`);

    const hud = () => {
      $(".bt-bar.g span").style.width = `${(Math.max(0, gHp) / gMax) * 100}%`;
      $(".bt-bar.p span").style.width = `${(Math.max(0, pHp) / pMax) * 100}%`;
      $(".bt-shield").classList.toggle("on", shield > 0);
      $(".bt-shield b").textContent = shield > 1 ? "×" + shield : "";
      $(".bt-cracks").style.opacity = String(Math.min(1, (1 - gHp / gMax) * 1.2));
    };
    // picking a tool lights up the tools it can go with; a frozen tool is drawn greyed and cannot be used
    const render = () => {
      const pk = sel >= 0 && board[sel] ? board[sel].k : null;
      boardEl.innerHTML = board.map((c, i) => {
        if (!c) return `<div class="bt-cell empty"></div>`;
        if (c.k === "stone") return `<div class="bt-cell stone${c.fresh ? " fresh" : ""}">${icon(c.was)}</div>`;
        const st = queued && queued.includes(i) ? " queued" : i === sel ? " sel" : pk && c.k === pk ? " match" : "";
        return `<button class="bt-cell${st}" data-i="${i}" data-k="${c.k}">${icon(c.k)}</button>`;
      }).join("");
      board.forEach((c) => { if (c) delete c.fresh; });
    };
    const anim = (el, cls, ms) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
    const hasMove = () => board.some((a, i) => a && a.k !== "stone" && board.some((b, j) => j !== i && b && b.k === a.k));
    const setDizzy = (on) => {
      let d = gEl.querySelector(".bt-dizzy");
      if (on && !d) { d = document.createElement("div"); d.className = "bt-dizzy on"; d.innerHTML = "<span>✦</span><span>✧</span><span>✦</span>"; gEl.appendChild(d); }
      if (!on && d) d.remove();
    };

    /* ---- the prince's sword: wind back, dash in, slash, freeze on the hit, knock the guardian back, return ---- */
    async function swordAttack(v, lv) {
      const d = dist();
      pose(pEl, "prince", "ready");
      await go(pEl, 16, 120, "scale(.96) rotate(3deg)", "ease-out");
      pose(pEl, "prince", "attack");
      pEl.classList.add("front");
      await go(pEl, -(d - gEl.offsetWidth * 0.48), 150, "rotate(-4deg)", "cubic-bezier(.6,0,.9,.5)");
      const hits = lv >= 4 ? [Math.ceil(v / 2), Math.floor(v / 2)] : [v];
      for (let h = 0; h < hits.length; h++) {
        const at = spot(gEl, 0.5 + (Math.random() - 0.5) * 0.12, 0.42 + h * 0.08);
        Sfx.play("clang");
        slash(at, lv, h % 2 === 1);
        boom(at, lv);
        flash(gEl, 80 + lv * 20);
        burst(at, 6 + lv * 3);
        burst(at, 2 + lv * 2, "chip");
        gHp -= hits[h];
        num(at, `-${hits[h]}`, "dmg", lv);
        hud();
        if (lv >= 3) anim(layer, "shake", 400);
        await sleep(60 + lv * 25); // hit-stop: everything holds on the impact
        go(gEl, -14 - lv * 7, 130, "rotate(-4deg)", "ease-out").then(() => { if (!over) go(gEl, 0, 300, "", "ease-in-out"); });
        if (h < hits.length - 1) await sleep(120);
      }
      await sleep(110);
      pose(pEl, "prince", "idle");
      await go(pEl, 0, 260, "", "ease-in-out");
      pEl.classList.remove("front");
    }

    /* ---- the star: a spark of magic flies to the guardian and leaves it dizzy ---- */
    async function starCast(v, lv) {
      Sfx.play("charm");
      pose(pEl, "prince", "attack");
      await go(pEl, -10, 100, "", "ease-out");
      const from = spot(pEl, 0.3, 0.45), to = spot(gEl, 0.52, 0.38);
      const orb = put("bt-orb", { x: 0, y: 0 }, icon("star"), 700);
      orb.animate([
        { transform: `translate(${from.x}px,${from.y}px) translate(-50%,-50%) scale(.6) rotate(0deg)` },
        { transform: `translate(${(from.x + to.x) / 2}px,${Math.min(from.y, to.y) - 50}px) translate(-50%,-50%) scale(1.2) rotate(180deg)`, offset: 0.5 },
        { transform: `translate(${to.x}px,${to.y}px) translate(-50%,-50%) scale(1) rotate(360deg)` },
      ], { duration: 300, easing: "ease-in", fill: "forwards" });
      await sleep(300);
      orb.remove();
      boom(to, lv, "magic");
      burst(to, 10);
      flash(gEl, 90);
      stun = 2;
      setDizzy(true);
      gHp -= v;
      num(to, `-${v}`, "dmg", 2);
      setTimeout(() => num(spot(gEl, 0.5, 0.2), t("guardStunned"), "magic", 1), 220);
      hud();
      go(gEl, -10, 120, "rotate(-5deg)").then(() => { if (!over) go(gEl, 0, 400, "", "ease-in-out"); });
      pose(pEl, "prince", "idle");
      await go(pEl, 0, 220, "", "ease-in-out");
    }

    async function act(k) {
      const v = TOOLS[k].fx, lv = LV;
      if (k === "sword") {
        await swordAttack(v, lv);
      } else if (k === "shield") {
        shield = Math.min(3, shield + v);
        Sfx.play("place");
        pose(pEl, "prince", "block");
        anim($(".bt-shield"), "pop", 400);
        burst(spot(pEl, 0.15, 0.4), 8);
        num(spot(pEl, 0.3, 0.2), `🛡️ +${v}`, "block", 1);
        hud();
        await sleep(450);
        pose(pEl, "prince", "idle");
      } else if (k === "rose") {
        const before = pHp; pHp = Math.min(pMax, pHp + v);
        Sfx.play("energy");
        anim(pEl, "healglow", 800);
        burst(spot(pEl, 0.5, 0.75), 6 + lv * 2, "petal", true);
        num(spot(pEl, 0.5, 0.3), `+${pHp - before}`, "heal", lv);
        hud();
        await sleep(450);
      } else if (k === "star") {
        await starCast(v, lv);
      }
    }

    /* ---- the guardian's blow: rear back, charge across, smash; the shield takes it or the prince does ---- */
    async function strike(ph) {
      const d = dist(), hitDmg = ph.dmg;
      gEl.classList.add("striking");
      pose(gEl, "guardian", "windup");
      Sfx.play("drum");
      await go(gEl, -18, 200, "scale(1.06) rotate(-5deg)", "ease-out");
      if (shield > 0) pose(pEl, "prince", "block");
      await sleep(70);
      pose(gEl, "guardian", "strike");
      gEl.classList.add("front");
      const reach = d - pEl.offsetWidth * 0.78;
      await go(gEl, reach, 150, "rotate(4deg)", "cubic-bezier(.6,0,.9,.5)");
      const at = spot(pEl, 0.4, 0.5);
      put("bt-wave", spot(pEl, 0.45, 0.98), art.wave ? `<img src="${art.wave}" alt="">` : "", 600);
      anim(layer, "shake", 400);
      if (shield > 0) {
        shield--;
        Sfx.play("clang");
        anim($(".bt-shield"), "hitblock", 400);
        boom(at, 2, "block");
        burst(at, 12);
        num(spot(pEl, 0.4, 0.25), t("guardBlocked"), "block", 1);
        hud();
        await sleep(110);
        await go(gEl, reach * 0.55, 170, "rotate(-3deg)", "ease-out"); // bounced off the shield
      } else {
        pHp -= hitDmg;
        Sfx.play("error");
        pose(pEl, "prince", "hurt");
        boom(at, 3, "hurt");
        flash(pEl, 120);
        burst(at, 8, "chip");
        anim(layer, "flash", 500);
        num(at, `-${hitDmg}`, "hurt", 3);
        hud();
        await sleep(130); // hit-stop
        go(pEl, 34, 160, "rotate(6deg)", "ease-out").then(() => { if (!over) go(pEl, 0, 360, "", "ease-in-out"); });
        await sleep(160);
      }
      await sleep(160);
      pose(gEl, "guardian", "idle");
      await go(gEl, 0, 380, "", "ease-in-out");
      gEl.classList.remove("front", "striking");
      if (pHp > 0) pose(pEl, "prince", "idle");
      // the blow shakes the board: some tools freeze (shown greyed) for two moves
      if (ph.stones && pHp > 0) {
        const free = board.map((c, i) => (c && c.k !== "stone" ? i : -1)).filter((i) => i >= 0);
        for (let n = 0; n < ph.stones && free.length; n++) {
          const i = free.splice(Math.floor(Math.random() * free.length), 1)[0];
          board[i] = { k: "stone", was: board[i].k, t: 2, fresh: true };
        }
        anim(boardEl, "quake", 450);
        Sfx.play("knock");
        render();
      }
      hud();
    }

    // when it gets weak, it gets angry: one roar, then it hits harder and more often
    async function enrage() {
      angry = true;
      gEl.classList.add("angry");
      Sfx.play("drum", 2);
      anim(layer, "shake", 500);
      anim(layer, "flash", 500);
      num(spot(gEl, 0.5, 0.15), t("guardAngry"), "hurt", 1);
      await sleep(700);
    }

    async function merge(a, b) {
      busy = true;
      sel = -1;
      const k = board[a].k;
      moves++;
      const cell = boardEl.querySelector(`[data-i="${b}"]`);
      if (cell) UI.sparkle(cell.getBoundingClientRect(), 8);
      board[a] = null;
      board[b] = null;
      render();
      Sfx.play("merge", 2);
      setTimeout(() => { if (!over) { refill(); render(); } }, 160);
      await act(k);
      if (over) return;
      if (gHp <= 0) return win();
      // stones crumble back into tools after two moves
      board.forEach((c, i) => { if (c && c.k === "stone" && --c.t <= 0) board[i] = null; });
      if (!angry && phase().angry) await enrage();
      // the guardian strikes when it likes: never right away, never too long, otherwise by chance
      since++;
      if (stun > 0) {
        if (--stun === 0) setDizzy(false);
      } else {
        const ph = phase();
        if (since >= ph.min && (since >= ph.max || Math.random() < ph.chance)) {
          await sleep(220);
          await strike(ph);
          since = 0;
        }
      }
      if (over) return;
      if (pHp <= 0) return lose();
      refill();
      render();
      busy = false;
      // a pair picked while the fight was playing goes now
      const q = queued;
      queued = null;
      if (q && board[q[0]] && board[q[1]] && board[q[0]].k === board[q[1]].k && board[q[0]].k !== "stone") merge(q[0], q[1]);
    }
    // new tools drop into the empty cells; never leave the board stuck
    function refill() {
      board = board.map((c) => c || rnd());
      if (!hasMove()) {
        const tools = board.map((c, i) => (c && c.k !== "stone" ? i : -1)).filter((i) => i >= 0);
        if (tools.length > 1) board[tools[1]] = { k: board[tools[0]].k };
      }
    }

    async function win() {
      over = true;
      hud();
      anim(layer, "shake", 500);
      const at = spot(gEl, 0.5, 0.45);
      burst(at, 18, "chip");
      burst(at, 12);
      await sleep(200);
      still(gEl);
      setDizzy(false);
      pose(gEl, "guardian", "fallen");
      gEl.classList.remove("angry");
      gEl.classList.add("fallen");
      Sfx.play("shatter", 3);
      await sleep(1400);
      layer.classList.remove("in");
      await sleep(400);
      layer.remove();
      done(moves);
    }
    async function lose() {
      over = true;
      hud();
      still(pEl);
      pose(pEl, "prince", "hurt");
      pEl.classList.add("down");
      await sleep(1200);
      layer.classList.remove("in");
      await sleep(400);
      layer.remove();
      fail();
    }

    // tap one tool, then a matching one; or drag one onto the other
    let dragFrom = -1;
    boardEl.addEventListener("pointerdown", (e) => {
      const c = e.target.closest(".bt-cell[data-i]");
      if (!c || over) return;
      dragFrom = +c.dataset.i;
    });
    boardEl.addEventListener("pointerup", (e) => {
      if (over) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const c = el && el.closest(".bt-cell[data-i]");
      const to = c ? +c.dataset.i : -1;
      const from = dragFrom;
      dragFrom = -1;
      if (to < 0) return;
      const tryMerge = (a, b) => {
        const A = board[a], B = board[b];
        if (a !== b && A && B && A.k === B.k) {
          if (busy) { queued = [a, b]; sel = -1; render(); Sfx.play("select"); }
          else merge(a, b);
          return true;
        }
        return false;
      };
      const nope = (i) => { Sfx.play("error"); sel = -1; render(); const el = boardEl.children[i]; if (el) anim(el, "nope", 350); };
      if (from >= 0 && from !== to) { if (!tryMerge(from, to)) nope(from); return; }
      if (sel < 0) { sel = to; Sfx.play("select"); render(); return; }
      if (sel === to) { sel = -1; render(); return; }
      if (!tryMerge(sel, to)) { sel = to; Sfx.play("select"); render(); }
    });

    render();
    hud();
  }

  /* ---------- The fire giant (night 4): a real-time fight with two buttons ----------
     Sword (bottom right) strikes at once; shield (bottom left) raises the shield for a moment.
     The giant attacks on its own, whenever it likes: it raises a burning fist (its wind-up pose is the only tell),
     then smashes. A plain sword barely hurts fire. Water potions appear in two slots between the buttons;
     drag one (or tap it, then a button) onto the sword for a water sword (a few strong hits), or onto the shield
     for a mist shield (the next blow is stopped whatever the timing, and the mist burns the giant).
     As it weakens it attacks sooner and faster, and at the end it hits harder.
     Art: config.js -> missions.fire; until the giant's own art exists the bronze guardian stands in, tinted red. */
  const FIRE_PHASES = [
    { hp: 1, wait: [2300, 3700], tell: 760, dmg: 1 },
    { hp: 0.66, wait: [1800, 3100], tell: 640, dmg: 1 },
    { hp: 0.33, wait: [1300, 2500], tell: 520, dmg: 2, angry: true },
  ];

  function fire(body, done, fail, opts = {}) {
    const gMax = opts.giantHp || 24, pMax = opts.princeHp || 6, PH = opts.phases || FIRE_PHASES;
    const G = GAME_CONFIG.missions.guard || {}; // the prince, his poses and the tool icons come from the first battle
    const has = (p) => (p && Art.has(p) ? p : null);
    const pick = (paths) => paths.find((p) => has(p)) || paths.filter(Boolean).pop();
    const PP = (G.poses && G.poses.prince) || {}, GP = (G.poses && G.poses.guardian) || {}, FP = opts.poses || {};
    const standIn = !has(FP.idle);
    const art = {
      bg: pick([opts.bg, G.bg, G.bgFallback]),
      giant: has(FP.idle) || pick([GP.idle, G.guardianArt, G.guardianFallback]),
      prince: has(PP.idle) || pick([G.princeArt, G.princeFallback]),
      slash: has(G.fx && G.fx.slash),
    };
    // the goddess's poses; a missing second throw uses the first, and the bronze guardian stands in when none exist
    const STAND_IN = { throw_a: "strike", throw_b: "strike" };
    const poseSrc = { prince: (n) => has(PP[n]) || art.prince,
      giant: (n) => has(FP[n]) || (n === "throw_b" && has(FP.throw_a)) || (standIn && has(GP[STAND_IN[n] || n])) || art.giant };
    const toolIcon = (k) => { const p = G.tools && G.tools[k]; return has(p) ? `<img src="${p}" alt="" draggable="false">` : `<span>${TOOLS[k].emoji}</span>`; };
    const potionIcon = has(opts.potion) ? `<img src="${opts.potion}" alt="" draggable="false">` : `<span class="fg-emoji">🧪</span>`;

    const mission = body.closest("#mission");
    const layer = document.createElement("div");
    layer.className = "bt fire" + (standIn ? " stand-in" : "");
    layer.innerHTML = `
      <div class="bt-stage" style="background-image:url('${art.bg}')">
        <div class="bt-top">
          <button class="bt-later ms-x" aria-label="${U.esc(t("leaveTitle"))}"></button>
          <div class="bt-title">${t("fireTitle")}</div>
        </div>
        <div class="bt-bars">
          <div class="bt-bar g"><b>${U.esc(t("fireName"))}</b><i><span></span></i></div>
          <div class="bt-bar p"><b>${U.esc(t("princeName"))}</b><i><span></span></i></div>
        </div>
        <div class="bt-fighters">
          <div class="bt-guardian"><i class="fg-floor"></i><i class="fg-aura"></i><img src="${art.giant}" alt="" draggable="false"><span class="fg-embers">${Array.from({ length: 14 }, () =>
            `<i style="--x:${(18 + Math.random() * 64).toFixed(1)}%;--y:${(30 + Math.random() * 55).toFixed(1)}%;--d:${(2.4 + Math.random() * 2.2).toFixed(2)}s;--w:${(-1 - Math.random() * 3).toFixed(2)}s;--dx:${Math.round(Math.random() * 40 - 20)}px;--s:${(3 + Math.random() * 4).toFixed(1)}px"></i>`).join("")}</span></div>
          <div class="bt-prince"><img src="${art.prince}" alt="" draggable="false"><div class="bt-shield mist">${toolIcon("shield")}<b></b></div></div>
        </div>
        <div class="bt-fx"></div>
      </div>
      <div class="fg-pad">
        <p class="fg-tip">${t("fireTip")}</p>
        <div class="fg-row">
          <button class="fg-btn shield" data-b="shield" aria-label="${U.esc(t("tool_shield"))}"><i class="fg-ic">${toolIcon("shield")}</i><small>${t("tool_shield")}</small></button>
          <div class="fg-pots"><button class="fg-pot" data-p="0" aria-label="potion"></button><button class="fg-pot" data-p="1" aria-label="potion"></button></div>
          <button class="fg-btn sword" data-b="sword" aria-label="${U.esc(t("tool_sword"))}"><i class="fg-ic">${toolIcon("sword")}</i><span class="fg-drops"></span><small>${t("tool_sword")}</small></button>
        </div>
      </div>`;
    mission.appendChild(layer);
    setTimeout(() => layer.classList.add("in"), 30);
    layer.querySelector(".bt-later").addEventListener("click", () => mission.askLeave && mission.askLeave(() => { over = true; layer.remove(); }));

    const $ = (s) => layer.querySelector(s);
    const fxEl = $(".bt-fx"), gEl = $(".bt-guardian"), pEl = $(".bt-prince");
    const swordBtn = $(".fg-btn.sword"), shieldBtn = $(".fg-btn.shield"), potEls = [...layer.querySelectorAll(".fg-pot")];
    let gHp = gMax, pHp = pMax, over = false, angry = false, hits = 0, warned = false;
    let attacking = false, queuedAttack = false, gBusy = false, blockUntil = 0, shieldReady = 0, water = 0, mist = false;
    let shieldAt = -1e9, chargeAt = 0; // when the shield was last raised, and when her current throw began
    const pots = [false, false];
    let potSel = -1;
    const now = () => performance.now();
    const phase = () => { let ph = PH[0]; PH.forEach((x) => { if (gHp / gMax <= x.hp) ph = x; }); return ph; };
    // the fight holds still while the "leave the game?" question is open
    const paused = () => !!mission.querySelector(".ms-ask");
    const wait = async (ms) => { let t0 = 0; while (t0 < ms && !over) { await sleep(40); if (!paused()) t0 += 40; } };

    /* ---- motion and effects (as in the first battle) ---- */
    const pose = (el, who, name) => {
      const img = el.querySelector("img"), src = poseSrc[who](name);
      if (img.getAttribute("src") !== src) img.setAttribute("src", src);
      const k = who === "prince" && src !== art.prince && G.poseScale && G.poseScale.prince && G.poseScale.prince[name];
      img.style.transformOrigin = "50% 100%";
      img.style.scale = k ? String(k) : "";
      if (who === "giant") {
        const fit = (opts.poseFit || {})[name], r = img.getBoundingClientRect();
        const w = Math.min(r.width, r.height * (img.naturalWidth || 2) / (img.naturalHeight || 3)); // the painting's drawn width
        img.style.scale = fit ? String(fit.s) : "";
        img.style.translate = fit && fit.x ? `${Math.round(fit.x * w)}px 0` : "";
      }
    };
    const go = (el, x, ms, extra = "", easing = "cubic-bezier(.2,.8,.2,1)") => {
      const from = el._t || "translateX(0px)", to = `translateX(${x}px) ${extra}`;
      if (el._a) el._a.cancel();
      el._t = to;
      el._a = el.animate([{ transform: from }, { transform: to }], { duration: ms, easing, fill: "forwards" });
      return sleep(ms);
    };
    const still = (el) => { if (el._a) el._a.cancel(); el._a = null; el._t = null; };
    const dist = () => (pEl.offsetLeft + pEl.offsetWidth / 2) - (gEl.offsetLeft + gEl.offsetWidth / 2);
    const spot = (el, fx, fy) => { const r = el.getBoundingClientRect(), s = fxEl.getBoundingClientRect(); return { x: r.left - s.left + r.width * fx, y: r.top - s.top + r.height * fy }; };
    const put = (cls, at, html = "", ms = 900, style = "") => {
      const d = document.createElement("div");
      d.className = cls; d.innerHTML = html; d.style.cssText = `left:${at.x}px;top:${at.y}px;${style}`;
      fxEl.appendChild(d); setTimeout(() => d.remove(), ms); return d;
    };
    const flash = (el, ms) => { const img = el.querySelector("img"); img.classList.add("whiteout"); setTimeout(() => img.classList.remove("whiteout"), ms); };
    // floating text never runs off the screen: long words are nudged back inside
    const num = (at, text, cls, lv = 2) => {
      const d = put("bt-num " + cls, at, U.esc(text), 1100, `--fs:${26 + lv * 6}px`);
      const w = d.offsetWidth, W = fxEl.clientWidth;
      if (w) d.style.left = `${Math.min(Math.max(at.x, w / 2 + 20), W - w / 2 - 20)}px`;  // room for its pop-in scale
      return d;
    };
    const boom = (at, lv, cls = "") => put("bt-boom " + cls, at, "", 400, `--s:${70 + lv * 26}px`);
    const burst = (at, n, kind = "", up = false) => {
      for (let i = 0; i < n; i++) {
        const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2, r = 40 + Math.random() * (up ? 90 : 70);
        put("bt-spark " + kind, at, kind ? "" : Math.random() < 0.5 ? "✦" : "✧", 800,
          `--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r + (up ? 0 : 14)}px;--rot:${Math.round(Math.random() * 540 - 270)}deg;animation-delay:${Math.random() * 60}ms`);
      }
    };
    const SLASH_SVG = `<svg viewBox="0 0 200 200"><defs><linearGradient id="fg-sg" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#ffd76a" stop-opacity="0"/><stop offset=".45" stop-color="#ffd76a"/><stop offset="1" stop-color="#fffbe8"/></linearGradient></defs>
      <path d="M14 182 Q34 40 190 18 Q74 64 14 182Z" fill="url(#fg-sg)"/>
      <path d="M42 150 Q74 62 172 32" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".95"/></svg>`;
    const slash = (at, lv, flip, wet) => put("bt-slash" + (flip ? " flip" : "") + (lv >= 3 ? " big" : "") + (wet ? " water" : ""), at,
      art.slash ? `<img src="${art.slash}" alt="">` : SLASH_SVG, 420, `--s:${110 + lv * 34}px`);
    const anim = (el, cls, ms) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };

    const hud = () => {
      $(".bt-bar.g span").style.width = `${(Math.max(0, gHp) / gMax) * 100}%`;
      $(".bt-bar.p span").style.width = `${(Math.max(0, pHp) / pMax) * 100}%`;
      layer.style.setProperty("--heat", (0.35 + 0.65 * Math.max(0, gHp) / gMax).toFixed(3));
      $(".bt-shield").classList.toggle("on", mist);
      shieldBtn.classList.toggle("mist", mist);
      swordBtn.classList.toggle("water", water > 0);
      swordBtn.querySelector(".fg-drops").innerHTML = "<i></i>".repeat(water);
    };
    const renderPots = () => potEls.forEach((el, i) => {
      el.classList.toggle("full", pots[i]);
      el.classList.toggle("sel", i === potSel);
      el.innerHTML = pots[i] ? potionIcon : "";
    });
    // the buttons a picked potion can go on light up
    const markTargets = (on) => [swordBtn, shieldBtn].forEach((b) => b.classList.toggle("target", on));

    /* ---- the prince: a quick dash and slash; a tap while he is still swinging goes next ---- */
    async function attack() {
      if (over) return;
      if (attacking) { queuedAttack = true; return; }
      attacking = true;
      const wet = water > 0, v = wet ? 4 : 1;
      if (wet) water--;
      hud();
      pose(pEl, "prince", "ready");
      await go(pEl, 14, 80, "scale(.96) rotate(3deg)", "ease-out");
      pose(pEl, "prince", "attack");
      pEl.classList.add("front");
      await go(pEl, -(dist() - gEl.offsetWidth * 0.48), 120, "rotate(-4deg)", "cubic-bezier(.6,0,.9,.5)");
      if (over) return;
      const at = spot(gEl, 0.5 + (Math.random() - 0.5) * 0.12, 0.45);
      slash(at, wet ? 3 : 1, Math.random() < 0.5, wet);
      if (wet) {
        Sfx.play("steam"); boom(at, 3, "water"); burst(at, 12, "drop"); burst(spot(gEl, 0.5, 0.4), 7, "steam", true);
        anim(gEl, "doused", 700); anim(layer, "shake", 300);
      } else {
        Sfx.play("fireSwish"); burst(at, 7, "ember"); anim(gEl, "flicker", 300);
      }
      gHp -= v;
      hits++;
      num(at, `-${v}`, wet ? "dmg" : "weak", wet ? 3 : 1);
      hud();
      // the first plain hit tells the player why the fire hardly cares
      if (!wet && !warned) {
        warned = true;
        setTimeout(() => { if (!over) num(spot(gEl, 0.5, 0.16), t("fireWeak"), "magic", -1); }, 240);
        potEls.forEach((p) => p.classList.contains("full") && anim(p, "call", 900));
      }
      await sleep(wet ? 100 : 50);
      if (!gBusy) go(gEl, wet ? -26 : -6, 120, "rotate(-3deg)", "ease-out").then(() => { if (!over && !gBusy) go(gEl, 0, 260, "", "ease-in-out"); });
      if (gHp <= 0) { attacking = false; return win(); }
      await sleep(60);
      pose(pEl, "prince", now() < blockUntil ? "block" : "idle");
      await go(pEl, 0, 180, "", "ease-in-out");
      pEl.classList.remove("front");
      attacking = false;
      if (queuedAttack && !over) { queuedAttack = false; attack(); }
    }

    /* ---- the shield is up for a short moment, then needs a breath before it can rise again ---- */
    function block() {
      if (over) return;
      const t0 = now();
      if (t0 < shieldReady) { setTimeout(block, shieldReady - t0); return; } // a tap too early still counts, a moment later
      // up long enough to cover the smash when raised as soon as the giant rears up
      blockUntil = t0 + 820;
      shieldReady = t0 + 1150;
      shieldAt = t0;
      Sfx.play("shieldUp");
      anim(shieldBtn, "press", 200);
      shieldBtn.classList.add("up");
      if (!attacking) pose(pEl, "prince", "block");
      setTimeout(() => { shieldBtn.classList.remove("up"); if (!over && !attacking && !gBusy) pose(pEl, "prince", "idle"); }, 820);
    }

    // a point on the painted figure itself (the picture is fitted inside its box, bottom-centred)
    const artSpot = (el, fx, fy) => {
      const img = el.querySelector("img"), r = img.getBoundingClientRect(), s = fxEl.getBoundingClientRect();
      const k = Math.min(r.width / (img.naturalWidth || 2), r.height / (img.naturalHeight || 3));
      const w = (img.naturalWidth || 2) * k, h = (img.naturalHeight || 3) * k;
      return { x: r.left - s.left + (r.width - w) / 2 + w * fx, y: r.top - s.top + (r.height - h) + h * fy };
    };
    // her tell: sparks from all around stream into her as she gathers the fire
    const gatherEmbers = () => {
      const c = artSpot(gEl, 0.6, 0.4);
      for (let i = 0; i < 9; i++) {
        const ang = Math.random() * Math.PI * 2, r = 70 + Math.random() * 60;
        const e = put("bt-spark ember fg-in", { x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r }, "", 700,
          `--dx:${-Math.cos(ang) * r}px;--dy:${-Math.sin(ang) * r}px;animation-delay:${Math.round(Math.random() * 220)}ms`);
        e.style.setProperty("--rot", "0deg");
      }
    };
    // a low bed of crackling fire under the whole fight
    const bed = setInterval(() => { if (over || !document.body.contains(layer)) return clearInterval(bed); if (!paused()) Sfx.play("fireBed"); }, 1100);

    /* ---- the goddess: gathers fire (her glow is the only tell), then throws it from where she floats:
       a fireball from one palm, or a low wave of flame from both ---- */
    async function strike(ph) {
      gBusy = true;
      gEl.classList.add("striking", "charging");
      chargeAt = now();
      Sfx.play("gather");
      gatherEmbers();
      await wait(ph.tell);
      if (over) return;
      const kind = Math.random() < 0.5 ? "a" : "b";
      gEl.classList.remove("charging");
      pose(gEl, "giant", "throw_" + kind);
      Sfx.play("fireball");
      anim(layer, "firelight", 520);
      // a: the small fireball from one palm, aimed high; b: the big one cast with both hands, at his chest
      const from = artSpot(gEl, 0.87, kind === "a" ? 0.27 : 0.26);
      const at = kind === "a" ? spot(pEl, 0.42, 0.36) : spot(pEl, 0.45, 0.5);
      const shotArt = has(opts.shots && opts.shots[kind]);
      const shot = put("fg-shot " + kind + (shotArt ? " art" : ""), from, shotArt ? `<img src="${shotArt}" alt="">` : "", 900);
      await shot.animate([
        { transform: "translate(-50%, -50%) scale(.45)", opacity: 0.6 },
        { transform: `translate(calc(-50% + ${at.x - from.x}px), calc(-50% + ${at.y - from.y}px)) scale(1)`, opacity: 1 },
      ], { duration: kind === "a" ? 300 : 380, easing: "cubic-bezier(.45,0,.9,.6)", fill: "forwards" }).finished.catch(() => {});
      shot.remove();
      if (over) return;
      anim(layer, "shake", 350);
      // a shield raised at any moment since she began gathering this fire stops it
      if (mist || shieldAt >= chargeAt - 120 || now() < blockUntil) {
        Sfx.play("fireBlock");
        pose(pEl, "prince", "block");
        boom(at, 2, "block");
        burst(at, 12);
        if (mist) {
          mist = false;
          gHp -= 2;
          const g = spot(gEl, 0.5, 0.4);
          boom(g, 2, "water"); burst(g, 10, "drop");
          num(g, "-2", "dmg", 2);
          num(spot(pEl, 0.4, 0.22), t("fireMistHit"), "block", 0);
        } else {
          num(spot(pEl, 0.4, 0.22), t("guardBlocked"), "block", 1);
        }
        hud();
        await sleep(110);
      } else {
        pHp -= ph.dmg;
        Sfx.play("fireHit");
        pose(pEl, "prince", "hurt");
        boom(at, 3, "hurt");
        anim(pEl, "burnt", 420); // scorched orange for a moment, not a white silhouette
        burst(at, 9, "ember");
        anim(layer, "flash", 500);
        num(at, `-${ph.dmg}`, "hurt", 3);
        hud();
        await sleep(130); // hit-stop
        go(pEl, 34, 160, "rotate(6deg)", "ease-out").then(() => { if (!over && !attacking) go(pEl, 0, 340, "", "ease-in-out"); });
        await sleep(160);
      }
      await sleep(140);
      if (gHp <= 0) return win();
      pose(gEl, "giant", "idle");
      gEl.classList.remove("striking");
      await sleep(200);
      gBusy = false;
      if (pHp <= 0) return lose();
      if (!attacking && now() >= blockUntil) pose(pEl, "prince", "idle");
      if (!angry && phase().angry) {
        angry = true;
        gEl.classList.add("angry");
        Sfx.play("gather", 2);
        anim(layer, "flash", 500);
        num(spot(gEl, 0.5, 0.15), t("fireAngry"), "hurt", 0);
      }
    }
    async function giantLoop() {
      await wait(1800);
      while (!over) {
        const ph = phase();
        await wait(ph.wait[0] + Math.random() * (ph.wait[1] - ph.wait[0]));
        if (over) return;
        await strike(ph);
      }
    }

    /* ---- water potions fill the two slots one at a time ---- */
    async function potionLoop() {
      await wait(1400);
      while (!over) {
        const i = pots.indexOf(false);
        if (i >= 0) { pots[i] = true; renderPots(); anim(potEls[i], "pop", 500); Sfx.play("pop"); }
        await wait(6200);
      }
    }
    function pour(i, onto) {
      if (!pots[i] || over) return;
      pots[i] = false;
      potSel = -1;
      renderPots();
      markTargets(false);
      Sfx.play("pour");
      if (onto === "sword") {
        water = Math.min(6, water + 3);
        anim(swordBtn, "charge", 600);
        num(spot(pEl, 0.4, 0.2), t("fireWater"), "water", 0);
      } else {
        mist = true;
        anim(shieldBtn, "charge", 600);
        anim($(".bt-shield"), "pop", 400);
        num(spot(pEl, 0.4, 0.2), t("fireMist"), "block", 0);
      }
      hud();
    }

    async function win() {
      if (over) return;
      over = true;
      hud();
      anim(layer, "shake", 500);
      const at = spot(gEl, 0.5, 0.45);
      burst(at, 16, "ember");
      burst(at, 12, "drop");
      await sleep(200);
      still(gEl);
      // cross-fade: the last pose melts away over the fading one, with steam rising
      const ghost = gEl.querySelector("img").cloneNode();
      ghost.classList.add("fg-ghost");
      gEl.appendChild(ghost);
      pose(gEl, "giant", "fallen");
      gEl.classList.remove("angry", "striking", "front", "charging");
      gEl.classList.add("fallen");
      Sfx.play("fade");
      burst(spot(gEl, 0.5, 0.35), 10, "steam", true);
      setTimeout(() => burst(spot(gEl, 0.5, 0.55), 8, "steam", true), 350);
      setTimeout(() => ghost.remove(), 900);
      await sleep(1700);
      layer.classList.remove("in");
      await sleep(400);
      layer.remove();
      done(hits);
    }
    async function lose() {
      if (over) return;
      over = true;
      hud();
      still(pEl);
      pose(pEl, "prince", "hurt");
      pEl.classList.add("down");
      await sleep(1200);
      layer.classList.remove("in");
      await sleep(400);
      layer.remove();
      fail();
    }

    /* ---- input: the buttons act on touch-down (instant); a potion is dragged, or tapped then a button ---- */
    let drag = null;
    const btnAt = (x, y) => { const el = document.elementFromPoint(x, y), b = el && el.closest(".fg-btn"); return b ? b.dataset.b : null; };
    const pad = $(".fg-pad");
    pad.addEventListener("pointerdown", (e) => {
      if (over || paused()) return;
      const b = e.target.closest(".fg-btn"), p = e.target.closest(".fg-pot");
      if (b) {
        e.preventDefault();
        if (potSel >= 0) return pour(potSel, b.dataset.b);
        return b.dataset.b === "sword" ? attack() : block();
      }
      if (p && pots[+p.dataset.p]) {
        drag = { i: +p.dataset.p, x: e.clientX, y: e.clientY, moved: false };
        try { pad.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });
    pad.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, el = potEls[drag.i];
      if (!drag.moved) { if (Math.hypot(dx, dy) < 8) return; drag.moved = true; el.classList.add("lift"); markTargets(true); Sfx.play("select"); }
      el.firstElementChild && (el.firstElementChild.style.transform = `translate(${dx}px, ${dy}px) scale(1.25)`);
      const t2 = btnAt(e.clientX, e.clientY);
      [swordBtn, shieldBtn].forEach((b) => b.classList.toggle("over", b.dataset.b === t2));
    });
    const endDrag = (e, cancel) => {
      if (!drag) return;
      const d = drag, el = potEls[d.i];
      drag = null;
      el.classList.remove("lift");
      [swordBtn, shieldBtn].forEach((b) => b.classList.remove("over"));
      if (el.firstElementChild) el.firstElementChild.style.transform = "";
      if (!d.moved) { potSel = potSel === d.i ? -1 : d.i; renderPots(); markTargets(potSel >= 0); Sfx.play("select"); return; }
      markTargets(false);
      const onto = cancel ? null : btnAt(e.clientX, e.clientY);
      if (onto) pour(d.i, onto);
    };
    pad.addEventListener("pointerup", (e) => endDrag(e, false));
    pad.addEventListener("pointercancel", (e) => endDrag(e, true));

    hud();
    renderPots();
    giantLoop();
    potionLoop();
  }

  /* ---------- The wall without a door: swap the bricks until the golden drawing of the door is whole ---------- */
  // Stand-in picture (400x500) until the painted door_wall arrives: plum stone, a golden pointed-arch door,
  // and a different small carving on every side brick, so no two bricks look alike.
  function doorSvg() {
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const blots = Array.from({ length: 70 }, () =>
      `<circle cx="${(rnd() * 400) | 0}" cy="${(rnd() * 500) | 0}" r="${(6 + rnd() * 26) | 0}" fill="${rnd() < 0.5 ? "#8a5a6e" : "#3a2030"}" opacity="${(0.12 + rnd() * 0.2).toFixed(2)}"/>`).join("");
    const star = (x, y, r) => {
      const p = [];
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.55 : r; p.push(`${(x + q * Math.sin(a)).toFixed(1)},${(y - q * Math.cos(a)).toFixed(1)}`); }
      return `<polygon points="${p.join(" ")}" fill="#1f9e9a" stroke="#e0b24a" stroke-width="3"/>`;
    };
    const G = `stroke="#e0b24a" fill="none"`;
    const carve = [
      (x, y) => star(x, y, 18),
      (x, y) => `<circle cx="${x}" cy="${y}" r="16" ${G} stroke-width="3"/><circle cx="${x}" cy="${y}" r="6" fill="#9b1c1c"/>`,
      (x, y) => `<path d="M${x + 6} ${y - 18} A18 18 0 1 0 ${x + 6} ${y + 18} A13 13 0 1 1 ${x + 6} ${y - 18}Z" fill="#e0b24a"/>`,
      (x, y) => `<path d="M${x} ${y - 20} L${x + 14} ${y} L${x} ${y + 20} L${x - 14} ${y}Z" fill="#23397c" stroke="#e0b24a" stroke-width="3"/>`,
      (x, y) => `<path d="M${x - 14} ${y + 20} V${y - 4} Q${x - 14} ${y - 20} ${x} ${y - 24} Q${x + 14} ${y - 20} ${x + 14} ${y - 4} V${y + 20}Z" fill="#3a1220" stroke="#e0b24a" stroke-width="3"/>`,
      (x, y) => `<circle cx="${x}" cy="${y + 3}" r="15" fill="#9b1c1c" stroke="#e0b24a" stroke-width="2"/><path d="M${x - 7} ${y - 12} l3 -7 l4 5 l4 -5 l3 7" fill="#e0b24a"/>`,
      (x, y) => `<path d="M${x} ${y - 18} C${x + 22} ${y - 6} ${x + 22} ${y + 10} ${x} ${y + 20} C${x - 22} ${y + 10} ${x - 22} ${y - 6} ${x} ${y - 18}Z" fill="#1f9e9a" stroke="#e0b24a" stroke-width="2"/>`,
      (x, y) => `<rect x="${x - 15}" y="${y - 15}" width="30" height="30" transform="rotate(45 ${x} ${y})" ${G} stroke-width="3"/><rect x="${x - 15}" y="${y - 15}" width="30" height="30" ${G} stroke-width="3"/>`,
    ];
    const sides = [150, 250, 350, 450].map((y, i) => carve[i](45, y) + carve[i + 4](355, y)).join("");
    const door = "M95 500 L95 215 Q95 120 200 60 Q305 120 305 215 L305 500";
    const inner = "M120 500 L120 222 Q120 146 200 98 Q280 146 280 222 L280 500";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
      <defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4c62"/><stop offset="1" stop-color="#4f3344"/></linearGradient>
      <radialGradient id="d" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#6a2232"/><stop offset="1" stop-color="#3a0f1c"/></radialGradient></defs>
      <rect width="400" height="500" fill="url(#w)"/>${blots}
      ${star(45, 55, 26)}${star(355, 55, 26)}${sides}
      <path d="${door}Z" fill="url(#d)"/>
      <path d="${door}" fill="none" stroke="#9c7217" stroke-width="13"/><path d="${door}" ${G} stroke-width="6"/>
      <path d="${inner}" ${G} stroke-width="3"/>
      <path d="M200 250 V500" ${G} stroke-width="3"/>
      ${star(200, 172, 24)}
      <rect x="134" y="272" width="52" height="88" rx="4" ${G} stroke-width="2.5"/><rect x="214" y="272" width="52" height="88" rx="4" ${G} stroke-width="2.5"/>
      <rect x="134" y="384" width="52" height="96" rx="4" ${G} stroke-width="2.5"/><rect x="214" y="384" width="52" height="96" rx="4" ${G} stroke-width="2.5"/>
      <path d="M160 300 l10 16 l-10 16 l-10 -16Z M240 300 l10 16 l-10 16 l-10 -16Z M160 416 l10 16 l-10 16 l-10 -16Z M240 416 l10 16 l-10 16 l-10 -16Z" fill="#e0b24a"/>
      <circle cx="186" cy="372" r="7" ${G} stroke-width="3"/><circle cx="214" cy="372" r="7" ${G} stroke-width="3"/>
    </svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  function door(body, done, fail, opts = {}) {
    const C = 4, R = 5, N = C * R;
    const anim = (el, cls, ms) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
    // at[cell] = the piece of the picture sitting in that cell. One long cycle: no brick starts in its place.
    const at = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(Math.random() * i); [at[i], at[j]] = [at[j], at[i]]; }
    const pos = (p) => `${((p % C) / (C - 1)) * 100}% ${(Math.floor(p / C) / (R - 1)) * 100}%`;
    body.innerHTML = `
      <p class="ms-tip">${t("doorTip")}</p>
      <div class="dr-wall" style="--door:url('${doorSvg()}')">${at.map((p, i) =>
        `<button class="dr-brick" data-i="${i}" aria-label="brick" style="background-position:${pos(p)}"></button>`).join("")}<i class="dr-light"></i></div>`;
    const wall = body.querySelector(".dr-wall"), bricks = [...wall.querySelectorAll(".dr-brick")];
    // the painted wall replaces the stand-in as soon as it exists
    // (an absolute url: a relative one inside a css variable is resolved from the stylesheet's folder)
    if (opts.art) { const src = new URL(opts.art, location.href).href, im = new Image(); im.onload = () => wall.style.setProperty("--door", `url('${src}')`); im.src = src; }
    let sel = -1, n = 0, over = false;
    const ok = (i) => at[i] === i;
    const paint = () => bricks.forEach((b, i) => {
      b.style.backgroundPosition = pos(at[i]);
      b.classList.toggle("ok", ok(i));
      b.classList.toggle("sel", i === sel);
    });
    paint();

    const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    // a = the brick that moves to b; fromA = where brick a is on screen now (its dragged spot when it was dragged)
    function swap(a, b, fromA) {
      const ca = fromA || mid(bricks[a].getBoundingClientRect()), cb = mid(bricks[b].getBoundingClientRect());
      [at[a], at[b]] = [at[b], at[a]];
      sel = -1;
      n++;
      paint();
      // the dragged piece lands in b, the other one slides over to a
      const ta = mid(bricks[a].getBoundingClientRect()), tb = mid(bricks[b].getBoundingClientRect());
      [[b, ca, tb, fromA ? 1.12 : 1.06], [a, cb, ta, 1.06]].forEach(([i, from, to, sc]) => {
        const el = bricks[i];
        el.style.zIndex = 2;
        el.animate([{ transform: `translate(${from[0] - to[0]}px, ${from[1] - to[1]}px) scale(${sc})` }, { transform: "none" }],
          { duration: 200, easing: "cubic-bezier(.3,.7,.4,1)" }).onfinish = () => { el.style.zIndex = ""; };
      });
      Sfx.play("place");
      const snapped = [a, b].filter(ok);
      if (snapped.length) {
        // a brick in its right place: it pops, a gold glow runs round it, sparks fly, a chime
        setTimeout(() => {
          snapped.forEach((i) => { anim(bricks[i], "snap", 700); UI.sparkle(bricks[i].getBoundingClientRect(), 12); });
          Sfx.play("merge", snapped.length + 1);
        }, 190);
      }
      if (at.every((p, i) => p === i)) finish();
    }

    async function finish() {
      over = true;
      await sleep(450);
      wall.classList.add("done");
      Sfx.play("charm");
      UI.sparkle(wall.getBoundingClientRect(), 24);
      await sleep(1300);
      wall.classList.add("open");
      Sfx.play("open");
      await sleep(1100);
      done(n);
    }

    // drag a brick onto another (it follows the finger), or tap one and then another. Bricks in place stay put.
    const nope = (i) => { Sfx.play("error"); anim(bricks[i], "nope", 350); };
    let drag = null;
    const target = (x, y) => { const el = document.elementFromPoint(x, y), b = el && el.closest(".dr-brick"); return b && wall.contains(b) ? +b.dataset.i : -1; };
    const hover = (i) => bricks.forEach((b, k) => b.classList.toggle("over", k === i));
    const drop = () => { const d = drag; drag = null; hover(-1); if (d && d.moved) { const el = bricks[d.i]; el.classList.remove("lift"); el.style.transform = ""; } return d; };
    wall.addEventListener("pointerdown", (e) => {
      const b = e.target.closest(".dr-brick");
      if (!b || over || drag) return;
      drag = { i: +b.dataset.i, x: e.clientX, y: e.clientY, moved: false };
      try { wall.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wall.addEventListener("pointermove", (e) => {
      if (!drag || over || ok(drag.i)) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.moved = true;
        sel = -1; paint();
        bricks[drag.i].classList.add("lift");
        Sfx.play("select");
      }
      bricks[drag.i].style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
      const t = target(e.clientX, e.clientY);
      hover(t !== drag.i ? t : -1);
    });
    wall.addEventListener("pointercancel", () => {
      const d = drop();
      if (d && d.moved) bricks[d.i].animate([{ transform: "scale(1.12)" }, { transform: "none" }], { duration: 160 });
    });
    wall.addEventListener("pointerup", (e) => {
      if (!drag) return;
      const held = bricks[drag.i].getBoundingClientRect();
      const d = drop();
      if (over) return;
      if (d.moved) {
        const t = target(e.clientX, e.clientY);
        if (t >= 0 && t !== d.i && !ok(t)) return swap(d.i, t, mid(held));
        // dropped nowhere useful: the brick goes back
        const home = mid(bricks[d.i].getBoundingClientRect()), c = mid(held);
        bricks[d.i].animate([{ transform: `translate(${c[0] - home[0]}px, ${c[1] - home[1]}px) scale(1.12)` }, { transform: "none" }], { duration: 200, easing: "ease-out" });
        if (t >= 0 && t !== d.i) nope(t);
        return;
      }
      const to = d.i;
      if (ok(to)) { sel = -1; paint(); return nope(to); }
      if (sel < 0) { sel = to; Sfx.play("select"); return paint(); }
      if (sel === to) { sel = -1; return paint(); }
      swap(sel, to);
    });
  }

  const GAMES = { twins, door, guard, fire };

  const CHALLENGE_ICON = "assets/ui/icons/challenge.webp";
  const CHALLENGE_REWARD = () => (GAME_CONFIG.challenge || {}).reward || { energy: 15, stars: 2 };
  const giftHtml = (r) => [r.energy ? `<span>${Art.html("assets/ui/icons/energy.webp", "⚡", "ms-gic")}+${r.energy}</span>` : "",
    r.stars ? `<span>${Art.html("assets/ui/icons/star.webp", "⭐", "ms-gic")}+${r.stars}</span>` : ""].filter(Boolean).join("");

  const Mission = {
    open: false,

    pending() {
      const d = State.d.missions || {};
      return GAME_CONFIG.domeParts.find((p, i) => p.mission && State.d.dome[i] && d[p.mission] !== "done") || null;
    },

    init() {
      if (!State.d.missions || typeof State.d.missions !== "object") State.d.missions = {};
      const btn = document.createElement("button");
      btn.id = "mission-btn";
      btn.className = "gift-btn mission-btn";
      btn.setAttribute("aria-label", "Story mission");
      btn.innerHTML = `${Art.html("assets/ui/icons/story.webp", "📜", "gift-ic")}<span class="badge">!</span>`;
      btn.addEventListener("click", () => {
        const p = this.pending();
        if (p && !Scene.busy && !Scene.boardOpen()) this.play(p.mission);
      });
      document.getElementById("scene-screen").appendChild(btn);
      this.btn = btn;
      const f = cfg().fire;
      if (f) Art.probe([f.bg, f.potion].concat(Object.values(f.poses || {}), Object.values(f.shots || {})).filter(Boolean), () => {});
      const g = cfg().guard;
      if (g) Art.probe([g.bg, g.bgFallback, g.guardianArt, g.guardianFallback, g.princeArt, g.princeFallback]
        .concat(Object.values(g.tools || {}), ...Object.values(g.poses || {}).map((o) => Object.values(o)), Object.values(g.fx || {}))
        .filter(Boolean), () => {});
      Art.probe(["assets/ui/icons/story.webp"], () => { btn.firstElementChild.outerHTML = Art.html("assets/ui/icons/story.webp", "📜", "gift-ic"); });
      // the daily challenge: once a day, one of the mini-games already won, for a small reward
      const cb = document.createElement("button");
      cb.id = "challenge-btn";
      cb.className = "gift-btn challenge-btn";
      cb.setAttribute("aria-label", "Daily challenge");
      cb.innerHTML = `${Art.html(CHALLENGE_ICON, "🏆", "gift-ic")}<span class="badge">!</span>`;
      cb.addEventListener("click", () => {
        const id = this.challengeGame();
        if (id && this.challengeReady() && !Scene.busy && !Scene.boardOpen()) this.play(id, { challenge: true });
      });
      document.getElementById("scene-screen").appendChild(cb);
      this.cbtn = cb;
      Art.probe([CHALLENGE_ICON], () => { cb.firstElementChild.outerHTML = Art.html(CHALLENGE_ICON, "🏆", "gift-ic"); });
      this.refresh();
    },

    refresh() {
      const pend = !!this.pending() && !this.open;
      if (this.btn) this.btn.classList.toggle("show", pend);
      if (this.cbtn) {
        this.cbtn.classList.toggle("show", this.challengeReady() && !this.open);
        this.cbtn.classList.toggle("low", pend); // sits under the story-mission button when that one shows
      }
    },

    /* Today's challenge: the won mini-games take turns, one per calendar day. */
    challengeGame() {
      const won = Object.keys(GAMES).filter((id) => (State.d.missions || {})[id] === "done");
      if (!won.length) return null;
      const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
      return won[day % won.length];
    },
    challengeReady() {
      const c = State.d.challenge || {};
      return !!this.challengeGame() && c.day !== new Date().toDateString();
    },

    /* Resolves when the overlay closes (finished or put off for later).
       opts.challenge: today's challenge, a replay of a won mini-game with its own reward. */
    play(id, opts = {}) {
      const game = GAMES[id], m = cfg()[id] || {}, ch = !!opts.challenge;
      if (!game || (!ch && (State.d.missions || {})[id] === "done")) return Promise.resolve();
      const wasBusy = Scene.busy;
      Scene.busy = true;
      this.open = true;
      this.refresh();
      return new Promise((resolve) => {
        const el = document.createElement("div");
        el.id = "mission";
        const host = CHARACTERS[m.host || "nasrin"];
        const face = host ? Art.html(host.avatar || host.portrait, host.emoji, "ms-face") : "";
        const close = () => {
          el.classList.remove("in");
          setTimeout(() => { el.remove(); this.open = false; Scene.busy = wasBusy; this.refresh(); resolve(); }, 350);
        };
        // 1. the tale sets up the mission
        el.innerHTML = `
          <div class="ms-panel">
            <small class="ms-kicker">${t(ch ? "challengeKicker" : "missionKicker")}</small>
            <h3>${t(id + "Title")}</h3>
            <div class="ms-say">${face}<p>${t(id + "Intro")}</p></div>
            <div class="ms-body">${ch ? `<p class="ms-moves">${t("challengeReward")}</p><div class="ms-gift">${giftHtml(CHALLENGE_REWARD())}</div>` : ""}</div>
            <div class="ms-actions">
              <button class="btn gold wide" data-go>${t("missionStart")}</button>
              <button class="btn ghost wide" data-later>${t("missionLater")}</button>
            </div>
          </div>`;
        document.body.appendChild(el);
        setTimeout(() => el.classList.add("in"), 30);
        Sfx.play("open");
        el.querySelector("[data-later]").addEventListener("click", close);
        const start = () => {
          Sfx.play("click");
          Track.ev("game_start", { id, ch });
          el.classList.remove("lost");
          el.classList.add("playing");
          el.querySelector("h3").textContent = t(id + "Title");
          // while playing: no big "later" button, only the back icon on the frame's corner, and it asks first
          el.querySelector(".ms-actions").innerHTML = "";
          if (!el.querySelector(".ms-panel > .ms-x")) {
            const x = document.createElement("button");
            x.className = "ms-x";
            x.setAttribute("aria-label", t("leaveTitle"));
            x.addEventListener("click", () => el.askLeave());
            el.querySelector(".ms-panel").appendChild(x);
          }
          // 2. the game
          game(el.querySelector(".ms-body"), won, lost, m);
        };
        // "are you sure?" before leaving a game that has started
        el.askLeave = (before) => {
          if (el.querySelector(".ms-ask")) return;
          Sfx.play("click");
          const box = document.createElement("div");
          box.className = "ms-ask";
          box.innerHTML = `<div class="ms-ask-card"><h4>${t("leaveTitle")}</h4><p>${t("leaveText")}</p>
            <div class="ms-actions"><button class="btn gold wide" data-stay>${t("leaveStay")}</button>
            <button class="btn ghost wide" data-out>${t("leaveGo")}</button></div></div>`;
          el.appendChild(box);
          setTimeout(() => box.classList.add("in"), 20);
          box.querySelector("[data-stay]").addEventListener("click", () => { Sfx.play("click"); box.remove(); });
          box.querySelector("[data-out]").addEventListener("click", () => { box.remove(); Track.ev("game_leave", { id, ch }); if (before) before(); close(); });
        };
        const dropX = () => { const x = el.querySelector(".ms-panel > .ms-x"); if (x) x.remove(); };
        // out of tries: no reward, play it again (now or later)
        const lost = () => {
          dropX();
          Track.ev("game_lose", { id, ch });
          Sfx.play("error");
          el.classList.remove("playing");
          el.classList.add("lost");
          el.querySelector("h3").textContent = t(id + "FailTitle");
          el.querySelector(".ms-say p").textContent = t(id + "Fail");
          el.querySelector(".ms-body").innerHTML = "";
          el.querySelector(".ms-actions").innerHTML = `
            <button class="btn gold wide" data-retry>${t("missionRetry")}</button>
            <button class="btn ghost wide" data-later>${t("missionLater")}</button>`;
          el.querySelector("[data-retry]").addEventListener("click", start);
          el.querySelector("[data-later]").addEventListener("click", close);
        };
        el.querySelector("[data-go]").addEventListener("click", start);
        function won(moves) {
          dropX();
          Track.ev("game_win", { id, ch, moves });
          // 3. done: reward and the tale goes on (a challenge only marks today as done)
          if (ch) State.d.challenge = { day: new Date().toDateString() };
          else State.d.missions[id] = "done";
          const r = ch ? CHALLENGE_REWARD() : m.reward || {};
          if (r.energy) State.addEnergy(r.energy);
          if (r.stars) State.d.stars += r.stars;
          State.save();
          UI.updateTop(true);
          Sfx.play("fanfare");
          const gift = giftHtml(r);
          el.classList.remove("playing");
          el.classList.add("won");
          el.querySelector("h3").textContent = t(ch ? "challengeWinTitle" : id + "WinTitle");
          el.querySelector(".ms-say p").textContent = t(ch ? "challengeWin" : id + "Win");
          const res = t(id + "Result", { n: moves });
          el.querySelector(".ms-body").innerHTML = `<p class="ms-moves">${res !== id + "Result" ? res : t("twinsMoves", { n: moves })}</p><div class="ms-gift">${gift}</div>`;
          el.querySelector(".ms-actions").innerHTML = `<button class="btn gold wide" data-collect>${t("missionCollect")}</button>`;
          const b = el.querySelector("[data-collect]");
          b.addEventListener("click", () => { UI.sparkle(b.getBoundingClientRect(), 16); Sfx.play("energy"); close(); });
        }
      });
    },
  };

  window.Mission = Mission;
})();
