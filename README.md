# Signal Bridge Protocol: public demo

Static GitHub Pages site with the Signal Bridge pitch film and browser-local proof of concept.

## Try the demo

- Choose **Open camera folder** for a native Sony XDCAM EX BPAV folder or one Blackmagic CinemaDNG clip folder. For Blackmagic, you can also select all DNG frames and the WAV together using **Choose files**. Unsupported or incomplete packages show **Codec not yet available**. No user file is sent to a server.
- Sony checks the index, native clip paths, matching XML and PPN files, and the MP4 container header. The Blackmagic preview requires a continuous numbered sequence with DNG headers and Blackmagic maker metadata plus a WAV. These limited profiles require validation against original cards and do not cover every variant or prove the sensor captured the footage. BRAW, exports, and silent CinemaDNG are not supported.
- **Expected camera format** defaults to automatic detection. Set it before picking files to require a matching profile. If a Sony format is declared, the browser also reads an MPEG-2 video sample description. The picker cannot distinguish a camera card from an identical copy stored elsewhere.
- Confirm and offload to record SHA-256 file and package fingerprints and optionally download an unsigned JSON receipt. The browser reads the original paths and bytes in place; it does not move or rewrite footage. Choose a second package to compare it against the session record. Refresh clears the session and the preview cannot import saved receipts.
- Try a short package: up to 128 MiB per file, 512 MiB per package, and 2,000 files. Use a desktop browser if a phone picker does not preserve Sony’s folder structure.
- Built-in synthetic packages still demonstrate clean, changed, missing, and unbound copies without a camera. They are illustrative, not real clips. The demo does not write to a blockchain, issue signed receipts, or verify pre-offload history.

## Test and deploy

Run `node test.cjs && node test-local.cjs` (Node 20+). Use a desktop and phone to smoke-test the controls and a real supported native camera package when available. GitHub Pages serves the root of `main`. Do not add private footage, real shoot receipts, unfinished private protocol code, or credentials to this public repository.
