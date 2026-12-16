/** Explicit bundle entry. Build with import.meta.url fixed to the inert library
 * URL so imported libraries' standalone CLI blocks cannot accidentally run. */
import {runV51TelemetryCli} from './rehearsal-telemetry.mjs';
await runV51TelemetryCli();
