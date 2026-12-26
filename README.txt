ROOMSHIFT
Camera on, turn around once, camera off. It measures the room, finds the furniture and plans layouts. Runs in Safari on iPhone and
installs to the home screen. No Claude, no account inside the app, no server, no API keys.

PUT IT ON YOUR IPHONE (about 5 minutes)
1. On a computer, unzip this file so you have a folder named "roomshift".
2. Go to https://app.netlify.com/drop and drag the folder onto the page.
3. Sign up (free) to claim the site. Unclaimed sites are deleted quickly.
4. Open the netlify.app address in Safari on your iPhone.
5. Tap Share, then Add to Home Screen.
6. First scan: use Wi-Fi. The scanner downloads once (about 16 MB), then is kept on the phone.
Opening index.html by double-clicking does not work. The camera needs an https address.
Any static host works too: GitHub Pages, Cloudflare Pages, Vercel.

USING IT
If a scan crashes, the app switches to a lighter setting on its own (it should not: the scanner now uses
about a tenth of the memory it did). You can also pick one under
Scanner details on the Room screen, which also shows a log you can copy and send for help.

0. Once: type your height (asked before the first scan, or under Scanner details). It sets how high the
   phone is held, which makes the biggest difference to accuracy. A "How to scan" button on the Room
   screen opens the full illustrated guide at any time.
1. Tap Camera on. The first time, allow motion and camera. Turn the lights on and open curtains.
2. Hold the phone upright at chest height, the same height all the time, tilted down so the bottom
   third of the screen shows floor and the line where the walls meet it. Move slowly; turn your whole
   body. Do not tidy up: clutter is fine, the app tells it apart from furniture.
   - Normal room: stand near the middle, turn slowly in one full circle, pausing at each wall and corner.
   - Big room (over about 25 ft, open plan): walk a loop about a third of the way in from the walls,
     face each wall for a second, walk into every corner, alcove and L-part, go a bit slower and end
     where you started. About 1 to 2 minutes.
3. Follow the hint at the top: tilt down until floor shows; step back if you are too close to a wall;
   tilt up to see the ceiling when furniture hides a wall or when it says almost done. Nothing is
   fitted or shown yet; only a rough hidden guess of the walls is kept, to help follow your movement.
4. Tap Camera off. Only then is the room worked out: its shape, size, the phone's height, furniture,
   clutter, doors and windows, then better layouts. This takes a few seconds. If the app says walls
   were guessed, scan again facing those walls.
Nothing else is required. "Correct something" and the request box are there if you want them.

WHAT RUNS WHERE
- _headers lets the scanner use several processor cores on computers. Keep it in the folder.
- Scanning: on the phone, with one small model (SegFormer B0, 4.4 MB) that labels every spot of the
  picture: wall, floor, ceiling, door, window, bed, sofa, table, clothes and about 140 other kinds.
  It runs on ONNX Runtime's plain WebAssembly build, which ships inside the folder (vendor/ort).
  Distances come from geometry, not from another model: where the floor ends, the phone's tilt says
  exactly how far away that spot is (js/geo.js). Furniture and clutter are pieced together on the
  floor plan from every view (js/objects.js).
  The model downloads once from huggingface.co. Video is never saved or uploaded.
- Naming things: on the phone, after the camera is off (js/recognise.js). TinyCLIP ViT-39M/16 (MIT licence)
  compares up to three small crops of each thing with about 2,500 words (js/vocab.js). About 86 MB, downloaded
  once from huggingface.co and kept. When it is unsure it asks. Without it (offline the first time, old phone)
  things keep the names the scanner gave them. lab/recognise.html tries the model on any photo.
- Requests and layouts: on the phone, in js/prompt.js and js/engine.js.
- News: public RSS feeds, read through rss2json.com (free tier).
- Rooms and reading list: saved in the browser on that phone only.

CHANGE THINGS
- js/books.js     the book list
- js/news.js      the news sources
- js/catalog.js   furniture sizes and the words people use for them
- js/prompt.js    phrases it understands, and the tips
- After any change, raise VERSION in sw.js, then drag the folder onto your Netlify project again.

LIMITS
- Sizes are estimates from video, not tape measurements. Check before buying or moving anything.
- The SegFormer weights carry an NVIDIA license for non-commercial use only. Fine for personal use,
  but swap that model (js/seg.js) before selling the app. EfficientViT-Seg (Apache 2.0) is a good
  replacement once exported to ONNX with the same 150 ADE20K labels.
- The model labels a few pictures a second, and rests while you hold still. Boxes stay on their
  objects in between by using the motion sensors.
- Clothes and other low things on the floor show as hatched patches on the plan, not as furniture.
  Clothes the model takes for a rug are missed. Things right at your feet are only seen if you tilt
  down.
- Up close to a wall the floor drops out of view and nothing can be measured there. Stay about
  4 ft back; the app says so when you get too close.
- Moving is followed from the video. Very dark rooms, fast turns, or standing right up against blank
  surfaces can still throw it off. Slow and well lit works best.
- The phone's lens and how high you hold it are learned and remembered. If you correct a scanned room's
  size, later scans use that to measure better.
- Rooms of any shape: L, T and U shapes, alcoves, angled walls and bay windows are traced as an
  outline (js/outline.js). Walls within 10 degrees of square are squared up; others keep their angle.
  A curved wall comes out as several short straight ones. Openings narrower than about 3.5 ft that
  lead elsewhere (a doorway into the next room) are left out of the room.
  Plain rectangles stay plain rectangles; a missing corner can still be added under Correct something.
- It understands set goals (open floor, counters, storage, walking room, work, daylight, guests,
  sleep, TV) plus keep / remove / add / near. It is not a chatbot.


THE 3D FRONT (version 15)
The app opens on a shelf built into a wall of your room. Books open, the newspaper unfolds, the paint fan recolors the walls,
the camera starts a scan, and the framed plan pulls back to your room in 3D, built from the saved scan.
  js/shell.js      draws it and turns a saved room into walls, floor, doors, windows and furniture
  js/app.js        "The 3D front" section connects it to the app; every older page opens as a panel over it
  assets/3d        models and pictures with the lighting already worked out (made for this app in Blender)
  vendor/three     three.js (MIT license)     fonts    Libre Caslon Text and Hanken Grotesk (SIL Open Font License)
If 3D cannot start, or stops twice, the app uses the simple view. Add ?flat to the address to see it, or use the button under
Scanner details. Tests: node tests/shell.mjs, node tests/e2e.mjs front

Correcting the room on the camera picture (version 16)
While the camera is on, js/marks.js draws the rough fit over the picture: a film on every wall and piece, points on the
corners, names and sizes. js/brain.js sends that fit (live) without touching the final measurement. A tap holds the picture;
js/editor.js handles the dragging, js/fix.js moves walls and corners, js/scanfix.js carries the changes into the finished
room. After the scan the same drawing appears on the photos (review in js/app.js). Photos and built models are kept in the
phone's database by js/keep.js and go when the room is deleted.
js/build3d.js builds each piece from those photos (js/builder.js runs it in the background): a block of cells starts as what
is usual for that kind of piece, the photos carve it, and the surface takes its colors from the photos. Pieces seen in too
few photos keep the standard model. Tests: tests/photos.mjs (needs rendered photos), "fix" in tests/e2e.mjs.
