import { initializeApp } from "firebase-admin/app";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";

initializeApp();

setGlobalOptions({
  region: "us-central1",
  maxInstances: 10,
});

/**
 * Health/ping callable — skeleton only.
 * Real signup bootstrap, claim, and generation land in later slices.
 */
export const ping = onCall(async () => {
  return {
    ok: true,
    project: process.env.GCLOUD_PROJECT ?? "local",
    message: "world-builder functions stub",
  };
});

/** Placeholder so deploy tooling sees an authenticated callable shape. */
export const notImplemented = onCall(async () => {
  throw new HttpsError(
    "unimplemented",
    "Plot Pilot Cloud Functions are not wired yet. Use the SQLite demo API locally.",
  );
});
