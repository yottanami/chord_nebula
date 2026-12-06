import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { loadAppPureLogic } from "../test/support/loadApp";

// ideas#1044: redirect/ holds the pages the old domain serves once the game
// moves. They load redirect/redirect.js, which is run here as the browser
// would run it: a classic script with `location`, `window` and `localStorage`.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = readFileSync(resolve(ROOT, "redirect/redirect.js"), "utf-8");
const NEW = "https://chord-nebula.universalphase.com";

/** Runs redirect.js at `url`; returns where it sent the browser, or null. */
function visit(url: string, progress: string | null = null): string | null {
  const u = new URL(url);
  let sentTo: string | null = null;
  const location = {
    hostname: u.hostname,
    pathname: u.pathname,
    search: u.search,
    hash: u.hash,
    replace: (to: string) => {
      sentTo = to;
    },
  };
  const localStorage = {
    getItem: (k: string) => (k === "cn_autoProgress" ? progress : null),
  };
  const sandbox: Record<string, unknown> = { location, localStorage, btoa, unescape, encodeURIComponent };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SCRIPT, sandbox);
  return sentTo;
}

describe("redirect.js", () => {
  it("keeps the root", () => {
    expect(visit("https://chords.yottanami.com/")).toBe(`${NEW}/`);
  });

  it("keeps the path and query exactly", () => {
    expect(visit("https://chords.yottanami.com/any/path?x=1")).toBe(`${NEW}/any/path?x=1`);
  });

  it("keeps an encoded character as it was", () => {
    expect(visit("https://chords.yottanami.com/a%20b/%C3%A9?q=%26x")).toBe(`${NEW}/a%20b/%C3%A9?q=%26x`);
  });

  it("adds no fragment when nothing is stored", () => {
    expect(visit("https://chords.yottanami.com/?x=1")).toBe(`${NEW}/?x=1`);
  });

  it("carries stored progress as #ramp= that decodes back to the same JSON", () => {
    const sent = visit("https://chords.yottanami.com/play?x=1", "36")!;
    const m = /^(.*)#ramp=([A-Za-z0-9_-]+)$/.exec(sent);
    expect(m).not.toBeNull();
    expect(m![1]).toBe(`${NEW}/play?x=1`);
    expect(Buffer.from(m![2], "base64url").toString("utf-8")).toBe("36");
    expect(JSON.parse(Buffer.from(m![2], "base64url").toString("utf-8"))).toBe(36);
  });

  it("hands the game a fragment it imports", () => {
    const sent = new URL(visit("https://chords.yottanami.com/", "24")!);
    const app = loadAppPureLogic() as Record<string, any>;
    app.atob = atob;
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    const loc = { hash: sent.hash, pathname: sent.pathname, search: sent.search };
    app.importRampFragment(loc, { state: null, replaceState: () => {} }, storage);
    expect(store.get(app.AUTO_PROGRESS_STORAGE_KEY)).toBe("24");
  });

  it("does nothing on the new domain, so it can't loop", () => {
    expect(visit(`${NEW}/redirect/`)).toBeNull();
  });
});

describe("the redirect pages", () => {
  for (const page of ["index.html", "404.html"]) {
    const html = readFileSync(resolve(ROOT, "redirect", page), "utf-8");

    it(`${page} loads redirect.js by absolute path`, () => {
      expect(html).toContain('<script src="/redirect.js"></script>');
    });

    it(`${page} has the refresh fallback and the canonical link`, () => {
      expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${NEW}/">`);
      expect(html).toContain(`<link rel="canonical" href="${NEW}/">`);
    });

    it(`${page} runs the script before the refresh`, () => {
      expect(html.indexOf("/redirect.js")).toBeLessThan(html.indexOf('http-equiv="refresh"'));
    });
  }
});
