/**
 * Hook every `[name, handler]` pair, in order, and answer the function that takes them all off again.
 *
 * For what listens only while something is open. Keep the answer in one field, call it on close and
 * clear the field with it: ids kept after their hooks are gone are a second teardown waiting to happen.
 *
 * @param {[string, Function][]} pairs
 * @param {{on: Function, off: Function}} [hooks]  injectable for tests
 * @returns {() => void}
 */
export function watchHooks(pairs, hooks = globalThis.Hooks) {
	const watched = pairs.map(([name, handler]) => [name, hooks.on(name, handler)]);
	return () => { for (const [name, id] of watched) hooks.off(name, id); };
}

/**
 * The pairs for watchHooks that follow one world actor: written to, and deleted. A compendium's copy can
 * share the world actor's id, and deleting that is nothing to do with this one.
 *
 * @param {string} id
 * @param {{onUpdate: Function, onDelete: Function}} heard
 * @returns {[string, Function][]}
 */
export const actorPairs = (id, { onUpdate, onDelete }) => [
	["updateActor", actor => { if (actor?.id === id) onUpdate(actor); }],
	["deleteActor", actor => { if (actor?.id === id && !actor.pack) onDelete(actor); }],
];
