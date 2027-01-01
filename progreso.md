# Progreso

## Dónde estamos (traspaso del 2027-01-01)
Fase de diseño. Documentación repasada con el usuario por bloques (2027-01-01); quedan las preguntas abiertas. Solo existe código de la pantalla con datos de ejemplo en `mobile/`.

## Cómo trabajar con el usuario
- En español. Proponer cada paso y esperar respuesta antes de hacerlo. Enseñar antes de publicar.
- Objetivo: aprender arquitectura y tener en poco tiempo un producto final impresionante.
- El código lo escribe la IA, pero **todas las decisiones se preguntan** al usuario.
- Mucho peso en lo visual. Los diseños se hacen en Figma con su MCP (archivo «Panel Lighthouse»; el enlace no va en el repo).

## Documentos para revisar
- `docs/arquitectura.md`: visión general, reglas de aviso, pantalla, fases y decisiones pendientes.
- `docs/modulos/contratos.md`: esquemas Zod de lo que viaja del agente a la app.
- `docs/modulos/agente.md`: agente NestJS (`config`, `metrics`, `t3`, `quotas`, `snapshot`).
- `docs/modulos/app.md`: app Expo, React Native frente a web y destino de cada fichero de `mobile/`.
- Diseño de Neon y dos críticas de Opus. La segunda (2027-01-01, con `codebase-design`) dio la arquitectura por buena y corrigió: reglas de «terminado», delegados y pospuestos (copiando las de T3), estado de T3 en el snapshot, señal de pantalla con 10 s de margen, forma de los módulos del agente, temperatura, token y puerto. Diagramas revisados solo a mano.

## Decisiones aprobadas
- Todo TypeScript, sin Python. NestJS 12 (agente), Expo SDK 58 (app), TanStack Query y Zod. El stack del usuario es NestJS, React y TS; está aprendiendo React Native.
- Panel de solo lectura, móvil apaisado, avisos de los hilos de los dos PC (Omarchy, el principal, y CachyOS) y recursos de ambos.
- Móvil dedicado: Redmi Note 12 Pro 5G, con HyperOS (sin ROM alternativa). No necesita la cuenta de T3; sí Tailscale y una clave de Lighthouse por PC.
- Pantalla y avisos solo con datos de los sensores de Omarchy; sin ellos, apagada y sin avisar de nada, tampoco de CachyOS. Con ellos, avisos de los dos PC. Sustituye a la idea de detectar el uso del móvil principal: solo cubre ese caso si Omarchy está apagado o suspendido.
- La versión 1.0 solo mira. Para una v2: contestar desde el móvil preguntas con opciones (con la sugerida a un toque) y grabar audio para transcribir un prompt. Sin desbloqueo ni huella, con un interruptor en ajustes para desactivarlo. Notas en `docs/arquitectura.md`.
- Una espera repite el sonido cada minuto. Un plan pendiente de visto bueno cuenta como espera.
- Barras de cuota pequeñas y siempre visibles (Claude, OpenCode, Antigravity), solo la cuota de sesión (la semanal no hace falta). Salen de `~/.t3/caches/*.json` en Omarchy.
- Orden de fases cambiado: API y pantalla por separado, Omarchy primero, CachyOS en la 4 y apagado en la 5.
- El agente arranca al iniciar sesión, no antes (sin `enable-linger`): hasta entonces Lighthouse está apagado.
- Los PC y sus claves se meten en una pantalla de ajustes.
- La app se compila en local (Android Studio, SDK y NDK ya instalados en Omarchy; sin probar a compilar).
- Arranque automático si no es muy difícil; si no, a mano.
- La 1.0 llega hasta la fase 5 e incluye apagar la pantalla.
- La pregunta del agente sale oculta y se ve al tocar la tarjeta (fase 6). En la v2, al tocarla: opciones para elegir si T3 las da; si no, botón para grabar voz. El diseño de la tarjeta ya debe contar con esto.
- Aprobado reorganizar en monorepo (`mobile/` pasa a `apps/mobile`); sin hacer.
- El repo se queda público, con licencia MIT.

## Aplicado sin consultar, por confirmar
- Hoja de ruta en el README (confirmada con el orden de fases), tema oscuro y orden de los hilos (se deciden al diseñar).

## Preguntas abiertas
| Pregunta | Propuesta |
|---|---|
| Si el apagado real es frágil, ¿vale pantalla en negro? | Decidir tras la fase 0 |

- Redmi Note 12 Pro 5G ya actualizado: HyperOS 2.0.17.0 (UMOMIXM), Android 14, parche 2026-11-01. Falta configurarlo entero.

## Siguiente (sin aprobar)
- Diseñar el panel en Figma, preguntando antes cada decisión visual. Pendiente: si la pregunta trae opciones, ¿también botón de voz? (propuesta: sí, más pequeño).
- Configurar el Redmi y ver en él el panel de ejemplo con Expo Go.
- Fase 0: token de solo lectura de T3, mirar la API y probar la pantalla (pide build propia).
- Primera versión útil: fases 1 a 3 (pantalla siempre encendida).

## Datos comprobados
- 2026-12-31: repo en github.com/brunobuendialegaz/lighthouse, un commit firmado. Pasaron tsc, 7 pruebas, expo-doctor y export Android. No probado en un móvil. `npm audit`: 3 avisos moderados sin revisar.
- T3 0.1.16 en CachyOS escucha en 127.0.0.1:3773; `GET /api/orchestration/shell` da 401 sin token. Token de lectura: `t3 auth session issue --scope orchestration:read` (no emitido).
- Lighthouse usará el puerto 8443 de `tailscale serve`, porque T3 puede ocupar el 443.
- En la base local de T3, las peticiones están en `orchestration_v2_projection_runtime_requests`. `delegatedFrom` es solo para delegados desde otro equipo.
- Desde el 2027-01-01 se trabaja desde Omarchy. Allí: Node 26.14.0, T3 0.1.15 en 127.0.0.1:3773 (proceso hijo de la app de escritorio), CPU en el sensor `k10temp`, `Linger=no`, nada publicado en `tailscale serve`.
- Campos y regla de aviso de la API de T3 vistos en su código (0.1.15), sin respuesta real. El token dura 30 días sin `--ttl`.
- `progreso.md` va en el repo para compartirlo entre los dos PC. El repo es público: sin credenciales, direcciones ni datos personales.
