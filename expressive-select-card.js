/*
 * expressive-select-card
 * Copyright (c) 2026 Paul Owen
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * A slim dropdown for select and input_select entities, shaped like the expressive-slider-card rows:
 * the arrow is a separate piece, and the open menu joins onto the field.
 *
 *   type: custom:expressive-select-card
 *   entity: select.kitchen_wake_word
 *   name: Wake word            # optional; defaults to the entity's name
 *   show_name: false           # optional; the field alone, across the full width
 *   labels:                    # optional; shorter text for some options, keyed by the option itself
 *     Moderately sensitive: Moderate
 *
 * The name sits beside the field, or above it when the card is narrower than 240px.
 *
 * Theme variable: --expressive-select-on, the chosen item's colour.
 */
const VERSION = "0.4.0";
const DOMAINS = ["select", "input_select"];
const PENDING_MS = 5000; // a choice is shown until the entity reports it, or this long
const MENU_MAX_PX = 248;
const EDGE_PX = 8;

// The same background as the slider's empty track.
const TILE = "var(--bubble-main-background-color, var(--background-color-2, var(--secondary-background-color, #2a2b2f)))";
const HOVER = "color-mix(in srgb, var(--primary-text-color) 8%, transparent)";

const CSS_TEXT = `
  :host { display: block; }
  ha-card { background: none; border: none; box-shadow: none; padding: 4px 0; overflow: visible; }
  .wrap { container-type: inline-size; }
  .row { display: flex; align-items: center; gap: 16px; }
  button { border: 0; margin: 0; background: none; color: var(--primary-text-color); text-align: left; cursor: pointer;
           font: 400 14px var(--ha-font-family-body, inherit); -webkit-tap-highlight-color: transparent; }
  .name { flex: 1; min-width: 0; font-size: 14px; font-weight: 400; line-height: 1.2; overflow-wrap: break-word;
          color: var(--primary-text-color); cursor: pointer; }
  /* A fixed share, so stacked fields line up whatever their names. */
  .field { position: relative; display: flex; flex: none; gap: 2px; width: 65%; height: 40px; padding: 0; outline: none; }
  .field::after { content: ""; position: absolute; inset: -4px 0; } /* 48px touch target */
  .field:disabled { opacity: .5; cursor: default; }
  .value, .arrow { display: flex; align-items: center; background: ${TILE}; }
  .value { flex: 1; min-width: 0; padding: 0 8px 0 16px; border-radius: 16px 4px 4px 16px; }
  .value span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .arrow { flex: none; width: 40px; justify-content: center; border-radius: 4px 16px 16px 4px; --mdc-icon-size: 20px; }
  .arrow ha-icon { display: flex; opacity: .7; transition: rotate 200ms; }
  .open .arrow ha-icon { rotate: 180deg; }
  .field.open.down > * { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
  .field.open.up > * { border-top-left-radius: 0; border-top-right-radius: 0; }
  .field:focus-visible > * { box-shadow: 0 0 0 2px var(--primary-color); }
  .menu { position: fixed; inset: auto; margin: 0; border: 0; padding: 4px; box-sizing: border-box; z-index: 10;
          max-width: calc(100vw - ${2 * EDGE_PX}px); overflow-y: auto; overscroll-behavior: contain;
          scrollbar-width: thin; scrollbar-color: var(--secondary-text-color) transparent;
          background: ${TILE}; color: var(--primary-text-color); border-radius: 16px; animation: fade 160ms ease-out; }
  .menu:not(.open) { display: none; }
  /* The shadow is clipped where the menu meets the field. */
  .menu.down { box-shadow: 0 12px 24px -4px rgb(0 0 0 / .6); clip-path: inset(0 -32px -48px -32px); }
  .menu.up { box-shadow: 0 -8px 24px -4px rgb(0 0 0 / .6); clip-path: inset(-48px -32px 0 -32px); }
  .menu.down:not(.right) { border-top-left-radius: 0; }
  .menu.down:not(.left) { border-top-right-radius: 0; }
  .menu.up:not(.right) { border-bottom-left-radius: 0; }
  .menu.up:not(.left) { border-bottom-right-radius: 0; }
  .menu button { display: block; width: 100%; min-height: 40px; padding: 8px 12px; border-radius: 12px; }
  .menu button:hover { background: ${HOVER}; }
  .menu button[aria-selected="true"] { background: var(--expressive-select-on, rgb(90, 125, 77)); color: #fff; }
  .menu button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .name[hidden] { display: none; }
  .name[hidden] + .field { width: 100%; }
  @container (max-width: 239px) {
    .row { display: block; }
    .name { width: fit-content; max-width: 100%; margin-bottom: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .field { width: 100%; }
  }
  @keyframes fade { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .menu { animation: none; } .arrow ha-icon { transition: none; } }
`;

