# Vac Map

[![Release](https://img.shields.io/github/v/release/papptronix/ha-vac-map?color=3f5fc4&label=release)](https://github.com/papptronix/ha-vac-map/releases/latest)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2026.1%2B-41BDF5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![HACS](https://img.shields.io/badge/HACS-Custom-41BDF5?logo=homeassistantcommunitystore&logoColor=white)](https://hacs.xyz/)
[![Tests](https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml/badge.svg)](https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml)
[![HACS validation](https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml/badge.svg)](https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml)

**A live 3D plan of your home, made from your robot vacuum's map.** Your vacuum has already measured every room. Vac Map
turns its map into a little house on your dashboard, and lights it the way your home is lit right now.

<p align="center"><img src="docs/house.png" alt="Vac Map on a wide screen: two floors of a house side by side, each room lit in its lights' own colours" width="860"></p>

## What it shows

- 💡 **Real light.** Each lit room glows in its lights' colour and brightness. Light spills through openings and stops at walls and shut doors.
- ☀️ **The real sun.** Shadows fall the way they do outside, gold in the evening and blue at night.
- 🌧️ **Your weather.** Clouds soften the sun. Rain, snow and fog fall around the house.
- 🚪 **Doors and locks.** Doors swing open, the garage door rolls up, and anything open or unlocked is named in red.
- 🏃 **Motion.** A soft glow in the room where something moves.
- 🤖 **The vacuum itself**, driving through the rooms while it cleans.
- 📺 **TVs** that light the room when they are on.
- 🌡️ **Temperatures** in every room, and a tap on a room for its lights and readings.

Tapping a room only opens its details, so nothing switches by accident. Everything runs in your browser from Home
Assistant's own data. Nothing is sent anywhere.

<p align="center"><img src="docs/phone.png" alt="Three phone screens: a floor by day, the same floor at night in the rain, and a room's lights and readings" width="860"></p>

## What you need

- A **Roborock** vacuum in Home Assistant's own [Roborock integration](https://www.home-assistant.io/integrations/roborock/), with a saved map. Rooms set up in the Roborock app come over with their names.
- Another vacuum, or none? You can draw the rooms yourself in the card's setup screen.

## Install

1. In HACS (Settings → Marketplace in Home Assistant 2026.11 and later), open the menu and choose **Custom repositories**. Add `https://github.com/papptronix/ha-vac-map` with the type **Dashboard**, then download **Vac Map**.
2. Reload the page in your browser.
3. On a dashboard, choose **Edit → Add card → Vac Map**.

By hand instead: copy `dist/ha-vac-map.js` to `/config/www/` and add `/local/ha-vac-map.js` as a JavaScript module under Settings → Dashboards → Resources.

## Set it up

<p align="center"><img src="docs/setup.png" alt="The setup screen: a drawing of the floor with its rooms, openings and doors, and buttons for each step" width="420"></p>

The card reads your map as soon as you add it: it finds the rooms, straightens the walls, fills in the furniture and finds
the openings. Then finish it on the drawing:

1. **Rooms.** Tap a room, give it a name and pick its **area**. Its lights, temperature, motion and music come from the area. Rooms still without one are yellow.
2. **Openings.** Tap a wall between two rooms to open it. Tap an opening to close it.
3. **Doors.** Tap a wall to put in a door, then pick its sensor and lock. A door wider than 190 cm becomes a garage door.
4. **TVs.** Tap the wall a TV hangs on.
5. **Draw** a room the vacuum never sees, like stairs or a closet. **Erase** what isn't yours: vacuums also map what they see through windows and glass doors.
6. **Direction and weather.** Turn each floor so they face the same way, say which way that is, and the sun will be right.

Add a floor for each map. On a phone you swipe between floors. On a wide screen they stand side by side.

## Moving around

| | Phone or tablet | Mouse |
|---|---|---|
| A room's details | Tap | Click |
| Turn | Twist two fingers | Drag with Shift or the right button |
| Zoom | Pinch | Ctrl + wheel |
| Move | Drag two fingers | Drag |
| Other floor | Swipe sideways | The buttons on top |

## Options in YAML

The setup screen writes all of this for you.

| Option | What it does |
|---|---|
| `north` | The compass direction the top of the plan faces, in degrees. Without it the sun has no direction. |
| `weather` | A `weather` entity. |
| `ground` | `false` leaves out the lawn. |
| `floors[].surface` | `wood`, `carpet`, `tile`, `stone` or `concrete`. A room can have its own `surface`. |
| `floors[].rotate` | Turns this floor: `0`, `90`, `180` or `270`. Each vacuum has its own idea of up, so floors may need different turns. |
| `floors[].boards` | `x` runs the wood boards side to side. |
| `floors[].rooms[].kind` | `garage`, `stairs`, or `open` for an area open to the floor below. |
| `floors[].rooms[].lights`, `temperature`, `humidity`, `motion`, `media` | Your own entities instead of the area's. |
| `floors[].rooms[].exclude` | Entities of the area to leave out. |

## Good to know

- The map is read once, when you set up the floor. If you change your rooms, press **Read the map again**: names and areas stay.
- One map per floor. A second vacuum on the same floor can't be joined on yet, but you can draw its rooms.
- Walls are straight and square. A round or slanted wall becomes a few steps.
- The vacuum moves when Home Assistant gets a new map picture, about every half minute while it cleans.
- Old wall tablets may find 3D heavy. The card draws only when something changes, moves or rains.

Something wrong with how your map is read? [Open an issue](https://github.com/papptronix/ha-vac-map/issues). A map shows the inside of your home, so only attach one if you're comfortable with everyone seeing it.

## Development

```sh
npm ci
npm test          # reading maps, walls
npm run demo      # the card on a made-up house: http://127.0.0.1:8099/demo/
npm run build && pytest test_browser
```

`dist/ha-vac-map.js` is built from `src/`: run `npm run build` before you commit.

## License

MIT. Includes [three.js](https://threejs.org) (MIT) and icons from [Material Design Icons](https://pictogrammers.com) (Apache 2.0).
