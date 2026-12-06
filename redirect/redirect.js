// Sends a visitor of the old chord_nebula domain (chords.yottanami.com) to
// the same path and query on the new one, and carries their Auto-mode ramp
// progress along in the fragment, since localStorage doesn't follow a domain
// change. The game reads it back with importRampFragment (src/app.ts).
// ideas#1044.
var NEW_ORIGIN = "https://chord-nebula.universalphase.com";
var NEW_HOST = "chord-nebula.universalphase.com";
// Same key as AUTO_PROGRESS_STORAGE_KEY in src/app.ts.
var AUTO_PROGRESS_STORAGE_KEY = "cn_autoProgress";

/** base64url (no padding) of a string's UTF-8 bytes. */
function toBase64Url(text) {
  var b64 = btoa(unescape(encodeURIComponent(text)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The URL to send this visitor to, or null when the page is already on the
 * new domain (the redirect pages get deployed there too, under /redirect/,
 * and must not send the browser round in a loop).
 * `progress` is the raw value stored under AUTO_PROGRESS_STORAGE_KEY, or null.
 */
function redirectTarget(loc, progress) {
  if (loc.hostname === NEW_HOST) return null;
  var url = NEW_ORIGIN + loc.pathname + loc.search;
  if (progress !== null && progress !== undefined && progress !== "") {
    url += "#ramp=" + toBase64Url(progress);
  }
  return url;
}

/** The stored progress, or null when there is none or storage is off. */
function storedProgress(storage) {
  try {
    return storage.getItem(AUTO_PROGRESS_STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

if (typeof window !== "undefined" && typeof location !== "undefined") {
  var target = redirectTarget(location, storedProgress(window.localStorage));
  if (target) location.replace(target);
}
