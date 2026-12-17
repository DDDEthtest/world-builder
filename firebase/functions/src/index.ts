import { initializeApp } from "firebase-admin/app";
import { onRequest } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { handleApi } from "./api.js";

initializeApp();

setGlobalOptions({
  region: "us-central1",
  maxInstances: 20,
});

/**
 * HTTP API for Hosting rewrites (/api/**).
 * Firestore-backed minimal pilot: login, presets, plots.
 *
 * HUMAN (if deploy fails enabling APIs): as project owner enable
 * - https://console.cloud.google.com/apis/library/run.googleapis.com?project=world-builder-dd285
 * - https://console.cloud.google.com/apis/library/eventarc.googleapis.com?project=world-builder-dd285
 * and grant the CI SA Service Account User on world-builder-dd285@appspot.gserviceaccount.com
 */
export const api = onRequest(
  {
    cors: true,
    invoker: "public",
    timeoutSeconds: 60,
    memory: "512MiB",
  },
  async (req, res) => {
    await handleApi(req, res);
  },
);
