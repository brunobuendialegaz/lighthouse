# Módulo: agente (`apps/agent`)

> Diseño; el agente todavía no existe en el repositorio. Contexto y reglas generales en [arquitectura](../arquitectura.md).

## Qué hace

Corre en cada PC Linux como servicio de usuario, lee T3 Code y los sensores en local y expone un único `GET /v1/snapshot` protegido con token.

## Qué no hace

- No muta nada en T3 ni ejecuta comandos del sistema para leer sensores.
- No guarda histórico ni estado en disco. En RAM solo conserva la muestra anterior de CPU, necesaria para calcular su uso.
- No decide sonidos, repeticiones ni apagado de pantalla: eso es de la [app](app.md).
- No tiene servidor central: cada PC corre su agente y Tailscale lo publica.

## Ficheros

```text
apps/agent/
├── package.json                              # "@lighthouse/agent", type module, Node >= 20
├── tsconfig.json                             # NodeNext + experimentalDecorators + emitDecoratorMetadata
├── nest-cli.json
├── deploy/
│   └── lighthouse-agent.service.example      # unidad systemd de usuario (sin secretos)
└── src/
    ├── main.ts                               # escucha en 127.0.0.1:<puerto>; carga la configuración
    ├── app.module.ts
    ├── config.ts                             # AgentConfig, esquema Zod y loadAgentConfig(env)
    ├── config.test.ts
    ├── metrics/
    │   ├── metrics.module.ts
    │   ├── metrics.service.ts
    │   └── metrics.service.test.ts
    ├── quotas/
    │   ├── quotas.module.ts
    │   ├── quotas.reader.ts
    │   └── quotas.reader.test.ts
    ├── t3/
    │   ├── t3.module.ts
    │   ├── t3.reader.ts                      # T3Reader: consulta HTTP y validación hilo a hilo
    │   ├── t3-raw.schema.ts                  # esquema Zod de la API de T3 (visto en 0.1.15, sin probar con respuesta real)
    │   ├── thread-attention.evaluator.ts     # función pura evaluateThreads (interna)
    │   ├── thread-attention.evaluator.test.ts
    │   └── t3.reader.test.ts
    └── snapshot/
        ├── snapshot.module.ts
        ├── snapshot.controller.ts            # solo GET /v1/snapshot
        ├── bearer-token.guard.ts
        ├── bearer-token.guard.test.ts
        ├── snapshot.service.ts
        └── snapshot.service.test.ts
```

No hay `AuthModule` (el guard vive en `snapshot/`), ni `T3Service` (el servicio de snapshot solo conoce `T3Reader`), ni `GET /health`. La consulta HTTP, el esquema crudo, `RawT3Thread` y `evaluateThreads` son internos de `t3/`; `evaluateThreads` sigue siendo una función pura y sirve de costura interna para las pruebas.

## Dependencias

```mermaid
flowchart TD
  App["AppModule"] --> Met["MetricsModule"]
  App --> T3["T3Module"]
  App --> Quo["QuotasModule"]
  App --> Snap["SnapshotModule"]
  Snap --> Ctrl["SnapshotController"]
  Ctrl -->|"@UseGuards"| Guard["BearerTokenGuard"]
  Ctrl --> Svc["SnapshotService"]
  Svc --> MetSvc["MetricsService"]
  Svc --> Reader["T3Reader"]
  Svc --> QuoR["QuotasReader"]
  QuoR --> Cfg
  Guard --> Cfg["AGENT_CONFIG (loadAgentConfig)"]
  MetSvc --> Cfg
  Reader --> Cfg
  Reader --> Eval["evaluateThreads() (interno)"]
  Reader --> Raw["t3-raw.schema"]
  MetSvc --> Contracts["@lighthouse/contracts"]
  Eval --> Contracts
  Svc --> Contracts
```

## `config`

- **Qué hace:** `loadAgentConfig(env)` lee y valida con Zod al arranque la configuración desde variables de entorno; `main.ts` inyecta el resultado como valor con el token `AGENT_CONFIG`.
- **Qué no hace:** no lee secretos de T3 de disco ni escribe configuración.
- **Ficheros:** `src/config.ts`, `src/config.test.ts`.
- **Firmas:**

