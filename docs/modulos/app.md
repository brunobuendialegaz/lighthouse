# Módulo: app (`apps/mobile`)

> Diseño del monorepo; hoy solo existe el boceto en `mobile/` con datos de ejemplo (su destino está al final). Contexto en [arquitectura](../arquitectura.md).

## Qué hace

Pide el snapshot de cada PC cada 3 s, junta los hilos en un panel apaisado, decide cuándo suena y vibra, y controla la pantalla según el PC principal.

## Qué no hace

- No habla con T3 ni lee sensores: solo habla con los agentes.
- No escribe en los PCs ni manda órdenes a T3.
- No guarda tokens en almacenamiento plano ni en el código.
- No usa Expo Router (una pantalla y un modal bastan), ni Redux/Zustand (TanStack Query lleva el estado remoto; dos hooks llevan ajustes y memoria de avisos).

## React Native frente a web

Lo básico se parece a React: mismos componentes y hooks, y estilos con objetos flexbox. Cambia el render: no hay DOM, así que no se usan `div`/`span` sino `View`/`Text`; `Pressable` hace de botón, `ScrollView` de contenedor con scroll, `SafeAreaView` de los márgenes de `env(safe-area-inset-*)` y `Modal` de un diálogo. Además, Expo Go solo trae los módulos nativos incluidos; un módulo propio (Kotlin) exige una build de desarrollo.

## Ficheros

```text
apps/mobile/
├── package.json                      # "@lighthouse/mobile"
├── tsconfig.json
├── app.json
├── index.ts                          # registerRootComponent(App)
├── App.tsx                           # QueryClientProvider, SafeAreaProvider, orientación
├── assets/
├── modules/
│   └── screen-power/                 # módulo nativo local (fase 0/5); su interfaz se define al acabar la fase 0
└── src/
    ├── theme.ts
    ├── data/mock.ts
    ├── config/
    │   ├── host-config.schema.ts
    │   ├── host-config.storage.ts
    │   └── useHostConfigs.ts
    ├── api/
    │   ├── fetchSnapshot.ts
    │   ├── fetchSnapshot.test.ts
    │   ├── hostStatus.ts
    │   └── useHostSnapshots.ts
    ├── logic/
    │   ├── threadModel.ts
    │   ├── sortThreads.ts
    │   ├── sortThreads.test.ts
    │   ├── alertEngine.ts
    │   ├── alertEngine.test.ts
    │   ├── screenStateMachine.ts
    │   └── screenStateMachine.test.ts
    ├── alerts/
    │   ├── alertState.storage.ts
    │   ├── soundPlayer.ts
    │   └── useAlertRunner.ts
    ├── screen/
    │   ├── useScreenPower.ts
    │   └── useBurnInGuard.ts
    ├── components/
    │   ├── ThreadCard.tsx
    │   ├── HostCard.tsx
    │   ├── MeterBar.tsx
    │   ├── QuotaStrip.tsx
    │   └── ErrorBanner.tsx
    └── screens/
        ├── PanelScreen.tsx
        └── SettingsModal.tsx
```

## Dependencias

```mermaid
flowchart TD
  App["App.tsx"] --> Panel["screens/PanelScreen"]
  Panel --> Settings["screens/SettingsModal"]
  Panel --> Comps["components/*"]
  Panel --> Cfg["config/"]
  Panel --> Api["api/"]
  Panel --> Logic["logic/"]
  Panel --> Alerts["alerts/"]
  Panel --> Screen["screen/"]
  Settings --> Cfg
  Api --> Cfg
  Api --> Contracts["@lighthouse/contracts"]
  Logic --> Contracts
  Alerts --> Logic
  Alerts --> Store["AsyncStorage + expo-audio"]
  Screen --> Logic
  Screen --> Native["modules/screen-power (interfaz tras fase 0)"]
```

## `config`

- **Qué hace:** guarda y valida la lista local de PCs (id, nombre, URL, cuál es el principal) y sus tokens.
- **Qué no hace:** no hace peticiones HTTP; no guarda tokens en `AsyncStorage`.
- **Ficheros:** `src/config/host-config.schema.ts`, `host-config.storage.ts`, `useHostConfigs.ts`.
- **Firmas:**

