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
    ├── main.ts                               # escucha en 127.0.0.1:<puerto>
    ├── app.module.ts
    ├── config/
    │   ├── agent-config.schema.ts
    │   ├── config.module.ts
    │   └── config.service.ts
    ├── metrics/
    │   ├── metrics.module.ts
    │   ├── linux-proc.reader.ts
    │   ├── metrics.service.ts
    │   └── metrics.service.test.ts
    ├── t3/
    │   ├── t3.module.ts
    │   ├── t3-raw.schema.ts                  # esquema Zod de la API de T3 (SIN VERIFICAR)
    │   ├── t3.client.ts
    │   ├── thread-attention.evaluator.ts     # función pura evaluateThreads
    │   └── thread-attention.evaluator.test.ts
    └── snapshot/
        ├── snapshot.module.ts
        ├── snapshot.controller.ts            # solo GET /v1/snapshot
        ├── bearer-token.guard.ts
        ├── bearer-token.guard.test.ts
        ├── snapshot.service.ts
        └── snapshot.service.test.ts
```

No hay `AuthModule` (el guard vive en `snapshot/`), ni `T3Service` (el servicio de snapshot llama a `T3Client` y a `evaluateThreads`), ni `GET /health`.

## Dependencias

```mermaid
flowchart TD
  App["AppModule"] --> Cfg["ConfigModule"]
  App --> Met["MetricsModule"]
  App --> T3["T3Module"]
  App --> Snap["SnapshotModule"]
  Snap --> Ctrl["SnapshotController"]
  Ctrl -->|"@UseGuards"| Guard["BearerTokenGuard"]
  Ctrl --> Svc["SnapshotService"]
  Svc --> MetSvc["MetricsService"]
  Svc --> Cli["T3Client"]
  Svc --> Eval["evaluateThreads()"]
  Guard --> CfgSvc["AgentConfigService"]
  MetSvc --> CfgSvc
  Cli --> CfgSvc
  CfgSvc --> Schema["AgentConfigSchema"]
  MetSvc --> Reader["LinuxProcReader"]
  MetSvc --> Contracts["@lighthouse/contracts"]
  Eval --> Contracts
  Svc --> Contracts
```

## `config`

- **Qué hace:** lee y valida con Zod al arranque la configuración desde variables de entorno.
- **Qué no hace:** no lee secretos de T3 de disco ni escribe configuración.
- **Ficheros:** `config/agent-config.schema.ts`, `config/config.module.ts`, `config/config.service.ts`.
- **Firmas:**

```ts
export interface AgentConfig {
  hostName: string;          // viaja como snapshot.host
  port: number;              // 4780 por defecto, siempre en 127.0.0.1
  apiToken: string;          // token de Lighthouse para este PC
  t3BaseUrl: string;         // URL local de T3, p. ej. http://127.0.0.1:<puerto>
  t3Token: string;           // token de solo lectura de T3
  t3TimeoutMs: number;       // 1000 por defecto
  doneSettleMs: number;      // 15000 por defecto (confirmación de "terminado")
  tempSensorHint?: string;   // filtro opcional de sensor (p. ej. "k10temp", "coretemp")
}

@Injectable()
export class AgentConfigService {
  readonly values: Readonly<AgentConfig>;
}
```

- **Usa / lo usan:** usa `zod`; lo usan `main.ts`, `BearerTokenGuard`, `metrics`, `t3` y `snapshot`.
- **Cómo se prueba:** pruebas unitarias del esquema Zod con entorno completo, con variables que faltan y con valores inválidos.
- **Fase:** 1.

## `metrics`

- **Qué hace:** recolecta CPU, RAM, disco raíz y temperatura del host leyendo `/proc`, `/sys` y `fs.statfs`.
- **Qué no hace:** no guarda histórico ni lanza `df` o `sensors`; lo que falla sale como `null`.
- **Ficheros:** `metrics/metrics.module.ts`, `metrics/linux-proc.reader.ts`, `metrics/metrics.service.ts`, `metrics/metrics.service.test.ts`.
- **Firmas:**

```ts
export interface CpuSample {
  idle: number;
  total: number;
}

@Injectable()
export class LinuxProcReader {
  readCpuSample(): Promise<CpuSample>;                                  // /proc/stat
  readMemInfo(): Promise<{ totalKb: number; availableKb: number }>;     // /proc/meminfo
  readRootDiskPercent(): Promise<number>;                               // fs.statfs('/')
  readTemperatureC(sensorHint?: string): Promise<number | null>;        // /sys/class/hwmon y thermal
}

