<img src="docs/banner.png" alt="Vac Map" width="100%">

[![Release](https://img.shields.io/github/v/release/papptronix/ha-vac-map?color=c8922a&label=release)](https://github.com/papptronix/ha-vac-map/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/papptronix/ha-vac-map/total?color=c8922a)](https://github.com/papptronix/ha-vac-map/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2026.1%2B-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![HACS](https://img.shields.io/badge/HACS-Default-41BDF5?logo=homeassistantcommunitystore&logoColor=white)](https://my.home-assistant.io/redirect/hacs_repository/?owner=papptronix&repository=ha-vac-map&category=plugin)
[![License: MIT](https://img.shields.io/github/license/papptronix/ha-vac-map?color=c8922a)](LICENSE)

[![Tests](https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml/badge.svg)](https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml)
[![HACS validation](https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml/badge.svg)](https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml)
[![CodeQL](https://github.com/papptronix/ha-vac-map/actions/workflows/codeql.yml/badge.svg)](https://github.com/papptronix/ha-vac-map/actions/workflows/codeql.yml)

**A live 3D floor plan, built from your robot vacuum's map.** Your vacuum has already measured every room. Vac Map turns
that into a small 3D house that looks the way your home does right now.

<p align="center"><img src="docs/hero.png" alt="Build your floor plan from a vacuum map: the flat, coloured map, then walls rising from it, then the finished 3D home with its rooms lit" width="800"></p>

## Why Vac Map

- 🧹 **No drawing.** Rooms, names, walls and openings come from the map your Roborock already made.
- 💡 **Real light.** Each room glows in its lamps' own colour, spilling through doorways and stopping at walls.
- ☀️ **Sun and weather.** The sun stands where it does outside, and rain falls around the house when it rains.
- 🚪 **Doors and locks.** They open, close and warn you, right where they are.
- 🌡️ **Every room at a glance.** Temperature, motion and TVs, on the plan.
- 🤖 **Your vacuum, live.** Watch it move through the house as it cleans.
- 👆 **Tap a room** for its lights and readings.
- 🏘️ **Every floor.** Swipe from one to the next.
- ✏️ **Finish it your way.** Add stairs, doors and TVs, or erase what the vacuum saw through a window.
- 🔒 **Private.** It runs in your browser, and nothing leaves your home.

<p align="center"><img src="docs/screens.png" alt="Vac Map on three phones: by day, at night in the rain, and a room's lights and readings" width="800"></p>

## How it works

The card reads the map picture from Home Assistant's Roborock integration, finds the rooms by their colours, and builds
straight walls and doorways from them. You match each room to a Home Assistant area once, and its lights and sensors
follow. From then on it is a live view: it redraws when something in your home changes.

## What you need

- Home Assistant 2026.1 or later, with [HACS](https://hacs.xyz/) (built in as **Marketplace** since 2026.11)
- A **Roborock** in Home Assistant's [Roborock integration](https://www.home-assistant.io/integrations/roborock/). With
  another vacuum, or none, you can draw the rooms yourself

## Install (about 5 minutes)

1. **Get it.** [![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=papptronix&repository=ha-vac-map&category=plugin)
   then **Download**. By hand: open HACS (Settings → Marketplace in Home Assistant 2026.11 and later), search for
   **Vac Map** and download it. It is in the HACS default list: no custom repository needed.
2. **Reload the page**, so your browser loads the card.
3. **Add the card.** Edit a dashboard → **Add card** → **Vac Map**. It reads your map by itself.
4. **Finish it** on the setup screen, below.

---

## Set up

<img src="docs/setup.png" alt="The setup screen: a drawing of the floor with buttons for rooms, openings, doors and TVs" width="300" align="right">

The card reads your map by itself: rooms, names, walls and openings. Then tap the drawing to finish it.

- **Rooms:** pick each one's area. Its lights and sensors follow.
- **Openings:** tap a wall to open it.
- **Doors and TVs:** tap the wall they are on.
- **Draw** what the vacuum never sees, like stairs.
- **Erase** what isn't yours. Vacuums also map what they see through windows.

Add a floor for each map. Turn them all the same way, say which way that is, and the sun will be right.

<br clear="right">

## Using it

| | Touch | Mouse |
|---|---|---|
| A room's lights and readings | Tap it | Click it |
| Zoom | Pinch | Ctrl + wheel |
| Turn | Twist | Shift + drag |
| Move | Drag with two fingers | Drag |
| Next floor | Swipe | The buttons at the top |

## Options

The setup screen writes these for you.

| Option | What it does |
|---|---|
| `north` | The compass direction the top of the plan faces, in degrees |
| `weather` | A `weather` entity |
| `ground` | `false` leaves out the lawn |
| `floors[].rotate` | `0`, `90`, `180` or `270` |
| `floors[].surface` | `wood`, `carpet`, `tile`, `stone` or `concrete`; a room can have its own |
| `floors[].boards` | `x` runs wood boards side to side |
| `rooms[].kind` | `garage`, `stairs`, or `open` for an area open to the floor below |
| `rooms[].lights`, `temperature`, `humidity`, `motion`, `media` | Your own entities instead of the area's |
| `rooms[].exclude` | Entities of the area to leave out |

## Good to know

- Changed your rooms? Press **Read the map again**. Names, areas, doors and what you drew or erased stay.
- Two rooms side by side in the same map colour are read as one. Draw a box over one of them to split it.
- A map that lies at an angle works, with stepped walls.
- A room under about 1 m² may be missed. Draw it.
- One map per floor for now. Draw the rooms of a second vacuum on the same floor.
- Walls are straight and square, so a round wall becomes a few steps.
- The vacuum moves each time Home Assistant gets a new map picture.
- Without HACS: copy `dist/ha-vac-map.js` to `/config/www/` and add `/local/ha-vac-map.js` as a JavaScript module resource.

## Privacy

Everything happens in your browser, with your own Home Assistant. Your map is never sent anywhere.

## Development

`npm ci`, then `npm test` for reading maps, `npm run demo` for the card on a made-up house, and
`npm run build && pytest test_browser` for the browser tests. Commit `dist` with your change.

## Help

[Open an issue](https://github.com/papptronix/ha-vac-map/issues). A map shows the inside of your home, so only attach one
if you're comfortable with everyone seeing it. Found a security problem? See [SECURITY.md](SECURITY.md).

## Credits

Built with [three.js](https://threejs.org) (MIT) and [Material Design Icons](https://pictogrammers.com) (Apache-2.0). Their
full license texts are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).

## Licence

[MIT](LICENSE)