```ts
export interface HostConfig {
  id: string;        // id local estable; es la parte host de las claves de aviso
  label: string;     // nombre visible aunque el PC aún no responda
  baseUrl: string;   // URL HTTPS de tailscale serve, sin barra final
  isPrimary: boolean;
}
export interface HostConfigWithToken extends HostConfig {
  token: string;
}

export function loadHostConfigs(): Promise<HostConfigWithToken[]>;
export function saveHostConfigs(hosts: HostConfigWithToken[]): Promise<void>;

export function useHostConfigs(): {
  hosts: HostConfigWithToken[];
  isLoaded: boolean;
  save: (hosts: HostConfigWithToken[]) => Promise<void>;
};
```

- Lista y `isPrimary` en `AsyncStorage` (parecido a `localStorage`); tokens en `expo-secure-store` (parecido al llavero del sistema). Debe haber **exactamente un PC principal**; sin PCs configurados, la app muestra «configura un PC».
- El esquema Zod valida URL HTTPS y que haya un solo principal.
- **Usa / lo usan:** usa `zod`, `@react-native-async-storage/async-storage` y `expo-secure-store` (versiones sin verificar en SDK 58); lo usan `api`, `PanelScreen` y `SettingsModal`.
- **Cómo se prueba:** pruebas unitarias del esquema Zod (URL válida, cero o dos principales); prueba manual en el móvil.
- **Fase:** 2. Los datos se introducen en la pantalla de ajustes.

## `api`

- **Qué hace:** consulta `GET /v1/snapshot` cada 3 s por PC con TanStack Query, valida con Zod y traduce cada respuesta o fallo a un estado tipado.
- **Qué no hace:** no decide avisos ni pantalla; solo clasifica la conexión.
- **Ficheros:** `src/api/fetchSnapshot.ts`, `fetchSnapshot.test.ts`, `hostStatus.ts`, `useHostSnapshots.ts`.
- **Firmas:**

```ts
export type FetchSnapshotErrorKind =
  | 'unauthorized'    // HTTP 401
  | 'agent_down'      // HTTP 502/503
  | 'http_error'      // otros 4xx/5xx
  | 'invalid_payload' // falla Zod
  | 'timeout'         // sin respuesta a los 4000 ms
  | 'network';        // fallo de conexión inmediato

export class SnapshotFetchError extends Error {
  readonly kind: FetchSnapshotErrorKind;
  readonly statusCode?: number;
}

export function fetchSnapshot(
  host: HostConfigWithToken,
  signal?: AbortSignal,
  timeoutMs?: number, // 4000 por defecto
): Promise<Snapshot>;
```

- **Timeout propio:** Expo 58 lanza `FetchError`, no `AbortError`; por eso `fetchSnapshot` marca el timeout con una variable propia (`timedOut`) antes de abortar y no depende del tipo de error. Después valida con `parseSnapshot`.
- **Estados por PC (`hostStatus.ts`):**

```ts
export type HostErrorReason =
  | 'unauthorized' | 'agent_down' | 'http_error' | 'invalid_payload';

export type HostConnectionState =
  | { status: 'online'; snapshot: Snapshot; updatedAt: number }
  | { status: 'host_error'; reason: HostErrorReason; message: string; snapshot?: Snapshot; updatedAt?: number }
  | { status: 'no_response'; lastSnapshot?: Snapshot }
  | { status: 'no_network'; lastSnapshot?: Snapshot };

export interface HostSnapshotEntry {
  config: HostConfig;
  state: HostConnectionState;
}

export function classifyHostState(params: {
  hasDeviceNetwork: boolean;
  data?: Snapshot;
  error: unknown;
  dataUpdatedAt: number;
}): HostConnectionState;

export function toPrimarySignal(state: HostConnectionState): PrimaryHostSignal;

export function useHostSnapshots(hosts: readonly HostConfigWithToken[]): {
  entries: HostSnapshotEntry[];
  hasDeviceNetwork: boolean;
};
```

