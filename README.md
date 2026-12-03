# Polyhex

Website for Polyhex: free AI tools for small nonprofits, during a 3-spot pilot program.
Plain HTML and CSS with no build step. Light theme only.

## Files
- `index.html`: the home page (pilot spots, what I build, how it works, cost, questions, volunteer)
- `apply.html`: "Apply for a pilot spot" form
- `volunteer.html`: volunteer form
- `404.html`: page-not-found page
- `assets/style.css`: all styling. Colors and spacing are at the top; colors come from the logo
- `assets/fonts/inter-zero.woff2`: a plain (unslashed) zero, used in place of Atkinson's slashed zero. Inter, SIL Open Font License (`assets/fonts/Inter-OFL.txt`)
- `assets/forms.js`: sends both forms to the `site-api` backend, which emails them to you
- `assets/logo.svg`, `favicon.*`, `apple-touch-icon.png`: logo and icons

## Update the pilot spots
In `index.html`, find the `PILOT SPOTS` comment. For each spot:
- set `data-status` to `open` (dashed outline), `taken` (filled honey), or `finished` (filled navy)
- change its text, e.g. `<span>Taken</span>`, or for a finished one, `<span><a href="...">Read the story</a></span>`
- update the sentence under the list, e.g. "2 of 3 spots open."

## Deploy on Cloudflare Pages (free, allows business use)
1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `ewhites/polyhex`.
2. Framework preset: None. Build command: leave empty. Output directory: `/`.
3. Deploy. You get a `*.pages.dev` address. Later, add your domain under Custom domains.

## Make the forms work on the new address
The forms reuse the `site-api` Cloudflare Worker from ethan.guru. Each new address (the `pages.dev` one and your domain) must be allowed in two places:
1. **Turnstile** (the spam check): Cloudflare dashboard → Turnstile → your widget → Hostnames → add the address.
2. **site-api**: add the address to its list of allowed origins (CORS), then redeploy the Worker.

Until both are done, the forms show an error with your email address, so nobody gets stuck.
