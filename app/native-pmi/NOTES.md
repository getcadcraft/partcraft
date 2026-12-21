# Stored tolerances of Inventor and Creo parts: what the bytes hold (MW.953)

Worked out from the public NIST MBE PMI test parts (US government work) and checked against the numbers the STEP files of the same
parts carry. No other program's code or documents were used. Test: `tools/partcraft-test/test-native-pmi.mjs`.

## Inventor .ipt (inventor.js)
- A compound file (MS-CFB). `RSeStorage/B…` streams are segments; the stream of the same name with `M` names the segment.
  A segment is zlib data after an 18-byte head.
- PmGraphicsSegment draws each 3D annotation as text runs (u32 count, UTF-16). Drafting font: `n` is the diameter sign, a
  backquote is plus-or-minus. Forms: `V ` x` symmetric; `V - a b +` below a, above b; `a - b` limits (followed by the stacked echo).
- PmAppSegment: the first "… mm" or "… in" style length gives the unit. PmBrowserSegment names the frames and datums.
- Not read: which faces an annotation points at; geometric tolerances and datums; fits; a tolerance that is not drawn.
  PmDCSegment also holds the tolerance amounts (cm) but not tied to faces in a form read here.

## Creo .prt (creo.js)
- Text header `#UGC`; "millimeter … Sec" or "Inch … Second" names the unit system.
- A dimension's tolerance block is `e3 09 <type> 83 e7 <a> <b>`: type 1 none, 2 plus/minus (a below, b above), 3 limits, 4 symmetric.
  The nominal stands twice before it, after `20 e3`; the record starts `e2 e2 e1 08 <kind>` (3 radius, 4 diameter, 5 linear, 10 angle).
- Numbers: one byte for a few common values; `28/2d` + 7 bytes (high byte 3f/40); `29/2e` + 2 bytes, the last repeated;
  `2a/2f` + 2 bytes, rest zero; `40`–`df` + 6 bytes, high two bytes = 3f75 + the first byte; `e4` none.
- Not read: faces, geometric tolerances, datums, and type codes outside the list above (counted as unread).

## Faces (part-pmi.js applyNative)
Neither reader names faces. A face is taken by size only (round face of that diameter or radius, or the one pair of parallel flat
faces that far apart); a size carrying two different tolerances, or fitting nothing, is listed in the tree without a face.
