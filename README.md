<p align="center"><img src="docs/brand/logo@2x.png" alt="Vac Map" width="400"></p>

<h3 align="center">A live 3D floor plan for Home Assistant.</h3>

<p align="center">
  <a href="https://github.com/papptronix/ha-vac-map/releases/latest"><img src="https://img.shields.io/github/v/release/papptronix/ha-vac-map?color=c8922a&label=release" alt="Release"></a>
  <a href="https://github.com/papptronix/ha-vac-map/releases"><img src="https://img.shields.io/github/downloads/papptronix/ha-vac-map/total?color=c8922a" alt="Downloads"></a>
  <a href="https://www.home-assistant.io/"><img src="https://img.shields.io/badge/Home%20Assistant-2026.1%2B-41BDF5?logo=homeassistant&logoColor=white" alt="Home Assistant 2026.1 or later"></a>
  <a href="https://github.com/hacs/default/pull/16970"><img src="https://img.shields.io/github/pulls/detail/state/hacs/default/16970?label=HACS%20default%20list&logo=homeassistantcommunitystore&logoColor=white" alt="State of the pull request to the HACS default list"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/papptronix/ha-vac-map?color=c8922a" alt="MIT license"></a>
</p>
<p align="center">
  <a href="https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml"><img src="https://github.com/papptronix/ha-vac-map/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml"><img src="https://github.com/papptronix/ha-vac-map/actions/workflows/hacs.yml/badge.svg" alt="HACS validation"></a>
  <a href="https://github.com/papptronix/ha-vac-map/actions/workflows/codeql.yml"><img src="https://github.com/papptronix/ha-vac-map/actions/workflows/codeql.yml/badge.svg" alt="CodeQL security scan"></a>
</p>

<p align="center"><img src="docs/hero.png" alt="Build your floor plan from a vacuum map: the flat, coloured map, then walls rising from it, then the finished 3D home with its rooms lit" width="880"></p>

Your vacuum has already measured every room. Vac Map turns its map into a small 3D house on your dashboard that looks the
way your home does right now.

- 💡 **Light** in each room's real colour, spilling through doorways and stopping at walls
- ☀️ **Sun and weather** as they are outside
- 🚪 **Doors and locks** that open, close and warn you
- 🌡️ **Temperature, motion and TVs** in every room
- 🤖 **Your vacuum**, moving through the house as it cleans

One card, nothing else to install. It runs in your browser, and nothing leaves your home.

<p align="center"><img src="docs/phone.png" alt="Three phone screens: by day, at night in the rain, and a room's lights and readings" width="820"></p>

## Install

[![Open Vac Map in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=papptronix&repository=ha-vac-map&category=plugin)

1. Press the button and download **Vac Map**. Or in HACS, open **Custom repositories** and add `papptronix/ha-vac-map` as a **Dashboard**.
2. Reload the page, then add the **Vac Map** card to a dashboard.

You need a **Roborock** in Home Assistant's [Roborock integration](https://www.home-assistant.io/integrations/roborock/).
With another vacuum, or none, you can draw the rooms yourself.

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

## Moving around

Tap a room for its lights and readings. Pinch to zoom, twist to turn, swipe for the next floor. With a mouse, drag to
move, Shift + drag to turn, and Ctrl + wheel to zoom.

<details>
<summary><b>Options in YAML</b></summary>
<br>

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

</details>

<details>
<summary><b>Good to know</b></summary>
<br>

- Changed your rooms? Press **Read the map again**. Names, areas, doors and what you drew or erased stay.
- Two rooms side by side in the same map colour are read as one. Draw a box over one of them to split it.
- A map that lies at an angle works, with stepped walls.
- A room under about 1 m² may be missed. Draw it.
- One map per floor for now. Draw the rooms of a second vacuum on the same floor.
- Walls are straight and square, so a round wall becomes a few steps.
- The vacuum moves each time Home Assistant gets a new map picture.
- Without HACS: copy `dist/ha-vac-map.js` to `/config/www/` and add `/local/ha-vac-map.js` as a JavaScript module resource.

</details>

<details>
<summary><b>Development</b></summary>
<br>

`npm ci`, then `npm test` for reading maps, `npm run demo` for the card on a made-up house, and
`npm run build && pytest test_browser` for the browser tests. Commit `dist` with your change.

</details>

## Help

[Open an issue](https://github.com/papptronix/ha-vac-map/issues). A map shows the inside of your home, so only attach one if you're comfortable with everyone seeing it.

Found a security problem? See [SECURITY.md](SECURITY.md).

MIT License. Built with [three.js](https://threejs.org) and [Material Design Icons](https://pictogrammers.com).
