# extras-tools

Tools for Vice Versa's own additions (run from the repo root).

| Tool | What it does |
| --- | --- |
| `package_vv.sh` | Builds the Windows, macOS and Linux packages with Save Garage's own `scripts/package_release.sh`, named Vice Versa. `.github/workflows/extras-release.yml` runs it on every push to main. |
| `live_pack.py stamp`, `live_pack.py pack <folder>` | The two ends of a live update: the build stamp every download carries (`engine/live-build.json`), and the three files of the `vice-versa-live` release that a running app brings itself up to date with. The titles of the commits are what the update window shows as news. |
| `live_try.py <command that starts a download>` | Tries live updates on a finished download with the real app: finds, puts in and runs versions made from this checkout, and leaves three that are broken. The workflow runs it on the Linux build, the Windows app and the Windows zip before a version goes out. |
| `studio-bake/bake.mjs [sunset\|night\|day]` | Bakes the light of Vice Studio's garage into `ui/studio-bake/` (one small picture per time of day, plus `garage.json`). It opens the Vice Studio page in a headless browser and traces rays through the very room the page builds, so run it again after any change to the room in `ui/studio-next.js` (the page ignores a bake made for another layout and says so in the console). Needs Node and Playwright; about a minute per time of day, no graphics card needed. |
| `gen_carfacts.py <folder>` | Builds `ui/extras-carfacts.json`: shop prices of car parts and car facts (handling numbers, rating meters, class) from LeonidaPedia's Vehicles game data download (leonidapedia.wiki/downloads/game-data, unzip it into the folder). Only numbers and facts are kept, keyed by Save Garage's own part and model keys. |
| `gen_morepeople.py` | Builds `engine/morepeople.py` (more of the game's people for Play as) and `ui/wardrobe/npc-more.json` (which face, haircut, hair and eye colours the 3D view gives each of the game's people). `people_faces.json` beside it says how the people are put together whom no 3D file has. Its docstring lists the files it reads and where they come from. |
| `headshapes.mjs` | Measures the faces of the people's 3D files for `gen_morepeople.py`: 160 places on each, the eyes and the mouth. |
| `gen_people_pics.py --cuts cutnames.txt [--masters DIR]` | Builds `ui/art/people/`: the pictures of the wall of faces in Play as, and what hair everybody has. `people_faces.json` beside it says who has none because it would give away some of the story. |
| `gen_faceskins.py [--check]` | Builds `engine/extras_skins.py`: where the skins of those people are in LeonidaPedia's collection of the game's pictures. The collection is one zip of 1.9 GB; the tool reads its table of contents and the app only ever the bytes of the one picture it needs. Run it again when the collection gets a new address. |
| `gen_mounts.py <vehicle_body GLBs> ui/extras-mounts.json [assets3d manifest.json]` | Builds `ui/extras-mounts.json`: where the game hangs add-on parts (tow hooks and charms, gear knobs, spoilers, aerials, plaques) on each car, read off the mount nodes of the game's car bodies in LeonidaPedia's downloads (leonidapedia.wiki, `models/vehicle_body/<model>.glb`, game build 1.0.2.1). Numbers only; no model is bundled. `ui/extras-mounts.js` uses it to draw a shop part on a car Save Garage never exported it on, borrowed from a car it is drawn on. |
| `gen_factory.py <Florinida folder> <Kerosene vehicle_parts.txt>` | Builds `ui/extras-factory.json` for Extras > Factory parts: for every car, each part slot its factory builds fill, every part a build puts there and which builds do, with readable names. From the game-data exports of Florinida (`Vehicle-options.csv`, `Global-part-slots.csv`, GPL-3.0-or-later) and Kerosene (`vehicle_parts.txt`, MIT), both read from game build 1.0.2.1. Plates are left to the Plate page. |
| `gen_more_models.py <LeonidaPedia manifest dir> <six vehicles.json> <assets3d manifest.json>` | Builds `ui/extras-more/`: the More models shelf of Vice Studio (LeonidaPedia and GTA VI Explorer files, fetched and kept on the user's computer when picked, none bundled). |

Updating to a new Save Garage release: merge `upstream/main` (the official repository), check that the `EXTRAS` hooks in `engine/app.py`, `engine/savedit.py`, `engine/models3d.py`, `ui/app.js`, `ui/viewer3d.js`, `ui/i18n.js` and `ui/index.html`
are still in place.

The page's source keeps Save Garage's own words. `brand()` in `ui/i18n.js` (EXTRAS) shows the name Vice Versa where the
page names the app, and leaves the credits, footer and notices (`data-vv-keep`) naming Save Garage and NotHGM.
