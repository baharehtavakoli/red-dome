/* Play tracking: what players do, to see where they stop (retention and the story funnel).
   Every event goes into a small local log (localStorage "rd_events", the last 400), shown in the debug panel.
   When GAME_CONFIG.analytics.goatcounter is set (the site code, e.g. "reddome" for reddome.goatcounter.com),
   each event is also counted there as an event path such as "game_win/fire" or "session/day-1".
   When GAME_CONFIG.analytics.url is set, each event is also sent there as JSON (navigator.sendBeacon).
   Nothing personal is recorded: a random player id, the day number since the first play, and the event.
   Test mode (?test=...) records nothing.
   Events: session {day, back}, build {part, n}, tale {id}, tease {next}, game_start / game_win / game_lose /
   game_leave {id, ch (daily challenge)}, no_energy, daily_gift {day}. */
(function () {
  const KEY = "rd_events", MAX = 400;
  const dayNo = (ms) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 6e4) / 864e5);

  const Track = {
    off: true,

    init(test) {
      this.off = !!test;
      if (this.off) return;
      const d = State.d;
      if (!d.trk || typeof d.trk !== "object") d.trk = { id: Math.random().toString(36).slice(2, 10), first: dayNo(Date.now()), days: [] };
      const day = dayNo(Date.now()) - d.trk.first;
      const back = d.trk.days.length > 0 && !d.trk.days.includes(day); // came back on a new day
      if (!d.trk.days.includes(day)) d.trk.days.push(day);
      if (d.trk.days.length > 90) d.trk.days = d.trk.days.slice(-90);
      this.ev("session", { day, back, parts: State.partsRestored ? State.partsRestored() : 0 });
    },

    ev(name, data = {}) {
      if (this.off) return;
      const trk = State.d.trk || {};
      const e = Object.assign({ t: Date.now(), e: name, day: dayNo(Date.now()) - (trk.first || dayNo(Date.now())) }, data);
      const log = this.log();
      log.push(e);
      try { localStorage.setItem(KEY, JSON.stringify(log.slice(-MAX))); } catch (_) {}
      const A = GAME_CONFIG.analytics || {};
      // only the real site counts, never local testing
      if (A.goatcounter && location.protocol === "https:" && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        // one event = one path; the detail that matters for the funnel goes in the path, the language in the title
        const path = [name, data.id || data.part || data.next || (name === "session" ? "day-" + data.day : "") || (name === "daily_gift" ? "day-" + data.day : "")]
          .concat(data.ch ? ["challenge"] : []).concat(name === "session" && data.back ? ["back"] : []).filter(Boolean).join("/");
        try {
          const q = new URLSearchParams({ p: path, t: window.I18N ? I18N.lang : "", e: "true", rnd: Math.random().toString(36).slice(2) });
          new Image().src = `https://${A.goatcounter}.goatcounter.com/count?${q}`;
        } catch (_) {}
      }
      const url = A.url;
      if (url && navigator.sendBeacon) {
        try { navigator.sendBeacon(url, JSON.stringify(Object.assign({ id: trk.id, lang: window.I18N ? I18N.lang : "" }, e))); } catch (_) {}
      }
    },

    log() {
      try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (_) { return []; }
    },

    // event counts, for the debug panel
    summary() {
      const c = {};
      this.log().forEach((x) => { c[x.e] = (c[x.e] || 0) + 1; });
      return Object.entries(c).map(([k, n]) => `${k} ${n}`).join(" · ") || "—";
    },

    clear() { try { localStorage.removeItem(KEY); } catch (_) {} },
  };

  window.Track = Track;
})();
