/** @file Global Zod configuration; imported for its side effect. */
import { z } from "zod";

// Zod's JIT probes `Function("")`, which the CSP blocks (and reports) on every page load.
z.config({ jitless: true });
