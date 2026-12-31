/*
 * DomHouse Server Card — card Lovelace per l'integrazione "Centro Controllo Server"
 * Grafica "Cruscotto" · Salvatore Lentini · DomHouse.it
 *
 * Zero dipendenze. Si configura da sola: legge dal registro entità tutte le entità
 * dell'integrazione centro_controllo_server (per chiave interna, quindi funziona in
 * qualsiasi lingua e anche se rinomini gli entity_id).
 *
 *   type: custom:domhouse-server-card
 *   # opzionali
 *   titolo: Centro Server
 *   server: Proxmox        # server selezionato all'apertura
 *   colore: "#12a6a0"      # colore principale (vuoto = colore del tema)
 *   nascondi_ha: false     # nasconde la parte Home Assistant
 */

const DH_VERSION = "2.4.1";
const DH_DOMAIN = "centro_controllo_server";

const DH_DAYS = [["lun", "L", "Lunedì"], ["mar", "M", "Martedì"], ["mer", "M", "Mercoledì"], ["gio", "G", "Giovedì"], ["ven", "V", "Venerdì"], ["sab", "S", "Sabato"], ["dom", "D", "Domenica"]];
const DH_DOW = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"]; // Date.getDay()

const dhEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dhNum = (v, d = 0) => (v == null || isNaN(v) ? "—" : Number(v).toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }));

class DomHouseServerCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._ui = { server: null, panel: null, stab: "soglie", job: null, alarms: false };
    this._html = "";
    this.shadowRoot.addEventListener("click", (ev) => this._onClick(ev));
    this.shadowRoot.addEventListener("change", (ev) => this._onChange(ev));
  }

  setConfig(config) {
    this._config = { ...(config || {}) };
    this._render(true);
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() { return 10; }
  static getConfigElement() { return document.createElement("domhouse-server-card-editor"); }
  static getStubConfig() { return {}; }

  // ------------------------------------------------------------ modello dati
  _model() {
    const h = this._hass;
    const devs = {};
    for (const [eid, ent] of Object.entries(h.entities || {})) {
      if (ent.platform !== DH_DOMAIN || !ent.translation_key) continue;
      const did = ent.device_id || "_";
      if (!devs[did]) devs[did] = {};
      devs[did][`${eid.split(".")[0]}.${ent.translation_key}`] = eid;
    }
    let hub = null;
    const servers = [];
    for (const [did, e] of Object.entries(devs)) {
      const dev = (h.devices || {})[did] || {};
      const name = dev.name_by_user || dev.name || "Server";
      if (/home assistant/i.test(dev.model || "") || "sensor.versione_core" in e) hub = { id: did, name, e };
      else servers.push({ id: did, name, e });
    }
    servers.sort((a, b) => a.name.localeCompare(b.name));
    return { hub, servers };
  }

  _s(e, key) { const id = e && e[key]; return id ? this._hass.states[id] : undefined; }
  _v(e, key) { const s = this._s(e, key); return s && !["unknown", "unavailable"].includes(s.state) ? s.state : null; }
  _n(e, key) { const v = parseFloat(this._v(e, key)); return isNaN(v) ? null : v; }
  _a(e, key, attr) { const s = this._s(e, key); return s ? s.attributes[attr] : undefined; }
  _on(e, key) { return this._v(e, key) === "on"; }
  _lvl(v, th) { return v == null || th == null || isNaN(th) ? 0 : v > th ? 2 : v > th * 0.9 ? 1 : 0; }

  // ------------------------------------------------------------ render
  _render(force = false) {
    if (!this._hass || !this._config) return;
    const active = this.shadowRoot.activeElement;
    if (!force && active && active.tagName === "INPUT") return; // non disturbo cursori/orari mentre li usi
    const html = this._build();
    if (!force && html === this._html) return;
    this._html = html;
    const brand = this._config.colore ? `:host{--dh-brand:${dhEsc(this._config.colore)}}` : "";
    this.shadowRoot.innerHTML = `<style>${this._css()}${brand}</style>${html}`;
  }

  _build() {
    const m = this._model();
    const c = this._config;
    if (!m.hub && !m.servers.length) {
      return `<ha-card><div class="empty">Nessuna entità di <b>Centro Controllo Server</b> trovata.<br>Installa e configura l'integrazione.</div></ha-card>`;
    }
    if (!m.servers.find((s) => s.id === this._ui.server)) {
      const pref = c.server ? m.servers.find((s) => s.name.toLowerCase() === String(c.server).toLowerCase()) : null;
      this._ui.server = (pref || m.servers[0] || {}).id || null;
    }
    const srv = m.servers.find((s) => s.id === this._ui.server);
    const hub = c.nascondi_ha ? null : m.hub;
    return `<ha-card>
      ${this._header(m, hub)}
      ${srv ? `<div class="pad sep">${this._hero(srv)}</div>` : ""}
      <div class="pad sep">${this._buttons(hub, srv, m)}${this._panel(hub, srv, m)}</div>
    </ha-card>`;
  }

  // ------------------------------------------------------------ header
  _header(m, hub) {
    const title = this._config.titolo || (m.hub ? m.hub.name : "Centro Server");
    let sub = `${m.servers.length} server`;
    if (hub) {
      const up = this._v(hub.e, "sensor.attivo_da");
      const boot = this._n(hub.e, "sensor.tempo_avvio");
      sub = `HA su da ${dhEsc(up || "—")}${boot != null ? ` · avvio ${dhNum(boot, 1)} s` : ""}`;
    }
    const list = this._alarmList(m);
    const alarms = list.length;
    const upd = hub ? this._n(hub.e, "sensor.aggiornamenti") || 0 : 0;
    const pill = alarms ? `<button type="button" class="pill l2 pulse" data-act="alarms" aria-expanded="${this._ui.alarms}" title="Mostra gli allarmi">${alarms} ${alarms === 1 ? "allarme" : "allarmi"}</button>`
      : upd ? `<span class="pill l1">${upd} ${upd === 1 ? "aggiorn." : "aggiorn."}</span>` : `<span class="pill ok">OK</span>`;
    const tabs = m.servers.length > 1
      ? `<div class="tabs" role="tablist" aria-label="Server">${m.servers.map((s) => {
          const sel = s.id === this._ui.server;
          return `<button type="button" role="tab" class="tab ${sel ? "on" : ""}" data-act="srv" data-id="${s.id}" aria-selected="${sel}"><span class="dot l${this._serverLevel(s)}"></span>${dhEsc(s.name)}</button>`;
        }).join("")}</div>`
      : "";
    return `<div class="hd pad"><div class="hrow">
      <div class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/></svg></div>
      <div class="hdt"><h1>${dhEsc(title)}</h1><p>${sub}</p></div>${pill}</div>${alarms && this._ui.alarms ? `<div class="alist">${list.map((a) =>
      `<button type="button" class="arow" data-act="goto" data-id="${a.id}"><b>${a.label}</b><span>${m.servers.length > 1 ? `${dhEsc(a.server)} · ` : ""}${a.text}</span></button>`).join("")}</div>` : ""}${tabs}</div>`;
  }

  // allarmi attivi, con il motivo
  _alarmList(m) {
    const out = [];
    for (const s of m.servers) {
      const e = s.e;
      const add = (label, text) => out.push({ id: s.id, server: s.name, label, text });
      for (const [k, sensor, label, unit] of [["temp", "temperatura", "Temperatura", " °C"], ["cpu", "cpu", "CPU", "%"], ["ram", "ram", "RAM", "%"], ["disco", "disco", "Disco", "%"]]) {
        if (this._on(e, `binary_sensor.stato_alert_${k}`)) add(label, `${dhNum(this._n(e, `sensor.${sensor}`))}${unit}, soglia ${dhNum(this._n(e, `number.soglia_${k}`))}${unit}`);
      }
      if (this._on(e, "binary_sensor.stato_ssl")) {
        const g = this._a(e, "sensor.ssl", "giorni_rimanenti"), pre = this._n(e, "number.ssl_giorni");
        add("Certificato SSL", g != null && g < 0 ? "scaduto"
          : this._a(e, "sensor.ssl", "valido") === false ? "il sensore lo segnala non valido"
          : `scade tra ${g ?? "—"} giorni, preavviso ${dhNum(pre)}`);
      }
    }
    return out;
  }

  _serverLevel(s) {
    let worst = 0;
    for (const k of ["temperatura", "cpu", "ram", "disco"]) {
      worst = Math.max(worst, this._lvl(this._n(s.e, `sensor.${k}`), parseFloat(this._a(s.e, `sensor.${k}`, "soglia"))));
    }
    if (this._on(s.e, "binary_sensor.stato_server")) worst = 2;
    return worst;
  }

  // ------------------------------------------------------------ hero: mezzaluna + CPU/RAM/Disco affiancati
  _hero(s) {
    const e = s.e;
    const bits = [];
    const up = this._v(e, "sensor.attivo_da");
    if (up) bits.push(`su da ${dhEsc(up)}`);
    if (e["sensor.potenza"]) bits.push(`${dhNum(this._n(e, "sensor.potenza"))} W`);
    if (e["sensor.ssl"]) {
      const g = this._a(e, "sensor.ssl", "giorni_rimanenti");
      bits.push(g == null ? "SSL —" : g < 0 ? `<b class="l2">SSL scaduto</b>` : `SSL ${g} gg`);
    }
    if (e["binary_sensor.stato_ventola"]) bits.push(this._on(e, "binary_sensor.stato_ventola") ? `<b class="brand">ventola ON</b>` : "ventola OFF");
    const meta = bits.length ? `<div class="meta">${bits.join('<span aria-hidden="true">·</span>')}</div>` : "";

    let gauge = "";
    if (e["sensor.temperatura"]) {
      const v = this._n(e, "sensor.temperatura");
      const th = parseFloat(this._a(e, "sensor.temperatura", "soglia"));
      const pct = v == null ? 0 : Math.max(0, Math.min(100, v));
      const ang = Math.PI * (1 - Math.min(100, isNaN(th) ? 100 : th) / 100);
      const tick = isNaN(th) ? "" : `<line x1="${(120 + Math.cos(ang) * 74).toFixed(1)}" y1="${(120 - Math.sin(ang) * 74).toFixed(1)}" x2="${(120 + Math.cos(ang) * 106).toFixed(1)}" y2="${(120 - Math.sin(ang) * 106).toFixed(1)}" class="tick"/>`;
      gauge = `<div class="gauge" title="Temperatura${isNaN(th) ? "" : ` · soglia ${dhNum(th)} °C`}"><svg viewBox="0 0 240 132" aria-hidden="true">
        <path d="M 30 120 A 90 90 0 0 1 210 120" class="gtrk"/>
        <path d="M 30 120 A 90 90 0 0 1 210 120" class="garc l${this._lvl(v, th)}" pathLength="100" stroke-dasharray="${pct.toFixed(1)} 100"/>${tick}</svg>
        <div class="gval"><span class="big">${v == null ? "—" : dhNum(v)}<small>°C</small></span><span class="cap">${isNaN(th) ? "temperatura" : `soglia ${dhNum(th)} °C`}</span></div></div>`;
    }
    const meters = [["CPU", "cpu"], ["RAM", "ram"], ["Disco", "disco"]].filter(([, k]) => e[`sensor.${k}`]).map(([label, k]) => {
      const v = this._n(e, `sensor.${k}`);
      const th = parseFloat(this._a(e, `sensor.${k}`, "soglia"));
      const l = this._lvl(v, th);
      const filled = v == null ? 0 : Math.round(Math.max(0, Math.min(100, v)) / 10);
      const cells = Array.from({ length: 10 }, (_, i) => `<i class="${i < filled ? (l ? `f l${l}` : "f") : ""}"></i>`).join("");
      // GB (attributi usata/totale/libera in GB, se il component li ha)
      const used = this._a(e, `sensor.${k}`, "usata_gb"), tot = this._a(e, `sensor.${k}`, "totale_gb"), free = this._a(e, `sensor.${k}`, "libera_gb");
      const big = tot >= 1000; // dischi grandi in TB
      const d = (x, tb) => (tb ? dhNum(x / 1000, 1) : dhNum(x, x < 100 ? 1 : 0));
      const fr = free == null ? "" : free >= 1000 ? ` · ${dhNum(free / 1000, 1)} TB liberi` : ` · ${d(free)} GB liberi`;
      const gb = used != null && tot != null ? `<span class="gb">${d(used, big)} / ${d(tot, big)} ${big ? "TB" : "GB"}${fr}</span>` : "";
      return `<div class="mrow ${gb ? "wgb" : ""}"><span class="ml">${label}</span><div class="cells">${cells}</div><b class="${l ? `l${l}` : ""}">${v == null ? "—" : dhNum(v)}%</b>${gb}</div>`;
    }).join("");
    return `<div class="hero ${gauge ? "" : "nog"}">${gauge}${meters ? `<div class="mcol">${meters}</div>` : ""}</div>${meta}`;
  }

  // ------------------------------------------------------------ pulsanti (stile Elettrodomestici)
  _buttons(hub, srv, m) {
    const ic = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
    const b = [];
    if (srv && srv.e["sensor.energia_oggi"]) b.push(["energia", "Energia e costi", ic('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'), ""]);
    if (this._jobs(hub, m).length) b.push(["agenda", "In arrivo", ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M12 14v3l2 1"/>'), ""]);
    if (hub) {
      const n = this._n(hub.e, "sensor.aggiornamenti") || 0;
      b.push(["upd", "Aggiornamenti", ic('<circle cx="12" cy="12" r="9"/><path d="m8 12 4-4 4 4M12 8v8"/>'), n ? `<em>${n}</em>` : ""]);
    }
    b.push(["azioni", "Azioni", ic('<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>'), ""]);
    b.push(["impost", "Impostazioni", ic('<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'), ""]);
    if (!b.find(([k]) => k === this._ui.panel)) this._ui.panel = null;
    return `<div class="btns">${b.map(([k, lab, svg, badge]) =>
      `<button type="button" class="nb ${this._ui.panel === k ? "on" : ""}" data-act="panel" data-p="${k}" title="${lab}" aria-label="${lab}" aria-pressed="${this._ui.panel === k}">${svg}${badge}</button>`).join("")}</div>`;
  }

  _panel(hub, srv, m) {
    const p = this._ui.panel;
    let body = "";
    if (p === "energia" && srv) body = this._energy(srv);
    else if (p === "agenda") body = this._agenda(hub, m);
    else if (p === "upd" && hub) body = this._updates(hub);
    else if (p === "azioni") body = this._actions(hub, srv);
    else if (p === "impost") body = this._settings(hub, srv, m);
    return body ? `<div class="panel">${body}</div>` : "";
  }

  // ------------------------------------------------------------ energia
  _energy(s) {
    const e = s.e;
    const price = this._a(e, "sensor.costo_oggi", "prezzo_kwh");
    const cols = [["Oggi", "oggi", "ieri", "ieri"], ["Mese", "mese", "prec.", "mese_prec"], ["Anno", "anno", "prec.", "anno_prec"]].map(([label, k, plab, pk]) => {
      const now = this._n(e, `sensor.costo_${k}`) ?? 0, prev = this._n(e, `sensor.costo_${pk}`) ?? 0;
      const max = Math.max(now, prev) || 1;
      return `<div class="ecol"><span class="el">${label}</span><b>${dhNum(now, 2)} €</b><span class="ek">${dhNum(this._n(e, `sensor.energia_${k}`), 2)} kWh</span>
        <div class="bars"><div><i style="width:${Math.round((now / max) * 100)}%"></i></div><div class="p"><i style="width:${Math.round((prev / max) * 100)}%"></i></div></div>
        <span class="ep">vs ${plab} ${dhNum(prev, 2)} €</span></div>`;
    }).join("");
    return `<div class="ptitle">Energia e costi · ${dhEsc(s.name)}${price != null ? ` <span>${dhNum(price, 3)} €/kWh</span>` : ""}</div><div class="ecols">${cols}</div>`;
  }

  // ------------------------------------------------------------ programmazioni
  _jobs(hub, m) {
    const jobs = [];
    if (hub) {
      const e = hub.e;
      jobs.push({ id: "report", short: "Report", title: "Report Home Assistant", sw: e["switch.report"], tm: e["time.ora_report"], e, group: "report" });
      jobs.push({ id: "backup", short: "Backup", title: "Backup Home Assistant", sw: e["switch.backup"], tm: e["time.ora_backup"], e, group: "backup" });
      jobs.push({ id: "update", short: "Aggiorn.", title: "Notifica aggiornamenti", sw: e["switch.aggiornamenti"], tm: e["time.ora_update"], e, group: "update" });
      jobs.push({ id: "riavvio_ha", short: "Riavvio HA", title: "Riavvio Home Assistant", sw: e["switch.riavvio"], tm: e["time.ora_riavvio"], e, group: "riavvio" });
    }
    for (const s of m.servers) {
      if (s.e["switch.riavvio"]) jobs.push({ id: `srv_${s.id}`, short: `Riavvio ${s.name}`, title: `Riavvio ${s.name}`, sw: s.e["switch.riavvio"], tm: s.e["time.ora_riavvio"], e: s.e, group: "riavvio" });
    }
    return jobs.filter((j) => j.sw && j.tm);
  }

  _agenda(hub, m) {
    const now = new Date();
    const items = [];
    for (const j of this._jobs(hub, m)) {
      if (this._hass.states[j.sw]?.state !== "on") continue;
      const [hh, mm] = String(this._hass.states[j.tm]?.state || "").split(":").map(Number);
      if (isNaN(hh)) continue;
      for (let d = 0; d < 8; d++) {
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hh, mm || 0);
        if (at <= now) continue;
        const day = DH_DOW[at.getDay()];
        if (j.e[`switch.${j.group}_${day}`] && this._hass.states[j.e[`switch.${j.group}_${day}`]]?.state !== "on") continue;
        items.push({ at, when: `${String(hh).padStart(2, "0")}:${String(mm || 0).padStart(2, "0")}`, what: j.title, note: d === 0 ? "oggi" : d === 1 ? "domani" : day, cls: j.group === "riavvio" ? "warn" : "brand" });
        break;
      }
    }
    items.sort((a, b) => a.at - b.at);
    return `<div class="ptitle">In arrivo</div>${items.length
      ? `<ol class="agenda">${items.slice(0, 5).map((i) => `<li><span class="aw">${i.when}</span><span class="ad ${i.cls}"></span><span class="at">${dhEsc(i.what)}</span><span class="an">${i.note}</span></li>`).join("")}</ol>`
      : `<div class="hint">Nessuna programmazione attiva. Le accendi da Impostazioni → Programmi.</div>`}`;
  }

  // ------------------------------------------------------------ aggiornamenti
  _updates(hub) {
    const e = hub.e;
    const add = this._a(e, "sensor.aggiornamenti", "addon") || [];
    const mk = this._a(e, "sensor.aggiornamenti", "hacs") || [];
    const sys = ["core", "supervisor", "os"].map((k) => this._a(e, "sensor.aggiornamenti", k)).filter((i) => i && i.da_aggiornare);
    const list = [
      ...sys.map((i) => ["SISTEMA", i.nome, i.installata, i.disponibile]),
      ...add.map((i) => ["ADD-ON", i.nome, i.installata, i.disponibile]),
      ...mk.map((i) => ["MARKET", i.nome, i.installata, i.disponibile]),
    ];
    const dt = (key) => { const v = this._v(e, key); return v ? new Date(v).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—"; };
    const login = this._n(e, "sensor.login_falliti");
    const autoOn = this._a(e, "sensor.entita", "automation_on"), auto = this._a(e, "sensor.entita", "automation");
    const ver = (k, l) => { const i = this._a(e, `sensor.versione_${k}`, "installata"); return i ? `${l} ${dhEsc(i)}` : ""; };
    return `<div class="ptitle">Aggiornamenti</div>
      ${list.length ? list.map(([k, name, a, b]) => `<div class="urow"><span class="tag">${k}</span><b>${dhEsc(name)}</b><span>${dhEsc(a)} → <em>${dhEsc(b)}</em></span></div>`).join("")
        : `<div class="okline">Tutto aggiornato</div>`}
      <div class="vers">${[ver("core", "Core"), ver("supervisor", "Supervisor"), ver("os", "OS")].filter(Boolean).join(" · ")}</div>
      <div class="facts">
        <div><small>Entità</small><b>${dhNum(this._n(e, "sensor.entita"))}</b></div>
        <div><small>Automazioni ON</small><b>${autoOn != null ? `${autoOn}/${auto ?? "—"}` : "—"}</b></div>
        <div><small>Login falliti</small><b class="${login ? "l2" : ""}">${dhNum(login)}</b></div>
        <div><small>Ultimo backup</small><b>${dt("sensor.ultimo_backup")}</b></div>
        <div><small>Ultimo report</small><b>${dt("sensor.ultimo_report")}</b></div>
        <div><small>Tempo di avvio</small><b>${this._n(e, "sensor.tempo_avvio") != null ? `${dhNum(this._n(e, "sensor.tempo_avvio"), 1)} s` : "—"}</b></div>
      </div>`;
  }

  // ------------------------------------------------------------ azioni
  _actions(hub, srv) {
    const b = [];
    if (hub && hub.e["button.btn_report"]) b.push(`<button type="button" class="act main" data-act="press" data-eid="${hub.e["button.btn_report"]}">Invia report</button>`);
    if (hub && hub.e["button.btn_backup"]) b.push(`<button type="button" class="act" data-act="press" data-eid="${hub.e["button.btn_backup"]}" data-confirm="Avviare un backup adesso?">Backup ora</button>`);
    if (srv && srv.e["button.btn_riavvio"]) b.push(`<button type="button" class="act l2" data-act="press" data-eid="${srv.e["button.btn_riavvio"]}" data-confirm="Riavviare ${dhEsc(srv.name)}?">Riavvia ${dhEsc(srv.name)}</button>`);
    if (hub && hub.e["button.btn_riavvio"]) b.push(`<button type="button" class="act l2" data-act="press" data-eid="${hub.e["button.btn_riavvio"]}" data-confirm="Riavviare Home Assistant?">Riavvia HA</button>`);
    return `<div class="ptitle">Azioni</div><div class="acts">${b.join("")}</div>`;
  }

  // ------------------------------------------------------------ impostazioni
  _sw(eid, label) {
    if (!eid) return "";
    const on = this._hass.states[eid]?.state === "on";
    return `<button type="button" class="sw ${on ? "on" : ""}" data-act="toggle" data-eid="${eid}" role="switch" aria-checked="${on}" aria-label="${dhEsc(label)}"><i></i></button>`;
  }
  _row(label, eid, extra = "") { return eid ? `<div class="row"><span>${label}</span>${extra}${this._sw(eid, label)}</div>` : ""; }
  _slider(eid, label) {
    const s = eid && this._hass.states[eid];
    if (!s) return "";
    const a = s.attributes;
    return `<input type="range" min="${a.min ?? 0}" max="${a.max ?? 100}" step="${a.step ?? 1}" value="${parseFloat(s.state) || 0}" data-act="num" data-eid="${eid}" aria-label="${dhEsc(label)}">`;
  }
  _time(eid, label) {
    const s = eid && this._hass.states[eid];
    return s ? `<label class="tm">Orario<input type="time" value="${dhEsc(String(s.state).slice(0, 5))}" data-act="time" data-eid="${eid}" aria-label="${dhEsc(label)}"></label>` : "";
  }

  _settings(hub, srv, m) {
    const tabs = [];
    if (srv && srv.e["switch.alert"]) tabs.push(["soglie", "Soglie"]);
    if (this._jobs(hub, m).length) tabs.push(["programmi", "Programmi"]);
    if (hub) tabs.push(["notifiche", "Notifiche"]);
    if (!tabs.length) return "";
    if (!tabs.find(([k]) => k === this._ui.stab)) this._ui.stab = tabs[0][0];
    const st = this._ui.stab;
    const body = st === "soglie" ? this._pSoglie(srv) : st === "programmi" ? this._pJobs(hub, m) : this._pNotif(hub, m);
    return `<div class="settings">
      <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="${st === k ? "on" : ""}" data-act="stab" data-t="${k}" aria-selected="${st === k}">${l}</button>`).join("")}</div>
      ${body}</div>`;
  }

  _pSoglie(s) {
    const e = s.e;
    const item = (key, label, sensor, unit) => {
      if (!e[`switch.alert_${key}`]) return "";
      const v = this._n(e, `sensor.${sensor}`);
      return `<div class="box"><div class="row"><b>${label}</b><span class="mut">${v == null ? "" : `${dhNum(v)}${unit} · `}soglia ${dhNum(this._n(e, `number.soglia_${key}`))}${unit}</span>${this._sw(e[`switch.alert_${key}`], `Alert ${label}`)}</div>
        ${this._slider(e[`number.soglia_${key}`], `Soglia ${label}`)}</div>`;
    };
    const ssl = e["switch.alert_ssl"]
      ? `<div class="box"><div class="row"><b>Certificato SSL</b><span class="mut">preavviso ${dhNum(this._n(e, "number.ssl_giorni"))} gg</span>${this._sw(e["switch.alert_ssl"], "Notifica certificato SSL")}</div>${this._slider(e["number.ssl_giorni"], "Giorni di preavviso SSL")}</div>`
      : "";
    const fan = e["switch.ventola_auto"]
      ? `<div class="box"><div class="row"><b>Ventola rack automatica</b><span class="mut">ON ${dhNum(this._n(e, "number.ventola_on"))} · OFF ${dhNum(this._n(e, "number.ventola_off"))} °C</span>${this._sw(e["switch.ventola_auto"], "Ventola rack automatica")}</div>
         <div class="two"><label><small>Accendi sopra</small>${this._slider(e["number.ventola_on"], "Temperatura accensione ventola")}</label><label><small>Spegni sotto</small>${this._slider(e["number.ventola_off"], "Temperatura spegnimento ventola")}</label></div></div>`
      : "";
    return `<div class="ptitle">${dhEsc(s.name)}</div>${this._row("Alert server (generale)", e["switch.alert"])}
      ${item("temp", "Temperatura", "temperatura", " °C")}${item("cpu", "CPU", "cpu", "%")}${item("ram", "RAM", "ram", "%")}${item("disco", "Disco", "disco", "%")}${ssl}${fan}`;
  }

  _pJobs(hub, m) {
    const jobs = this._jobs(hub, m);
    let cur = jobs.find((j) => j.id === this._ui.job);
    if (!cur) { cur = jobs[0]; this._ui.job = cur.id; }
    const days = DH_DAYS.map(([d, short, full]) => {
      const eid = cur.e[`switch.${cur.group}_${d}`];
      if (!eid) return "";
      const on = this._hass.states[eid]?.state === "on";
      return `<button type="button" class="day ${on ? "on" : ""}" data-act="toggle" data-eid="${eid}" aria-label="${full}" aria-pressed="${on}">${short}</button>`;
    }).join("");
    const kinds = cur.id === "update" && hub
      ? `<div class="chips">${[["core", "Core"], ["supervisor", "Supervisor"], ["os", "OS"], ["addon", "Add-on"], ["hacs", "Marketplace"]].map(([k, l]) => {
          const eid = hub.e[`switch.upd_${k}`];
          if (!eid) return "";
          const on = this._hass.states[eid]?.state === "on";
          return `<button type="button" class="chip ${on ? "on" : ""}" data-act="toggle" data-eid="${eid}" aria-pressed="${on}">${l}</button>`;
        }).join("")}</div>`
      : "";
    return `<div class="seg multi" role="tablist">${jobs.map((j) => `<button type="button" role="tab" class="${j.id === cur.id ? "on" : ""}" data-act="job" data-j="${j.id}" aria-selected="${j.id === cur.id}">${dhEsc(j.short)}</button>`).join("")}</div>
      <div class="row"><span>${dhEsc(cur.title)}</span>${this._time(cur.tm, `Orario ${cur.title}`)}${this._sw(cur.sw, cur.title)}</div>
      <div class="days">${days}</div>${kinds}`;
  }

  _pNotif(hub, m) {
    const e = hub.e;
    const resets = m.servers.filter((s) => s.e["button.btn_reset"]).map((s) =>
      `<button type="button" class="ghost l2" data-act="press" data-eid="${s.e["button.btn_reset"]}" data-confirm="Azzerare energia e costi di ${dhEsc(s.name)}?">Azzera energia ${dhEsc(s.name)}</button>`).join("");
    const login = e["button.btn_reset_login"]
      ? `<button type="button" class="ghost l2" data-act="press" data-eid="${e["button.btn_reset_login"]}" data-confirm="Azzerare il conteggio dei login falliti?">Azzera login falliti (${dhNum(this._n(e, "sensor.login_falliti"))})</button>` : "";
    return `${this._row("Notifica avvio HA (con tempo di avvio)", e["switch.notifica_avvio"])}
      ${this._row("Notifica login errato", e["switch.notifica_login"])}
      <div class="hint">L'invio ai telefoni si imposta nel blueprint "Centro Controllo Server - Notifiche".</div>
      ${login || resets ? `<div class="resets">${login}${resets}</div>` : ""}`;
  }

  // ------------------------------------------------------------ eventi
  _onClick(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el || el.tagName === "INPUT") return;
    const act = el.dataset.act;
    if (act === "srv") { this._ui.server = el.dataset.id; return this._render(true); }
    if (act === "panel") { this._ui.panel = this._ui.panel === el.dataset.p ? null : el.dataset.p; return this._render(true); }
    if (act === "alarms") { this._ui.alarms = !this._ui.alarms; return this._render(true); }
    if (act === "goto") { this._ui.server = el.dataset.id; this._ui.panel = "impost"; this._ui.stab = "soglie"; return this._render(true); }
    if (act === "stab") { this._ui.stab = el.dataset.t; return this._render(true); }
    if (act === "job") { this._ui.job = el.dataset.j; return this._render(true); }
    const eid = el.dataset.eid;
    if (!eid) return;
    if (el.dataset.confirm && !window.confirm(el.dataset.confirm)) return;
    if (act === "toggle") this._hass.callService(eid.split(".")[0], "toggle", { entity_id: eid });
    else if (act === "press") this._hass.callService("button", "press", { entity_id: eid });
  }

  _onChange(ev) {
    const el = ev.target;
    if (!el.dataset || !el.dataset.eid) return;
    const eid = el.dataset.eid;
    if (el.dataset.act === "num") this._hass.callService("number", "set_value", { entity_id: eid, value: Number(el.value) });
    else if (el.dataset.act === "time" && el.value) this._hass.callService("time", "set_value", { entity_id: eid, time: `${el.value}:00` });
    el.blur();
    setTimeout(() => this._render(), 300);
  }

  // ------------------------------------------------------------ stile (come Elettrodomestici)
  _css() {
    return `
      :host { --dh-card: var(--card-background-color, #fff); --dh-text: var(--primary-text-color, #1a2228);
        --dh-muted: var(--secondary-text-color, #697782); --dh-border: var(--divider-color, #d8dee4);
        --dh-tile: color-mix(in srgb, var(--dh-text) 6%, transparent); --dh-tile2: color-mix(in srgb, var(--dh-text) 11%, transparent);
        --dh-edge: color-mix(in srgb, var(--dh-text) 16%, transparent);
        --dh-brand: var(--primary-color, #12a6a0); --dh-ok: #2eae63; --dh-warn: #e8902e; --dh-bad: #e5484d; }
      ha-card { padding: 0; overflow: hidden; color: var(--dh-text); }
      ha-card > * { padding-left: 16px; padding-right: 16px; }
      .pad { padding-top: 14px; padding-bottom: 14px; } .sep { border-top: 1px solid var(--dh-border); }
      .empty { padding: 20px 16px; text-align: center; color: var(--dh-muted); line-height: 1.5; }
      .l1 { color: var(--dh-warn) !important; } .l2 { color: var(--dh-bad) !important; } .brand { color: var(--dh-brand) !important; } .ok { color: var(--dh-ok); }

      .hd { display: flex; flex-direction: column; gap: 10px; }
      .hrow { display: flex; align-items: center; gap: 12px; }
      .ic { width: 40px; height: 40px; border-radius: 12px; flex: none; display: grid; place-items: center; background: var(--dh-tile); color: var(--dh-brand); }
      .ic svg, .nb svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
      .nb svg { width: 16px; height: 16px; stroke-width: 2; }
      .hdt { flex: 1; min-width: 0; } h1 { font-size: 17px; font-weight: 700; margin: 0; letter-spacing: -.01em; }
      .hdt p { margin: 1px 0 0; font-size: 12.5px; color: var(--dh-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .pill { font-size: 12px; font-weight: 700; padding: 5px 11px; border-radius: 999px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; background: color-mix(in srgb, currentColor 15%, transparent); }
      button.pill { border: 0; font-family: inherit; cursor: pointer; }
      .alist { display: flex; flex-direction: column; gap: 6px; }
      .arow { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 9px 12px; border: 0; border-radius: 10px; cursor: pointer; font: inherit; font-size: 12.5px; text-align: left; color: var(--dh-text); background: color-mix(in srgb, var(--dh-bad) 14%, transparent); }
      .arow b { color: var(--dh-bad); white-space: nowrap; } .arow span { text-align: right; }
      .pill::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
      .pill.pulse::before { animation: pulse 2s infinite; }
      @keyframes pulse { 0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 55%,transparent)} 70%{box-shadow:0 0 0 7px transparent} 100%{box-shadow:0 0 0 0 transparent} }
      .tabs { display: flex; gap: 2px; padding: 3px; border-radius: 11px; background: var(--dh-tile); flex-wrap: wrap; }
      .tab { flex: 1 1 auto; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--dh-muted); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
      .tab.on { background: var(--dh-card); color: var(--dh-text); box-shadow: 0 1px 3px rgba(0,0,0,.14); }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dh-ok); } .dot.l1 { background: var(--dh-warn); } .dot.l2 { background: var(--dh-bad); }

      .hero { display: grid; grid-template-columns: 150px minmax(0,1fr); align-items: center; gap: 14px; }
      .hero.nog { grid-template-columns: minmax(0,1fr); }
      .gauge { position: relative; width: 150px; aspect-ratio: 240 / 132; }
      .gauge svg { width: 100%; height: 100%; display: block; }
      .gtrk, .garc { fill: none; stroke-width: 18; stroke-linecap: round; } .gtrk { stroke: var(--dh-tile2); }
      .garc { stroke: var(--dh-ok); transition: stroke-dasharray .6s; } .garc.l1 { stroke: var(--dh-warn); } .garc.l2 { stroke: var(--dh-bad); }
      .tick { stroke: var(--dh-text); stroke-width: 4; stroke-linecap: round; opacity: .5; }
      .gval { position: absolute; left: 0; right: 0; bottom: -2px; display: flex; flex-direction: column; align-items: center; }
      .gval .big { font-size: 30px; font-weight: 750; line-height: 1; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
      .gval .big small { font-size: 14px; color: var(--dh-muted); font-weight: 600; }
      .gval .cap { font-size: 10.5px; color: var(--dh-muted); margin-top: 2px; }
      .mcol { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
      .mrow { display: grid; grid-template-columns: 40px minmax(0,1fr) 40px; align-items: center; gap: 8px; }
      .ml { font-size: 12px; font-weight: 600; color: var(--dh-muted); }
      .mrow .gb { grid-column: 2 / 4; font-size: 11px; color: var(--dh-muted); margin-top: -4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mcol:has(.wgb) { gap: 7px; }
      .mrow b { font-size: 13.5px; text-align: right; font-variant-numeric: tabular-nums; }
      .cells { display: grid; grid-template-columns: repeat(10, minmax(0,1fr)); gap: 2px; }
      .cells i { height: 9px; border-radius: 2px; background: var(--dh-tile2); }
      .cells i.f { background: var(--dh-brand); } .cells i.f.l1 { background: var(--dh-warn); } .cells i.f.l2 { background: var(--dh-bad); }
      .meta { display: flex; flex-wrap: wrap; gap: 2px 8px; margin-top: 10px; font-size: 12px; color: var(--dh-muted); }

      .btns { display: flex; gap: 6px; }
      .nb { position: relative; flex: 1 1 0; min-width: 0; height: 32px; display: grid; place-items: center; padding: 0; cursor: pointer;
        background: transparent; color: var(--dh-text); border: 1px solid var(--dh-edge); border-radius: 9px; transition: background .15s, color .15s, border-color .15s; }
      .nb:hover { border-color: color-mix(in srgb, var(--dh-brand) 55%, var(--dh-edge)); }
      .nb.on { background: color-mix(in srgb, var(--dh-brand) 10%, transparent); border-color: var(--dh-brand); color: var(--dh-brand); }
      .nb em { position: absolute; top: -5px; right: -4px; min-width: 15px; height: 15px; padding: 0 4px; box-sizing: border-box; border-radius: 8px; background: var(--dh-warn); color: #fff; font-style: normal; font-size: 9.5px; font-weight: 800; line-height: 15px; }
      .panel { margin-top: 10px; animation: dh-open .18s ease-out; }
      @keyframes dh-open { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
      @media (prefers-reduced-motion: reduce) { .panel, .pill.pulse::before { animation: none; } }
      .ptitle { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 700; color: var(--dh-muted); text-transform: uppercase; letter-spacing: .06em; margin-bottom: 10px; }
      .ptitle span { text-transform: none; letter-spacing: 0; font-weight: 500; }

      .ecols { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 8px; }
      .ecol { display: flex; flex-direction: column; gap: 4px; padding: 10px; border-radius: 12px; background: var(--dh-tile); min-width: 0; }
      .ecol .el { font-size: 11px; font-weight: 600; color: var(--dh-muted); }
      .ecol b { font-size: 17px; font-weight: 750; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .ecol .ek, .ecol .ep { font-size: 11px; color: var(--dh-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bars { display: flex; flex-direction: column; gap: 3px; margin: 2px 0; }
      .bars > div { height: 5px; border-radius: 3px; background: var(--dh-tile2); overflow: hidden; }
      .bars i { display: block; height: 100%; border-radius: 3px; background: var(--dh-brand); }
      .bars .p i { background: var(--dh-muted); opacity: .5; }

      .agenda { list-style: none; margin: 0; padding: 0; }
      .agenda li { display: grid; grid-template-columns: 46px 12px minmax(0,1fr) auto; align-items: center; gap: 10px; min-height: 36px; }
      .aw { font-size: 13px; font-weight: 600; color: var(--dh-muted); font-variant-numeric: tabular-nums; }
      .ad { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--dh-brand); box-sizing: border-box; } .ad.warn { border-color: var(--dh-warn); }
      .at { font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .an { font-size: 11.5px; color: var(--dh-muted); }

      .urow { display: flex; align-items: center; gap: 8px; font-size: 12.5px; padding: 8px 10px; border-radius: 10px; background: var(--dh-tile); margin-bottom: 6px; }
      .urow b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .urow em { font-style: normal; font-weight: 700; color: var(--dh-warn); }
      .tag { font-size: 9.5px; font-weight: 800; letter-spacing: .05em; color: var(--dh-muted); }
      .okline { padding: 9px 12px; border-radius: 10px; background: color-mix(in srgb, var(--dh-ok) 12%, transparent); color: var(--dh-ok); font-size: 13px; font-weight: 700; margin-bottom: 6px; }
      .vers { font-size: 12px; color: var(--dh-muted); margin: 2px 0 8px; }
      .facts { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 6px; }
      .facts div { display: flex; flex-direction: column; gap: 1px; padding: 8px 10px; border-radius: 10px; background: var(--dh-tile); min-width: 0; }
      .facts small { font-size: 10.5px; color: var(--dh-muted); } .facts b { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

      .acts { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; }
      .act { min-height: 42px; border-radius: 12px; border: 1px solid var(--dh-edge); background: transparent; color: var(--dh-text); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
      .act.main { background: var(--dh-brand); border-color: var(--dh-brand); color: #fff; }
      .ghost { min-height: 38px; border-radius: 10px; border: 1px solid var(--dh-edge); background: transparent; font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; }

      .settings { display: flex; flex-direction: column; gap: 4px; }
      .seg { display: flex; gap: 3px; padding: 3px; border-radius: 11px; background: var(--dh-tile); }
      .seg.multi { flex-wrap: wrap; margin-top: 4px; }
      .seg button { flex: 1 1 auto; border: 0; border-radius: 8px; min-height: 30px; padding: 0 10px; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; background: transparent; color: var(--dh-muted); }
      .seg button.on { background: var(--dh-card); color: var(--dh-text); box-shadow: 0 1px 3px rgba(0,0,0,.14); }
      .settings .ptitle { margin: 8px 0 0; }
      .row { display: flex; align-items: center; gap: 10px; min-height: 42px; font-size: 13.5px; }
      .row > span:first-child, .row > b:first-child { flex: 1; min-width: 0; }
      .mut { font-size: 12px; color: var(--dh-muted); }
      .box { padding: 0 12px 10px; border-radius: 12px; background: var(--dh-tile); margin-top: 6px; }
      .two { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; } .two small { font-size: 11px; color: var(--dh-muted); }
      input[type=range] { width: 100%; accent-color: var(--dh-brand); margin: 2px 0 0; }
      .sw { position: relative; width: 44px; height: 26px; flex: none; border-radius: 13px; border: 0; padding: 0; cursor: pointer; background: var(--dh-tile2); transition: background .15s; }
      .sw i { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: transform .15s; }
      .sw.on { background: var(--dh-brand); } .sw.on i { transform: translateX(18px); }
      .tm { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dh-muted); }
      .tm input { color-scheme: light dark; font: inherit; font-size: 13px; padding: 5px 8px; border-radius: 9px; border: 1px solid var(--dh-edge); background: var(--dh-tile); color: var(--dh-text); }
      .days { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); gap: 6px; }
      .day, .chip { cursor: pointer; font: inherit; font-weight: 700; border: 1px solid var(--dh-edge); background: transparent; color: var(--dh-muted); }
      .day { height: 38px; border-radius: 10px; font-size: 13px; }
      .day.on, .chip.on { background: var(--dh-brand); border-color: var(--dh-brand); color: #fff; }
      .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } .chip { min-height: 30px; padding: 0 12px; border-radius: 999px; font-size: 12px; }
      .hint { font-size: 12px; color: var(--dh-muted); margin-top: 6px; }
      .resets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } .resets .ghost { flex: 1 1 auto; padding: 0 12px; }
      @media (max-width: 380px) { .hero { grid-template-columns: 120px minmax(0,1fr); } .gauge { width: 120px; } .gval .big { font-size: 24px; } }
    `;
  }
}

// ============================================================ editor
class DomHouseServerCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...(config || {}) }; this._render(); }
  set hass(hass) { this._hass = hass; this._render(); }

  _servers() {
    const h = this._hass;
    if (!h) return [];
    const ids = new Set(Object.values(h.entities || {}).filter((e) => e.platform === DH_DOMAIN && e.device_id).map((e) => e.device_id));
    return [...ids].map((id) => h.devices?.[id]).filter((d) => d && !/home assistant/i.test(d.model || "")).map((d) => d.name_by_user || d.name);
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._root) {
      this._root = this.attachShadow({ mode: "open" });
      this._root.innerHTML = `<style>
        .wrap { display: flex; flex-direction: column; gap: 12px; }
        .credit { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--divider-color, #ddd); text-align: center; font-size: 12px; color: var(--secondary-text-color); }
        .credit a { color: var(--primary-color); text-decoration: none; font-weight: 600; }
      </style>
      <div class="wrap"><ha-form></ha-form>
      <div class="credit">Salvatore Lentini · <a href="https://www.domhouse.it" target="_blank" rel="noopener">DomHouse.it</a> · v${DH_VERSION}</div></div>`;
      this._form = this._root.querySelector("ha-form");
      this._form.computeLabel = (s) => ({
        titolo: "Titolo (vuoto = nome dell'integrazione)",
        server: "Server selezionato all'apertura",
        colore: "Colore principale (vuoto = colore del tema)",
        nascondi_ha: "Nascondi la parte Home Assistant",
      }[s.name] || s.name);
      this._form.addEventListener("value-changed", (ev) => {
        const cfg = { ...ev.detail.value };
        for (const k of Object.keys(cfg)) if (cfg[k] === "" || cfg[k] === undefined || cfg[k] === false) delete cfg[k];
        this._config = { type: this._config.type, ...cfg };
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
      });
    }
    const servers = this._servers();
    this._form.hass = this._hass;
    this._form.schema = [
      { name: "titolo", selector: { text: {} } },
      ...(servers.length > 1 ? [{ name: "server", selector: { select: { mode: "dropdown", options: servers } } }] : []),
      { name: "colore", selector: { text: {} } },
      { name: "nascondi_ha", selector: { boolean: {} } },
    ];
    this._form.data = this._config;
  }
}

customElements.define("domhouse-server-card", DomHouseServerCard);
customElements.define("domhouse-server-card-editor", DomHouseServerCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "domhouse-server-card",
  name: "DomHouse Server Card",
  description: "Centro Controllo Server: temperatura, risorse, energia, programmazioni e aggiornamenti in una card unica.",
  preview: true,
  documentationURL: "https://github.com/SalvatoreITA/Centro-Controllo-Server",
});
console.info(`%c DOMHOUSE SERVER CARD %c v${DH_VERSION} `, "background:#12a6a0;color:#fff;font-weight:700;border-radius:4px 0 0 4px;padding:2px 6px", "background:#12201f;color:#fff;border-radius:0 4px 4px 0;padding:2px 6px");
