import { LovelaceCardConfig } from "custom-card-helpers";

export interface PresetItem {
  /** Etiqueta visible en la tarjeta (ej. "Confort"). */
  label: string;
  /** preset_mode nativo del climate (ej. "comfort"). */
  preset: string;
  /** Icono opcional mdi. */
  icon?: string;
}

export interface AerothermalCardConfig extends LovelaceCardConfig {
  type: string;
  name?: string;
  /** input_select que actua de modo maestro (off/calor/frio). */
  mode_select: string;
  /** generic_thermostat de calor. */
  thermostat_heat: string;
  /** generic_thermostat de frio. */
  thermostat_cool: string;
  /** climate del motor LG (objetivo agua + impulsion/inercia). */
  water_climate: string;
  /** input_number con el objetivo del agua en calor (el que el LG recupera al
   *  arrancar la bomba). Si se define y en calor el LG tiene otro objetivo
   *  (reposo), la tarjeta muestra y ajusta este, no el del LG. */
  water_heat_target?: string;
  /** input_number con el objetivo del agua en reposo (calor con la bomba
   *  parada). Con water_heat_target, en calor sale una segunda fila para
   *  ajustarlo; la del objetivo que usa ahora el LG va resaltada. */
  water_rest_target?: string;
  /** sensor de temperatura de la zona; si se define, el dial muestra su valor
   *  directamente (mas fiable que current_temperature del termostato). */
  current_sensor?: string;
  /** rele de la bomba de impulsion (opcional, solo indicador). */
  pump_switch?: string;
  /** sensor de potencia de la aerotermia (W). Si se define, el motor cuenta como
   *  activo con un consumo >= water_power_on, la cabecera muestra el consumo total
   *  y el desplegable del motor el de la aerotermia. */
  water_power?: string;
  /** umbral en W para el motor activo (300 por defecto). */
  water_power_on?: number;
  /** sensor de potencia de la bomba del suelo (W): suma en la cabecera y sale en
   *  la fila «Bomba suelo» del desplegable. */
  pump_power?: string;
  /** sensor de inercia; vacio = usa current_temperature del LG. */
  inertia_sensor?: string;
  /** input_boolean que bloquea los modos automaticos: encendido, las
   *  automatizaciones no tocan los presets. Se muestra como candado. */
  lock_entity?: string;
  /** automatizaciones de los modos automaticos (horario en calor, vacaciones
   *  en calor y frio). En calor y frio, el desplegable del motor muestra un
   *  interruptor que las enciende o apaga todas a la vez. */
  auto_mode_automations?: string[];
  /** input_boolean del calor inteligente (paquete aerotermia_calor_inteligente.yaml de Paneles): en calor, el
   *  desplegable del motor muestra un interruptor que lo enciende o apaga y la cabecera un icono cuando esta
   *  encendido. Con esta opcion no se muestra la fila de `auto_mode_automations`. */
  smart_mode_entity?: string;
  /** etiqueta del interruptor del calor inteligente («Calor inteligente» por defecto). */
  smart_mode_label?: string;
  /** presets que elige el calor inteligente (p. ej. home, sleep, activity): salen como indicadores en la fila del
   *  interruptor y no en la fila de presets, que queda para los que se eligen a mano. */
  smart_presets?: string[];
  /** salto de los botones + y - del dial en °C; vacio = target_temp_step
   *  del termostato (0,5 si no lo declara). El arrastre no cambia. */
  step?: number;
  /** presets visibles. */
  presets?: PresetItem[];
  /** modos visibles: subconjunto de off|cool|heat. */
  show_modes?: string[];
}

/** Valores del input_select.aerotermia_modo. */
export const MODE_OPTION = {
  off: "off",
  cool: "frio",
  heat: "calor",
  /** El motor LG decide calor o frio por su cuenta. El suelo no lo gobierna
   *  ningun termostato: circula de forma continua con cortes de seguridad,
   *  porque el LG no expone hvac_action y HA no puede saber el sentido. */
  auto: "auto",
} as const;
