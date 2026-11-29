/** Consumo de la aerotermia y de la bomba del suelo (v1.14.0). */

/** Umbral por defecto de `water_power_on`: por debajo, el LG esta en reposo o solo
 *  mueve el agua con su bomba interna (100-200 W); por encima trabaja el compresor. */
export const DEFAULT_WATER_POWER_ON = 300;

/** Vatios de un estado de HA, o null si no es un numero. */
export function wattsOf(state: string | undefined): number | null {
  if (state == null || state === "") return null;
  const n = Number(state);
  return Number.isFinite(n) ? n : null;
}

/** "64 W" por debajo de 1 kW; "1,85 kW" desde 1 kW. */
export function formatPower(w: number): string {
  if (Math.abs(w) < 1000) return `${Math.round(w)} W`;
  return `${(w / 1000).toFixed(2).replace(".", ",")} kW`;
}

/** Suma de los consumos que se conocen; null si no se conoce ninguno. */
export function totalPower(...watts: (number | null)[]): number | null {
  const known = watts.filter((w): w is number => w !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

/** Motor activo: con sensor de potencia, consumo >= umbral (el LG no da hvac_action
 *  y su estado es «heat» tambien en reposo); sin el, hvac_action heating/cooling. */
export function motorActive(
  hvacAction: string | undefined,
  watts: number | null,
  threshold: number = DEFAULT_WATER_POWER_ON
): boolean {
  if (watts !== null) return watts >= threshold;
  return hvacAction === "heating" || hvacAction === "cooling";
}
