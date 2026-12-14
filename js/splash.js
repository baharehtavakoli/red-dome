/* Start screen: the Red Dome palace at dusk, the title, a Play button and a language switch.
   Shown at every launch (not in ?test= mode). Its tap also unlocks sound in the browser.
   Splash.show(onPlay) calls onPlay once the player taps Play. */
(function () {
  const ART = "assets/scenes/intro/intro_dome_top.webp";
  const SHOW_LANG = false; // the language button is hidden for now; set to true to bring it back

  const Splash = {
    show(onPlay) {
      const fa = I18N.lang === "fa";
      const el = document.createElement("div");
      el.id = "splash";
      el.innerHTML = `
        <img class="sp-bg" src="${ART}" alt="" draggable="false">
        <div class="sp-shade"></div>
        <div class="sp-glow"></div>
        <div class="sp-content">
          <h1 class="sp-title">${fa ? "گنبد سرخ" : "The Red Dome"}</h1>
          <p class="sp-sub">${t("splashSub")}</p>
          <button class="btn gold sp-play">${t("splashPlay")}</button>
          ${SHOW_LANG ? `<button class="sp-lang" aria-label="Language">${fa ? "English" : "فارسی"}</button>` : ""}
        </div>`;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add("in"));
      el.querySelector(".sp-play").addEventListener("click", () => {
        Sfx.play("open");
        el.classList.add("out");
        setTimeout(() => el.remove(), 600);
        onPlay && onPlay();
      }, { once: true });
      // switching language reloads the page in the other language (and comes back to this screen)
      const lb = el.querySelector(".sp-lang");
      if (lb) lb.addEventListener("click", () => { State.saveNow(); I18N.set(fa ? "en" : "fa"); });
    },
  };

  window.Splash = Splash;
})();
