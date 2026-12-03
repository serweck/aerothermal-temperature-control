import { LitElement, html, css, TemplateResult, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { HomeAssistant, fireEvent, LovelaceCardEditor } from "custom-card-helpers";
import { AerothermalCardConfig } from "./types";
import { EDITOR_TAG } from "./const";

const SCHEMA = [
  { name: "name", selector: { text: {} } },
  {
    name: "mode_select",
    required: true,
    selector: { entity: { domain: "input_select" } },
  },
  {
    name: "thermostat_heat",
    required: true,
    selector: { entity: { domain: "climate" } },
  },
  {
    name: "thermostat_cool",
    required: true,
    selector: { entity: { domain: "climate" } },
  },
  {
    name: "water_climate",
    required: true,
    selector: { entity: { domain: "climate" } },
  },
  { name: "water_heat_target", selector: { entity: { domain: "input_number" } } },
  { name: "water_rest_target", selector: { entity: { domain: "input_number" } } },
  { name: "current_sensor", selector: { entity: { domain: "sensor" } } },
  {
    name: "step",
    selector: {
      number: { min: 0.1, max: 5, step: 0.1, mode: "box", unit_of_measurement: "°C" },
    },
  },
  { name: "pump_switch", selector: { entity: { domain: "switch" } } },
  { name: "pump_power", selector: { entity: { domain: "sensor" } } },
  { name: "water_power", selector: { entity: { domain: "sensor" } } },
  { name: "water_power_on", selector: { number: { min: 0, max: 3000, step: 10, unit_of_measurement: "W", mode: "box" } } },
  { name: "inertia_sensor", selector: { entity: { domain: "sensor" } } },
  { name: "lock_entity", selector: { entity: { domain: "input_boolean" } } },
  {
    name: "auto_mode_automations",
    selector: { entity: { domain: "automation", multiple: true } },
  },
  { name: "smart_mode_entity", selector: { entity: { domain: "input_boolean" } } },
  { name: "smart_mode_label", selector: { text: {} } },
  { name: "smart_presets", selector: { text: { multiple: true } } },
];

const LABELS: Record<string, string> = {
  name: "Nombre",
  mode_select: "input_select de modo (off/calor/frio)",
  thermostat_heat: "Termostato CALOR (generic_thermostat)",
  thermostat_cool: "Termostato FRIO (generic_thermostat)",
  water_climate: "Climate del motor LG",
  water_heat_target: "Objetivo del agua en calor (input_number, opcional)",
  water_rest_target: "Objetivo del agua en reposo (input_number, opcional; con el de calor)",
  current_sensor: "Sensor temperatura zona (real, opcional)",
  step: "Salto de los botones + y - del dial (°C, opcional)",
  pump_switch: "Rele de la bomba (opcional)",
  pump_power: "Potencia de la bomba del suelo, W (opcional)",
  water_power: "Potencia de la aerotermia, W (opcional)",
  water_power_on: "Motor activo desde (W, 300 por defecto)",
  inertia_sensor: "Sensor de inercia (opcional)",
  lock_entity: "Bloqueo de los modos automaticos (input_boolean, opcional)",
  auto_mode_automations: "Automatizaciones de los modos automaticos (calor y frio, opcional)",
  smart_mode_entity: "Calor inteligente (input_boolean, opcional; sustituye a los modos automaticos)",
  smart_mode_label: "Etiqueta del calor inteligente (opcional)",
  smart_presets: "Presets del calor inteligente (indicadores junto al interruptor)",
};

@customElement(EDITOR_TAG)
export class AerothermalCardEditor extends LitElement implements LovelaceCardEditor {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @state() private _config!: AerothermalCardConfig;

  public setConfig(config: AerothermalCardConfig): void {
    this._config = config;
  }

  private _computeLabel = (schema: { name: string }): string =>
    LABELS[schema.name] ?? schema.name;

  protected render(): TemplateResult | typeof nothing {
    if (!this.hass || !this._config) {
      return nothing;
    }
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${this._config}
        .schema=${SCHEMA}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>
      <p class="hint">
        Los <b>presets</b> y <b>show_modes</b> se configuran en YAML (ver README).
      </p>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = ev.detail.value as AerothermalCardConfig;
    fireEvent(this, "config-changed", { config });
  }

  static styles = css`
    .hint {
      color: var(--secondary-text-color);
      font-size: 0.85em;
      margin-top: 8px;
    }
  `;
}
