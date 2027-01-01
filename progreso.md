# Progreso

## Dónde estamos (traspaso del 2027-01-01)
Fase de diseño. El usuario va a revisar la documentación. Solo existe código de la pantalla con datos de ejemplo en `mobile/`.

## Cómo trabajar con el usuario
- En español. Proponer cada paso y esperar respuesta antes de hacerlo. Enseñar antes de publicar.
- Usa vibe coding para trabajar y para aprender. El modo enseñanza es solo a petición: `/modo-aprendizaje`.

## Documentos para revisar
- `docs/arquitectura.md`: visión general, reglas de aviso, pantalla, fases y decisiones pendientes.
- `docs/modulos/contratos.md`: esquemas Zod de lo que viaja del agente a la app.
- `docs/modulos/agente.md`: agente NestJS (`config`, `metrics`, `t3`, `snapshot`).
- `docs/modulos/app.md`: app Expo, React Native frente a web y destino de cada fichero de `mobile/`.
- Diseño de Neon y crítica de Opus. Diagramas comprobados.

## Decisiones aprobadas
- Todo TypeScript, sin Python. NestJS 12 (agente), Expo SDK 58 (app), TanStack Query y Zod. El stack del usuario es NestJS, React y TS; está aprendiendo React Native.
- Panel de solo lectura, móvil apaisado, avisos de los hilos de los dos PC (Omarchy, el principal, y CachyOS) y recursos de ambos.
- Móvil dedicado: Redmi Note 12 5G, con HyperOS (sin ROM alternativa). No necesita la cuenta de T3; sí Tailscale y una clave de Lighthouse por PC.

## Aplicado sin consultar, por confirmar
- Repo público (se ofreció hacerlo privado), licencia MIT, hoja de ruta en el README, tema oscuro y orden de los hilos.

## Preguntas abiertas
| Pregunta | Propuesta |
|---|---|
| Con Omarchy apagado, ¿silencio aunque CachyOS espere? | Sí |
| ¿Cómo arranca la app tras reiniciar el móvil? | A mano al principio |
| ¿Cómo se meten los PC y sus claves? | Pantalla de ajustes |
| ¿Dónde se compila? | EAS (nube), pide cuenta de Expo |
| ¿Repetir cada minuto y ocultar el texto de las preguntas? | Sí |
| ¿Quién escribe? | Agente, la IA; pantallas, el usuario con guía |

- Versión de Android e HyperOS del Redmi.
- Monorepo (`apps/agent`, `apps/mobile`, `packages/contracts`) documentado, no creado: mover `mobile/` requiere visto bueno.

## Siguiente (sin aprobar)
- Ver el panel de ejemplo en el Redmi con Expo Go.
- Fase 0: token de solo lectura de T3, mirar la API y probar la pantalla en el Redmi (pide build propia).
- Primera versión útil (pantalla siempre encendida, sin control de pantalla): estimadas 1 a 3 horas de trabajo de la IA.

## Datos comprobados (en el PC con CachyOS)
- 2026-12-31: repo en github.com/brunobuendialegaz/lighthouse, un commit firmado. Pasaron tsc, 7 pruebas, expo-doctor y export Android. No probado en un móvil. `npm audit`: 3 avisos moderados sin revisar.
- T3 0.1.16 en CachyOS escucha en 127.0.0.1:3773; `GET /api/orchestration/shell` da 401 sin token. Token de lectura: `t3 auth session issue --scope orchestration:read` (no emitido).
- Si T3 ya ocupa `/` en `tailscale serve`, el agente necesitará otro puerto o ruta (no recogido en `docs/`).
- En la base local de T3, las peticiones están en `orchestration_v2_projection_runtime_requests` y los hilos delegados usan `delegatedFrom`.
- Desde el 2027-01-01 se trabaja desde Omarchy. Allí no se ha comprobado nada todavía (Node, T3, sensores).
- `progreso.md` va en el repo para compartirlo entre los dos PC. El repo es público: sin credenciales, direcciones ni datos personales.
