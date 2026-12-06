import { beforeEach, describe, expect, it } from "vitest";
import { loadAppPureLogic } from "./support/loadApp";

// ideas#1044: the old domain's redirect page (redirect/redirect.js) carries
// saved ramp progress as #ramp=<base64url>; the game imports it on load.

interface App {
  AUTO_PROGRESS_STORAGE_KEY: string;
  importRampFragment(loc: Loc, hist: Hist, storage: Store): void;
  loadSavedProgress(): number;
  atob: (s: string) => string;
  localStorage: Store;
}

interface Loc {
  hash: string;
  pathname: string;
  search: string;
}
interface Hist {
  state: unknown;
  replaceState(data: unknown, unused: string, url?: string): void;
}
type Store = {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
  removeItem: (k: string) => void;
};

function fakeStorage(): Store & { writes: number } {
  const store = new Map<string, string>();
  const s = {
    writes: 0,
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      s.writes++;
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  return s;
}

/** A location + history pair where replaceState really changes the URL. */
function fakeBrowser(url: string) {
  const u = new URL(url);
  const loc: Loc = { hash: u.hash, pathname: u.pathname, search: u.search };
  const hist: Hist = {
    state: null,
    replaceState: (_d, _t, next) => {
      const n = new URL(next!, u);
      loc.hash = n.hash;
      loc.pathname = n.pathname;
      loc.search = n.search;
    },
  };
  return { loc, hist, address: () => loc.pathname + loc.search + loc.hash };
}

function b64url(text: string): string {
  return Buffer.from(text, "utf-8").toString("base64url");
}

describe("importing ramp progress from the #ramp= fragment", () => {
  let app: App;
  let storage: ReturnType<typeof fakeStorage>;

  beforeEach(() => {
    app = loadAppPureLogic() as unknown as App;
    app.atob = atob;
    storage = fakeStorage();
    app.localStorage = storage;
  });

  it("imports a valid fragment when nothing is stored, and drops the fragment", () => {
    const b = fakeBrowser(`https://chord-nebula.universalphase.com/play?x=1#ramp=${b64url("36")}`);
    app.importRampFragment(b.loc, b.hist, storage);
    expect(storage.getItem(app.AUTO_PROGRESS_STORAGE_KEY)).toBe("36");
    expect(app.loadSavedProgress()).toBe(36);
    expect(b.address()).toBe("/play?x=1");
  });

  it("keeps what's already stored, and still drops the fragment", () => {
    storage.setItem(app.AUTO_PROGRESS_STORAGE_KEY, "14");
    const b = fakeBrowser(`https://chord-nebula.universalphase.com/#ramp=${b64url("36")}`);
    app.importRampFragment(b.loc, b.hist, storage);
    expect(storage.getItem(app.AUTO_PROGRESS_STORAGE_KEY)).toBe("14");
    expect(b.address()).toBe("/");
  });

  for (const [what, fragment] of [
    ["not base64url", "#ramp=***"],
    ["empty", "#ramp="],
    ["not JSON", `#ramp=${b64url("{nope")}`],
    ["not a number", `#ramp=${b64url('"36"')}`],
    ["negative", `#ramp=${b64url("-5")}`],
    ["fractional", `#ramp=${b64url("3.5")}`],
    ["bad UTF-8", "#ramp=_w"],
  ] as const) {
    it(`ignores a malformed fragment (${what}) without throwing`, () => {
      const b = fakeBrowser(`https://chord-nebula.universalphase.com/${fragment}`);
      expect(() => app.importRampFragment(b.loc, b.hist, storage)).not.toThrow();
      expect(storage.writes).toBe(0);
      expect(storage.getItem(app.AUTO_PROGRESS_STORAGE_KEY)).toBeNull();
      expect(b.address()).toBe("/");
    });
  }

  it("leaves other fragments alone", () => {
    const b = fakeBrowser("https://chord-nebula.universalphase.com/#about");
    app.importRampFragment(b.loc, b.hist, storage);
    expect(storage.writes).toBe(0);
    expect(b.address()).toBe("/#about");
  });

  it("doesn't throw when storage is unavailable", () => {
    const broken = {
      getItem: () => {
        throw new Error("storage disabled");
      },
      setItem: () => {
        throw new Error("storage disabled");
      },
      removeItem: () => {},
    };
    const b = fakeBrowser(`https://chord-nebula.universalphase.com/#ramp=${b64url("36")}`);
    expect(() => app.importRampFragment(b.loc, b.hist, broken)).not.toThrow();
    expect(b.address()).toBe("/");
  });
});