```ts
export interface AgentConfig {
  hostName: string;          // viaja como snapshot.host
  port: number;              // 4780 por defecto, siempre en 127.0.0.1
  apiToken: string;          // token de Lighthouse para este PC
  t3BaseUrl: string;         // URL local de T3, p. ej. http://127.0.0.1:<puerto>
  t3Token: string;           // token de solo lectura de T3 (con permiso orchestration:read)
  t3TimeoutMs: number;       // 1000 por defecto
  doneSettleMs: number;      // 15000 por defecto (confirmación de "terminado")
  tempSensorHint?: string;   // sustituye a los sensores preferidos (p. ej. "k10temp", "coretemp")
  t3CacheDir?: string;       // carpeta caches de T3; solo en el PC principal. Sin ella, quotas: []
  quotaProviders: string[];  // por defecto claudeAgent, opencode y antigravity
  fsRoot: string;            // "/" por defecto; en pruebas, una carpeta con ficheros de ejemplo
}

export const AgentConfigSchema: z.ZodType<AgentConfig>;
export function loadAgentConfig(env: NodeJS.ProcessEnv): AgentConfig;
```

- **Usa / lo usan:** usa `zod`; lo usan `main.ts` (`AGENT_CONFIG`), `BearerTokenGuard`, `metrics`, `t3` y `snapshot`.
- **Cómo se prueba:** `config.test.ts` con entorno completo, variables que faltan y valores inválidos.
- **Fase:** 1.

## `metrics`

- **Qué hace:** recolecta CPU, RAM, disco raíz y temperatura del host leyendo `/proc`, `/sys` y `fs.statfs` bajo una raíz configurable (`/` por defecto).
- **Qué no hace:** no guarda histórico ni lanza `df` o `sensors`; lo que falla sale como `null`.
- **Ficheros:** `metrics/metrics.module.ts`, `metrics/metrics.service.ts`, `metrics/metrics.service.test.ts`.
- **Firmas:**

```ts
export interface CpuSample {
  idle: number;
  total: number;
}

@Injectable()
export class MetricsService {
  constructor(
    @Inject(AGENT_CONFIG) config: AgentConfig,  // incluye fsRoot
  ) {}
  collect(): Promise<SystemMetrics>; // todas las métricas pueden ser null
}
```

- Lee `<fsRoot>/proc/stat`, `<fsRoot>/proc/meminfo`, los sensores de `<fsRoot>/sys/class/hwmon` (y `thermal` si hace falta) y usa `fs.statfs(fsRoot)` para el disco raíz.
- La primera lectura de CPU no tiene delta previo: `cpuPercent: null`. Las siguientes calculan el delta entre muestras.
- Temperatura: prefiere `k10temp` o `coretemp` por defecto; `tempSensorHint` los sustituye. Si no aparecen, `tempC: null`, nunca se coge el primer sensor que haya (en Omarchy el primero es `nvme`, y también hay `amdgpu`, `spd5118` y sensores `asus`).
- Límites y redondeo: CPU y disco entre 0 y 100; RAM en GB con un decimal; `ramTotalGb` positivo o `null` si falla la lectura.
- **Usa / lo usan:** usa `AGENT_CONFIG`, `@lighthouse/contracts` y `node:fs/promises`; lo usa `SnapshotService`.
- **Cómo se prueba:** `metrics.service.test.ts` con ficheros de ejemplo en una raíz temporal (primera lectura sin delta, segunda con delta conocido, preferencia `k10temp`/`coretemp`, `tempSensorHint`, ausencia de sensor → `null` aunque haya otros, ficheros que faltan → `null`, límites 0–100). Comprobación manual en Omarchy (fase 1) y CachyOS (fase 4) contra `btop` y `sensors`.
- **Fase:** 1; comprobar el sensor de CachyOS en la fase 4.

## `t3`

- **Qué hace:** consulta la API local de T3 en solo lectura y traduce los hilos a `ThreadSummary[]` con las reglas de atención.
- **Qué no hace:** no escribe en T3, no lee SQLite y no guarda estado en RAM ni en disco. No reproduce avisos.
- **Ficheros:** `t3/t3.module.ts`, `t3/t3.reader.ts`, `t3/t3-raw.schema.ts`, `t3/thread-attention.evaluator.ts`, `t3/thread-attention.evaluator.test.ts`, `t3/t3.reader.test.ts`.
- **Lo conocido de la API está visto en el código de T3 0.1.15, sin probar con respuesta real** (solo se probó un 401 sin token).