const HTML = `
  <style>${CSS_TEXT}</style>
  <ha-card>
    <div class="wrap"><div class="row"><span class="name"></span><button class="field" type="button" aria-haspopup="listbox" aria-expanded="false">
      <span class="value"><span></span></span><span class="arrow"><ha-icon icon="mdi:chevron-down"></ha-icon></span>
    </button></div></div>
    <div class="menu" role="listbox" popover="manual"></div>
  </ha-card>`;

class ExpressiveSelectCard extends HTMLElement {
  static getStubConfig(hass) {
    return { entity: Object.keys(hass?.states ?? {}).find((id) => DOMAINS.includes(id.split(".")[0])) ?? "" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: DOMAINS } } },
        { name: "name", selector: { text: {} } },
        { name: "show_name", default: true, selector: { boolean: {} } },
        { name: "labels", selector: { object: {} } },
      ],
    };
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = HTML;
    this._nameEl = root.querySelector(".name");
    this._field = root.querySelector(".field");
    this._valueEl = root.querySelector(".value span");
    this._menu = root.querySelector(".menu");
    this._nameEl.addEventListener("click", () => this._moreInfo());
    this._field.addEventListener("click", () => (this._isOpen ? this._close() : this._open()));
    this._menu.addEventListener("click", (e) => {
      const item = e.target.closest("button");
      if (item) this._choose(item.value);
    });
    root.addEventListener("keydown", (e) => this._onKey(e));
    this._onOutside = (e) => {
      const path = e.composedPath();
      if (!path.includes(this._menu) && !path.includes(this._field)) this._close();
    };
  }

  setConfig(config) {
    if (!DOMAINS.includes(String(config?.entity ?? "").split(".")[0])) {
      throw new Error("Set `entity` to a select or input_select entity");
    }
    this._close();
    this._clearPending();
    this._config = config;
    this._stateObj = undefined;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    const stateObj = hass.states[this._config.entity];
    // The formatter is replaced when translations load or the language changes.
    if (stateObj && stateObj === this._stateObj && hass.formatEntityState === this._formatter) return;
    if (stateObj?.state !== this._stateObj?.state) this._clearPending();
    this._stateObj = stateObj;
    this._formatter = hass.formatEntityState;
    this._render();
  }

  getCardSize() {
    return 1;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto", min_columns: 3 };
  }

  disconnectedCallback() {
    this._close();
    this._clearPending();
  }

  get _isOpen() {
    return this._menu.classList.contains("open");
  }

  get _options() {
    return this._stateObj?.attributes.options ?? [];
  }

  _label(option) {
    return this._config.labels?.[option] ?? this._hass.formatEntityState?.(this._stateObj, option) ?? option;
  }

  _render() {
    const s = this._stateObj;
    const name = this._config.name ?? s?.attributes.friendly_name ?? this._config.entity;
    const current = this._pending ?? s?.state;
    const text = s ? this._label(current) : "Entity not found";
    const disabled = !s || s.state === "unavailable" || !this._options.length;
    this._nameEl.textContent = name;
    this._nameEl.hidden = this._config.show_name === false;
    this._valueEl.textContent = text;
    this._field.disabled = disabled;
    this._field.setAttribute("aria-label", `${name}: ${text}`);
    this._menu.setAttribute("aria-label", name);
    if (disabled) this._close();
    if (this._isOpen) this._renderMenu(current);
  }

  // The items are only rebuilt when they change, so state updates don't move the scroll or focus.
  _renderMenu(current) {
    const items = this._options.map((o) => [o, this._label(o)]);
    const key = JSON.stringify(items);
    if (key !== this._itemsKey) {
      this._itemsKey = key;
      this._menu.replaceChildren(...items.map(([value, label]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.value = value;
        b.textContent = label;
        b.tabIndex = -1;
        b.setAttribute("role", "option");
        return b;
      }));
    }
    for (const b of this._menu.children) b.setAttribute("aria-selected", b.value === current);
  }

  _open() {
    if (this._field.disabled) return;
    this._menu.classList.add("open");
    this._renderMenu(this._pending ?? this._stateObj.state);
    this._menu.showPopover?.(); // the top layer, so a pop-up can't clip the menu
    this._place();
    this._field.setAttribute("aria-expanded", "true");
    const item = this._menu.querySelector('[aria-selected="true"]') ?? this._menu.firstElementChild;
    item.focus({ preventScroll: true });
    this._menu.scrollTop = item.offsetTop - (this._menu.clientHeight - item.offsetHeight) / 2;
    document.addEventListener("pointerdown", this._onOutside, true);
    this._watch();
  }

  _close(refocus = false) {
    if (!this._isOpen) return;
    cancelAnimationFrame(this._frame);
    document.removeEventListener("pointerdown", this._onOutside, true);
    if (this._menu.isConnected) this._menu.hidePopover?.();
    this._menu.classList.remove("open");
    this._field.classList.remove("open", "up", "down");
    this._field.setAttribute("aria-expanded", "false");
    if (refocus) this._field.focus({ preventScroll: true });
  }

  _place() {
    const r = this._field.getBoundingClientRect();
    const m = this._menu;
    m.classList.remove("up", "down", "left", "right");
    m.style.cssText = `min-width: ${r.width}px; max-height: ${MENU_MAX_PX}px`;
    const below = innerHeight - r.bottom - EDGE_PX;
    const above = r.top - EDGE_PX;
    const up = m.offsetHeight > below && above > below;
    m.style.maxHeight = `${Math.max(0, Math.min(MENU_MAX_PX, up ? above : below))}px`;
    const wider = m.offsetWidth - r.width > 1;
    const right = wider && r.left + m.offsetWidth > innerWidth - EDGE_PX;
    m.style.left = `${right ? r.right - m.offsetWidth : r.left}px`;
    m.style.top = `${up ? r.top - m.offsetHeight : r.bottom}px`;
    m.classList.add(up ? "up" : "down");
    if (wider) m.classList.add(right ? "right" : "left");
    this._field.classList.add("open", up ? "up" : "down");
  }

  // Scrolling inside another card's shadow root sends no event here, so check the field's position instead.
  _watch() {
    const at = this._field.getBoundingClientRect();
    const check = () => {
      const r = this._field.getBoundingClientRect();
      if (Math.abs(r.top - at.top) > 1 || Math.abs(r.left - at.left) > 1 || Math.abs(r.width - at.width) > 1) return this._close();
      this._frame = requestAnimationFrame(check);
    };
    this._frame = requestAnimationFrame(check);
  }

  _onKey(e) {
    if (!this._isOpen) {
      if (e.target === this._field && ["ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        this._open();
      }
      return;
    }
    if (e.key === "Tab") return this._close(true);
    const items = [...this._menu.children];
    const at = items.indexOf(this.shadowRoot.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined && e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation(); // Escape closes the menu, not the pop-up behind it
    if (e.key === "Escape") return this._close(true);
    items[(next + items.length) % items.length].focus();
  }

  async _choose(option) {
    this._close(true);
    const { entity } = this._config;
    if (option === (this._pending ?? this._stateObj.state)) return;
    this._clearPending();
    this._pending = option;
    const revert = () => {
      if (timer !== this._pendingTimer) return;
      this._clearPending();
      this._render();
    };
    const timer = (this._pendingTimer = setTimeout(revert, PENDING_MS));
    this._render();
    try {
      await this._hass.callService(entity.split(".")[0], "select_option", { entity_id: entity, option });
    } catch (_) {
      revert(); // Home Assistant shows the error itself
    }
  }

  _clearPending() {
    clearTimeout(this._pendingTimer);
    this._pending = this._pendingTimer = undefined;
  }

  _moreInfo() {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }));
  }
}

if (!customElements.get("expressive-select-card")) {
  console.info(`%c EXPRESSIVE-SELECT-CARD %c ${VERSION} `, "background:#5a7d4d;color:#fff;font-weight:600", "background:#28282a;color:#fff");
  customElements.define("expressive-select-card", ExpressiveSelectCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "expressive-select-card",
    name: "Expressive select",
    description: "Slim dropdown for select and input_select entities, matching the expressive slider",
    preview: true,
  });
}
