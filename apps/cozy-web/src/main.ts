import "./styles.css";
import { CozyGame } from "./game";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hud = document.querySelector<HTMLElement>("#hud");

if (!canvas || !hud) {
  throw new Error("Cozy World failed to mount: missing #game or #hud");
}

new CozyGame(canvas, hud);
