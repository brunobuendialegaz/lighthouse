# Lighthouse

Un Android en horizontal sobre la mesa que avisa cuando un agente de [T3 Code](https://github.com/pingdotgg/t3code) necesita atención y muestra cómo van los equipos.

> Primer boceto: la pantalla funciona con datos de ejemplo. Todavía no se conecta a nada.

## El problema

Con varios hilos a la vez es fácil no enterarse de que uno ha terminado o está esperando respuesta, y toca revisarlos a mano.

## La idea

| Mitad izquierda | Mitad derecha |
|---|---|
| Hilos de T3 de todos los equipos, primero los que te esperan | CPU, RAM, disco y temperatura de cada equipo |

```mermaid
flowchart LR
  A[Servicio en Omarchy] -- Tailscale --> P[App en el móvil]
  B[Servicio en CachyOS] -- Tailscale --> P
```

El panel solo lee: desde él no se puede controlar ningún equipo.

## Hoja de ruta

- [x] Pantalla dividida con datos de ejemplo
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

Escanea el código QR con Expo Go. `npm test` ejecuta las pruebas del orden de los hilos.

## Mapa del código, pensando en web

| Fichero en `mobile/` | Qué es | Parecido en web |
|---|---|---|
| `App.tsx` | Componente raíz: pantalla encendida y en horizontal (lo arranca `index.ts`) | `App.tsx` |
| `src/screens/PanelScreen.tsx` | Las dos mitades | Una página |
| `src/components/` | Tarjetas y barras | Componentes de React |
| `src/logic/sortThreads.ts` | Qué hilo va primero | Lógica sin interfaz |
| `src/data/mock.ts` | Datos de ejemplo | Respuesta falsa de una API |
| `src/theme.ts` | Colores | Variables CSS |

La diferencia principal con la web: en lugar de `div` y `span` se usan `View` y `Text`, y los estilos son objetos de JavaScript con flexbox.
