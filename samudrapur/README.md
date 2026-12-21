# Samudrapur

A 3D open-world browser game set in Samudrapur, an original fictional coastal Indian city. Rendered with Three.js (r128, loaded from cdnjs), no build step: open `index.html` through any static server (`python3 -m http.server`) and play.

The simulation runs on a 2D map (tiles, road graph, traffic, police) and `js/render3d.js` turns it into a low-poly 3D city: extruded buildings with lit windows at night, trilingual shop signs, chase camera, shadows from a moving sun, rain, festival bulbs and street lamps. Slow devices automatically drop shadows and then resolution.

## The city
- **Koliwada Docks** — fishing piers, boats, warehouses, container yards, the Koliwada Crew (blue).
- **Old Bazaar** — narrow lanes, market shops, chai stalls, lane cricket, festival lights at night, the Laal Topi gang (red caps).
- **Samudra Tech Park** — glass towers, lawns, CCTV-heavy junctions.
- **Navapeth** — residential blocks, Malhotra Motors, police station, hospital.
- **Ratnakar Promenade** — seafront drive, promenade lamps, beach and palms.
- **Flyover loop** — elevated highway around the city, closed by the seafront drive.

Signage is in English, Hindi and Kannada. Day/night cycle, monsoon rain (wet roads lose grip, umbrellas come out), street dogs, vendors bargaining, office workers on calls, aunties with shopping bags, auto drivers on chai breaks.

## Protagonists (hold Tab or hold the HUD portrait to switch)
| Character | Ability (Q) |
|---|---|
| Meera "Mirchi" Rao | Focus Drive: slows time while driving (hold) |
| Anjali Sen | Signal Jam: lights and CCTV hacked, wanted level -1 star, 45 s cooldown |
| Vikram "Vicky" Shetty | Rage: extra melee damage, takes less damage |
| Arjun Malhotra | Smooth Talk: bribe police at 1-2 stars; 35% off at the dealer |

Each has their own safehouse (wardrobe, sleep, save), cash and personal ride.

## Story missions
1. **Koliwada Sprint** (Meera) — checkpoint race round the flyover loop.
2. **Ghost in the Grid** (Anjali) — hack three junction boxes, then shake the police.
3. **Red Caps Off** (Vikram) — protect a chai stall from the Laal Topi gang and their boss.
4. **The Test Drive** (Arjun) — "borrow" a gold SUV and deliver it to Koliwada.
5. **Monsoon Heist** (all four) — a storm-night job that hands off between every character.

Side activity: drive an auto-rickshaw and press E for taxi fares.

## Vehicles
Auto-rickshaw, scooter, sports bike, hatchback, sedan, sports coupe, SUV, delivery van, truck, city bus and the Samudrapur Police jeep.

## Controls
WASD/arrows walk (camera-relative) and drive · drag the screen to orbit the camera · Shift sprint · Space punch/handbrake · F enter/exit (or steal) · E interact · Q ability · hold Tab switch · M map · H horn · Esc pause. Touch screens get a stick and buttons.

## Files
`js/world.js` map and road graph · `js/render3d.js` 3D scene, models, camera · `js/draw.js` ground textures, minimap, portraits · `js/entities.js` vehicles, people, dogs, cricket, chai · `js/missions.js` story · `js/game.js` loop, police, weather, HUD, input.
