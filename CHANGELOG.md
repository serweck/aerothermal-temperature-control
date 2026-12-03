# Changelog

Todas las versiones notables de este proyecto se documentan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/) y
[SemVer](https://semver.org/lang/es/).

## [1.16.1] - 2026-12-03

### Corregido
- El botón **Manual** ya no lleva icono cuando solo los presets de `smart_presets` tienen icono: esos van en la fila
  del calor inteligente y no cuentan para la fila de presets.

## [1.16.0] - 2026-12-03

### Cambiado
- **Presets del calor inteligente junto a su interruptor** (`smart_presets`, p. ej. `[home, sleep, activity]`): salen
  como indicadores en la fila «Calor inteligente» (resaltado el que esta puesto) y la fila de presets queda para los
  que se eligen a mano (Fuera, Confort, Eco, Manual).
- **Elegir a mano apaga el calor inteligente:** con el interruptor encendido, pulsar un preset propio o mover el dial
  lo apaga primero y despues aplica lo elegido (si no, en el siguiente cambio de periodo volvia a Valle, Mantener o Sol).

## [1.15.0] - 2026-12-03

### Anadido
- **Interruptor del calor inteligente** (`smart_mode_entity`, un `input_boolean`; etiqueta en `smart_mode_label`,
  «Calor inteligente» por defecto; tambien en el editor visual). En calor, el desplegable del motor muestra ese
  interruptor en lugar de «Modos automáticos» y la cabecera un icono de placa solar cuando esta encendido. Lo usa el
  paquete `aerotermia_calor_inteligente.yaml` de Paneles (presets Valle, Mantener y Sol). Sin la opcion, todo igual.

## [1.14.0] - 2026-11-29

### Anadido
- **Consumo en la tarjeta**, como en la del jacuzzi: `water_power` (potencia de la aerotermia) y `pump_power` (de la
  bomba del suelo), opcionales y tambien en el editor visual. La cabecera muestra la suma de los dos (`64 W`,
  `1,85 kW`) y al tocarla abre el historico; al desplegar «Motor / Impulsión» sale cada uno por separado.

### Corregido
- **El motor salia siempre «en reposo»** con el LG trabajando: el LG no da `hvac_action` y su estado es `heat` tambien
  parado. Con `water_power`, el motor cuenta como activo con un consumo de 300 W o mas (`water_power_on`); por debajo
  el LG esta en reposo o solo mueve el agua con su bomba interna (100-200 W).

## [1.13.0] - 2026-11-19

### Cambiado
- **Dos objetivos del agua en calor:** «Objetivo agua» (`water_heat_target`) y «Objetivo en reposo»
  (`water_rest_target`, opcion nueva, tambien en el editor visual), cada uno con su `+`/`−`. El que
  usa el LG en ese momento va resaltado y el otro en gris. Cada fila cambia solo su `input_number`;
  si es el que esta usando el LG, tambien se lo manda al LG. El reposo no puede pasar del de calor.
  En frio y auto sigue una sola fila que ajusta el LG. Sustituye al «en reposo a X °C» de la 1.12.0.

## [1.12.0] - 2026-11-19

### Anadido
- **Objetivo del agua en reposo** (`water_heat_target`, opcional; tambien en el editor visual). En
  calor con la bomba del suelo parada, el LG baja al objetivo de reposo (paquete
  `aerotermia_reposo.yaml` de Paneles). Ahora la tarjeta muestra y ajusta ahi el objetivo de calor
  (`input_number.aerotermia_objetivo_agua_calor`), con un «en reposo a 25 °C» debajo; el LG sigue en
  reposo y sube a ese objetivo cuando arranca la bomba. Antes `+`/`−` cambiaban el objetivo del LG
  partiendo del de reposo (25 → 24) y la automatizacion I guardaba ese 24 como objetivo de calor.

## [1.11.1] - 2026-11-19

### Corregido
- **Manual con icono hacia mas alta la fila de presets** cuando los del YAML no llevan icono. El
  Manual que anade la tarjeta solo lleva icono si los demas presets lo llevan.

## [1.11.0] - 2026-11-19

### Anadido
- **Preset Manual.** Junto a Fuera/Confort/Eco sale un boton **Manual** (`preset_mode: none` del
  `generic_thermostat`). Si el YAML de `presets` no lo lista, la tarjeta lo anade al final; para
  cambiarle etiqueta o icono, ponlo en el YAML con `preset: none`.

### Cambiado
- **El dial ya no cambia la temperatura de los presets.** Mover el dial pone ese objetivo tal cual:
  si coincide con la temperatura de un preset se marca ese preset, y si no, Manual (lo decide el
  propio `generic_thermostat`). Las temperaturas de los presets se cambian en Ajustes → Ayudantes →
  el termostato → Opciones. Sustituye a lo de la v1.6.0.
- **Los modos automaticos respetan Manual** (automatizacion E en `ha-config/`): con el termostato de
  calor en Manual, el horario de confort y eco no lo pisa hasta que se elija un preset. Un cambio
  de modo a calor o el fin de las vacaciones si aplican el horario; las vacaciones (H) actuan igual.

### Corregido
- **Subir la temperatura con un preset marcado volvia al valor anterior al refrescar.** La v1.6.0
  guardaba el valor en el preset, pero el termostato se recargaba recuperando el objetivo viejo y
  volver a poner el mismo preset no hace nada en `generic_thermostat`. Desaparece con el cambio de
  arriba.

## [1.10.0] - 2026-10-25

### Anadido
- **Salto configurable de los botones `+`/`−` del dial** (`step`, en °C; tambien en el editor visual).
  Sin definir, se usa el `target_temp_step` del termostato, como hasta ahora. El arrastre no cambia.
- **Objetivo del agua por modo** (automatizacion I en `ha-config/`, en el servidor). El LG tiene un
  solo objetivo de agua; ahora calor y frio guardan cada uno el suyo
  (`input_number.aerotermia_objetivo_agua_calor` / `_frio`) y al volver a un modo se le devuelve el
  suyo al LG. Funciona tambien si el modo se cambia desde el panel del LG.

## [1.9.0] - 2026-10-17

### Cambiado
- **El interruptor de los modos automaticos sale tambien en frio.** Ahora incluye la automatizacion
  de vacaciones, que actua en calor y en frio. En off y auto sigue sin salir.

## [1.8.0] - 2026-10-17

### Cambiado
- **Los presets pasan al desplegable del motor**, en calor, frio y auto. Normalmente los cambian las
  automatizaciones, asi que no hace falta tenerlos siempre a la vista. Dentro van encima del
  interruptor de los modos automaticos.
- **Plegado, el icono del preset puesto** (el del YAML de `presets`) aparece en la linea resumen,
  junto a los del motor, la bomba y los modos automaticos.

## [1.7.0] - 2026-10-17

### Anadido
- **Interruptor de los modos automaticos en el desplegable del motor** (`auto_mode_automations`, una
  lista de automatizaciones). Solo en calor, que es donde actuan: una fila «Modos automaticos» con un
  interruptor que las enciende o apaga todas a la vez (la de los presets y la que aprende el ritmo).
  Con el bloque plegado, un icono de calendario en la linea resumen dice si estan activadas.

## [1.6.0] - 2026-10-17

### Anadido
- **Candado de los modos automaticos** (`lock_entity`, un `input_boolean`). Arriba a la derecha de la
  tarjeta: cerrado, las automatizaciones de modos automaticos no cambian el preset. Sustituye a la
  baldosa suelta «Bloquear Termostato» de los paneles.

### Cambiado
- **Ajustar la temperatura con un preset activo la guarda en el preset.** Con `comfort`, `eco` o
  `away` marcado, los botones `+`/`-` y el arrastre del dial guardan el valor como nueva temperatura
  de ese preset (opciones del `generic_thermostat`) y el preset sigue marcado. Antes HA dejaba el
  preset en `none` y la siguiente vez que se aplicaba volvia a su temperatura configurada. Asi las
  automatizaciones, que solo cambian el preset, respetan lo que se ajusto.

  Cada guardado recarga el termostato, asi que la tarjeta espera 1,2 s sin pulsaciones antes de
  guardar. Necesita un usuario administrador; si no lo es, hace un `set_temperature` normal.

## [1.5.0] - 2026-10-17

### Cambiado
- **Vista reducida cuando esta apagada.** Con el modo en `off` la tarjeta ya no pinta el dial, el
  bloque del motor ni los presets: queda una sola fila (icono, nombre, «Apagado» y temperatura
  actual, que sigue abriendo el historico) y la barra de modos para volver a encenderla.
- **Bloque «Motor / Impulsion (LG)» plegable.** Encendida, el bloque se resume en una linea
  —`Agua 35° · Impulsion 33,5°` con los iconos del motor y de la bomba en color cuando estan en
  marcha— y al tocarla se despliega con el objetivo de agua (+/-), la impulsion y la bomba, como
  los ajustes de la tarjeta del jacuzzi. Arranca plegado.

## [1.4.6] - 2026-09-11

### Anadido
- **Cuarto modo: `auto`.** El motor LG admite un modo `auto` en el que decide el mismo si calienta o
  enfria. Hasta ahora la tarjeta no sabia representarlo: solo conocia `off`, `calor` y `frio`, asi
  que si la maquina entraba en `auto` la tarjeta se quedaba como estuviera, sin reflejarlo.

  Ahora `auto` es una opcion mas del `input_select` y de la tarjeta, con su icono
  (`mdi:autorenew`), su etiqueta y su color verde, distinto del azul de frio y del naranja de calor.

### Cambiado
- **En `auto` el dial se deshabilita**, igual que apagado: aro sin colorear, objetivo en `--`,
  botones `+`/`-` inactivos y sin arrastre. No es una limitacion cosmetica sino la realidad del
  sistema: en `auto` no manda ningun `generic_thermostat` —los dos quedan apagados para no pelearse
  por el rele compartido— asi que no hay temperatura objetivo que ajustar. Del suelo se encarga una
  automatizacion que lo hace circular de forma continua con cortes de seguridad.
- **Los presets si se pueden tocar en `auto`.** Ojo con lo que hacen: como los termostatos estan
  apagados, cambiar el preset **no mueve nada en ese momento**; solo deja fijada la temperatura
  objetivo para cuando se salga de `auto`.

### Notas de instalacion
- Requiere anadir `auto` a las opciones del `input_select` de modo, y las automatizaciones
  correspondientes. Ver `ha-config/` y `docs/superpowers/specs/`.
- Si la tarjeta tiene `show_modes` escrito a mano en el YAML del dashboard, hay que anadir `auto`
  a esa lista; el valor por defecto ya lo incluye.

## [1.4.5] - 2026-09-11

### Corregido
- **La tarjeta pintaba presets que el termostato no soporta.** `DEFAULT_PRESETS` declara cinco
  (Fuera, Confort, Eco, En Casa, Dormir), pero un `generic_thermostat` solo expone en
  `preset_modes` aquellos para los que hay temperatura configurada. En la instalacion de
  referencia son tres (`away`, `comfort`, `eco`), asi que **"En Casa" y "Dormir" eran botones
  muertos**: al pulsarlos, `climate.set_preset_mode` falla porque el preset no existe en la
  entidad. Ahora `_renderPresets` filtra la lista configurada por el `preset_modes` del termostato
  **activo**, de modo que el YAML sigue mandando en etiqueta, icono y orden, y el climate manda en
  cuales existen. Si el atributo no esta presente (entidad sin cargar o no disponible) no se pinta
  ninguno, para no ofrecer nunca un boton que no se pueda pulsar.

## [1.4.4] - 2026-06-20

### Corregido
- **Móvil: se podía cambiar la temperatura tocando casi en cualquier punto del dial**, no solo en
  la bolita. Causa: el hit-test medía la bolita con `getBoundingClientRect`, pero el filtro
  `drop-shadow` infla esa caja en varios WebView de Android, así que el "cerca de la bolita" pasaba
  casi siempre. Ahora el hit-test es **geométrico** (radio + ángulo del toque respecto al centro
  del SVG), independiente de la caja del elemento filtrado.
- **Arrastre errático en móvil**: se usa `setPointerCapture` y el dial vuelve a `touch-action: none`
  (revierte el `pan-y` de 1.4.3, que dejaba que el navegador robara el gesto). El resto de la
  tarjeta sigue desplazándose con normalidad.

## [1.4.3] - 2026-06-18

### Cambiado
- El dial usaba `touch-action: pan-y` para permitir el scroll de la página sobre él (revertido
  en 1.4.4 por causar arrastre errático en móvil).

## [1.4.2] - 2026-06-18

### Cambiado
- El **arco coloreado** ahora ocupa solo el tramo entre la **temperatura actual** (punto) y el
  **objetivo** (bolita), simbolizando lo que falta para alcanzar el objetivo. Antes seguía hasta
  el final del aro.

## [1.4.1] - 2026-06-18

### Cambiado
- El cambio de temperatura ahora **solo se activa al agarrar la bolita (tirador)**, no en el resto
  del aro. Pulsar en cualquier otro punto del dial ya no modifica nada.

## [1.4.0] - 2026-06-18

### Añadido
- Click en la **temperatura real** del dial y en la **impulsión/inercia** del bloque LG abre el
  **histórico** (more-info) del sensor correspondiente.

### Cambiado
- El dial **solo cambia la temperatura al pulsar/arrastrar sobre el aro**, no en el centro del
  círculo (evita cambios accidentales al tocar el número).

## [1.3.0] - 2026-06-18

### Añadido
- Opción **`current_sensor`**: lee la temperatura real del dial directamente del sensor de la
  zona en vez del `current_temperature` del termostato (que puede quedarse congelado). Resuelve
  que la temperatura real no se actualizara aunque el sensor sí cambiara. Disponible en el editor.

## [1.2.3] - 2026-06-18

### Cambiado
- Punto de temperatura actual: de negro a un **tono más oscuro del acento**
  (azul oscuro en frío / naranja oscuro en calor), como el termostato nativo.

## [1.2.2] - 2026-06-18

### Cambiado
- Tirador (bola) más pequeño (r 12 → 8).
- Punto de temperatura actual ahora **negro** (antes blanco).

## [1.2.1] - 2026-06-18

### Corregido
- **No se veían el aro de color, el degradado, el tirador ni el punto de temperatura actual**
  (solo el track gris). Causa: los fragmentos SVG interpolados (aro, tirador, punto y los
  `<stop>` del degradado) se construían con el tag `html` de lit, que los crea en namespace
  HTML y no se pintan dentro del `<svg>`. Ahora usan el tag `svg` de lit (namespace correcto).

## [1.2.0] - 2026-06-18

### Cambiado
- Dial rediseñado para **igualar al termostato nativo** de HA: aro más grueso y grande,
  hueco inferior más pequeño, **degradado** de color en el aro, relleno desde el tirador,
  glow difuminado, tirador blanco con sombra y **punto de temperatura actual** sobre el aro.
- **Número estilo nativo**: entero grande + `°C` pequeño arriba + decimal con coma (`,0`).
- **Botones +/−** circulares con borde (transparentes), tamaño nativo.
- Etiqueta de modo y temperatura actual en color de acento.

## [1.1.2] - 2026-06-18

### Corregido
- **El dial no se podía arrastrar**: el overlay central (`.dial-center`) capturaba el puntero e
  impedía que llegara al aro SVG. Ahora `pointer-events: none` en el overlay (y `auto` solo en los
  botones +/−), de modo que el arrastre funciona en todo el aro.
- **Color del aro**: se aplica directo (`stroke` inline) en lugar de depender de la variable CSS
  heredada, para que el aro y el tirador se vean siempre coloreados. Tirador algo más grande.

## [1.1.1] - 2026-06-18

### Cambiado
- Color de calor a **naranja nativo** de HA (`--state-climate-heat-color`) y frío a azul nativo
  (`--state-climate-cool-color`), en lugar del rojo, para alinearse con el termostato nativo.

## [1.1.0] - 2026-06-18

### Añadido
- **Dial arrastrable**: ajusta la temperatura objetivo arrastrando sobre el aro (ratón y táctil),
  como el termostato nativo. Se confirma al soltar (`climate.set_temperature`).

### Cambiado
- Color del aro y del **botón de modo activo / presets**: **azul** en frío y **rojo** en calor
  (la variable `--accent` ahora se hereda desde `ha-card`).

## [1.0.0] - 2026-06-18

### Añadido
- Custom card LitElement + TypeScript (`src/`) con build de rollup a `dist/`.
- Editor visual (`ha-form`) para los entity_id principales.
- Dial circular (SVG) + presets (Fuera/Confort/Eco/En Casa/Dormir) + modos (off/frío/calor).
- Bloque del motor LG: objetivo de agua editable + impulsión/inercia (lectura) e indicadores.
- Backend HA: dos `generic_thermostat` (calor/frío) compartiendo relé y sensor + `input_select` de modo.
- Automatizaciones: conmutación de modo con sincronía al LG y exclusión del relé, y seguridad (motor off → bomba off).
- Documentación: `README.md`, `GUIA-IMPLEMENTACION.md`, `PROMPT.md`.
- Soporte HACS (`hacs.json`) y licencia MIT.
