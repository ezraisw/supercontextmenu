/** Functions of the page that wait, in the order in which they have to run. */
const waiting: (() => void)[] = [];
/** How many changes are going on, one inside the other. */
let changes = 0;

/**
 * Changes a menu. Functions of the page that belong to the change run as soon as it is complete, and not in between.
 * So they never see half a menu, and they can do anything with menus, such as changing, closing or opening them.
 */
export function change<Result>(work: () => Result): Result {
  changes++;
  try {
    return work();
  } finally {
    changes--;
    // A function can start another change, which then runs the functions that are left.
    while (changes === 0 && waiting.length) waiting.shift()!();
  }
}

/** Runs something when the current change is complete. */
export function afterChange(callback: () => void): void {
  waiting.push(callback);
}

/** Runs a function of the page. An error is reported like one that nobody caught, and everything else goes on. */
export function attempt<Result>(callback: () => Result): Result | undefined {
  try {
    return callback();
  } catch (error) {
    queueMicrotask(() => {
      throw error;
    });
    return undefined;
  }
}
