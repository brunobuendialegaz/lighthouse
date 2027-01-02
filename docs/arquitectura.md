# Arquitectura de Lighthouse

> Propuesta, pendiente de aprobar. De todo esto solo existe la app con el diseño aprobado y datos de ejemplo en `mobile/`, que se trasladará a `apps/mobile`; el resto es diseño.

## Qué hace

1. Avisar cuando un hilo de T3 Code **te está esperando** o **ha terminado de verdad**, sin falsas alarmas.
2. Mostrar CPU, RAM, disco y temperatura de dos PC Linux (Omarchy, el principal, y CachyOS).
3. Estar encendido y avisar solo mientras llegan datos del PC principal (los sensores de Omarchy); sin ellos, apagarse (o quedarse en negro, según la decisión pendiente), sin desbloquear.
4. Solo leer: desde el panel no se controla ningún equipo.
5. Mostrar siempre, en pequeño, la cuota de sesión de Claude, OpenCode y Antigravity.

## Componentes

Todo es TypeScript. Monorepo con npm workspaces: `apps/agent`, `apps/mobile` y `packages/contracts`.

```mermaid
flowchart TB
  subgraph PC1["Omarchy (principal)"]
    F1["T3 Code y sensores"] -->|"solo lectura"| A1["Agente NestJS"]
  end
  subgraph PC2["CachyOS"]
    F2["T3 Code y sensores"] -->|"solo lectura"| A2["Agente NestJS"]
  end
  A1 -->|"Tailscale + token"| M["App Expo en el móvil"]
  A2 -->|"Tailscale + token"| M
  C["packages/contracts (Zod)"] -.-> A1
  C -.-> A2
  C -.-> M
```

| Pieza | Qué hace | Tecnología |
|---|---|---|
| [Contratos](modulos/contratos.md) (`packages/contracts`) | Define y valida el contrato HTTP entre agentes y app | Zod y TypeScript |
| [Agente](modulos/agente.md) (`apps/agent`), uno por PC | Pregunta a T3 en local, lee los sensores y devuelve un resumen mínimo | NestJS 12, servicio de usuario |
| [App](modulos/app.md) (`apps/mobile`) | Junta los resúmenes, decide cuándo avisar, pinta y controla la pantalla | React Native con Expo SDK 58, TanStack Query |

No hay servidor central ni nube.

**Por qué un agente en medio:** el móvil no guarda ningún acceso a T3, solo un token de Lighthouse. Si se pierde, con ese token solo se ve el resumen, no las conversaciones.

## De dónde salen los hilos

| Opción | Valoración |
|---|---|
| **API de T3** (`GET /api/orchestration/shell`) con token de solo lectura | **Elegida.** Es la que usan los clientes de T3 y ya trae calculado qué está pendiente; admite `?omitOlderSettled=1&omitIdleSubagents=1`. Los nombres de campo y la regla de aviso están vistos en el código de T3 0.1.15, sin probar con respuesta real (fase 0). |
| Leer su base de datos SQLite | Reserva. Obliga a copiar lógica interna que cambia entre versiones. |
| `t3 thread list --json` | Descartada: es por proyecto y tarda más de un segundo cada vez. |
| Avisos de la app oficial (T3 Connect) | No sirve para el panel, aunque cubre el móvil principal. |

## Flujo de datos

La app pide `GET /v1/snapshot` a cada agente cada 3 segundos. El agente lee T3 y los sensores en paralelo y responde en menos de 1 s o falla.

```json
{
  "schemaVersion": 1,
  "host": "cachyos",
  "collectedAt": 1798700000000,
  "t3Status": "ok",
  "skippedThreads": 0,
  "metrics": {
    "cpuPercent": 24,
    "ramUsedGb": 12.4,
    "ramTotalGb": 32,
    "diskPercent": 61,
    "tempC": 58
  },
  "quotas": [
    { "provider": "claude", "usedPercent": 11, "resetsAt": 1798718400000, "windowMins": null, "checkedAt": 1798700000000 }
  ],
  "threads": [
    {
      "id": "abc",
      "title": "Arreglar el login",
      "activity": "idle",
      "attention": "waiting",
      "attentionKey": "id de la petición o de la ejecución",
      "since": 1798700000000,
      "visitedAt": 1798699990000
    }
  ]
}
```

