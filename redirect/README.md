# redirect/

The pages served at the old domain, chords.yottanami.com, once the game
moves to chord-nebula.universalphase.com (ideas#1043). They live here so
they get reviewed and tested with the game (`redirect.test.ts`, run by the
root `npm test`); ideas#1045 copies `index.html`,
`404.html` and `redirect.js` to the root of the redirect site.

`404.html` is the same page as `index.html`: GitHub Pages serves it for
every path that doesn't exist, so `/any/path?x=1` lands on
`https://chord-nebula.universalphase.com/any/path?x=1`. The script is
loaded as `/redirect.js` (absolute) for the same reason.

Ramp progress (`cn_autoProgress` in localStorage) goes along as
`#ramp=<base64url of the stored value>`; the game imports it only if the
new domain has none stored yet.
