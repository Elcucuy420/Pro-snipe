A.O.W.I Actions HUD • v8.7.2 Pro+ (precision)
=================================================

What this is
------------
A single‑page, offline A.O.W.I HUD for GitHub Pages. It keeps your Classic (1h) schedule
AND adds Precision windows (true 15‑minute slices). It works fully offline with manual inputs;
screenshot OCR is optional (digits‑only).

Files
-----
- index.html  – UI shell
- style.css   – 3D neon theme
- app.js      – A.O.W.I engine (precision + classic)
- README.txt  – this file

How to use
----------
1) Open index.html on GitHub Pages (or locally).
2) Enter Price (anchor) and ATR(14) H1. Optional: ATR(14) M15 for tighter precision.
3) Choose H1 Bias, set Spread + Commission (points).
4) Select a view: Precision 15m (cards/table) or Classic 1h (cards/table).
5) (Optional) attach up to 4 charts (M5/M15/H1/H4). OCR attempts digits only if Tesseract.js is present;
   it is NOT required—the engine runs without it.
6) Press Analyze.

Notes
-----
- The engine filters out any window where TP1 ≤ (spread + commission).
- Sessions and default directions match your HUD (Asia/London/US blocks).
- You can tune risk bands inside app.js → calcSet() and scoreFor().

Deploy
------
Drop the four files into your GitHub Pages repo root (or /docs). No build step required.