- Cada métrica puede ser `null` (disco que falla, primera lectura de CPU, sensor ausente).
- `t3Status` vale `ok`, `down`, `unauthorized` o `incompatible` (la respuesta de T3 no tiene la forma esperada en conjunto). `skippedThreads` cuenta los hilos descartados por inválidos. La app muestra T3 con problemas o con hilos descartados como aviso dentro del panel, sin dejar de considerarlo `online`.
- `attentionKey` identifica cada suceso (`${host}:${attentionKey}` en la app) para que no suene dos veces aunque la app se reinicie. Es obligatorio si `attention` no es `none`.
- `collectedAt` y `since` son horas del mismo PC; la app las resta para decidir si un «terminado» es reciente.
- En la versión 1 no viajan el texto de las peticiones (`detail`) ni las tareas en segundo plano; llegan en la fase 6. El esquema completo está en [contratos](modulos/contratos.md).

```mermaid
sequenceDiagram
  participant H as Tú
  participant M as Móvil
  participant A as Agente
  participant T as T3
  T->>T: un hilo pide permiso
  loop cada 3 segundos
    M->>A: GET /v1/snapshot con token
    A->>T: consulta de solo lectura, máx. 1 s
    T-->>A: hilos y pendientes
    A-->>M: snapshot
  end
  M->>M: tic de 1 s: avisos y pantalla
  M-->>H: suena y vibra
  H->>T: respondes en el PC
  M->>A: siguiente consulta
  A-->>M: ya no hay pendientes
  M->>M: deja de sonar
```

## Reglas de aviso

**En el agente** se decide qué hilos salen y con qué `attention` (detalle en [agente](modulos/agente.md)):

| Situación | Qué hace el agente |
|---|---|
| Hilo archivado o borrado | Lo excluye |
| Hilo pospuesto (`snoozedUntil > ahora`) | Lo excluye salvo que haya mensajes de invitado pendientes, una petición pendiente (que no sea `user_input`, o un `user_input` creado después de `snoozedAt`), o `failed` con `latestRunCompletedAt` posterior a `snoozedAt` |
| Hilo cerrado (`settledOverride === "settled"`) | Solo silencia `done`/`failed` sin trabajo de fondo que retenga; **nunca** oculta una petición pendiente. `"active"` no excluye ni silencia |
| Subagente o delegado local (`relationshipToParent: "subagent"`), `sideChat` o `workflowStep` | No sale en la lista ni avisa al terminar; de un subagente solo sube al hilo visible del que cuelga un permiso o un `user_input` con `userOnly` (un `user_input` normal no avisa) |
| Hilo delegado remoto (`delegatedFrom`) | Sale en su propio hilo; no avisa al terminar (`done`/`failed`); su petición pendiente se muestra en el propio hilo |
| Bifurcación creada por el usuario | Como un hilo normal |
| Hilo esperando (pregunta, permiso, contraseña o enlace) | `waiting`, con la única `pendingRuntimeRequest` (`auth_refresh` no cuenta); gana a `failed` y `done`. `since` es su creación y `attentionKey` su id |
| Hilo terminado o fallido | `done` o `failed` solo si `ahora - since >= 15 s` sin volver a trabajar y no está retenido por tareas de fondo. `since` = `latestRunCompletedAt`; `attentionKey` = `latestRunId`. `completed` con `latestRunStopRequested`, e `interrupted`/`cancelled`/`rolled_back`/`idle`/`queued`, no avisan |
| Trabajo de fondo que retiene | Un `completed` con `pendingBackgroundTasks` que retienen **no es `done`**: sigue `running`. Retienen las tareas `awaited: true` o de `kind` `subagent`/`background_task`; `command` y `monitor` no, salvo un `monitor` que no sea vigilancia de PR (`taskId` empieza por `pull-request-watch:`) cuando `latestRunBackgroundWake` es `true` |
| Plan propuesto pendiente (`hasActionableProposedPlan`), sin trabajar | `waiting`, como una pregunta: suena y repite. `attentionKey` = `plan:` + `latestRunId`; `since` = `latestRunCompletedAt`. No cuenta si el hilo está cerrado |
| Título vacío | El agente pone «Sin título» |

Las tareas en segundo plano siguen sin viajar al móvil en la versión 1. `activity` usa `activityRunStatus ?? status`: `running` si `preparing`/`starting`/`running`/`waiting`, retenido por tareas o en los 15 s; `stopped` si `interrupted`/`cancelled` o stop solicitado; `idle` en el resto. El agente copia la regla de aviso de T3 (`resolveThreadAwarenessPhaseV2` y su llamador, vistos en el código de T3 0.1.15, sin probar con respuesta real).