### `T3Reader`

Clase inyectable y única interfaz externa del módulo; `SnapshotService` solo conoce su método `readThreads`. La consulta HTTP, el esquema crudo, `RawT3Thread` y `evaluateThreads` son implementación interna.

```ts
export type T3ReadResult = {
  status: T3Status;             // 'ok' | 'down' | 'unauthorized' | 'incompatible'
  threads: ThreadSummary[];
  skippedThreads: number;       // hilos inválidos descartados (entero >= 0)
};

@Injectable()
export class T3Reader {
  constructor(@Inject(AGENT_CONFIG) config: AgentConfig) {}
  readThreads(nowMs: number): Promise<T3ReadResult>;
}
```

- Por dentro pide `GET /api/orchestration/shell?omitOlderSettled=1&omitIdleSubagents=1` a `t3BaseUrl` con `Authorization: Bearer <t3Token>` y corta a los **1000 ms**. La respuesta trae, entre otros, `threads`, `archivedThreads` y `projects`; se usan los dos parámetros `omit*`.
- Clasificación: `unauthorized` si T3 responde 401; `down` si hay timeout, conexión rechazada u otro error HTTP; `incompatible` si el JSON o la forma esperada en conjunto de la respuesta (`threads`, `archivedThreads`, `projects`) no es válida; `ok` si la respuesta global es válida.
- Valida **hilo por hilo y solo los campos que usa**: un hilo inválido se descarta, se cuenta en `skippedThreads` y no tumba la lista. `readThreads` nunca lanza hacia el controlador.
- Las fechas de T3 son fecha-hora en cadena (formato exacto por confirmar); el agente las convierte a milisegundos. `lastVisitedAt` de T3 es el `visitedAt` del contrato.

Esquema crudo con los nombres reales vistos en el código de T3 0.1.15, sin probar con respuesta real:

```ts
export interface RawT3RuntimeRequest {
  id: string;
  kind: string;                  // 'user_input', 'auth_refresh', 'dynamic_tool_call' o un tipo de permiso
  createdAt: string;             // fecha-hora; se convierte a ms
  blocking?: boolean | null;
  userOnly?: boolean | null;
}

export interface RawT3BackgroundTask {
  kind: string;                  // p. ej. subagent, background_task, command, monitor
  awaited?: boolean | null;
  taskId?: string | null;        // p. ej. "pull-request-watch:..."
}

export interface RawT3Thread {
  id: string;
  title?: string | null;         // vacío -> "Sin título"
  lineage?: {
    parentThreadId?: string | null;
    relationshipToParent?: 'fork' | 'subagent' | null;
    rootThreadId?: string | null;
    sideChat?: boolean | null;
    workflowStep?: unknown | null;
  } | null;
  creationSource?: string | null;
  delegatedFrom?: {
    environmentId?: string | null; // solo informativo: hilos delegados desde otro equipo
    threadId?: string | null;
    title?: string | null;
  } | null;
  latestRunId?: string | null;      // attentionKey en done/failed
  latestRunCompletedAt?: string | null; // since en done/failed; fecha-hora
  latestRunStopRequested?: boolean | null;
  latestRunBackgroundWake?: boolean | null;
  activityRunStatus?: 'preparing' | 'starting' | 'running' | 'waiting' | null;
  status:
    | 'idle' | 'preparing' | 'queued' | 'starting' | 'running' | 'waiting'
    | 'completed' | 'interrupted' | 'failed' | 'cancelled' | 'rolled_back';
  pendingRuntimeRequest?: RawT3RuntimeRequest | null; // una sola o null
  pendingBackgroundTasks?: RawT3BackgroundTask[];
  pendingGuestMessageCount?: number | null;
  hasActionableProposedPlan?: boolean | null;
  usageLimitResetAt?: string | null;
  archivedAt?: string | null;
  deletedAt?: string | null;
  settledOverride?: 'settled' | 'active' | null;
  settledAt?: string | null;
  snoozedUntil?: string | null;
  snoozedAt?: string | null;
  lastVisitedAt?: string | null;
}
```