- **`classifyHostState` mira primero la red del móvil y el error**, porque TanStack Query conserva los datos viejos tras un error: sin red o fallo de conexión inmediato (`network`) → `no_network`; timeout, o todavía sin datos ni error → `no_response`; 401/502-503/otros 4xx-5xx/payload inválido → `host_error` con su motivo; después, si hay un snapshot válido es `online` sea cual sea `t3Status` (requisito: «mientras el PC principal responde»). Para la pantalla, `toPrimarySignal` devuelve solo `online` o `no_data` (todo lo demás); el motivo se conserva para mostrarlo. T3 con problemas (`t3Status` distinto de `ok`) o `skippedThreads > 0` se muestra como aviso dentro del panel, sin cambiar la señal.
- **`useHostSnapshots`:** un `useQueries` de TanStack Query por PC con `retry: false`, `networkMode: 'always'` y `refetchInterval: 3000`. La red del móvil viene de `@react-native-community/netinfo` (sin verificar en SDK 58). TanStack Query no pausa el sondeo en React Native; quien para los temporizadores JS es React Native al pausarse la Activity. Sin verificar: si TanStack Query borra el error al reintentar, podría hacer parpadear el motivo en «Conectando».
- **Usa / lo usan:** usa `@tanstack/react-query`, `@lighthouse/contracts` y `config`; lo usa `PanelScreen`.
- **Cómo se prueba:** `fetchSnapshot.test.ts` con `node --test` y `fetch` simulado (200, 401, 502, JSON roto, timeout con marca propia) y pruebas puras de `classifyHostState` para los cuatro estados de conexión, incluido el caso de datos viejos con error y que cualquier snapshot válido (con `t3Status` distinto de `ok` o `skippedThreads > 0`) da `online`.
- **Fase:** 2.

## `logic`

Lógica pura sin React ni APIs nativas; se prueba con `node --test`. Archivos: `threadModel.ts`, `sortThreads.ts` y `sortThreads.test.ts` (fase 2); `alertEngine.ts` y `alertEngine.test.ts` (fase 3); `screenStateMachine.ts` y `screenStateMachine.test.ts` (fase 5).

### Modelo y orden de hilos

- **Qué hace:** fusiona los snapshots de los PCs que responden y calcula el estado visual y el orden de cada hilo.
- **Qué no hace:** no filtra subagentes ni decide `attention` (eso ya lo hizo el agente); no guarda estado.
- **Firmas:**

```ts
export type ThreadViewState = 'asks' | 'asks_muted' | 'failed' | 'done' | 'running' | 'seen';

export interface PanelThread extends ThreadSummary {
  host: string;        // config.id local del PC, nunca snapshot.host
  collectedAt: number; // hora del snapshot, para el límite de 10 min
  eventKey: string | null; // `${host}:${attentionKey}`; null si attention === 'none'
}

export function mergeHostThreads(entries: readonly HostSnapshotEntry[]): PanelThread[];
export function isVisitedOnPc(thread: PanelThread): boolean; // visitedAt !== null && visitedAt >= since
export function getThreadViewState(
  thread: PanelThread,
  dismissedKeys: ReadonlySet<string>,
): ThreadViewState;
export function getVisibleThreads(
  threads: readonly PanelThread[],
  dismissedKeys: ReadonlySet<string>,
): PanelThread[];
```

- `mergeHostThreads` solo usa entradas `online`: no se muestran ni avisan datos viejos de un PC que no responde. El id del PC es `config.id`, no `snapshot.host`, para que las claves no cambien si cambia el nombre del host.
- Estados visuales:

| Condición | Estado |
|---|---|
| `attention: waiting` y no descartado | `asks` (arriba, ámbar) |
| `attention: waiting` y descartado | `asks_muted` (sigue arriba, sin sonido) |
| `attention: done` o `failed`, no visitado en PC ni descartado | `done` / `failed` |
| `attention: done` o `failed`, visitado en PC (`isVisitedOnPc`) o descartado | `seen` |
| `attention: none` y `activity: running` | `running` |
| `attention: none` y `activity: idle` o `stopped` | `seen` |