**En la app** se decide cuándo suena y cómo se ve (detalle en [app](modulos/app.md)):

| Situación | Aviso |
|---|---|
| `waiting` | Sonido y vibración al momento, y se repite cada minuto mientras siga esperando |
| `waiting` silenciado (descartado) | Sin sonido; la tarjeta sigue arriba como «pregunta silenciada» |
| `done` o `failed` reciente (`collectedAt - since < 10 min`) | Una sola vez |
| `done` o `failed` antiguo (más de 10 min) | No suena; se registra como ya avisado y sigue visible como terminado o fallido |
| `done` o `failed` descartado o abierto en el PC (`visitedAt >= since`) | Pasa a «Visto» y no suena |
| PC que no responde | No se avisa con sus datos antiguos |
| PC que responde con T3 con problemas o `skippedThreads > 0` | Aviso dentro del panel; no cambia la señal `online` |

- Un único tic de 1 s evalúa avisos y estado de pantalla con los últimos datos, sin esperar a que cambien.
- En cada evaluación suena como mucho un sonido, el más urgente (`waiting` > `failed` > `done`). La repetición de `waiting` usa un único `lastRepeatedAt` global.
- La memoria de avisos se carga antes de evaluar nada. Las claves se podan a los 7 días desde la última vez que se vieron; la «última vez visto» se refresca como mucho una vez por hora. La memoria solo se guarda cuando cambia algo, no en cada tic.
- Abrir un hilo en el PC silencia un «terminado», pero **nunca una pregunta sin responder**.

## Pantalla

La pantalla sigue solo al PC principal (debe haber exactamente uno; sin PCs configurados queda encendida con «configura un PC»). La regla es una: **con datos de sus sensores hay panel y avisos; sin ellos, pantalla apagada y silencio**, aunque CachyOS esté esperando.

| Estado | Qué se ve |
|---|---|
| `panel` | El panel normal, con los dos PCs y los hilos |
| `sin_respuesta` | «Conectando», con el motivo del fallo; sin avisos |
| `apagada` | Pantalla apagada (o en negro, según la decisión pendiente); sin avisos |

Señales del PC principal:

| Señal | Cuándo |
|---|---|
| `online` | HTTP 200 con un snapshot válido, sea cual sea `t3Status` (y aunque haya `skippedThreads`) |
| `no_data` | Todo lo demás: timeout de 4000 ms, móvil sin red, conexión rechazada, 401, otros 4xx/5xx o payload inválido |

Estado inicial: `sin_respuesta`, que cuenta desde el arranque de la app. Para no parpadear, desde `panel` se sigue en `panel` los primeros 10 s seguidos sin datos; luego `sin_respuesta`, y a los 60 s contados desde el primer fallo se pasa a `apagada`.

| Estado actual | Señal | Estado siguiente |
|---|---|---|
| cualquiera | `online` | `panel` (reinicia la cuenta) |
| `panel` | `no_data` menos de 10 s | `panel` |
| `panel` o `sin_respuesta` | `no_data` entre 10 y 60 s | `sin_respuesta` |
| `panel` o `sin_respuesta` | `no_data` 60 s o más | `apagada` |
| `apagada` | `no_data` | `apagada` |

```mermaid
stateDiagram-v2
  [*] --> sin_respuesta
  sin_respuesta --> panel: online
  panel --> sin_respuesta: 10 s sin datos
  sin_respuesta --> apagada: 60 s sin datos
  apagada --> panel: online
```

Al volver a `panel` suena lo que siga esperando y lo terminado hace menos de 10 min que no se haya abierto en un PC.

Consecuencia aceptada al simplificar: una clave caducada o el móvil sin red apagan la pantalla igual que Omarchy apagado. El motivo se ve en «Conectando», al abrir la app.

**Límite de Android:** al pausarse la Activity, React Native para los temporizadores JS; TanStack Query no pausa el sondeo por sí mismo en React Native. Un foreground service o un wakelock no bastan solos: haría falta sondeo en Kotlin o una tarea headless. Doze no aplica con el móvil enchufado; falta probar HyperOS en el Redmi Note 12 Pro.

