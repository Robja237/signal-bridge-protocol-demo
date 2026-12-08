# Signal Bridge Protocol: public-facing demo

This standalone static page runs a simulated ingest and verification workflow on **synthetic fixtures**. It is not Prototype 0.0.3, a production Vault, or a camera origin verifier. It never reads the visitor's files or makes a network request from the demo.

## Run
Open `index.html` in a modern browser. No build step or dependencies. The same file can sit at the root of a dedicated GitHub Pages repository. The demo hashes each synthetic file with SHA-256 and also hashes the canonical inventory. The Vault identifier is illustrative; there is no issued or hardware-signed receipt.

## Test
Run `node test.cjs` from this directory. Tests compare hashes against Node's SHA-256 and check the four cases for both camera presets.

## Go live on GitHub Pages
1. Use a clean demo-only repository, separate from the private protocol and commercial dealership site. Never add source media, sample hashes from real shoots, or commercial prototype source.
2. Commit `index.html` at the root of `main`. This page needs no custom domain, GitHub Actions, secrets or service account.
3. Under **Settings → Pages**, choose **Deploy from a branch**, **main**, **/(root)** and **Save**.
4. Open the live URL from GitHub Pages settings over HTTPS and check both camera presets and all four outcomes. GitHub's publishing documentation: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
