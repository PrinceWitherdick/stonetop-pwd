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
