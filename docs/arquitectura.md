# Arquitectura de Lighthouse

> Propuesta, pendiente de aprobar. De todo esto solo existe la pantalla con datos de ejemplo en `mobile/`, que se trasladará a `apps/mobile`; el resto es diseño.

## Qué hace

1. Avisar cuando un hilo de T3 Code **te está esperando** o **ha terminado de verdad**, sin falsas alarmas.
2. Mostrar CPU, RAM, disco y temperatura de dos PC Linux (Omarchy, el principal, y CachyOS).
3. Estar encendido y fijo mientras el PC principal responde, y apagarse (o quedarse en negro, según la decisión pendiente) cuando no, sin desbloquear.
4. Solo leer: desde el panel no se controla ningún equipo.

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
| **API de T3** (`GET /api/orchestration/shell`) con token de solo lectura | **Elegida.** Es la que usan los clientes de T3 y ya trae calculado qué está pendiente. Los nombres exactos de sus campos están «sin verificar en la API» (fase 0). |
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
  "t3Available": true,
  "metrics": {
    "cpuPercent": 24,
    "ramUsedGb": 12.4,
    "ramTotalGb": 32,
    "diskPercent": 61,
    "tempC": 58
  },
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
| Hilo archivado, cerrado o pospuesto | Lo excluye |
| Subagente nativo | No sale en la lista ni avisa al terminar; su pregunta o permiso se muestra en el hilo padre |
| Hilo esperando (pregunta, permiso, contraseña o enlace) | `waiting`, con la petición más antigua; gana a `failed` y `done`. `since` es la creación de la petición |
| Hilo terminado o fallido | `done` o `failed` solo si `ahora - since >= 15 s` sin volver a trabajar. `since` es el fin de la ejecución |
| Hilo detenido por el usuario | Sin aviso (`attention: none`) |
| Hilo delegado (`delegatedFrom`) | No avisa al terminar. Su pregunta o permiso se muestra en el padre si está en el mismo PC; si no, en el propio hilo delegado |
| Bifurcación creada por el usuario | Como un hilo normal |
| Título vacío | El agente pone «Sin título» |

Las tareas en segundo plano ya no silencian un `done`; la versión 1 ni siquiera las envía. Si hay varias peticiones pendientes en un hilo se usa la más antigua.

**En la app** se decide cuándo suena y cómo se ve (detalle en [app](modulos/app.md)):

| Situación | Aviso |
|---|---|
| `waiting` | Sonido y vibración al momento, y se repite cada minuto mientras siga esperando |
| `waiting` silenciado (descartado) | Sin sonido; la tarjeta sigue arriba como «pregunta silenciada» |
| `done` o `failed` reciente (`collectedAt - since < 10 min`) | Una sola vez |
| `done` o `failed` antiguo (más de 10 min) | No suena; se registra como ya avisado y sigue visible como terminado o fallido |
| `done` o `failed` descartado o abierto en el PC (`visitedAt >= since`) | Pasa a «Visto» y no suena |
| PC que no responde | No se avisa con sus datos antiguos |

- Un único tic de 1 s evalúa avisos y estado de pantalla con los últimos datos, sin esperar a que cambien.
- En cada evaluación suena como mucho un sonido, el más urgente (`waiting` > `failed` > `done`). La repetición de `waiting` usa un único `lastRepeatedAt` global.
- La memoria de avisos se carga antes de evaluar nada. Las claves se podan a los 7 días desde la última vez que se vieron.
- Abrir un hilo en el PC silencia un «terminado», pero **nunca una pregunta sin responder**.

## Pantalla

La pantalla sigue solo al PC principal (debe haber exactamente uno; sin PCs configurados se muestra `error` con «configura un PC»).

| Estado | Qué se ve |
|---|---|
| `panel` | El panel normal, con los dos PCs y los hilos |
| `sin_respuesta` | «Conectando»; intentando hablar con el PC principal |
| `apagada` | Pantalla apagada (o en negro, según la decisión pendiente) |
| `error` | Pantalla encendida con el motivo del problema |

Señales del PC principal, derivadas de la respuesta HTTP y de la red del móvil:

| Señal | Cuándo |
|---|---|
| `online` | HTTP 200 y `t3Available: true` |
| `host_error` | Hubo respuesta HTTP con problema: 401, 502/503, otros 4xx/5xx, payload inválido o `t3Available: false` |
| `no_response` | Timeout de 4000 ms |
| `no_network` | El móvil sin red o fallo de conexión inmediato (a confirmar en fase 0) |

Estado inicial: `sin_respuesta`, que cuenta desde el arranque de la app. Tabla completa de transiciones:

| Estado actual | Señal | Estado siguiente | Nota |
|---|---|---|---|
| cualquiera | `online` | `panel` | |
| cualquiera | `host_error` | `error` | También desde `apagada`: hubo respuesta real del PC |
| `panel` o `error` | `no_response` | `sin_respuesta` | Empieza a contar |
| `sin_respuesta` | `no_response` durante 60 s | `apagada` | |
| `sin_respuesta` | `no_response` menos de 60 s | `sin_respuesta` | Sigue contando |
| `apagada` | `no_response` | `apagada` | |
| `panel`, `sin_respuesta` o `error` | `no_network` | `error` | Pantalla encendida; reinicia la cuenta |
| `apagada` | `no_network` | `apagada` | Un problema del móvil no enciende la pantalla apagada |