Hay dos opciones de pantalla apagada y la fase 0 prueba ambas en el Redmi Note 12 Pro para borrar la otra:

- **A, apagado real:** soltar «mantener encendida» y dejar vencer el tiempo de pantalla (sin permisos), o `lockNow()` (requiere administrador del dispositivo). Encender exige sondeo nativo o headless y el permiso `TURN_SCREEN_ON` en Android 14/15.
- **B, negro con brillo mínimo y app viva:** más simple; el táctil sigue activo, hace falta modo inmersivo y que el modal de ajustes no quede encima. Cambia el requisito («en negro» en vez de «apagada»). Bajar el brillo de la propia ventana no requiere `WRITE_SETTINGS`.

La interfaz del módulo nativo se define al acabar la prueba de fase 0, no antes. Detalle en [app](modulos/app.md); la decisión está en pendientes.

## Seguridad

- El agente escucha solo en `127.0.0.1` y se publica en la red privada con `tailscale serve` (HTTPS) en un puerto propio, 8443, porque T3 puede ocupar el 443.
- Cada PC tiene su token para el móvil, comprobado con `Authorization: Bearer` y comparación en tiempo constante. Se puede cambiar si el móvil se pierde.
- Los dos tokens del agente (el de Lighthouse y el de T3) van en un `EnvironmentFile` con permisos 600 fuera del repo (por ejemplo `~/.config/lighthouse/agent.env`). El token de T3 se emite con `t3 auth session issue --ttl` explícito (sin `--ttl` dura 30 días) y se renueva reemitiéndolo y actualizando el fichero. Su permiso `orchestration:read` también permite leer conversaciones; no sale del PC y el móvil nunca habla con T3.
- El acceso a T3 es de solo lectura.
- El texto de las peticiones puede contener comandos o rutas: **oculto por defecto**. En la versión 1 ni siquiera se envía; se habilita en la fase 6.
- El repo es público: sin tokens, direcciones, nombres de red, datos personales ni rutas absolutas. Los tokens del móvil irán a `expo-secure-store` (decisión pendiente sobre cómo se introducen).

## Fases

| Fase | Contenido | Cómo se comprueba |
|---|---|---|
| 0 | Dos pruebas independientes: la API de T3 con una respuesta real, y la pantalla en el Redmi Note 12 Pro (opciones A y B, y cómo se ven apagado, suspendido, Tailscale caído y Wi-Fi sin Internet) | Se ve un permiso pendiente; la pantalla se apaga y se enciende sola con la opción elegida. Una prueba no bloquea a la otra |
| 1 | Contratos y agente en Omarchy: hilos, recursos y cuotas | `GET /v1/snapshot` coincide con T3; pruebas con Vitest; sensor de temperatura |
| 2 | App con datos reales, estados de error y barras de cuota, con la pantalla siempre encendida | Parar el agente se ve como «sin datos», con el motivo; configurar PC y clave |
| 3 | Avisos (sonido, vibración, silenciar, visto). Primera versión útil | Pruebas automáticas de `alertEngine` y casos reales |
| 4 | El mismo agente en CachyOS | Sus hilos y recursos salen en el panel |
| 5 | Apagado y encendido según Omarchy, build propia (no Expo Go) y pantalla completa; decisión de autoarranque | Suspender y despertar Omarchy; una semana de uso |
| 6 | Detalle de peticiones, delegados y atascos | |
| 7 | PR pendientes y procesos olvidados | |

La 1.0 llega hasta la fase 5, con el apagado de pantalla incluido.

Orden acordado (2027-01-02): primero las dos pruebas de la fase 0, la de T3 y la de la pantalla, las dos con prioridad; después la fase 1.

## Versión 2 (ideas, fuera de la 1.0)

La 1.0 solo mira. Para una v2 quedan apuntadas, sin diseñar:

- La tarjeta no muestra la pregunta. Al tocarla se abre: si T3 da opciones, se eligen con un toque (la sugerida, destacada); si no las da, hay un botón para grabar la respuesta por voz.
- Grabar audio, transcribirlo y enviarlo como prompt.

Ver la pregunta al tocar la tarjeta llega antes, en la fase 6; contestar es de la v2. El diseño de la tarjeta debe contar ya con las dos cosas.

Visto en el código de T3 0.1.15, sin probar:

