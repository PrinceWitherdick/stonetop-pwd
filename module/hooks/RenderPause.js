import { localize } from "../utils/i18n.js";
import {info} from "../utils/logger.js";

export function onRenderPause() {

	info("Overriding the default pause spinner.");
	const pause = document.getElementById("pause");
	if (!pause) return;
	const caption = pause.querySelector("figcaption, label, p");
	// The same words pause-rules/pause-overlay.js heads its band with.
	if (caption) caption.innerText = localize("stonetop.pause.caption");

}
