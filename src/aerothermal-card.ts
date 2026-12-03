import { LitElement, html, svg, css, TemplateResult, nothing, PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import {
  HomeAssistant,
  LovelaceCard,
  LovelaceCardConfig,
  LovelaceCardEditor,
  fireEvent,
} from "custom-card-helpers";
import { AerothermalCardConfig, MODE_OPTION, PresetItem } from "./types";

interface HaEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
}
import { CARD_TAG, CARD_VERSION } from "./const";
import { DEFAULT_WATER_POWER_ON, formatPower, motorActive, totalPower, wattsOf } from "./power";
import "./editor";

/* eslint-disable no-console */
console.info(
  `%c AEROTHERMAL-TEMPERATURE-CONTROL %c v${CARD_VERSION} `,
  "color: white; background: #03a9f4; font-weight: 700;",
  "color: #03a9f4; background: #1c1c1c; font-weight: 700;"
);

// Registro en el selector de tarjetas de Lovelace
(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: CARD_TAG,
  name: "Aerothermal Temperature Control",
  description: "Termostato de suelo radiante + control del motor de aerotermia (LG)",
  preview: true,
});

const DEFAULT_PRESETS: PresetItem[] = [
  { label: "Fuera", preset: "away", icon: "mdi:home-export-outline" },
  { label: "Confort", preset: "comfort", icon: "mdi:sofa" },
  { label: "Eco", preset: "eco", icon: "mdi:leaf" },
  { label: "En Casa", preset: "home", icon: "mdi:home" },
  { label: "Dormir", preset: "sleep", icon: "mdi:bed" },
];

/** preset_mode "none" del generic_thermostat: objetivo puesto a mano que no
 *  coincide con ningun preset. Se anade al final si el YAML no lo lista. */
/** Espera tras apagar el calor inteligente para que su automatizacion de apagado ponga Valle antes de mandar lo
 *  elegido a mano. */
const SMART_RELEASE_MS = 1500;

const MANUAL_PRESET: PresetItem = { label: "Manual", preset: "none", icon: "mdi:hand-back-right" };

const MODE_META: Record<string, { icon: string; label: string; option: string }> = {
  off: { icon: "mdi:power", label: "Apagado", option: MODE_OPTION.off },
  cool: { icon: "mdi:snowflake", label: "Frio", option: MODE_OPTION.cool },
  heat: { icon: "mdi:fire", label: "Calor", option: MODE_OPTION.heat },
  auto: { icon: "mdi:autorenew", label: "Auto", option: MODE_OPTION.auto },
};

// --- helpers SVG para el dial ---
function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
function arcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

const ARC_START = 210;
const ARC_END = 510; // hueco ~60 centrado abajo (como el termostato nativo)
const ARC_SWEEP = ARC_END - ARC_START;
const ARC_R = 80;
const ARC_W = 18;

@customElement(CARD_TAG)
export class AerothermalCard extends LitElement implements LovelaceCard {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @state() private config!: AerothermalCardConfig;
  @state() private _dragging = false;
  @state() private _dragTemp: number | null = null;
  @state() private _lgOpen = false;
  /** Objetivo pedido que el termostato aun no refleja (se pinta en el dial
   *  mientras tanto y es la base de la siguiente pulsacion de +/-). */
  @state() private _pendingTemp: number | null = null;

  // angulo (0-360) de la bolita en el ultimo render, para el hit-test del arrastre
  private _valueAngle = 0;
  private _dragPointerId: number | null = null;