- Las preguntas traen opciones (etiqueta y descripción), selección múltiple y respuesta libre. No hay un campo de «recomendada»: depende de que el agente la marque en el texto.
- Las opciones no vienen en `/api/orchestration/shell`; hay que leer el hilo.
- Se contesta con el comando `runtime-request.respond`, por `orchestration.dispatchCommand`, y necesita un token con permiso para operar.
- T3 ya transcribe voz, con modelos locales o en la nube. Habría que ver si el agente puede reutilizarlo.

Qué cambia: deja de ser de solo lectura y el texto de las conversaciones llega al móvil, así que un móvil perdido podría dar órdenes a los agentes. Decidido: no se exige desbloqueo ni huella (el móvil se queda en casa) y los ajustes tendrán un interruptor para desactivar las respuestas desde el móvil. Antes de diseñarla queda por decidir una clave aparte para escribir, que el agente solo permita esas dos acciones, la confirmación antes de enviar y si se incluyen los permisos además de las preguntas.

## Publicación (objetivo tras la 1.0)

Primero se hace la 1.0 para uso propio, sin cerrar la puerta a publicarla para otras personas con Linux (las distribuciones con systemd, no todas).

Desde ya: nada fijado a estos equipos ni a estos nombres, cualquier número de PC, proveedores de cuota y sensor de temperatura configurables.

Queda para la publicación:
- Instalar el programa del PC con un comando y emparejar el móvil con un QR; los ajustes a mano quedan como alternativa.
- Repartir el APK (GitHub) o publicar en Google Play, que a una cuenta personal nueva le pide una prueba cerrada con 12 personas durante 14 días. Revisar entonces las condiciones de Google, también las de verificación de desarrolladores.
- Cambiar el nombre: «Lighthouse» ya es una herramienta de Google.
- Probar el apagado de pantalla en otros fabricantes.

## Sin verificar

- La API de T3 (`GET /api/orchestration/shell`): los campos y la regla de aviso están vistos en el código de T3 0.1.15, sin probar con respuesta real (solo un 401 sin token). Queda por confirmar el formato exacto de sus fechas y su comportamiento con datos reales.
- Si al acabar una tarea de fondo T3 crea una ejecución nueva; si no, `latestRunCompletedAt` quedaría viejo y el límite de 10 min callaría el aviso.
- Cómo se clasifica de verdad cada fallo de red (PC apagado, suspendido, Tailscale caído en el móvil, Wi-Fi sin Internet) en el Redmi Note 12 Pro. Una conexión rechazada puede indicar que el PC está vivo y el panel la trata como falta de datos.
- TanStack Query podría borrar el error al reintentar y hacer parpadear el motivo en «Conectando».
- NestJS 12 en ESM puro con TypeScript 6.0 (`nest build`, decoradores, `NodeNext`).
- Versiones y APIs de los paquetes de Expo SDK 58 aún no instalados: `expo-audio`, `expo-secure-store`, `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`, brillo y módulo nativo.
- Redmi Note 12 Pro 5G (HyperOS 2.0.17.0, Android 14): permisos reales para encender o apagar la pantalla sin desbloquear y comportamiento de temporizadores y red en segundo plano.
- Sensores de temperatura en CachyOS y `tailscale serve` con HTTPS en ambos equipos. En Omarchy los sensores hwmon son `nvme` (primero), `amdgpu`, `k10temp` (CPU), `spd5118` y `asus`; T3 es proceso hijo de la app de escritorio, `Linger=no` y no hay nada publicado en `tailscale serve` (`t3 pair --tailscale` usa el 443 por defecto).
- De dónde sacar los procesos olvidados y los PR pendientes.
- Cuotas: salen de los ficheros internos de T3 `caches/claudeAgent.json`, `opencode.json` y `antigravity.json` (vistos en Omarchy con las tres); falta ver cada cuánto se refrescan, sobre todo con la app de T3 cerrada.

## Decisiones pendientes

1. Si el apagado real resulta frágil, ¿vale pantalla en negro? Se decide tras la fase 0.

Ya decidido: los PC y sus claves se meten en una pantalla de ajustes; la app se compila en local con Android Studio; se intenta que arranque sola al encender el móvil (fase 5) y, si resulta muy difícil, se abre a mano.

## Módulos

- [Contratos (`packages/contracts`)](modulos/contratos.md)
- [Agente (`apps/agent`)](modulos/agente.md)
- [App (`apps/mobile`)](modulos/app.md)
