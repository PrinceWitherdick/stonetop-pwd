// The options for a write no sheet draws: an Introductions draft saved at every pause in the typing, a
// Death's Door roll's marker, the ledger's own lines. Whatever follows such a write hears `updateActor`,
// which core calls all the same.
//
// ⚠ BOTH HALVES ARE NEEDED. Core skips the writer's sheets on `render: false`, but stonetop.js's
// cross-client repaint takes that alone as a write the writer patched in by hand, and redraws everybody
// else's: `stonetopQuiet` is what tells it there is nothing to show. Guarded by
// tests/utils/undrawn-write.test.js.

/** Fresh options for each write, because core and our own _preUpdate write onto the object they are handed. */
export const undrawnWrite = () => ({ render: false, stonetopQuiet: true });
