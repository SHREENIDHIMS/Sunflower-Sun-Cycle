# 🌻 Sunflower · following the sun

*"Planted in soil, grown from seed, and turning its face to follow the sun."*

A procedurally built three.js sunflower by **Shreenidhi**, inspired by real sunflower biology:

- **Planted, not floating:** a raised soil mound, damp earth around the roots, scattered pebbles, swaying grass, and a small wooden garden label (`Helianthus annuus`).
- **Grows from seed:** seed husk → cotyledons (seed leaves) → alternate true leaves along the stem → tight green bud → opening bloom → ripening seed head.
- **Heliotropism:** the young stem bends and the head turns toward the moving sun with spring-damped inertia, then slowly resets to face east overnight (a real circadian behaviour). When mature, an optional *Mature east-lock* reproduces how adult sunflowers stop tracking and face east.
- **Real flower anatomy:** 34 notched ray florets with striated golden ligules, ~3,400 disk florets arranged in a Vogel/Fibonacci phyllotaxis spiral that open in ring-like pseudowhorls from the rim inward, two overlapping rows of green involucral bracts that wrap the bud and fold back at anthesis, veined cordate leaves, and drifting pollen with visiting bees.
- **Compact 12-second cycle:** on load the seed grows to full bloom in ~8.5 seconds, ripens over ~3.5 seconds, while the sun completes a full dawn-to-night arc every 12 seconds (frame-rate independent).

## Run it

Requires **Node.js** (https://nodejs.org). Three.js is vendored in `vendor/three/`, so the site runs and deploys as pure static files — no CDN or build step.

```bash
cd sunflower-sun-cycle
npm install
npm start
```

Open **http://localhost:5175** in Chrome. (Any static server works too, e.g. VS Code *Live Server*.)

| Control | What it does |
|---|---|
| Drag / scroll | Orbit and zoom around the plant |
| **Sun timeline** (bottom) | Scrub through dawn → noon → dusk → night |
| **Pause sun / Space** | Freeze or resume the sun's journey |
| **Replant / R** | Watch it grow again from a planted seed |
| Click the flower | Send a pollen pulse through the bloom |
| **M** / ⚙ Settings | Growth stage, tracking strength, mature east-lock, day speed, wind, pollen, seed, quality |
| **H** | Hide all UI |

## Deploy

- **Netlify:** connect the repo — `netlify.toml` sets publish directory `.`, no build command needed.
- **Vercel:** import the repo — `vercel.json` sets Framework *Other*, skips install/build, and publishes the root.

Made by **Shreenidhi**.
