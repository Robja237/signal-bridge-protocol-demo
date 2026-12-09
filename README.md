# Signal Bridge Protocol: public demo

Static GitHub Pages site with the Signal Bridge pitch film and browser-local proof of concept. Open `index.html` from a static server to play the film with captions and try the demo.

## Pitch playback

The film starts once when it comes into view, with a quieter mix. If audible autoplay is blocked, it starts muted and shows a sound button. Reduced-motion users can start it manually. The picture edit and captions are unchanged.

## Demo flow

Inspect a sample camera package. The demo infers a profile from file paths and package structure, then asks for confirmation before offload. Sony XDCAM-style and Blackmagic CinemaDNG samples are synthetic. The third sample is intentionally unrecognized; it cannot produce a record.

The simulated Vault hashes each synthetic file with SHA-256 and hashes the canonical package inventory. The four comparison scenarios show what an unchanged, changed, missing, or unbound working copy looks like. A match establishes that paths and bytes match the recorded example. It does not prove sensor origin or what happened before offload. No visitor footage is uploaded. The record is session-only and is not digitally signed.

## Test

Run `node test.cjs` from the repository root. For a visual smoke test, open the deployed site on a phone and check playback and captions, then inspect and confirm a known sample and compare a changed working copy.

## Deploy

GitHub Pages serves the root of `main`. Keep the HTML, final MP4, JPEG poster, and WebVTT captions together when replacing the film. Do not add source media, real shoot hashes, private prototype code, or credentials to this public repository.