- `getVisibleThreads` no filtra por `parentThreadId` (el agente ya quitó subagentes) y ordena por grupo `asks`/`asks_muted`, `failed`, `done`, `running`, `seen`, y dentro de cada grupo por `since` más reciente. Devuelve un array nuevo.
- **Usa / lo usan:** usa `@lighthouse/contracts` y tipos de `api/hostStatus.ts`; lo usan `PanelScreen`, `ThreadCard`, `alerts` y `screen`.
- **Pruebas:** `sortThreads.test.ts` actualizado a `PanelThread`, `attention` + `activity`, `visitedAt >= since`, `asks_muted`, claves `eventKey`, sin grupo «segundo plano» y sin filtro por `parentThreadId`.
- **Fase:** 2.

### Motor de avisos (`alertEngine.ts`)

- **Qué hace:** decide, para cada tic, si toca sonar y con qué suceso, y actualiza la memoria de avisos.
- **Qué no hace:** no reproduce sonido, no persiste ni conoce React; recibe solo hilos frescos de PCs `online`.
- **Firmas:**

```ts
export interface AlertMemory {
  notifiedKeys: ReadonlyMap<string, number>;  // eventKey -> última vez visto (ms)
  dismissedKeys: ReadonlyMap<string, number>; // eventKey -> última vez visto (ms)
  lastRepeatedAt: number | null;              // última repetición sonora, global
}

export interface AlertAction {
  kind: 'waiting' | 'done' | 'failed';
  key: string;
  isRepeat: boolean;
}

export function evaluateAlerts(params: {
  threads: readonly PanelThread[]; // solo de PCs online
  memory: AlertMemory;
  nowMs: number;
  repeatIntervalMs?: number;       // 60_000
  recentLimitMs?: number;          // 600_000 (10 min)
  seenRefreshMs?: number;          // 3_600_000 (refresco de "última vez visto")
}): { action: AlertAction | null; nextMemory: AlertMemory };

export function pruneAlertMemory(
  memory: AlertMemory,
  nowMs: number,
  maxAgeMs?: number, // 7 días
): AlertMemory;
```

- **Un único `dismissedKeys`** sustituye a los antiguos `seen` y `muted`: en `waiting` + descartado = pregunta silenciada (sigue arriba, no suena); en `done`/`failed` + descartado = visto (baja al grupo gris y no suena).
- **`waiting`:** suena al momento y se repite cada minuto mientras siga esperando y no esté descartado. La repetición usa un único `lastRepeatedAt` global, no uno por hilo. Si está descartado no suena.
- **`done`/`failed`:** suenan una sola vez y solo si `collectedAt - since < 10 min` (ambas horas del mismo PC). Si son más antiguos, no suenan: se anotan en `notifiedKeys` (no en `dismissedKeys`) y siguen visibles como terminado o fallido. Si el hilo se abrió en el PC o está descartado, no suena.
- **Un sonido por evaluación**, el más urgente: `waiting` > `failed` > `done`. El resto de sucesos nuevos se marcan como notificados para que no suenen tarde.
- **Sin `initialized`:** no hace falta bandera de primer arranque; el límite de 10 min evita la tormenta de avisos viejos y el sonido único evita varios a la vez.
- **Poda y memoria:** las claves presentes refrescan su «última vez visto» como mucho una vez por hora (`seenRefreshMs`), no en cada tic; `pruneAlertMemory` borra las que no se ven desde hace 7 días, para no acumular ni resucitar avisos antiguos. La memoria solo se persiste cuando cambia algo (claves, `lastRepeatedAt` o ese refresco horario), no en cada tic.
- **Usa / lo usan:** usa `@lighthouse/contracts` y `logic/threadModel`; lo usan `useAlertRunner` y `PanelScreen`.
- **Pruebas:** `alertEngine.test.ts` (espera inmediata, repetición con `lastRepeatedAt` global, descartar en `waiting` y en `done`, límite de 10 min con `collectedAt`, prioridad y un solo sonido, poda a 7 días, refresco de «última vez visto» como mucho una vez por hora).
- **Fase:** 3.

### Máquina de estados de pantalla (`screenStateMachine.ts`)