@Injectable()
export class MetricsService {
  constructor(
    reader: LinuxProcReader,
    config: AgentConfigService,
  ) {}
  collect(): Promise<SystemMetrics>; // todas las métricas pueden ser null
}
```

- La primera lectura de CPU no tiene delta previo: `cpuPercent: null`. Las siguientes calculan el delta entre muestras.
- Temperatura: busca un sensor legible, filtrando por `tempSensorHint` si está definido; si no hay, `tempC: null`.
- Límites y redondeo: CPU y disco entre 0 y 100; RAM en GB con un decimal; `ramTotalGb` positivo o `null` si falla la lectura.
- **Usa / lo usan:** usa `AgentConfigService`, `@lighthouse/contracts` y `node:fs/promises`; lo usa `SnapshotService`.
- **Cómo se prueba:** `metrics.service.test.ts` con un `LinuxProcReader` doble (primera lectura sin delta, segunda con delta conocido, temperatura `null`, límites 0–100). Comprobación manual en CachyOS (fase 1) y Omarchy (fase 4) contra `btop` y `sensors`.
- **Fase:** 1; ajuste de `tempSensorHint` en Omarchy en la fase 4.

## `t3`

- **Qué hace:** consulta la API local de T3 en solo lectura y traduce los hilos a `ThreadSummary[]` con las reglas de atención.
- **Qué no hace:** no escribe en T3, no lee SQLite y no guarda estado en RAM ni en disco. No reproduce avisos.
- **Ficheros:** `t3/t3.module.ts`, `t3/t3-raw.schema.ts`, `t3/t3.client.ts`, `t3/thread-attention.evaluator.ts`, `t3/thread-attention.evaluator.test.ts`.

### `T3Client`

```ts
export type T3FetchResult =
  | { available: true; threads: RawT3Thread[] }
  | { available: false; reason: string };

@Injectable()
export class T3Client {
  constructor(config: AgentConfigService) {}
  fetchShellState(): Promise<T3FetchResult>; // GET /api/orchestration/shell, timeout 1000 ms
}
```

- Lee `t3BaseUrl` con `t3Token`, valida la respuesta con `t3-raw.schema.ts` y corta a los **1000 ms**. Cualquier fallo (timeout, conexión rechazada, 401, JSON o esquema inválido) devuelve `available: false` con el motivo; nunca lanza hacia el controlador.

Forma **conceptual** de la respuesta; **todos los nombres de campo de la API de T3 están sin verificar en la API** y se confirman en la fase 0:

```ts
export interface RawT3Request {
  id: string;              // sin verificar; candidato a attentionKey en waiting
  kind: string;            // sin verificar (pregunta, permiso, contraseña, enlace)
  summary?: string | null; // sin verificar; no se envía en la versión 1
  createdAt: number;       // sin verificar
}

