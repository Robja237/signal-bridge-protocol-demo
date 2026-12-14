# Signal Bridge Protocol: public demo

Static GitHub Pages site with the Signal Bridge pitch film and browser-local proof of concept.

## Try the demo

- Choose **Detect camera card**, then select the mounted Sony card, its BPAV folder, or one Blackmagic CinemaDNG clip folder. For Blackmagic, you can also select all DNG frames and the WAV together using **Choose files**. Unrecognized camera formats show **Codec not yet available**. Incomplete, mixed, unreadable, and over-limit selections get separate messages. No user file is sent to a server.
- Sony checks the index, native clip paths, matching XML and PPN files, and the MP4 container header. The Blackmagic preview requires a continuous numbered sequence with DNG headers and Blackmagic maker metadata plus a WAV. These limited profiles require validation against original cards and do not cover every variant or prove the sensor captured the footage. BRAW, exports, and silent CinemaDNG are not supported.
- **Expected camera format** defaults to automatic detection. The detector finds BPAV under the selected card's PRIVATE/SONY directory or reads a selected BPAV directly. It checks native clip paths and companions before reading MP4 headers. Auto checks for MPEG-2 video track metadata; above the existing offload limits it checks up to five track headers across the package and states the coverage. No fingerprint is created for an oversized package. The browser cannot discover the reader on its own, prove capture time or card origin, or confirm the exact camera model.
- Confirm and offload to record SHA-256 file and package fingerprints and optionally download an unsigned JSON receipt. The browser reads the original paths and bytes in place; it does not move or rewrite footage. Choose a second package to compare it against the session record. Refresh clears the session and the preview cannot import saved receipts.
- Try a short package: up to 128 MiB per file, 512 MiB per package, and 2,000 files. Use a desktop browser if a phone picker does not preserve Sony’s folder structure.
- Built-in synthetic packages still demonstrate clean, changed, missing, and unbound copies without a camera. They are illustrative, not real clips. The demo does not write to a blockchain, issue signed receipts, or verify pre-offload history.

## Field test before a pitch

1. In a desktop browser, choose one authorized short native package per camera, without changing either original. Check the size limits first; select the whole Sony BPAV package and one Blackmagic DNG+WAV clip. Do not test with private or third-party footage you lack permission to use.
2. Check each in Auto, its matching preset, and the other preset. The wrong preset must block offload. In Sony Auto the MP4 container is checked; when Sony is declared, MPEG-2 video track metadata must also match. If the results differ, record the Sony model/settings and inspect the track before changing the parser. Do not treat disagreement as evidence of a fake.
3. Download a local unsigned receipt, compare a separate identical copy, then a duplicate with one sidecar or frame missing. Confirm an unchanged copy matches and the missing component is identified. Don’t amend or delete source files.
4. Try a standalone export and an incomplete or over-limit input. Confirm the reason shown makes clear whether a format was checked. Record browser, camera model/settings, and outcomes privately; do not publish camera media, filenames, production hashes or receipts.
5. Pass criteria: both packages and the negative cases behave as documented, and the reviewer can distinguish package match, copy integrity, capture-time uncertainty, and unverified card origin. This is a demo acceptance test, not sign-off on an authorized production Vault.

## Test and deploy

Run `node test.cjs && node test-local.cjs` (Node 20+). Use a desktop and phone to smoke-test the controls and a real supported native camera package when available. GitHub Pages serves the root of `main`. Do not add private footage, real shoot receipts, unfinished private protocol code, or credentials to this public repository.