- **Qué hace:** calcula el estado de pantalla (`panel`, `sin_respuesta`, `apagada`) a partir de la señal del PC principal y del tiempo.
- **Qué no hace:** no apaga ni enciende nada, ni decide la señal; no usa la red directa.
- **Firmas:**

```ts
export type ScreenMode = 'panel' | 'sin_respuesta' | 'apagada';
export type PrimaryHostSignal = 'online' | 'no_data';

export interface ScreenMachineState {
  mode: ScreenMode;
  unreachableSinceMs: number | null;
}

export function initialScreenState(nowMs: number): ScreenMachineState;
// { mode: 'sin_respuesta', unreachableSinceMs: nowMs }: pinta "conectando" y cuenta desde el arranque

export function nextScreenState(
  prev: ScreenMachineState,
  signal: PrimaryHostSignal,
  nowMs: number,
  offAfterMs?: number,        // 60_000
  connectingAfterMs?: number, // 10_000
): ScreenMachineState;
```

- Implementa la tabla de transiciones de [arquitectura](../arquitectura.md#pantalla). `unreachableSinceMs` guarda el primer `no_data`: desde `panel` se sigue en `panel` 10 s, luego `sin_respuesta`, y a los 60 s desde ese primer fallo, `apagada`. `online` reinicia la cuenta.
- **Usa / lo usan:** sin dependencias externas; lo usan `useScreenPower` y `screenStateMachine.test.ts`.
- **Pruebas:** `screenStateMachine.test.ts` cubre cada fila de la tabla, el estado inicial, que `panel` aguanta 10 s de `no_data`, el paso a `sin_respuesta` a los 10 s y a `apagada` a los 60 s exactos contados desde el primer fallo.
- **Fase:** 5.

## `alerts`

- **Qué hace:** ejecuta lo que decide `alertEngine`: carga y guarda la memoria, reproduce sonido y vibración y ofrece descartar a la UI.
- **Qué no hace:** no contiene reglas de negocio ni temporizadores propios: recibe el tic de 1 s desde fuera.
- **Ficheros:** `src/alerts/alertState.storage.ts`, `soundPlayer.ts`, `useAlertRunner.ts`.
- **Firmas:**

```ts
export function loadAlertMemory(): Promise<AlertMemory>;
export function saveAlertMemory(memory: AlertMemory): Promise<void>;

export interface SoundPlayer {
  play(kind: 'waiting' | 'done' | 'failed'): Promise<void>;
  release(): void;
}
export function createSoundPlayer(): SoundPlayer; // expo-audio (sin verificar) + Vibration

export function useAlertRunner(
  threads: readonly PanelThread[],
  nowMs: number,
  enabled: boolean, // false fuera de 'panel': no evalúa ni suena
): {
  dismissedKeys: ReadonlySet<string>;
  dismiss: (eventKey: string) => void;
};
```

- `useAlertRunner` carga la memoria al montar y **no evalúa hasta haberla cargado** ni mientras `enabled` sea `false` (sin datos del PC principal no suena nada; al volver, las reglas normales deciden qué suena). En cada cambio de `nowMs` (tic de 1 s) llama a `evaluateAlerts` con los hilos más recientes (guardados en una ref, no depende de que cambien los datos), poda, persiste solo si la memoria ha cambiado (claves, `lastRepeatedAt` o el refresco horario de «última vez visto») y, si hay `action`, llama una sola vez a `soundPlayer.play(action.kind)`. `dismiss` añade la clave a `dismissedKeys` (silencio o visto según el estado).
- Memoria en `AsyncStorage` (mapas serializados como pares); el sonido usa `expo-audio` y vibración de React Native (parecido a `navigator.vibrate`). **Comprobar el permiso `VIBRATE` en el manifiesto** Android.
- **Usa / lo usan:** usa `logic/alertEngine`, `AsyncStorage`, `expo-audio` (sin verificar en SDK 58) y `Vibration`; lo usa `PanelScreen`.
- **Cómo se prueba:** reglas cubiertas en `alertEngine.test.ts`; pruebas manuales en el Redmi Note 12 Pro (sonidos distintos, reiniciar sin repetir `done`, silenciar pregunta, memoria cargada antes de sonar, no escribir cada tic).
- **Fase:** 3.

## `screen` y `modules/screen-power`

- **Qué hace:** traduce el estado de pantalla en acciones reales (mantener encendida, apagar o negro) y evita el quemado del AMOLED.
- **Qué no hace:** no hace polling ni clasifica la red; recibe la señal ya calculada.
- **Ficheros:** `src/screen/useScreenPower.ts`, `useBurnInGuard.ts`; `modules/screen-power/` (módulo nativo local, fase 0/5; su interfaz se define al acabar la fase 0).
- **Firmas:**

```ts
export function useScreenPower(
  signal: PrimaryHostSignal,
  nowMs: number,
): {
  screenMode: ScreenMode;
};

export function useBurnInGuard(enabled: boolean): { offsetX: number; offsetY: number };
```

- `modules/screen-power` se mantiene **mínimo**: sin estrategias cerradas ni firmas especulativas; la interfaz y los detalles nativos se definen al acabar la prueba de fase 0. Un módulo nativo propio no funciona en Expo Go: exige una build de desarrollo.
- `useScreenPower` parte de `initialScreenState` (cuenta desde el arranque), aplica `nextScreenState` en el mismo tic de 1 s y manda la señal a `expo-keep-awake` (equivalente a `navigator.wakeLock`) y al módulo nativo. Sin PCs configurados o sin principal, la pantalla queda encendida con «configura un PC», fuera de esta máquina de estados.
- `useBurnInGuard` desplaza el contenido 2–4 px cada pocos minutos para evitar quemado del AMOLED (efecto de píxeles retenidos en pantallas OLED).
- **Android, en una frase cada cosa:**
  - Al apagarse la pantalla, la Activity pasa a segundo plano (como una pestaña que se oculta) y React Native congela los temporizadores JS; por eso el tic de 1 s deja de correr.
  - TanStack Query no pausa el sondeo por sí mismo en React Native; el que para los temporizadores es React Native. Un foreground service (servicio con notificación persistente, parecido a un service worker con notificación obligatoria) o un wakelock no bastan solos: haría falta sondeo nativo o una tarea headless.
  - Doze (modo de ahorro profundo de Android) no aplica con el móvil enchufado; queda por probar HyperOS.
  - **Opción A (apagado real, hipótesis):** soltar «mantener encendida» y dejar vencer el tiempo de pantalla, o `lockNow()` con administrador del dispositivo; encender exige sondeo nativo/headless y permiso `TURN_SCREEN_ON` en Android 14/15.
  - **Opción B (negro con brillo mínimo y app viva, hipótesis):** más simple; el táctil sigue activo, hace falta modo inmersivo (ocultar barras del sistema) y que el modal de ajustes no quede encima. Cambia el requisito a «en negro». Bajar el brillo de la propia ventana no requiere `WRITE_SETTINGS`.
- **Usa / lo usan:** usa `logic/screenStateMachine`, `expo-keep-awake` y el módulo nativo; lo usa `PanelScreen`.
- **Cómo se prueba:** `screenStateMachine.test.ts`; prueba física obligatoria en el Redmi Note 12 Pro en fase 0 (prototipo aislado, ambas opciones; criterios: se ve un permiso pendiente y la pantalla se apaga y se enciende sola con la opción elegida) y fase 5 (una semana de uso). La otra opción se borra tras la fase 0 y entonces se define la interfaz del módulo.
- **Fase:** 0 (prototipo y decisión) y 5 (integración y anti-quemado).

## `components`, `screens` y `theme`

- **Qué hace:** pintan el panel dividido (hilos a la izquierda, recursos a la derecha), los errores, los avisos de T3 y el modal de ajustes.
- **Qué no hace:** no hace `fetch`, no parsea respuestas ni lleva temporizadores de avisos; el único tic vive en `PanelScreen`.
- **Ficheros:** `src/theme.ts`, `src/components/*`, `src/screens/PanelScreen.tsx`, `SettingsModal.tsx`.
- **Componentes principales:**

```ts
export function PanelScreen(): JSX.Element;
export function SettingsModal(props: {
  visible: boolean;
  hosts: readonly HostConfigWithToken[];
  onSave: (next: HostConfigWithToken[]) => Promise<void>;
  onClose: () => void;
}): JSX.Element;
export function ThreadCard(props: {
  thread: PanelThread;
  state: ThreadViewState;
  onAction: () => void; // en asks silencia; en done/failed marca visto
}): JSX.Element;
export function HostCard(props: { entry: HostSnapshotEntry }): JSX.Element;
export function MeterBar(props: { label: string; valueText: string; percent: number; color: string }): JSX.Element;
export function QuotaStrip(props: { quotas: readonly Quota[] }): JSX.Element; // una barra pequeña por proveedor
export function ErrorBanner(props: { entries: readonly HostSnapshotEntry[]; hasDeviceNetwork: boolean }): JSX.Element | null;
```

- `PanelScreen` tiene el **único tic de 1 s** (`nowMs` en estado) y lo pasa a `useAlertRunner` y `useScreenPower`; también refresca el reloj de la cabecera. Los datos llegan de `useHostSnapshots` y los ajustes de `useHostConfigs`.
- `ThreadCard` permite pulsar también en `asks` para silenciar sin quitar la tarjeta de arriba; no muestra `detail` en la versión 1 (llega en fase 6) y usa `since`.
- `HostCard` soporta métricas `null` (muestra «—») y errores diferenciados (401, 502 u otros) frente a «sin respuesta». Si `t3Status` no es `ok` o `skippedThreads > 0`, muestra un aviso **dentro del panel**, sin cambiar la señal `online`.
- `QuotaStrip` está siempre visible en el panel, en pequeño: tres barras (Claude, OpenCode, Antigravity) con el porcentaje que queda y el tiempo hasta el reinicio, como las de T3. Con `windowMins` pinta además la marca de cuánto lleva la ventana. Sin dato muestra «—». Las cuotas son de la cuenta, así que salen solo del snapshot del PC principal.
- `theme.ts`: `stateColors` se adapta a `ThreadViewState` (quita `background`, añade `asks_muted`).
- `App.tsx`: añade `QueryClientProvider`; `SafeAreaProvider`, `StatusBar hidden` y bloqueo de orientación horizontal se mantienen; `useKeepAwake` pasa a `useScreenPower` en la fase 5.
- **Usa / lo usan:** usa `theme`, `config`, `api`, `logic`, `alerts` y `screen`; lo usa `App.tsx`.
- **Cómo se prueba:** `tsc --noEmit`, `npx @expo/agent-cli smoke --android` o web y pruebas visuales en el Redmi Note 12 Pro.
- **Fase:** base existente; datos reales, errores y cuotas en fase 2; silenciado en fase 3; integración de pantalla en fase 5; detalle en fase 6; extras en fase 7.

## Un único tic de 1 s

```mermaid
flowchart LR
  Tick["tic de 1 s en PanelScreen (nowMs)"] --> AR["useAlertRunner(threads, nowMs, enabled)"]
  Tick --> SP["useScreenPower(signal, nowMs)"]
  Q["useHostSnapshots (cada 3 s)"] --> TM["mergeHostThreads()"]
  TM --> TH["getVisibleThreads() -> PanelScreen"]
  TM --> AR
  Q --> SIG["señal del PC principal"]
  SIG --> SP
  AR --> SPlay["soundPlayer + memoria persistida"]
  SP --> Act["keep-awake + acciones de pantalla"]
  SP -.->|"enabled: solo en panel"| AR
```

Aunque los datos no cambien, cada segundo se reevalúan avisos (repetición de `waiting`, límite de 60 s) y pantalla.

## Destino de cada fichero actual de `mobile/`

| Fichero actual | Destino | Qué cambia |
|---|---|---|
| [mobile/.gitignore](../../mobile/.gitignore) | `apps/mobile/.gitignore` | Se conserva. |
| [mobile/package.json](../../mobile/package.json) | `apps/mobile/package.json` | Pasa a `@lighthouse/mobile`; añade `@lighthouse/contracts`, TanStack Query, Zod y los módulos Expo de cada fase. |
| [mobile/package-lock.json](../../mobile/package-lock.json) | **Se elimina** | Un único `package-lock.json` en la raíz del workspace. |
| [mobile/tsconfig.json](../../mobile/tsconfig.json) | `apps/mobile/tsconfig.json` | Extiende `expo/tsconfig.base` y resuelve `@lighthouse/contracts`. |
| [mobile/app.json](../../mobile/app.json) | `apps/mobile/app.json` | Se conserva; comprobar permiso `VIBRATE`; la configuración nativa de pantalla se define tras la fase 0. |
| [mobile/AGENTS.md](../../mobile/AGENTS.md) | `apps/mobile/AGENTS.md` | Se mueve; anotar que Lighthouse **no** usa Expo Router. |
| [mobile/index.ts](../../mobile/index.ts) | `apps/mobile/index.ts` | Sin cambios. |
| [mobile/App.tsx](../../mobile/App.tsx) | `apps/mobile/App.tsx` | Añade `QueryClientProvider`; `useKeepAwake` pasa a `useScreenPower` en fase 5. |
| `mobile/assets/*` | `apps/mobile/assets/*` | Se conservan. |
| [mobile/src/types.ts](../../mobile/src/types.ts) | **Se elimina** | Lo reemplazan `@lighthouse/contracts` y los tipos locales de vista (`PanelThread`, `HostConnectionState`). |
| [mobile/src/theme.ts](../../mobile/src/theme.ts) | `apps/mobile/src/theme.ts` | Ajusta `stateColors` a `ThreadViewState`: quita `background`, añade `asks_muted`. |
| [mobile/src/data/mock.ts](../../mobile/src/data/mock.ts) | `apps/mobile/src/data/mock.ts` | Se adapta al formato `Snapshot` (`t3Status`, `skippedThreads`) para desarrollo sin agentes. |
| [mobile/src/logic/sortThreads.ts](../../mobile/src/logic/sortThreads.ts) | `apps/mobile/src/logic/sortThreads.ts` (con `threadModel.ts` nuevo) | Usa `PanelThread`, `attention` + `activity`, `visitedAt >= since` y `eventKey`; deja de filtrar `parentThreadId` y el grupo «segundo plano». |
| [mobile/src/logic/sortThreads.test.ts](../../mobile/src/logic/sortThreads.test.ts) | `apps/mobile/src/logic/sortThreads.test.ts` | Nuevas reglas: `visitedAt`, `asks_muted`, sin `background`. |
| [mobile/src/screens/PanelScreen.tsx](../../mobile/src/screens/PanelScreen.tsx) | `apps/mobile/src/screens/PanelScreen.tsx` | Sustituye mocks y `seenIds` en memoria por `useHostSnapshots`, `useAlertRunner`, `useScreenPower`, `ErrorBanner`, `SettingsModal` y el tic de 1 s. |
| [mobile/src/components/HostCard.tsx](../../mobile/src/components/HostCard.tsx) | `apps/mobile/src/components/HostCard.tsx` | Recibe `HostSnapshotEntry`; soporta `tempC: null`, errores diferenciados y aviso interno si T3 tiene problemas o `skippedThreads > 0`. |
| [mobile/src/components/MeterBar.tsx](../../mobile/src/components/MeterBar.tsx) | `apps/mobile/src/components/MeterBar.tsx` | Sin cambios. |
| [mobile/src/components/ThreadCard.tsx](../../mobile/src/components/ThreadCard.tsx) | `apps/mobile/src/components/ThreadCard.tsx` | Pulsable en `asks` para silenciar; usa `PanelThread` y `since`; oculta `detail` si es `null`. |

## Pruebas y fases

- En `mobile` se mantiene `node --test` con imports `.ts` para la lógica pura y `fetchSnapshot`.
- Por fase: base (boceto) → fase 2 (`config`, `api`, modelo de hilos, componentes con datos reales) → fase 3 (`alerts`) → fase 5 (`screen`, build propia) → fase 6 (detalle) → fase 7 (extras).