export interface RawT3Thread {
  id: string;
  title: string;              // sin verificar; vacío -> "Sin título"
  status: string;             // sin verificar
  archivedAt: number | null;  // sin verificar
  settledAt: number | null;   // sin verificar (cerrado)
  settledOverride: boolean | null; // sin verificar
  snoozedUntil: number | null;     // sin verificar (pospuesto)
  delegatedFrom: { threadId: string; environmentId: string } | null; // sin verificar; hilos delegados
  parentThreadId: string | null;   // sin verificar; padre de un subagente nativo
  nativeSubagent: boolean;    // sin verificar; marca real por confirmar (subagente nativo)
  stoppedByUser: boolean;     // sin verificar
  pendingRequests: RawT3Request[]; // sin verificar
  lastRunId: string | null;   // sin verificar; candidato a attentionKey en done/failed
  lastRunEndedAt: number | null; // sin verificar; fin de la ejecución, candidato a since
  visitedAt: number | null;   // sin verificar
  updatedAt: number;          // sin verificar
}
```

### `evaluateThreads`

Función **pura**: mismas entradas, mismas salidas. No hay clase evaluadora ni `Map` en RAM.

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

1. **Excluye** hilos archivados, cerrados (`settledAt`/`settledOverride`) y pospuestos (`snoozedUntil`). Los **subagentes nativos** tampoco salen en la lista, pero antes sus peticiones pendientes pasan al hilo padre.
2. **Bifurcaciones creadas por el usuario:** son hilos normales.
3. **Peticiones pendientes (`waiting`):** si hay varias, se usa la más antigua. `attention: 'waiting'`, `since` = creación de la petición, `attentionKey` = id estable de esa petición. `waiting` gana a `failed` y `done`.
4. **Hilos delegados (`delegatedFrom`):** nunca avisan al terminar (`done`/`failed` no generan atención). Su pregunta o permiso se muestra en el hilo padre si ese padre está en este mismo PC; si no, se queda en el propio hilo delegado.
5. **Terminado o fallido:** `attention` es `done` o `failed` solo si el hilo no está trabajando y `nowMs - since >= doneSettleMs`. `since` = fin de la ejecución; `attentionKey` = id estable de esa ejecución. Si vuelve a trabajar durante la confirmación, desaparece la atención. Si lo detuvo el usuario, `attention: 'none'`.
6. **`activity`:** `running` si trabaja o está en los 15 s de confirmación, `stopped` si lo detuvo el usuario, `idle` en el resto. Con `attention: none` es lo que permite pintar «Trabajando» o «Visto».
7. **Título vacío:** se sustituye por «Sin título» para que un hilo raro no invalide todo el snapshot.
8. Devuelve `ThreadSummary` sin `detail` ni `pendingBackgroundTasks` (versión 1).

- **Usa / lo usan:** usa `@lighthouse/contracts`, los tipos de `t3-raw.schema.ts`, `zod` y `AgentConfigService` (`T3Client`). Lo llama `SnapshotService` y lo prueba `thread-attention.evaluator.test.ts`.
- **Cómo se prueba (Vitest):** pregunta inmediata; varias peticiones elige la más antigua; `waiting` gana a `failed`; confirmación de 15 s que no sale antes y se cancela si vuelve a trabajar; detenido por el usuario; bifurcación normal; excluidos archivados, cerrados y pospuestos; subagente nativo oculto pero con su permiso en el padre; permiso de delegado en el padre si coincide el PC y en el propio hilo si no; delegado terminado sin aviso; título vacío; `activity`; `T3Client` con `fetch` simulado (200 válido, 200 malformado, timeout, conexión rechazada → `available: false`).
- **Fase:** 0 (verificar `t3-raw.schema.ts` contra la API real) y 1 (implementación). La fase 6 añade detalle opcional, más información de delegados y detección de atascos.

## `snapshot`

- **Qué hace:** expone `GET /v1/snapshot` con autenticación, combinando métricas y T3 en paralelo.
- **Qué no hace:** no interpreta reglas de T3 ni lee sensores directamente; no expone `/health`.
- **Ficheros:** `snapshot/snapshot.module.ts`, `snapshot/snapshot.controller.ts`, `snapshot/bearer-token.guard.ts`, `snapshot/bearer-token.guard.test.ts`, `snapshot/snapshot.service.ts`, `snapshot/snapshot.service.test.ts`.

```ts
@Injectable()
export class BearerTokenGuard implements CanActivate {
  constructor(config: AgentConfigService) {}
  canActivate(context: ExecutionContext): boolean; // 401 si falla
}

@Injectable()
export class SnapshotService {
  constructor(
    metrics: MetricsService,
    t3Client: T3Client,
    config: AgentConfigService,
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
- **`SnapshotService.buildSnapshot`:** pide métricas y T3 en paralelo; si T3 falla, responde igualmente con `t3Available: false`, `threads: []` y las métricas disponibles; si una métrica falla, va como `null`. `host` = `config.hostName`; `collectedAt` = hora de construcción; valida el resultado con `SnapshotSchema` antes de devolverlo.
- **`SnapshotController`:** un solo endpoint. `main.ts` escucha solo en `127.0.0.1:<port>`; `tailscale serve` lo publica con HTTPS.
- **Usa / lo usan:** usa `MetricsService`, `T3Client`, `evaluateThreads`, `AgentConfigService` y `@lighthouse/contracts`; lo usa `AppModule` y, por red, la app.
- **Cómo se prueba:** `bearer-token.guard.test.ts` (sin cabecera, prefijo distinto, longitud distinta, token erróneo, token correcto); `snapshot.service.test.ts` (con dobles: T3 caído sigue dando snapshot válido con `SnapshotSchema.parse`); prueba de integración ligera con `TestingModule` (401 sin token, 200 con token).
- **Fase:** 1.

## Despliegue

- `deploy/lighthouse-agent.service.example` es una unidad systemd de usuario, sin secretos.
- Para que arranque sin iniciar sesión hace falta `loginctl enable-linger`.
- Escucha en `127.0.0.1`; se publica solo por Tailscale con `tailscale serve`.

## Pruebas y tooling

- Vitest en el agente con SWC, porque los decoradores de NestJS necesitan metadatos que `esbuild` no emite.
- TypeScript en modo ESM (`NodeNext`, extensiones `.js` en imports relativos); cuidado con `import type` en parámetros inyectados por constructor.
- Sin verificar: que NestJS 12 compile y arranque con TypeScript 6.0 en ESM puro (se comprueba al empezar la fase 1).