  private _boundMove = (e: PointerEvent) => this._onPointerMove(e);
  private _boundUp = () => this._onPointerUp();

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("pointermove", this._boundMove);
    window.removeEventListener("pointerup", this._boundUp);
    window.removeEventListener("pointercancel", this._boundUp);
  }

  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    return document.createElement(
      "aerothermal-temperature-control-editor"
    ) as unknown as LovelaceCardEditor;
  }

  public static getStubConfig(): Record<string, unknown> {
    return {
      name: "Aerotermia",
      mode_select: "input_select.aerotermia_modo",
      thermostat_heat: "climate.suelo_radiante_calor",
      thermostat_cool: "climate.suelo_radiante_frio",
      water_climate: "climate.bomba_de_calor_aire_agua_2",
      water_heat_target: "input_number.aerotermia_objetivo_agua_calor",
      water_rest_target: "input_number.aerotermia_objetivo_agua_reposo",
      current_sensor: "sensor.temperatura_termostato",
      pump_switch: "switch.socket_garaje_aerotermia_bomba",
      pump_power: "sensor.socket_garaje_aerotermia_bomba_power",
      water_power: "sensor.power_metter_01_power_a",
      inertia_sensor: "",
      lock_entity: "input_boolean.bloquear_termostato",
      auto_mode_automations: [
        "automation.aerotermia_modos_automaticos_calor",
        "automation.aerotermia_aprender_ritmo_de_calentamiento",
        "automation.aerotermia_vacaciones",
      ],
      show_modes: ["off", "cool", "heat", "auto"],
    };
  }

  public setConfig(config: AerothermalCardConfig): void {
    if (!config.mode_select) throw new Error("Falta 'mode_select'");
    if (!config.thermostat_heat) throw new Error("Falta 'thermostat_heat'");
    if (!config.thermostat_cool) throw new Error("Falta 'thermostat_cool'");
    if (!config.water_climate) throw new Error("Falta 'water_climate'");
    this.config = {
      show_modes: ["off", "cool", "heat", "auto"],
      presets: DEFAULT_PRESETS,
      ...config,
    };
  }

  public getCardSize(): number {
    return this.hass && this.config && this.isOff ? 2 : 5;
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    return (
      changed.has("config") ||
      changed.has("hass") ||
      changed.has("_dragging") ||
      changed.has("_dragTemp") ||
      changed.has("_lgOpen") ||
      changed.has("_pendingTemp")
    );
  }

  protected willUpdate(): void {
    // El termostato ya refleja el objetivo: soltamos el valor provisional.
    if (this._pendingTemp != null && this.hass && this.config) {
      const t = this.activeThermostat?.attributes.temperature;
      if (t != null && Number(t) === this._pendingTemp) this._pendingTemp = null;
    }
  }

  // --- estado derivado ---
  private get modeState(): string {
    const e = this.hass.states[this.config.mode_select];
    return e ? e.state : "off";
  }
  private get isOff(): boolean {
    return this.modeState === MODE_OPTION.off;
  }
  /** El LG decide por su cuenta. La tarjeta lo muestra, pero no hay termostato
   *  al mando: el dial no representa nada y se deshabilita. */
  private get isAuto(): boolean {
    return this.modeState === MODE_OPTION.auto;
  }
  private get isHeat(): boolean {
    return this.modeState === MODE_OPTION.heat;
  }
  /** Automatizaciones de modos automaticos que existen en HA. Actuan en calor
   *  (horario) y en calor o frio (vacaciones), asi que se ofrecen en los dos;
   *  en off y auto no hacen nada. */
  private get autoModes(): HaEntity[] {
    if (!this.isHeat && this.modeState !== MODE_OPTION.cool) return [];
    return (this.config.auto_mode_automations ?? [])
      .map((id) => this.hass.states[id] as HaEntity | undefined)
      .filter((e): e is HaEntity => !!e);
  }
  /** El dial solo tiene sentido cuando manda un termostato de suelo. */
  private get dialDisabled(): boolean {
    return this.isOff || this.isAuto;
  }
  /** En calor con `water_heat_target`: el objetivo de calor, el de reposo (si
   *  hay `water_rest_target`) y si el LG esta ahora en reposo (bomba parada y
   *  un objetivo distinto del de calor). Fuera de calor, o sin la opcion, null:
   *  una sola fila que ajusta el LG directamente. */
  private get waterTargets(): { heat: number; rest: number | null; resting: boolean } | null {
    const id = this.config.water_heat_target;
    if (!id || !this.isHeat) return null;
    const heat = Number(this.hass.states[id]?.state);
    const lg = this.hass.states[this.config.water_climate];
    if (!Number.isFinite(heat) || !lg) return null;
    const restId = this.config.water_rest_target;
    const restVal = restId ? Number(this.hass.states[restId]?.state) : NaN;
    const rest = Number.isFinite(restVal) ? restVal : null;
    const pump = this.config.pump_switch ? this.hass.states[this.config.pump_switch] : undefined;
    const lgTarget = lg.attributes.temperature;
    const resting = pump?.state === "off" && lgTarget != null && Number(lgTarget) !== heat;
    return { heat, rest, resting };
  }

  private get activeThermostatId(): string {
    return this.modeState === MODE_OPTION.cool
      ? this.config.thermostat_cool
      : this.config.thermostat_heat;
  }
  private get activeThermostat(): HaEntity | undefined {
    return this.hass.states[this.activeThermostatId];
  }
  private get accentColor(): string {
    if (this.isOff) return "#6f7176";
    if (this.isAuto) return "#43a047";
    // Colores nativos de HA (hex concreto para que se vean siempre): azul frio / naranja calor
    return this.modeState === MODE_OPTION.cool ? "#2b9af9" : "#ff8100";
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this.hass || !this.config) return nothing;
    const t = this.activeThermostat;
    if (!t) {
      return html`<ha-card
        ><div class="warn">
          Entidad no encontrada: ${this.activeThermostatId}
        </div></ha-card
      >`;
    }

    const min = Number(t.attributes.min_temp ?? 12);
    const max = Number(t.attributes.max_temp ?? 30);
    const target = Number(t.attributes.temperature ?? min);
    const liveTarget =
      this._dragTemp != null ? this._dragTemp : this._pendingTemp ?? target;
    // temperatura real: del sensor de zona si se configura (mas fiable), si no
    // del current_temperature del termostato activo.
    const sensorState =
      this.config.current_sensor && this.hass.states[this.config.current_sensor]
        ? this.hass.states[this.config.current_sensor].state
        : undefined;
    const current =
      sensorState != null && sensorState !== "unknown" && sensorState !== "unavailable"
        ? sensorState
        : t.attributes.current_temperature;
    // Apagada no hay nada que ajustar ni que vigilar del motor: vista minima.
    if (this.isOff) return this._renderOff(current);

    const action = (t.attributes.hvac_action as string) ?? "idle";
    const presetMode = t.attributes.preset_mode as string | undefined;

    const frac = Math.min(1, Math.max(0, (liveTarget - min) / (max - min)));
    const valueAngle = ARC_START + frac * ARC_SWEEP;
    this._valueAngle = valueAngle % 360; // para el hit-test del arrastre
    const handle = polarToCartesian(100, 100, ARC_R, valueAngle);
    const accent = this.accentColor;
    // tono mas oscuro del acento para el punto de temperatura actual
    const dotColor = this.modeState === MODE_OPTION.cool ? "#15578f" : "#9c4e00";
    const gradId = `grad-${this.modeState}`;

    // punto de la temperatura actual sobre el aro
    const curNum = Number(current);
    const curFrac =
      current != null && !isNaN(curNum)
        ? Math.min(1, Math.max(0, (curNum - min) / (max - min)))
        : null;
    const curAngle = curFrac != null ? ARC_START + curFrac * ARC_SWEEP : null;
    const curDot =
      curAngle != null ? polarToCartesian(100, 100, ARC_R, curAngle) : null;
    // El arco coloreado representa lo que FALTA: del objetivo (bolita) a la
    // temperatura actual (punto). Sin sensor, rellena desde el inicio del aro.
    const fillStart = curAngle != null ? Math.min(valueAngle, curAngle) : ARC_START;
    const fillEnd = curAngle != null ? Math.max(valueAngle, curAngle) : valueAngle;

    // partes entera y decimal (estilo nativo: 22 grande + ,0 pequeno)
    const intPart = Math.trunc(liveTarget);
    const decPart = Math.abs(Math.round((liveTarget - intPart) * 10));

    const actionLabel = this.isAuto
      ? "Auto"
      : action === "heating"
      ? "Calentando"
      : action === "cooling"
      ? "Enfriando"
      : this.modeState === MODE_OPTION.cool
      ? "Frio"
      : "Calor";

    return html`
      <ha-card style="--accent:${this.accentColor}">
        <div class="header">
          ${this._renderPower()}
          <span class="title">${this.config.name ?? "Aerotermia"}</span>
          ${this._renderLock()}
        </div>

        <!-- DIAL -->
        <div class="dial-wrap">
          <svg
            viewBox="0 0 200 200"
            class="dial ${this.dialDisabled ? "off" : ""}"
            @pointerdown=${this._onPointerDown}
          >
<defs>
              <linearGradient id=${gradId} x1="0" y1="0" x2="1" y2="1">
                ${this.modeState === MODE_OPTION.cool
                  ? svg`<stop offset="0%" stop-color="#5cc6ff" /><stop
                        offset="100%"
                        stop-color="#1f7fd6"
                      />`
                  : svg`<stop offset="0%" stop-color="#ffb454" /><stop
                        offset="100%"
                        stop-color="#e8730a"
                      />`}
              </linearGradient>
            </defs>
            <path class="track" d=${arcPath(100, 100, ARC_R, ARC_START, ARC_END)} />
            ${this.dialDisabled
              ? nothing
              : svg`
                  <!-- glow difuminado detras del aro -->
                  <path
                    class="glow"
                    style="stroke:${accent}"
                    d=${arcPath(100, 100, ARC_R, fillStart, fillEnd)}
                  />
                  <path
                    class="value"
                    style="stroke:url(#${gradId})"
                    d=${arcPath(100, 100, ARC_R, fillStart, fillEnd)}
                  />
                  ${curDot
                    ? svg`<circle
                        class="curdot"
                        style="fill:${dotColor}"
                        cx=${curDot.x}
                        cy=${curDot.y}
                        r="4"
                      />`
                    : nothing}
                  <circle
                    class="handle"
                    style="stroke:${accent}"
                    cx=${handle.x}
                    cy=${handle.y}
                    r="8"
                  />
                `}
          </svg>
          <div class="dial-center">
            <div class="preset-name">${actionLabel}</div>
            <div class="target">
              ${this.dialDisabled
                ? html`<span class="int">--</span>`
                : html`<span class="int">${intPart}</span
                    ><span class="frac"
                      ><span class="unit">°C</span
                      ><span class="dec">,${decPart}</span></span
                    >`}
            </div>
            ${current != null
              ? html`<div
                  class="current clickable"
                  title="Ver histórico"
                  @click=${() =>
                    this._openMoreInfo(
                      this.config.current_sensor || this.activeThermostatId
                    )}
                >
                  <ha-icon icon="mdi:thermometer"></ha-icon>
                  ${String(current).replace(".", ",")} °C
                </div>`
              : nothing}
            <div class="adjust">
              <button
                class="round"
                ?disabled=${this.dialDisabled}
                @click=${() => this._stepThermostat(-1)}
              >
                <ha-icon icon="mdi:minus"></ha-icon>
              </button>
              <button
                class="round"
                ?disabled=${this.dialDisabled}
                @click=${() => this._stepThermostat(1)}
              >
                <ha-icon icon="mdi:plus"></ha-icon>
              </button>
            </div>
          </div>
        </div>

        ${this._renderWaterBlock(presetMode)}
        ${this._renderModes()}
      </ha-card>
    `;
  }

  /** Candado de los modos automaticos: bloqueado, las automatizaciones no
   *  cambian los presets. */
  private _renderLock(): TemplateResult | typeof nothing {
    const id = this.config.lock_entity;
    const lock = id ? this.hass.states[id] : undefined;
    if (!lock) return nothing;
    const locked = lock.state === "on";
    return html`<button
      class="lock ${locked ? "on" : ""}"
      title=${locked
        ? "Modos automáticos bloqueados: no cambian el preset"
        : "Modos automáticos permitidos"}
      @click=${() => this.hass.callService("input_boolean", "toggle", { entity_id: id })}
    >
      <ha-icon icon=${locked ? "mdi:lock" : "mdi:lock-open-variant-outline"}></ha-icon>
    </button>`;
  }

  /** Vatios de la aerotermia (water_power) o null. */
  private get waterWatts(): number | null {
    const id = this.config.water_power;
    return id ? wattsOf(this.hass.states[id]?.state) : null;
  }

  /** Vatios de la bomba del suelo (pump_power) o null. */
  private get pumpWatts(): number | null {
    const id = this.config.pump_power;
    return id ? wattsOf(this.hass.states[id]?.state) : null;
  }

  /** Consumo total (aerotermia + bomba del suelo) en la cabecera, como en el jacuzzi. */
  private _renderPower(): TemplateResult | typeof nothing {
    const total = totalPower(this.waterWatts, this.pumpWatts);
    if (total === null) return nothing;
    const open = this.config.water_power || this.config.pump_power;
    return html`<button
      class="power"
      title="Consumo ahora: aerotermia + bomba del suelo (el detalle, al desplegar el motor)"
      @click=${() => this._openMoreInfo(open)}
    >
      <ha-icon icon="mdi:flash"></ha-icon>${formatPower(total)}
    </button>`;
  }

  private _renderOff(current: unknown): TemplateResult {
    return html`
      <ha-card class="compact" style="--accent:${this.accentColor}">
        <div class="off-row">
          <ha-icon class="off-icon" icon="mdi:power"></ha-icon>
          <div class="off-text">
            <span class="title">${this.config.name ?? "Aerotermia"}</span>
            <span class="off-state">Apagado</span>
          </div>
          ${current != null
            ? html`<span
                class="off-current clickable"
                title="Ver histórico"
                @click=${() =>
                  this._openMoreInfo(this.config.current_sensor || this.activeThermostatId)}
              >
                <ha-icon icon="mdi:thermometer"></ha-icon>
                ${String(current).replace(".", ",")} °C
              </span>`
            : nothing}
        </div>
        ${this._renderModes()}
      </ha-card>
    `;
  }

  private _renderWaterBlock(presetMode?: string): TemplateResult {
    const lg = this.hass.states[this.config.water_climate];
    if (!lg) {
      return html`<div class="warn small">
        Climate LG no encontrado: ${this.config.water_climate}
      </div>`;
    }
    const wTarget = lg.attributes.temperature;
    const inertia =
      this.config.inertia_sensor && this.hass.states[this.config.inertia_sensor]
        ? this.hass.states[this.config.inertia_sensor].state
        : lg.attributes.current_temperature;
    const lgAction = (lg.attributes.hvac_action as string) ?? lg.state;
    const lgActive = motorActive(lgAction, this.waterWatts, this.config.water_power_on ?? DEFAULT_WATER_POWER_ON);
    const pump = this.config.pump_switch
      ? this.hass.states[this.config.pump_switch]
      : undefined;
    const pumpOn = pump?.state === "on";

    // Plegado: una sola linea con lo esencial (como los ajustes del jacuzzi).
    const fmt = (v: unknown) => (v != null ? String(v).replace(".", ",") : "--");
    const targets = this.waterTargets;
    // En calor, el objetivo de calor (el reposo se detalla al desplegar).
    const summary = `Agua ${fmt(targets ? targets.heat : wTarget)}° · Impulsión ${fmt(inertia)}°`;

    return html`
      <div class="section ${this._lgOpen ? "open" : ""}">
        <button
          class="section-toggle"
          aria-expanded=${this._lgOpen ? "true" : "false"}
          @click=${this._toggleLg}
        >
          <ha-icon icon="mdi:heat-pump"></ha-icon>
          <span class="section-label"
            >${this._lgOpen ? "Motor / Impulsión (LG)" : summary}</span
          >
          ${this._lgOpen
            ? nothing
            : html`<ha-icon
                  class="status ${lgActive ? "on" : ""}"
                  title=${lgActive ? "Motor activo" : "Motor en reposo"}
                  icon="mdi:heat-pump-outline"
                ></ha-icon>
                ${pump
                  ? html`<ha-icon
                      class="status ${pumpOn ? "on" : ""}"
                      title=${pumpOn ? "Bomba en marcha" : "Bomba parada"}
                      icon="mdi:pump"
                    ></ha-icon>`
                  : nothing}
                ${this._renderAutoStatus()} ${this._renderPresetStatus(presetMode)}`}
          <ha-icon class="chevron" icon="mdi:chevron-down"></ha-icon>
        </button>
        ${this._lgOpen
          ? html`${this._renderWaterRows(wTarget, inertia, lgActive, pump, pumpOn)}
            ${this._renderPresets(presetMode)} ${this._renderAutoRow()}`
          : nothing}
      </div>
    `;
  }

  private _renderWaterRows(
    wTarget: unknown,
    inertia: unknown,
    lgActive: boolean,
    pump: HaEntity | undefined,
    pumpOn: boolean
  ): TemplateResult {
    // En calor: objetivo de calor y, si esta configurado, el de reposo, cada
    // uno con sus botones; el que usa ahora el LG va resaltado.
    const t = this.waterTargets;
    const row = (
      label: string,
      value: unknown,
      which: "heat" | "rest" | null,
      dim: boolean
    ) => html`
      <div class="row ${dim ? "dim" : ""}">
        <span class="label">${label}</span>
        <div class="row-right">
          <button class="round sm" @click=${() => this._stepWater(-1, which)}>
            <ha-icon icon="mdi:minus"></ha-icon>
          </button>
          <span class="value-num">${value != null ? value : "--"} °C</span>
          <button class="round sm" @click=${() => this._stepWater(1, which)}>
            <ha-icon icon="mdi:plus"></ha-icon>
          </button>
        </div>
      </div>
    `;
    const restShown = t?.resting ? this.hass.states[this.config.water_climate]?.attributes.temperature : t?.rest;
    return html`
        ${t
          ? html`${row("Objetivo agua", t.heat, "heat", t.resting)}
            ${t.rest != null
              ? row("Objetivo en reposo", restShown, "rest", !t.resting)
              : nothing}`
          : row("Objetivo agua", wTarget, null, false)}
        <div class="row">
          <span class="label">Impulsion / inercia</span>
          <div class="row-right">
            <span
              class="value-num clickable"
              title="Ver histórico"
              @click=${() =>
                this._openMoreInfo(this.config.inertia_sensor || this.config.water_climate)}
              >${inertia != null ? inertia : "--"} °C</span
            >
            <span class="chip ${lgActive ? "on" : ""}">
              <ha-icon icon="mdi:heat-pump-outline"></ha-icon>
              ${lgActive ? "activo" : "reposo"}
            </span>
          </div>
        </div>
        ${this.waterWatts !== null
          ? html`<div class="row">
              <span class="label">Consumo aerotermia</span>
              <span
                class="value-num clickable"
                title="Ver histórico"
                @click=${() => this._openMoreInfo(this.config.water_power)}
                >${formatPower(this.waterWatts)}</span
              >
            </div>`
          : nothing}
        ${pump
          ? html`<div class="row">
              <span class="label">Bomba suelo</span>
              <div class="row-right">
                ${this.pumpWatts !== null
                  ? html`<span
                      class="value-num clickable"
                      title="Ver histórico"
                      @click=${() => this._openMoreInfo(this.config.pump_power)}
                      >${formatPower(this.pumpWatts)}</span
                    >`
                  : nothing}
                <span class="chip ${pumpOn ? "on" : ""}">
                  <ha-icon icon="mdi:pump"></ha-icon>
                  ${pumpOn ? "en marcha" : "parada"}
                </span>
              </div>
            </div>`
          : nothing}
    `;
  }

  private _autoModesOn(autos: HaEntity[]): boolean {
    return autos.length > 0 && autos.every((a) => a.state === "on");
  }

  /** input_boolean del calor inteligente, solo en calor y si existe en HA. */
  private get smartMode(): HaEntity | undefined {
    const id = this.config.smart_mode_entity;
    if (!id || !this.isHeat) return undefined;
    return this.hass.states[id] as HaEntity | undefined;
  }

  /** Presets que elige el calor inteligente; solo cuentan con `smart_mode_entity`. */
  private get smartPresetIds(): string[] {
    return this.config.smart_mode_entity ? this.config.smart_presets ?? [] : [];
  }

  private get smartPresetItems(): PresetItem[] {
    const ids = this.smartPresetIds;
    return ids.map((id) => this.presetList.find((p) => p.preset === id) ?? { label: id, preset: id });
  }

  /** Con el calor inteligente encendido, elegir a mano (preset propio o dial) lo apaga: si no, en el siguiente
   *  cambio de periodo volveria a poner Valle, Mantener o Sol. Primero se apaga y se espera a que la automatizacion
   *  de apagado de Paneles ponga Valle; despues se manda lo elegido, que queda por encima. */
  private async _releaseSmartMode(): Promise<void> {
    const smart = this.smartMode;
    if (smart?.state !== "on") return;
    await this.hass.callService("input_boolean", "turn_off", { entity_id: smart.entity_id });
    await new Promise((r) => setTimeout(r, SMART_RELEASE_MS));
  }

  private get smartLabel(): string {
    return this.config.smart_mode_label || "Calor inteligente";
  }

  private _renderAutoStatus(): TemplateResult | typeof nothing {
    if (this.config.smart_mode_entity) {
      const smart = this.smartMode;
      if (!smart) return nothing;
      const on = smart.state === "on";
      return html`<ha-icon
        class="status ${on ? "on" : ""}"
        title=${`${this.smartLabel} ${on ? "activado" : "desactivado"}`}
        icon="mdi:solar-power-variant"
      ></ha-icon>`;
    }
    const autos = this.autoModes;
    if (!autos.length) return nothing;
    const on = this._autoModesOn(autos);
    return html`<ha-icon
      class="status ${on ? "on" : ""}"
      title=${on ? "Modos automáticos activados" : "Modos automáticos desactivados"}
      icon="mdi:calendar-clock"
    ></ha-icon>`;
  }

  /** Los presets viven en el desplegable (normalmente los cambian las
   *  automatizaciones): plegado, su icono dice cual esta puesto. */
  private _renderPresetStatus(active?: string): TemplateResult | typeof nothing {
    const p = this.presetList.find((x) => x.preset === active);
    if (!p?.icon) return nothing;
    return html`<ha-icon class="status on" title=${`Preset: ${p.label}`} icon=${p.icon}></ha-icon>`;
  }

  private _renderAutoRow(): TemplateResult | typeof nothing {
    if (this.config.smart_mode_entity) {
      const smart = this.smartMode;
      if (!smart) return nothing;
      const on = smart.state === "on";
      const active = this.activeThermostat?.attributes.preset_mode as string | undefined;
      const chips = this.smartPresetItems;
      return html`<div class="row smart-row">
        <span class="label">${this.smartLabel}</span>
        <div class="row-right">
          ${chips.map(
            (p) => html`<span
              class="chip ${on && active === p.preset ? "on" : ""} ${on ? "" : "dim"}"
              title=${p.label}
              >${p.icon ? html`<ha-icon icon=${p.icon}></ha-icon>` : nothing}${p.label}</span
            >`
          )}
        <ha-switch
          .checked=${on}
          @change=${(e: Event) =>
            this.hass.callService("input_boolean", (e.target as HTMLInputElement).checked ? "turn_on" : "turn_off", {
              entity_id: smart.entity_id,
            })}
        ></ha-switch>
        </div>
      </div>`;
    }
    const autos = this.autoModes;
    if (!autos.length) return nothing;
    const on = this._autoModesOn(autos);
    return html`<div class="row">
      <span class="label">Modos automáticos</span>
      <ha-switch .checked=${on} @change=${(e: Event) => this._setAutoModes(autos, e)}></ha-switch>
    </div>`;
  }

  /** Enciende o apaga juntas todas las automatizaciones de modos automaticos
   *  (la de los presets y la que aprende el ritmo). */
  private _setAutoModes(autos: HaEntity[], e: Event): void {
    const on = (e.target as HTMLInputElement).checked;
    this.hass.callService("automation", on ? "turn_on" : "turn_off", {
      entity_id: autos.map((a) => a.entity_id),
    });
  }

  private _renderPresets(active?: string): TemplateResult | typeof nothing {
    // Solo pintamos los presets que el termostato activo declara en preset_modes:
    // el resto son botones muertos, porque climate.set_preset_mode falla con un
    // preset que la entidad no soporta. El YAML sigue mandando en etiqueta, icono
    // y orden; el climate manda en cuales existen. Si el atributo no esta (entidad
    // sin cargar o no disponible) no pintamos ninguno.
    const supported = this.hass.states[this.activeThermostatId]?.attributes
      .preset_modes as string[] | undefined;
    if (!supported) return nothing;
    const smartIds = this.smartPresetIds;
    const presets = this.presetList.filter((p) => supported.includes(p.preset) && !smartIds.includes(p.preset));
    // Solo Manual no es una eleccion: sin presets de verdad no hay fila.
    if (!presets.some((p) => p.preset !== MANUAL_PRESET.preset)) return nothing;
    if (!presets.length) return nothing;
    return html`
      <div class="presets">
        ${presets.map(
          (p) => html`
            <button
              class="preset ${active === p.preset ? "active" : ""}"
              ?disabled=${this.isOff}
              title=${p.label}
              @click=${() => this._setPreset(p.preset)}
            >
              ${p.icon ? html`<ha-icon icon=${p.icon}></ha-icon>` : nothing}
              <span>${p.label}</span>
            </button>
          `
        )}
      </div>
    `;
  }

  private _renderModes(): TemplateResult {
    const modes = this.config.show_modes ?? ["off", "cool", "heat", "auto"];
    return html`
      <div class="modes">
        ${modes.map((m) => {
          const meta = MODE_META[m];
          if (!meta) return nothing;
          const isActive = this.modeState === meta.option;
          return html`
            <button
              class="mode ${isActive ? "active" : ""}"
              title=${meta.label}
              @click=${() => this._setMode(meta.option)}
            >
              <ha-icon icon=${meta.icon}></ha-icon>
            </button>
          `;
        })}
      </div>
    `;
  }

  // --- acciones ---
  private _toggleLg = (): void => {
    this._lgOpen = !this._lgOpen;
  };
  private _step(entityId: string, dir: number): void {
    const e = this.hass.states[entityId];
    if (!e) return;
    const step = Number(e.attributes.target_temp_step ?? 0.5);
    const cur = Number(e.attributes.temperature ?? e.attributes.min_temp ?? 20);
    const min = Number(e.attributes.min_temp ?? -Infinity);
    const max = Number(e.attributes.max_temp ?? Infinity);
    const next = Math.min(max, Math.max(min, cur + dir * step));
    this.hass.callService("climate", "set_temperature", {
      entity_id: entityId,
      temperature: Number(next.toFixed(1)),
    });
  }
  private _stepThermostat(dir: number): void {
    if (this.dialDisabled) return;
    const e = this.activeThermostat;
    if (!e) return;
    const step = Number(this.config.step ?? e.attributes.target_temp_step ?? 0.5);
    const cur =
      this._pendingTemp ?? Number(e.attributes.temperature ?? e.attributes.min_temp ?? 20);
    const min = Number(e.attributes.min_temp ?? -Infinity);
    const max = Number(e.attributes.max_temp ?? Infinity);
    this._setTarget(Number(Math.min(max, Math.max(min, cur + dir * step)).toFixed(1)));
  }

  /** El dial pone el objetivo tal cual; las temperaturas de los presets no se
   *  tocan. El generic_thermostat elige el preset solo: si el objetivo coincide
   *  con la temperatura de uno lo marca, y si no queda en "none" (Manual). */
  private _setTarget(temp: number): void {
    this._pendingTemp = temp;
    this._releaseSmartMode()
      .then(() =>
        this.hass.callService("climate", "set_temperature", {
          entity_id: this.activeThermostatId,
          temperature: this._pendingTemp ?? temp,
        })
      )
      .catch(() => {
        if (this._pendingTemp === temp) this._pendingTemp = null;
      });
  }

  /** Presets del YAML (o los de serie) con Manual al final si no esta. Manual
   *  lleva icono solo si los demas de su fila lo llevan (los de smart_presets van
   *  en la fila del calor inteligente y no cuentan), para no cambiar el alto. */
  private get presetList(): PresetItem[] {
    const list = this.config.presets ?? DEFAULT_PRESETS;
    if (list.some((p) => p.preset === MANUAL_PRESET.preset)) return list;
    const smartIds = this.smartPresetIds;
    const manual = list.some((p) => p.icon && !smartIds.includes(p.preset))
      ? MANUAL_PRESET
      : { label: MANUAL_PRESET.label, preset: MANUAL_PRESET.preset };
    return [...list, manual];
  }
  /** `which` null: el objetivo del LG (frio, auto, o sin water_heat_target).
   *  "heat"/"rest": el input_number de calor o de reposo; si es el que usa el LG
   *  ahora, tambien se le manda al LG para que se note al momento. */
  private async _stepWater(dir: number, which: "heat" | "rest" | null): Promise<void> {
    const t = this.waterTargets;
    if (!which || !t) {
      this._step(this.config.water_climate, dir);
      return;
    }
    const id = which === "heat" ? this.config.water_heat_target! : this.config.water_rest_target!;
    const helper = this.hass.states[id];
    const lg = this.hass.states[this.config.water_climate];
    const step = Number(helper?.attributes.step ?? 1);
    const min = Math.max(
      Number(helper?.attributes.min ?? -Infinity),
      Number(lg?.attributes.min_temp ?? -Infinity)
    );
    // El reposo nunca por encima del de calor (la automatizacion lo recorta igual).
    const max = Math.min(
      Number(helper?.attributes.max ?? Infinity),
      Number(lg?.attributes.max_temp ?? Infinity),
      which === "rest" ? t.heat : Infinity
    );
    const cur = which === "heat" ? t.heat : t.rest ?? t.heat;
    const next = Number(Math.min(max, Math.max(min, cur + dir * step)).toFixed(1));
    if (next === cur) return;
    await this.hass.callService("input_number", "set_value", { entity_id: id, value: next });
    const inUse = which === "heat" ? !t.resting : t.resting;
    if (inUse) {
      await this.hass.callService("climate", "set_temperature", {
        entity_id: this.config.water_climate,
        temperature: next,
      });
    }
  }
  private async _setPreset(preset: string): Promise<void> {
    if (this.isOff) return;
    this._pendingTemp = null;
    if (!this.smartPresetIds.includes(preset)) await this._releaseSmartMode();
    await this.hass.callService("climate", "set_preset_mode", {
      entity_id: this.activeThermostatId,
      preset_mode: preset,
    });
  }
  private _setMode(option: string): void {
    this.hass.callService("input_select", "select_option", {
      entity_id: this.config.mode_select,
      option,
    });
  }

  // --- arrastre del dial ---
  private _onPointerDown(e: PointerEvent): void {
    if (this.dialDisabled) return;
    const svgEl = this.renderRoot.querySelector("svg.dial") as SVGElement | null;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Hit-test geometrico (NO medimos la bolita con getBoundingClientRect: en
    // varios WebView de movil el filtro drop-shadow infla su caja y el "cerca
    // de la bolita" pasaba casi en cualquier punto del dial). Calculamos el
    // radio y el angulo del toque respecto al centro del SVG.
    const scale = rect.width / 200; // viewBox 0 0 200 200
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const ringR = ARC_R * scale;
    // 1) el toque debe caer sobre la banda del aro
    if (Math.abs(dist - ringR) > (ARC_W / 2 + 12) * scale) return;
    // 2) y junto a la bolita (tirador), no en cualquier punto del aro
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90; // 0 = arriba, horario
    if (ang < 0) ang += 360;
    let diff = Math.abs(ang - this._valueAngle);
    if (diff > 180) diff = 360 - diff;
    if (diff > 22) return; // margen angular de agarre
    e.preventDefault();
    this._dragging = true;
    this._dragPointerId = e.pointerId;
    try {
      svgEl.setPointerCapture(e.pointerId);
    } catch (_) {
      /* noop */
    }
    window.addEventListener("pointermove", this._boundMove);
    window.addEventListener("pointerup", this._boundUp);
    window.addEventListener("pointercancel", this._boundUp);
  }
  private _openMoreInfo(entityId?: string): void {
    if (!entityId || !this.hass?.states[entityId]) return;
    fireEvent(this, "hass-more-info", { entityId });
  }
  private _onPointerMove(e: PointerEvent): void {
    if (!this._dragging) return;
    // Ya hemos confirmado que el usuario agarro la bolita: bloqueamos el gesto
    // (con pan-y el navegador cederia el deslizamiento vertical al scroll) para
    // que el arrastre del dial funcione en cualquier direccion.
    if (e.cancelable) e.preventDefault();
    this._updateFromPointer(e);
  }
  private _onPointerUp(): void {
    if (!this._dragging) return;
    this._dragging = false;
    window.removeEventListener("pointermove", this._boundMove);
    window.removeEventListener("pointerup", this._boundUp);
    window.removeEventListener("pointercancel", this._boundUp);
    if (this._dragPointerId != null) {
      const svgEl = this.renderRoot.querySelector("svg.dial") as SVGElement | null;
      try {
        svgEl?.releasePointerCapture(this._dragPointerId);
      } catch (_) {
        /* noop */
      }
      this._dragPointerId = null;
    }
    const dropped = this._dragTemp;
    this._dragTemp = null;
    if (dropped != null) this._setTarget(dropped);
  }
  private _updateFromPointer(e: PointerEvent): void {
    const svg = this.renderRoot.querySelector("svg.dial") as SVGElement | null;
    const t = this.activeThermostat;
    if (!svg || !t) return;
    const rect = svg.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90; // 0 = arriba, horario
    if (angle < 0) angle += 360;

    let frac: number;
    if (angle >= ARC_START && angle <= 360) {
      frac = (angle - ARC_START) / ARC_SWEEP;
    } else if (angle >= 0 && angle <= 140) {
      frac = (angle + 360 - ARC_START) / ARC_SWEEP;
    } else {
      // zona muerta inferior: fijar al extremo mas cercano
      frac = angle - 140 < ARC_START - angle ? 1 : 0;
    }
    frac = Math.min(1, Math.max(0, frac));

    const min = Number(t.attributes.min_temp ?? 12);
    const max = Number(t.attributes.max_temp ?? 30);
    const step = Number(t.attributes.target_temp_step ?? 0.5);
    let temp = min + frac * (max - min);
    temp = Math.min(max, Math.max(min, Math.round(temp / step) * step));
    this._dragTemp = Number(temp.toFixed(2));
  }

  static styles = css`
    ha-card {
      padding: 12px 12px 16px;
      color: var(--primary-text-color);
    }
    .header {
      position: relative;
      text-align: center;
      padding: 4px 0 0;
      min-height: 28px;
    }
    .power {
      position: absolute;
      top: 0;
      left: 0;
      display: flex;
      align-items: center;
      gap: 2px;
      height: 32px;
      padding: 0 4px;
      border: none;
      background: transparent;
      color: var(--secondary-text-color);
      font-size: 0.9rem;
      cursor: pointer;
      font-variant-numeric: tabular-nums;
    }
    .power ha-icon {
      --mdc-icon-size: 16px;
    }
    .lock {
      position: absolute;
      top: 0;
      right: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: var(--secondary-text-color);
      cursor: pointer;
      opacity: 0.6;
    }
    .lock ha-icon {
      --mdc-icon-size: 20px;
    }
    .lock.on {
      color: var(--accent);
      background: var(--secondary-background-color, #2a2a2a);
      opacity: 1;
    }
    .title {
      font-size: 1.05rem;
      font-weight: 500;
      color: var(--secondary-text-color);
    }
    .warn {
      padding: 16px;
      color: var(--error-color, #db4437);
    }
    .warn.small {
      padding: 6px 12px;
      font-size: 0.85em;
    }

    /* DIAL */
    .dial-wrap {
      position: relative;
      width: 100%;
      max-width: 300px;
      margin: 4px auto 0;
      aspect-ratio: 1 / 1;
    }
    .dial {
      width: 100%;
      height: 100%;
      /* none: el gesto sobre el dial no lo roba el scroll del navegador, asi el
         arrastre de la bolita funciona en cualquier direccion en movil. El
         hit-test solo inicia el arrastre al agarrar la bolita; el resto de la
         tarjeta sigue desplazandose con normalidad. */
      touch-action: none;
      cursor: default;
    }
    .dial.off {
      cursor: default;
    }
    .track {
      fill: none;
      stroke: var(--divider-color, #38393d);
      stroke-width: 18;
      stroke-linecap: round;
    }
    .glow {
      fill: none;
      stroke-width: 18;
      stroke-linecap: round;
      opacity: 0.45;
      filter: blur(6px);
    }
    .value {
      fill: none;
      stroke-width: 18;
      stroke-linecap: round;
    }
    .curdot {
      opacity: 0.95;
    }
    .handle {
      fill: #fff;
      stroke-width: 3;
      cursor: grab;
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.5));
    }
    .dial-center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      /* dejar pasar el puntero al aro SVG para poder arrastrar */
      pointer-events: none;
    }
    .preset-name {
      font-size: 1.05rem;
      color: var(--accent);
      font-weight: 600;
      margin-bottom: 2px;
    }
    .target {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      line-height: 1;
    }
    .target .int {
      font-size: 3.6rem;
      font-weight: 300;
      letter-spacing: -1px;
    }
    .target .frac {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-top: 8px;
      margin-left: 2px;
    }
    .target .unit {
      font-size: 1.05rem;
      font-weight: 400;
      color: var(--secondary-text-color);
    }
    .target .dec {
      font-size: 1.7rem;
      font-weight: 300;
    }
    .current {
      font-size: 0.95rem;
      color: var(--accent);
      display: flex;
      align-items: center;
      gap: 3px;
      margin-top: 2px;
    }
    .current ha-icon {
      --mdc-icon-size: 16px;
    }
    .clickable {
      cursor: pointer;
    }
    .current.clickable {
      pointer-events: auto;
      border-radius: 6px;
      padding: 1px 6px;
    }
    .current.clickable:hover,
    .value-num.clickable:hover {
      opacity: 0.7;
    }
    .adjust {
      display: flex;
      gap: 24px;
      margin-top: 8px;
      /* reactivar el puntero solo en los botones +/- */
      pointer-events: auto;
    }
    button.round {
      border: 2px solid var(--divider-color, #46494d);
      border-radius: 50%;
      width: 44px;
      height: 44px;
      cursor: pointer;
      background: transparent;
      color: var(--primary-text-color);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    button.round ha-icon {
      --mdc-icon-size: 22px;
    }
    button.round.sm {
      width: 30px;
      height: 30px;
      border-width: 2px;
    }
    button.round:disabled {
      opacity: 0.35;
      cursor: default;
    }

    /* SECCION LG */
    .section {
      margin-top: 10px;
      border-top: 1px solid var(--divider-color, #3a3a3a);
      padding-top: 10px;
    }
    .section-toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-height: 32px;
      padding: 0;
      border: none;
      background: transparent;
      font: inherit;
      font-size: 0.85rem;
      color: var(--secondary-text-color);
      cursor: pointer;
      text-align: left;
    }
    .section-toggle > ha-icon {
      --mdc-icon-size: 18px;
    }
    .section-label {
      flex: 1;
      font-variant-numeric: tabular-nums;
    }
    .section-toggle .status {
      opacity: 0.45;
    }
    .section-toggle .status.on {
      color: var(--accent);
      opacity: 1;
    }
    .section-toggle .chevron {
      transition: transform 0.2s ease;
    }
    .section.open .section-toggle .chevron {
      transform: rotate(180deg);
    }
    .section.open .section-toggle {
      margin-bottom: 4px;
    }

    /* VISTA APAGADA */
    ha-card.compact {
      padding: 12px;
    }
    .off-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 0 4px;
    }
    .off-icon {
      --mdc-icon-size: 22px;
      color: var(--secondary-text-color);
      background: var(--secondary-background-color, #2a2a2a);
      border-radius: 50%;
      padding: 9px;
    }
    .off-text {
      flex: 1;
      display: flex;
      flex-direction: column;
      line-height: 1.25;
    }
    .off-text .title {
      color: var(--primary-text-color);
    }
    .off-state {
      font-size: 0.85rem;
      color: var(--secondary-text-color);
    }
    .off-current {
      display: flex;
      align-items: center;
      gap: 3px;
      font-size: 1.05rem;
      font-variant-numeric: tabular-nums;
    }
    .off-current ha-icon {
      --mdc-icon-size: 18px;
      color: var(--secondary-text-color);
    }
    .off-current:hover {
      opacity: 0.7;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 0;
    }
    .label {
      font-size: 0.9rem;
    }
    .row.dim .label,
    .row.dim .value-num {
      color: var(--secondary-text-color);
    }
    .row-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .value-num {
      min-width: 56px;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      padding: 2px 8px;
      border-radius: 12px;
      background: var(--secondary-background-color, #2a2a2a);
      color: var(--secondary-text-color);
    }
    .chip ha-icon {
      --mdc-icon-size: 15px;
    }
    .chip.on {
      background: var(--accent);
      color: #fff;
    }
    .chip.dim {
      opacity: 0.45;
    }
    .smart-row .row-right {
      gap: 6px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    /* PRESETS */
    .presets {
      display: flex;
      gap: 6px;
      margin: 8px 0 4px;
      flex-wrap: wrap;
    }
    .preset {
      flex: 1 1 0;
      min-width: 56px;
      border: 1px solid var(--divider-color, #3a3a3a);
      border-radius: 10px;
      background: transparent;
      color: var(--primary-text-color);
      padding: 6px 4px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      font-size: 0.72rem;
    }
    .preset ha-icon {
      --mdc-icon-size: 20px;
    }
    .preset.active {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }
    .preset:disabled {
      opacity: 0.35;
      cursor: default;
    }

    /* MODOS */
    .modes {
      display: flex;
      gap: 6px;
      margin-top: 10px;
      background: var(--secondary-background-color, #2a2a2a);
      border-radius: 14px;
      padding: 4px;
    }
    .mode {
      flex: 1;
      border: none;
      background: transparent;
      color: var(--secondary-text-color);
      padding: 8px;
      border-radius: 10px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .mode.active {
      background: var(--accent);
      color: #fff;
    }
  `;
}

// Tipado del registro global usado por HACS / hui-card-picker
declare global {
  interface HTMLElementTagNameMap {
    "aerothermal-temperature-control": AerothermalCard;
  }
}
export type { LovelaceCardConfig };