```mermaid
stateDiagram-v2
  [*] --> sin_respuesta
  sin_respuesta --> panel: online
  sin_respuesta --> error: host_error o no_network
  sin_respuesta --> apagada: no_response 60 s
  panel --> sin_respuesta: no_response
  panel --> error: host_error o no_network
  error --> panel: online
  error --> sin_respuesta: no_response
  error --> error: host_error o no_network
  apagada --> panel: online
  apagada --> error: host_error
```

**Límite de Android:** al pausarse la Activity, React Native para los temporizadores JS; TanStack Query no pausa el sondeo por sí mismo en React Native. Un foreground service o un wakelock no bastan solos: haría falta sondeo en Kotlin o una tarea headless. Doze no aplica con el móvil enchufado; falta probar HyperOS en el Redmi Note 12.

Hay dos opciones de pantalla apagada y la fase 0 prueba ambas en el Redmi Note 12 para borrar la otra:

- **A, apagado real:** soltar «mantener encendida» y dejar vencer el tiempo de pantalla (sin permisos), o `lockNow()` (requiere administrador del dispositivo). Encender exige sondeo nativo o headless y el permiso `TURN_SCREEN_ON` en Android 14/15.
- **B, negro con brillo mínimo y app viva:** más simple; el táctil sigue activo, hace falta modo inmersivo y que el modal de ajustes no quede encima. Cambia el requisito («en negro» en vez de «apagada»). Bajar el brillo de la propia ventana no requiere `WRITE_SETTINGS`.

Detalle en [app](modulos/app.md); la decisión está en pendientes.

## Seguridad

- El agente escucha solo en `127.0.0.1` y se publica en la red privada con `tailscale serve` (HTTPS).
- Cada PC tiene su token para el móvil, comprobado con `Authorization: Bearer` y comparación en tiempo constante. Se puede cambiar si el móvil se pierde.
- El acceso a T3 es de solo lectura y su token no sale del PC; el móvil nunca habla con T3.
- El texto de las peticiones puede contener comandos o rutas: **oculto por defecto**. En la versión 1 ni siquiera se envía; se habilita en la fase 6.
- El repo es público: sin tokens, direcciones, nombres de red, datos personales ni rutas absolutas. Los tokens del móvil irán a `expo-secure-store` (decisión pendiente sobre cómo se introducen).

## Fases

| Fase | Contenido | Cómo se comprueba |
|---|---|---|
| 0 | Verificar la API de T3; prototipo de pantalla y probar las opciones A y B en el Redmi Note 12; medir cómo se ven apagado, suspendido, Tailscale caído y Wi-Fi sin Internet | Se ve un permiso pendiente; la pantalla se apaga y se enciende sola con la opción elegida |
| 1 | Contratos y agente en la CachyOS | `GET /v1/snapshot` coincide con T3; pruebas con Vitest |
| 2 | App con datos reales y estados de error | Parar el agente se ve como `error`; configurar PCs y tokens |
| 3 | Avisos (sonido, vibración, silenciar, visto) | Pruebas automáticas de `alertEngine` y casos reales |
| 4 | Agente en la Omarchy | Suspender y despertar; ajustar sensor de temperatura |
| 5 | Build propia (no Expo Go) y pantalla completa; decisión de autoarranque | Una semana de uso |
| 6 | Detalle de peticiones, delegados y atascos | |
| 7 | PR pendientes, procesos olvidados y cuotas | |

## Sin verificar

- La API de T3 (`GET /api/orchestration/shell`): estructura y todos los nombres de campo nuevos (`settledAt`, `settledOverride`, `snoozedUntil`, `delegatedFrom`, `visitedAt`, peticiones pendientes, identificador estable de petición/ejecución, cómo se detecta un subagente nativo o un hilo detenido por el usuario); cuánto dura su token de solo lectura.
- Cómo se clasifica de verdad cada fallo de red (PC apagado, suspendido, Tailscale caído en el móvil, Wi-Fi sin Internet) en el Redmi Note 12.
- NestJS 12 en ESM puro con TypeScript 6.0 (`nest build`, decoradores, `NodeNext`).
- Versiones y APIs de los paquetes de Expo SDK 58 aún no instalados: `expo-audio`, `expo-secure-store`, `@react-native-async-storage/async-storage`, `@react-native-community/netinfo`, brillo y módulo nativo.
- Redmi Note 12 5G: versión de Android e HyperOS, permisos reales para encender o apagar la pantalla sin desbloquear y comportamiento de temporizadores y red en segundo plano.
- Sensores de temperatura y versión de T3 en Omarchy y CachyOS; `tailscale serve` con HTTPS en ambos.
- De dónde sacar las cuotas, los procesos olvidados y los PR pendientes.

## Decisiones pendientes

1. Con Omarchy apagado, ¿suena algo de CachyOS? **Recomendación:** no; pantalla apagada = silencio.
2. Si el apagado real resulta frágil, ¿vale pantalla en negro? Se decide tras la fase 0.
3. Tras reiniciar el móvil, ¿abrir la app a mano, autoarranque o como launcher? **Recomendación:** a mano al principio; decidir en la fase 5.
4. Configurar PC y tokens: ¿pantalla de ajustes con `expo-secure-store` o un `.env.local` ignorado por git (token dentro del APK; rotarlo exige recompilar)? **Recomendación:** pantalla de ajustes.
5. Siguen abiertas: compilar con EAS en la nube o con el SDK local; repetir cada minuto; texto de las peticiones oculto por defecto.

## Módulos

- [Contratos (`packages/contracts`)](modulos/contratos.md)
- [Agente (`apps/agent`)](modulos/agente.md)
- [App (`apps/mobile`)](modulos/app.md)