T3 tiene su propia regla de aviso (`resolveThreadAwarenessPhaseV2` y su llamador, visto en el código de 0.1.15, sin probar con respuesta real); el agente debe copiarla.

### `evaluateThreads`

Función **pura** e interna (costura para pruebas): mismas entradas, mismas salidas. No hay clase evaluadora ni `Map` en RAM.

```ts
export interface EvaluatorOptions {
  doneSettleMs: number; // 15000
}

export function evaluateThreads(
  rawThreads: readonly RawT3Thread[],
  nowMs: number,
  options: EvaluatorOptions,
): ThreadSummary[];
```

Reglas, en este orden:

1. **Excluye** hilos archivados (`archivedAt`) o borrados (`deletedAt`), y pospuestos según la regla de T3: `snoozedUntil > ahora`, **salvo** que haya mensajes de invitado pendientes (`pendingGuestMessageCount > 0`), o una petición pendiente (que no sea `user_input`, o un `user_input` creado después de `snoozedAt`), o `status: 'failed'` con `latestRunCompletedAt` posterior a `snoozedAt`.
2. **Cerrado (`settledOverride === "settled"`):** no excluye el hilo; solo silencia `done`/`failed` cuando no hay trabajo de fondo que retenga. **Nunca** oculta una petición pendiente. `settledOverride === "active"` **no** excluye ni silencia.
3. **Hilos que no salen en la lista:** los que tienen `lineage.relationshipToParent === "subagent"` (delegado local o subagente nativo), `lineage.sideChat` o `lineage.workflowStep`. Nunca avisan al terminar. De un subagente solo sube al hilo visible del que cuelga un **permiso** (petición que no sea `user_input` ni `auth_refresh`) o un `user_input` con `userOnly`; un `user_input` normal de un subagente **no** avisa. La petición propia del hilo visible tiene preferencia; si suben varias de subagentes, se usa la más antigua. Por comprobar: que `omitIdleSubagents=1` no deje fuera un subagente con una petición pendiente.
4. **Peticiones pendientes (`waiting`):** la única `pendingRuntimeRequest`; `auth_refresh` no cuenta. `attention: 'waiting'`, `attentionKey` = su `id`, `since` = su `createdAt` en ms. `waiting` gana a `failed` y `done` y ni `settledOverride: 'settled'` lo oculta.
5. **Hilos delegados remotos (`delegatedFrom`):** son solo los delegados desde otro equipo. Salen en su propio hilo, no avisan al terminar (`done`/`failed` no generan atención) y su petición pendiente se muestra en el propio hilo.
6. **Bifurcaciones creadas por el usuario (`relationshipToParent: "fork"`):** son hilos normales.
7. **Trabajo de fondo que retiene:** un `completed` con `pendingBackgroundTasks` que retienen **no es `done`**, sigue `running` (sin aviso). Retienen las tareas con `awaited: true` o de `kind` `subagent`/`background_task`; `command` y `monitor` no, salvo un `monitor` (que no sea vigilancia de PR, `taskId` que empieza por `"pull-request-watch:"`) cuando `latestRunBackgroundWake` es `true`.
8. **Terminado o fallido:** `attention` es `done` (status `completed`) o `failed` (status `failed`) solo si no hay retención, no está cerrado con `settledOverride: 'settled'`, no es delegado remoto, no se pidió parar (`latestRunStopRequested`) y `nowMs - since >= doneSettleMs`. `since` = `latestRunCompletedAt` en ms; `attentionKey` = `latestRunId`; si falta alguno de los dos, no hay aviso. Si vuelve a trabajar durante la confirmación, desaparece la atención. `completed` con `latestRunStopRequested`, e `interrupted`/`cancelled`/`rolled_back`/`idle`/`queued`, no avisan.
9. **`activity`:** usa `activityRunStatus ?? status`. `running` si `preparing`/`starting`/`running`/`waiting`, o retenido por tareas de fondo, o en los 15 s de confirmación; `stopped` si `interrupted`/`cancelled` o stop solicitado (`latestRunStopRequested`); `idle` en el resto. Con `attention: none` es lo que permite pintar «Trabajando» o «Visto».
10. **Plan propuesto pendiente (`hasActionableProposedPlan`):** cuenta como `waiting` si el hilo no está trabajando ni cerrado (`settledOverride: 'settled'`) y no tiene una petición pendiente, que va antes. `attentionKey` = `plan:` + `latestRunId`, `since` = `latestRunCompletedAt`; gana a `done`. Por comprobar: que T3 quite la marca al aceptar o descartar el plan.
11. **Título vacío:** se sustituye por «Sin título» para que un hilo raro no invalide todo el snapshot.
12. Devuelve `ThreadSummary` sin `detail` ni `pendingBackgroundTasks`; las tareas en segundo plano siguen sin viajar al móvil en la versión 1.

