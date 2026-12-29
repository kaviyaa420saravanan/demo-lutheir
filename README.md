# Lutheir Quadrapole

An indie acoustic-electronic workshop puzzle-action game built with **HTML5**, **CSS3**, and **Vanilla JavaScript** (Canvas + Web Audio API).

## Features

- **Dark Acoustic Workshop:** Wooden workbench canvas with animated quadrupole pickups, vibrating musical strings, and glowing blue/purple neon effects.
- **Glowing Energy Particle Player:** Smooth acceleration, friction damping, neon aura, and dynamic particle trails.
- **Four Poles Control:** Activate North (`Q`), East (`E`), South (`S`), and West (`W`) quadrupole fields with directional visual indicators.
- **Dash & Dual Battery System:** High-speed `Space` dash consuming energy across two HUD batteries (**Battery A** and **Battery B**). Depleting both triggers Game Over.
- **Two Playable Levels:**
  - **Level 1 (Harmonic Bench):** Guided workshop with tutorial hints, checkpoints, hazards, and a winding tube.
  - **Level 2 (Copper Coil):** Complex winding path, additional checkpoints, multiple hazards, and animated dissonant moving string obstacles.
- **Web Audio API Sound Effects:** Synthesized audio for movement, dash, field activation, string plucks, collisions, checkpoints, and level completion, with a Mute toggle.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / `Arrow Keys` | Move energy particle |
| `Q` / `E` / `S` / `W` | Activate North / East / South / West pole field |
| `Space` | High-speed dash (consumes battery energy) |
| `1` – `4` | Pluck workshop strings |
| `M` | Mute / Unmute audio |
| `Esc` | Pause / Resume game |

## Project Structure

```text
demo game 2/
├── index.html      # HTML5 structure, menus, modals, HUD, and canvas
├── css/
│   └── style.css   # Dark workshop theme, neon glows, and responsive layout
├── js/
│   └── main.js     # Game loop, physics, levels, collisions, and Web Audio SFX
└── README.md       # Project documentation
```

## Running Locally

Because `js/main.js` is loaded as an ES module (`type="module"`), serve the folder over a local HTTP server:

```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve -l 8080
```

Then open `http://localhost:8080` in your browser.
