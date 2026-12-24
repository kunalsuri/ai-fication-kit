// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
// Ask the push gate about a shell line without a new process. The tests of the exit code run the real program.
import { pushes } from '../../tools/gate.mjs';
import { ROOT } from './repo.mjs';

/** Whether the gate sees a push in this line. A block is also "seen": the line does not run. */
export function seen(line) {
  try {
    return pushes(line, ROOT).length > 0;
  } catch (error) {
    if (error.constructor.name !== 'Blocked') throw error;
    return true;
  }
}