- **Usa / lo usan:** usa `@lighthouse/contracts` y los tipos de `t3-raw.schema.ts`; es interna de `t3/` (la usa `T3Reader`) y la prueba `thread-attention.evaluator.test.ts`.
- **Cómo se prueba (Vitest):** pregunta inmediata; `auth_refresh` no cuenta; `waiting` gana a `failed` y no lo oculta `settled`; confirmación de 15 s que no sale antes y se cancela si vuelve a trabajar, con `since` = `latestRunCompletedAt` y `attentionKey` = `latestRunId`; detenido por el usuario y estados `interrupted`/`cancelled`/`rolled_back`/`idle`/`queued` sin aviso; bifurcación normal; excluidos archivados, borrados y pospuestos con y sin las excepciones (mensajes de invitado, petición no `user_input` o `user_input` posterior a `snoozedAt`, `failed` posterior a `snoozedAt`); `settledOverride: 'settled'` silencia `done`/`failed` pero no `waiting`, y `'active'` no excluye; subagente/delegado local, `sideChat` y `workflowStep` ocultos; permiso de subagente sube al hilo visible padre, `user_input` con `userOnly` también, `user_input` normal no; delegado remoto sin aviso al terminar y con su petición en su hilo; plan pendiente como `waiting` (no en cerrados ni trabajando, y por detrás de una petición); retención por tareas de fondo (`awaited`, `subagent`, `background_task`, `monitor` con `latestRunBackgroundWake`, vigilancia de PR excluida, `command`/`monitor` sin retención); `activity` con `activityRunStatus ?? status`; título vacío. `t3.reader.test.ts` con `fetch` simulado: 200 válido con los dos parámetros `omit*`, 200 con un hilo inválido contado en `skippedThreads`, 200 con forma global inválida → `incompatible`, 401 → `unauthorized`, timeout/conexión rechazada/500 → `down`, timeout de 1000 ms.
- **Fase:** 0 (comprobar `t3-raw.schema.ts` contra la API real) y 1 (implementación). La fase 6 añade detalle opcional, más información de delegados y detección de atascos.

## `quotas`

- **Qué hace:** lee la cuota de sesión de los proveedores de `quotaProviders` (por defecto Claude, OpenCode y Antigravity) de los ficheros que T3 ya guarda en `t3CacheDir` (`<proveedor>.json`).
- **Qué no hace:** no llama a los proveedores ni guarda nada. De cada fichero solo usa `usageLimits`; los datos de la cuenta no salen del PC.
- **Firma:**

```ts
@Injectable()
export class QuotasReader {
  constructor(@Inject(AGENT_CONFIG) config: AgentConfig) {}
  readQuotas(): Promise<Quota[]>; // nunca lanza
}
```

- Toma la ventana con `kind: 'session'`. Antigravity trae dos: se usa la de los modelos Gemini.
- Si un fichero falta, no es válido o marca `unavailable`, ese proveedor sale con los valores a `null`.
- Es un formato interno de T3 (visto en 0.1.15). Alternativa si cambia: `server.getConfig` por WebSocket, que usa el mismo permiso `orchestration:read`.
- **Cómo se prueba:** `quotas.reader.test.ts` con ficheros de ejemplo: los tres proveedores, los dos grupos de Antigravity, fichero ausente o roto y proveedor no disponible.
- **Fase:** 1.

## `snapshot`

- **Qué hace:** expone `GET /v1/snapshot` con autenticación, combinando métricas y T3 en paralelo.
- **Qué no hace:** no interpreta reglas de T3 ni lee sensores directamente; no expone `/health`.
- **Ficheros:** `snapshot/snapshot.module.ts`, `snapshot/snapshot.controller.ts`, `snapshot/bearer-token.guard.ts`, `snapshot/bearer-token.guard.test.ts`, `snapshot/snapshot.service.ts`, `snapshot/snapshot.service.test.ts`.

