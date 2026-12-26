// Logic tests for expressive-select-card. Run: npm test
const { JSDOM } = require("jsdom");
const fs = require("fs");
const dom = new JSDOM(`<!doctype html><body></body>`, { runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
w.eval(`customElements.define("ha-card", class extends HTMLElement {});customElements.define("ha-icon", class extends HTMLElement {});`);
w.HTMLElement.prototype.showPopover = w.HTMLElement.prototype.hidePopover = function () {};
// Shorten the 5 s wait for a choice to be taken.
const src = fs.readFileSync(`${__dirname}/../expressive-select-card.js`, "utf8");
w.eval(src.replace("PENDING_MS = 5000", "PENDING_MS = 60"));

const ok = (c, m) => { if (!c) { console.log("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = [];
let fail = false;
const NAMES = { no_wake_word: "No wake word", unavailable: "Unavailable" };
const format = (s, v) => NAMES[v ?? s.state] ?? v ?? s.state;
const states = {
  "select.wake": { state: "Jarvis", attributes: { friendly_name: "Wake", options: ["no_wake_word", "Jarvis", "Alexa"] } },
  "input_select.mode": { state: "Day", attributes: { options: ["Day", "Night"] } },
  "select.gone": { state: "unavailable", attributes: { options: ["a"] } },
};
const hass = () => ({ states: { ...states }, formatEntityState: format,
  callService: async (...a) => { calls.push(a); if (fail) throw new Error("no"); } });
const mk = (cfg) => { const el = w.document.createElement("expressive-select-card"); el.setConfig(cfg); el.hass = hass(); w.document.body.append(el); return el; };
const q = (el, s) => el.shadowRoot.querySelector(s);
const items = (el) => [...q(el, ".menu").children];
const value = (el) => q(el, ".value").textContent;
const isOpen = (el) => q(el, ".menu").classList.contains("open") && q(el, ".field").getAttribute("aria-expanded") === "true";
const key = (el, k) => { const e = new w.KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, cancelable: true }); (el.shadowRoot.activeElement ?? q(el, ".field")).dispatchEvent(e); };
const throws = (cfg) => { try { mk(cfg); return false; } catch { return true; } };

(async () => {
  ok(throws({}) && throws({ entity: "light.a" }), "only select and input_select entities are accepted");

  const a = mk({ entity: "select.wake" });
  ok(q(a, ".name").textContent === "Wake" && value(a) === "Jarvis", "entity name and value shown");
  ok(q(mk({ entity: "select.wake", name: "Word" }), ".name").textContent === "Word", "name option");

  const short = mk({ entity: "input_select.mode", labels: { Day: "D" } });
  q(short, ".field").click();
  ok(value(short) === "D" && items(short).map((b) => b.textContent).join() === "D,Night" && items(short)[0].value === "Day", "labels shorten the text, not the option");
  q(short, ".field").click();

  q(a, ".field").click();
  ok(isOpen(a) && items(a).map((b) => b.textContent).join() === "No wake word,Jarvis,Alexa", "opens with translated options");
  ok(a.shadowRoot.activeElement?.value === "Jarvis" && a.shadowRoot.activeElement.getAttribute("aria-selected") === "true", "the chosen item is marked and focused");

  const first = items(a)[0];
  states["sensor.x"] = { state: "1", attributes: {} };
  states["select.wake"] = { ...states["select.wake"], attributes: { ...states["select.wake"].attributes } };
  a.hass = hass();
  ok(isOpen(a) && items(a)[0] === first && a.shadowRoot.activeElement?.value === "Jarvis", "an update keeps the open menu's items and focus");
  states["select.wake"] = { ...states["select.wake"], state: "Alexa" };
  a.hass = hass();
  ok(items(a)[0] === first && items(a)[2].getAttribute("aria-selected") === "true", "a change elsewhere moves the mark in the open menu");
  states["select.wake"] = { ...states["select.wake"], state: "Jarvis" };
  a.hass = hass();

  items(a)[0].click();
  ok(JSON.stringify(calls) === JSON.stringify([["select", "select_option", { entity_id: "select.wake", option: "no_wake_word" }]]), "sends the raw option once");
  ok(!isOpen(a) && value(a) === "No wake word", "closes and shows the choice at once");
  a.hass = hass();
  ok(value(a) === "No wake word", "an unrelated update keeps the choice shown");
  states["select.wake"] = { ...states["select.wake"], state: "no_wake_word" };
  a.hass = hass();
  await sleep(100);
  ok(value(a) === "No wake word", "the choice stays once the entity reports it");

  q(a, ".field").click();
  items(a)[1].click();
  ok(value(a) === "Jarvis", "a new choice is shown");
  await sleep(100);
  ok(value(a) === "No wake word", "goes back when the entity never takes it");
  fail = true;
  q(a, ".field").click();
  items(a)[1].click();
  await sleep(5);
  ok(value(a) === "No wake word", "goes back at once when the action fails");
  fail = false;

  const n = calls.length;
  q(a, ".field").click();
  items(a)[0].click();
  ok(calls.length === n && !isOpen(a), "choosing the current item sends nothing");

  const m = mk({ entity: "input_select.mode" });
  let leaked = 0;
  w.document.body.addEventListener("keydown", (e) => e.key === "Escape" && leaked++);
  q(m, ".field").focus();
  key(m, "ArrowDown");
  ok(isOpen(m), "arrow key opens");
  key(m, "ArrowDown");
  ok(m.shadowRoot.activeElement.value === "Night", "arrow key moves");
  key(m, "ArrowDown");
  ok(m.shadowRoot.activeElement.value === "Day", "and wraps");
  key(m, "End");
  ok(m.shadowRoot.activeElement.value === "Night", "End goes to the last item");
  key(m, "Escape");
  ok(!isOpen(m) && leaked === 0 && m.shadowRoot.activeElement === q(m, ".field"), "Escape closes only the menu and returns focus");
  q(m, ".field").click();
  items(m)[1].click();
  ok(calls.at(-1)[0] === "input_select", "input_select uses its own action");

  q(m, ".field").click();
  w.document.body.dispatchEvent(new w.Event("pointerdown", { bubbles: true, composed: true }));
  ok(!isOpen(m), "a press outside closes");
  q(m, ".field").click();
  m.remove();
  ok(!isOpen(m), "removing the card closes the menu");

  const g = mk({ entity: "select.gone" });
  q(g, ".field").click();
  ok(q(g, ".field").disabled && !isOpen(g) && value(g) === "Unavailable", "unavailable: disabled");
  ok(q(mk({ entity: "select.none" }), ".field").disabled, "missing entity: disabled");

  ok(!q(a, ".name").hidden, "name shown by default");
  const bare = mk({ entity: "input_select.mode", name: "Hour", show_name: false });
  ok(q(bare, ".name").hidden && q(bare, ".field").getAttribute("aria-label").startsWith("Hour: "), "show_name: false hides the name but keeps it for screen readers");

  let info;
  a.addEventListener("hass-more-info", (e) => (info = e.detail.entityId));
  q(a, ".name").click();
  ok(info === "select.wake", "tapping the name opens the details");
  w.close();
})();
