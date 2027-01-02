# Lighthouse

Un Android en horizontal sobre la mesa que avisa cuando un agente de [T3 Code](https://github.com/pingdotgg/t3code) necesita atención y muestra cómo van los equipos.

> En desarrollo: el diseño ya funciona en el móvil con datos de ejemplo. Todavía no se conecta a nada.

## El problema

Con varios hilos a la vez es fácil no enterarse de que uno ha terminado o está esperando respuesta, y toca revisarlos a mano.

## La idea

| Zona | Qué muestra |
|---|---|
| Izquierda (dos tercios) | Hilos de T3 de todos los equipos; lo que espera, falla o termina ocupa un bloque grande |
| Derecha | CPU, RAM, disco y temperatura de cada equipo |
| Abajo | Cuota de sesión de Claude, OpenCode y Antigravity |

La luz del fondo late con el color del aviso: ámbar si hay una pregunta, verde al terminar y rojo si falla.

```mermaid
flowchart LR
  A[Servicio en Omarchy] -- Tailscale --> P[App en el móvil]
  B[Servicio en CachyOS] -- Tailscale --> P
```

El panel solo lee: desde él no se puede controlar ningún equipo.

## Hoja de ruta

- [x] Diseño en el móvil con datos de ejemplo
- [ ] Pruebas previas: la API de T3 y el control de la pantalla del móvil
- [ ] Servicio en Omarchy con los hilos, los recursos y las cuotas reales
- [ ] Sonido y vibración: insistir si hay una pregunta, una sola vez si un hilo termina
- [ ] El mismo servicio en CachyOS
- [ ] Pantalla según el PC principal: encendida mientras da datos, apagada cuando no, sin desbloquear
- [ ] Qué está preguntando cada hilo
- [ ] Delegados en marcha y aviso de hilos atascados
- [ ] PR pendientes y procesos olvidados

### Límites de Android que hay que probar

Encender la pantalla y mostrarse sobre el bloqueo no se puede hacer desde Expo Go: hará falta código nativo y una *development build*. Además, apagar y volver a encender la pantalla depende de permisos y del fabricante, y con el móvil sin cargar Android limita la red en reposo. Si no sale fiable, la alternativa es dejar la pantalla encendida en negro con el brillo al mínimo.

## Probarlo

Necesitas Node 24 y [Expo Go](https://expo.dev/go) en el móvil, en la misma red que el PC.

```sh
cd mobile
npm install
npx expo start
```

Escanea el código QR con Expo Go. `npm test` ejecuta las pruebas de la lógica y `npm run lint` revisa el código. Con datos de ejemplo, al tocar el nombre de un equipo se cambia de escena.

## Mapa del código, pensando en web

| Fichero en `mobile/` | Qué es | Parecido en web |
|---|---|---|
| `App.tsx` | Componente raíz: pantalla encendida y en horizontal (lo arranca `index.ts`) | `App.tsx` |
| `src/screens/PanelScreen.tsx` | El panel | Una página |
| `src/components/` | Bloque, filas, equipos, cuotas y luces | Componentes de React |
| `src/logic/` | Qué hilo va primero, cuándo late la luz, cuotas y textos | Lógica sin interfaz |
| `src/screen/useBurnInGuard.ts` | Mueve un poco el contenido para no quemar la pantalla | Un hook |
| `src/data/mock.ts` | Datos de ejemplo | Respuesta falsa de una API |
| `src/theme.ts` | Colores | Variables CSS |

La diferencia principal con la web: en lugar de `div` y `span` se usan `View` y `Text`, y los estilos son objetos de JavaScript con flexbox.
