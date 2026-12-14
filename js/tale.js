/* Tale nights: Nasrin-Nush's tale, told as an illustrated storybook apart from the building site.
   A dome part opens one with `tale: "<id>"` (config.js -> domeParts); the pages are in
   config.js -> GAME_CONFIG.tales. Each page has a picture and one line of narration (i18n key).
   After the last page the tale's mission starts (js/mission.js), if it isn't done yet.
   A page picture that hasn't been drawn yet falls back to `fallback` (shown with `fit`). */
(function () {
  const Tale = {
    open: false,

    play(id, opts = {}) {
      const tale = (GAME_CONFIG.tales || {})[id];
      if (!tale) return Promise.resolve();
      if (!opts.replay) Track.ev("tale", { id });
      const wasBusy = Scene.busy;
      Scene.busy = true;
      this.open = true;
      return new Promise((resolve) => {
        const pages = tale.pages;
        const host = CHARACTERS[tale.host || "nasrin"];
        const el = document.createElement("div");
        el.id = "tale";
        const book = GAME_CONFIG.taleBook;
        const bookArt = !!book; // the picture may still be preloading: show it anyway, the 📖 replaces it only if it fails
        el.innerHTML = `
          <div class="tl-cover">
            <div class="tl-cover-pic">${bookArt ? `<img src="${book}" alt="" draggable="false" onerror="this.outerHTML='<span class=&quot;tl-cover-ic&quot;>📖</span>'">` : '<span class="tl-cover-ic">📖</span>'}</div>
            <div class="tl-cover-text">
              <small>${t(tale.kicker)}</small><b>${t(tale.title)}</b>
              <button class="btn gold tl-open">${t("taleOpen")}</button>
            </div>
          </div>
          <div class="tl-book">
            <div class="tl-head"><small>${t(tale.kicker)}</small><b>${t(tale.title)}</b></div>
            <div class="tl-page">
              <div class="tl-pic"><img alt="" draggable="false"></div>
              <p class="tl-text"></p>
              <span class="tl-num"></span>
            </div>
            <div class="tl-foot">
              <button class="tl-prev pg-back" aria-label="${t("obPrev")}"></button>
              <button class="btn gold tl-next"></button>
            </div>
          </div>
          <div class="tl-teller">${host ? Art.html(host.avatar || host.portrait, host.emoji, "tl-face") : ""}<span>${host ? U.esc(host.name) : ""}</span></div>`;
        document.body.appendChild(el);
        const page = el.querySelector(".tl-page"), img = el.querySelector(".tl-pic img"), pic = el.querySelector(".tl-pic");
        const text = el.querySelector(".tl-text"), num = el.querySelector(".tl-num");
        const prev = el.querySelector(".tl-prev"), next = el.querySelector(".tl-next");
        let i = -1, busy = false, done = false;

        const show = (n, dir) => {
          if (busy || n < 0 || n >= pages.length) return;
          busy = true;
          const draw = () => {
            i = n;
            const p = pages[i];
            // always try the page's own picture first: the art check may not have finished on a fresh load
            // (that showed the stand-in on page 1); the stand-in is used only if the picture really is missing
            img.onerror = () => {
              img.onerror = null;
              if (p.fallback && p.fallback !== p.img) { img.setAttribute("src", p.fallback); pic.dataset.fit = p.fit || "cover"; }
            };
            img.setAttribute("src", p.img || p.fallback || "");
            pic.dataset.fit = p.img ? "cover" : p.fit || "cover";
            text.textContent = t(p.key);
            num.textContent = `${i + 1} / ${pages.length}`;
            prev.style.visibility = i === 0 ? "hidden" : "";
            next.textContent = i === pages.length - 1 ? t(opts.replay || !tale.mission ? "taleClose" : "taleOn") : t("obNext");
            page.classList.remove("turn-out-next", "turn-out-prev");
            if (dir) page.classList.add(dir > 0 ? "turn-in-next" : "turn-in-prev");
            setTimeout(() => { page.classList.remove("turn-in-next", "turn-in-prev"); busy = false; }, dir ? 380 : 0);
          };
          if (!dir) return draw();
          Sfx.play("next");
          page.classList.add(dir > 0 ? "turn-out-next" : "turn-out-prev");
          setTimeout(draw, 260);
        };

        const close = () => {
          if (done) return;
          done = true;
          el.classList.remove("in");
          setTimeout(async () => {
            el.remove();
            this.open = false;
            // the tale leads into its mission: the player now takes the test from the story
            if (!opts.replay && tale.mission) await Mission.play(tale.mission);
            Scene.busy = wasBusy;
            Mission.refresh();
            resolve();
          }, 450);
        };

        next.addEventListener("click", () => { if (i < pages.length - 1) show(i + 1, 1); else close(); });
        prev.addEventListener("click", () => show(i - 1, -1));
        // 1. the storybook on the desk, once; 2. it opens into the pages
        el.querySelector(".tl-open").addEventListener("click", () => {
          if (el.classList.contains("opened")) return;
          Sfx.play("open");
          el.classList.add("opening");
          setTimeout(() => { el.classList.add("opened"); show(0, 0); }, 650);
        });
        Sfx.play("whoosh");
        setTimeout(() => el.classList.add("in"), 30);
      });
    },

    /* After a tale night: the next night's first picture, with what opens it.
       Resolves when the player closes it. Nothing after the last night. */
    tease(after) {
      const ps = GAME_CONFIG.domeParts, j = ps.findIndex((p, k) => k > after && p.tale && !State.d.dome[k]);
      const tale = j >= 0 && (GAME_CONFIG.tales || {})[ps[j].tale];
      if (!tale) return Promise.resolve();
      const pg = tale.pages[0], pic = Art.has(pg.img) ? pg.img : pg.fallback;
      Track.ev("tease", { next: ps[j].tale });
      return new Promise((resolve) => {
        UI.modal(`
          <div class="tease-pic"><img src="${pic}" alt="" draggable="false"></div>
          <small class="tease-kicker">${t(tale.kicker)}</small>
          <h3>${t(tale.title)}</h3>
          <p class="muted">${t("teaseText", { part: U.esc(ps[j].name) })}</p>
          <button class="btn gold wide" data-close>${t("teaseOk")}</button>`, { cls: "tease", onClose: resolve });
      });
    },
  };

  window.Tale = Tale;
})();