```ts
@Injectable()
export class BearerTokenGuard implements CanActivate {
  constructor(@Inject(AGENT_CONFIG) config: AgentConfig) {}
  canActivate(context: ExecutionContext): boolean; // 401 si falla
}

@Injectable()
export class SnapshotService {
  constructor(
    metrics: MetricsService,
    t3: T3Reader,
    @Inject(AGENT_CONFIG) config: AgentConfig,
  ) {}
  buildSnapshot(nowMs?: number): Promise<Snapshot>;
}

@Controller()
export class SnapshotController {
  constructor(snapshotService: SnapshotService) {}

  @Get('v1/snapshot')
  @UseGuards(BearerTokenGuard)
  getSnapshot(): Promise<Snapshot>;
}
```

- **`BearerTokenGuard`:** exige `Authorization: Bearer <token>`, compara con `timingSafeEqual` de `node:crypto` (tiempo constante) y lanza `UnauthorizedException` (401). No gestiona usuarios, sesiones ni tokens de T3.
- **`SnapshotService.buildSnapshot`:** pide métricas y T3 (`T3Reader.readThreads(nowMs)`) en paralelo; guarda `t3Status`, `threads` y `skippedThreads` del lector aunque T3 falle o la respuesta sea incompatible, y si una métrica falla va como `null`. `host` = `config.hostName`; `collectedAt` = hora de construcción; valida el resultado con `SnapshotSchema` antes de devolverlo.
- **`SnapshotController`:** un solo endpoint. `main.ts` escucha solo en `127.0.0.1:<port>`; `tailscale serve` lo publica con HTTPS en un puerto propio (8443).
- **Usa / lo usan:** usa `MetricsService`, `T3Reader`, `AGENT_CONFIG` y `@lighthouse/contracts`; lo usa `AppModule` y, por red, la app.
- **Cómo se prueba:** `bearer-token.guard.test.ts` (sin cabecera, prefijo distinto, longitud distinta, token erróneo, token correcto); `snapshot.service.test.ts` (con dobles: T3 `down`/`unauthorized`/`incompatible` siguen dando snapshot válido con `SnapshotSchema.parse` y con `skippedThreads`); prueba de integración ligera con `TestingModule` (401 sin token, 200 con token).
- **Fase:** 1.

## Despliegue

- `deploy/lighthouse-agent.service.example` es una unidad systemd de usuario, sin secretos.
- Los dos tokens (el de Lighthouse para este PC y el de T3) van en un `EnvironmentFile` con permisos 600 fuera del repo, por ejemplo `~/.config/lighthouse/agent.env`. La unidad lo carga y el repo no contiene ninguno.
- El token de T3 se emite con `t3 auth session issue --ttl <duración>` explícito (sin `--ttl` dura 30 días). Para renovarlo, se vuelve a emitir el token, se actualiza el `EnvironmentFile` y se reinicia el servicio. Ese permiso `orchestration:read` también permite leer conversaciones, así que el token no sale del PC.
- Arranca al iniciar sesión, no antes: la unidad usa `WantedBy=graphical-session.target` y `PartOf=graphical-session.target`, sin `enable-linger`. Por comprobar en Omarchy y CachyOS.
- Escucha en `127.0.0.1`; se publica solo por Tailscale con `tailscale serve` en el puerto 8443 (T3 puede ocupar el 443; `t3 pair --tailscale` usa el 443 por defecto).
- En Omarchy el servidor de T3 es proceso hijo de la app de escritorio: T3 solo responde con la sesión gráfica abierta, y sin ella el agente devuelve `t3Status: 'down'`. Allí no hay nada publicado aún en `tailscale serve`.

## Pruebas y tooling

- Vitest en el agente con SWC, porque los decoradores de NestJS necesitan metadatos que `esbuild` no emite.
- TypeScript en modo ESM (`NodeNext`, extensiones `.js` en imports relativos); cuidado con `import type` en parámetros inyectados por constructor.
- Sin verificar: que NestJS 12 compile y arranque con TypeScript 6.0 en ESM puro (se comprueba al empezar la fase 1).
