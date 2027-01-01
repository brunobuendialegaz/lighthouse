# Módulo: contratos (`packages/contracts`)

> Diseño; este paquete todavía no existe en el repositorio. Contexto en [arquitectura](../arquitectura.md).

## Qué hace

Define y valida con Zod el contrato HTTP entre los agentes y la app móvil.

## Qué no hace

- No tiene lógica de negocio: ni ordenación de hilos, ni reglas de T3, ni estado de avisos.
- No depende de Node ni de React Native; solo de `zod`.
- No guarda ni transporta nada por sí mismo: son esquemas y tipos.

## Ficheros

```text
packages/contracts/
├── package.json                  # "@lighthouse/contracts", type module, build tsc -> dist/
├── tsconfig.json
└── src/
    ├── index.ts                  # re-exporta esquemas, tipos y parseSnapshot
    ├── metrics.schema.ts
    ├── thread.schema.ts
    ├── snapshot.schema.ts
    └── snapshot.schema.test.ts
```

## Esquemas y funciones principales

### Métricas (`metrics.schema.ts`)

Cada métrica puede ser `null`: un disco que falla, la primera lectura de CPU o un sensor de temperatura ausente no invalidan el snapshot.

```ts
export const SystemMetricsSchema = z.object({
  cpuPercent: z.number().min(0).max(100).nullable(),
  ramUsedGb: z.number().nonnegative().nullable(),
  ramTotalGb: z.number().positive().nullable(),
  diskPercent: z.number().min(0).max(100).nullable(),
  tempC: z.number().min(-50).max(150).nullable(),
});

export type SystemMetrics = z.infer<typeof SystemMetricsSchema>;
```

### Hilo (`thread.schema.ts`)

```ts
export const AttentionStateSchema = z.enum(['none', 'waiting', 'done', 'failed']);
export const ThreadActivitySchema = z.enum(['running', 'idle', 'stopped']);

export const ThreadSummarySchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    activity: ThreadActivitySchema,
    attention: AttentionStateSchema,
    attentionKey: z.string().min(1).nullable(),
    since: z.number().int().nonnegative(),
    visitedAt: z.number().int().nonnegative().nullable(),
  })
  .superRefine((thread, ctx) => {
    if (thread.attention !== 'none' && thread.attentionKey === null) {
      ctx.addIssue({
        code: 'custom', // Zod 4: ya no se usa z.ZodIssueCode.custom
        path: ['attentionKey'],
        message: 'attentionKey es obligatorio cuando attention no es "none"',
      });
    }
  });

export type AttentionState = z.infer<typeof AttentionStateSchema>;
export type ThreadActivity = z.infer<typeof ThreadActivitySchema>;
export type ThreadSummary = z.infer<typeof ThreadSummarySchema>;
```

- `activity` distingue «Trabajando» de «Ocioso/Detenido» cuando `attention` es `none`; `attention` solo indica si necesita atención.
- `attentionKey` identifica el suceso concreto (id de la petición en `waiting`; id de la ejecución en `done`/`failed`). La app lo combina con su id local de PC para no repetir avisos al reiniciar.
- `since` es el fin de la ejecución (`done`/`failed`) o la creación de la petición (`waiting`). El agente usa `ahora - since` para los 15 s de confirmación; la app, `collectedAt - since` para el límite de 10 min.
- `visitedAt` es la última apertura del hilo en el PC; si es `>= since`, la app silencia `done`/`failed`.
- **Sin** `detail` ni `pendingBackgroundTasks` en la versión 1. Se añadirán como campos opcionales en la fase 6 (el texto de las peticiones, oculto por defecto).

### Snapshot (`snapshot.schema.ts`)

```ts
export const T3StatusSchema = z.enum(['ok', 'down', 'unauthorized', 'incompatible']);

export const QuotaSchema = z.object({
  provider: z.string().min(1),                          // "claude", "opencode", "antigravity"
  usedPercent: z.number().min(0).max(100).nullable(),   // ventana de sesión
  resetsAt: z.number().int().nonnegative().nullable(),
  windowMins: z.number().int().positive().nullable(),
  checkedAt: z.number().int().nonnegative().nullable(), // cuándo lo consultó T3
});

export const SnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  host: z.string().min(1),
  collectedAt: z.number().int().nonnegative(),
  t3Status: T3StatusSchema,
  skippedThreads: z.number().int().nonnegative(),
  metrics: SystemMetricsSchema,
  quotas: z.array(QuotaSchema),                          // vacío si este PC no las publica
  threads: z.array(ThreadSummarySchema),
});

export type T3Status = z.infer<typeof T3StatusSchema>;
export type Quota = z.infer<typeof QuotaSchema>;
export type Snapshot = z.infer<typeof SnapshotSchema>;
export function parseSnapshot(input: unknown): Snapshot;
```

- `host` es texto libre, no una lista de máquinas concretas, para que el contrato sea público y no nombre equipos.
- `schemaVersion: 1` detecta desajustes si se actualiza un PC antes que el móvil.
- `collectedAt` es la hora del agente al construir el snapshot; sirve para avisos y depuración.
- `t3Status` sustituye al antiguo booleano: `ok` si T3 respondió con la forma esperada; `down` si falló la consulta (timeout, conexión rechazada u otro error HTTP); `unauthorized` si T3 respondió 401; `incompatible` si la respuesta no tiene la forma esperada en conjunto. `metrics` y `threads` pueden venir igualmente (las métricas pueden ser `null`; `threads` puede ir vacío).
- `skippedThreads` es el número de hilos que el agente descartó por no validar sus campos (entero >= 0). Un hilo inválido no tumba la lista. La app muestra T3 con problemas o con `skippedThreads > 0` como aviso dentro del panel, sin cambiar la señal `online`.
- `parseSnapshot` es el único punto de entrada que usan la app y las pruebas.

## Qué usa y quién lo usa

- Usa: `zod` (misma versión major en todo el monorepo).
- Lo usan: el [agente](../modulos/agente.md) (`metrics`, `t3`, `snapshot`) y la [app](../modulos/app.md) (`api`, `logic`, `data`, `components`).

```mermaid
flowchart LR
  Zod["zod"]
  C["@lighthouse/contracts"]
  A["apps/agent: metrics, t3, snapshot"]
  M["apps/mobile: api, logic, data, components"]
  C --> Zod
  A --> C
  M --> C
```

## Compilación en el monorepo

- `contracts` se compila con `tsc` a `dist/` (`"type": "module"`).
- Un script en la raíz compila `packages/contracts` antes de arrancar el agente o Metro; en desarrollo se usa `tsc -w`.
- No hay `metro.config.js`: Expo configura los monorepos desde SDK 52.
- No se usa `esbuild`/`tsx` para el agente si depende de `emitDecoratorMetadata`.

## Cómo se prueba

- Vitest en `packages/contracts/src/snapshot.schema.test.ts` (en `agent` también Vitest con SWC; en `mobile` se mantiene `node --test` con imports `.ts`).
- Casos: snapshot válido; métricas a `null`; `attention !== 'none'` con `attentionKey: null` debe fallar; `attention: 'none'` con `attentionKey: null` debe pasar; `t3Status` válido e inválido; `skippedThreads` negativo falla; `schemaVersion` distinto de 1; campos inválidos o tipos cambiados.

## Fase

Fase 1. Se amplía con campos opcionales en las fases 6 y 7.
