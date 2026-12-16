/** R3 has no separately authorized auth-export slot or pinned host tool.
 * Normal SSR session renewal is preferred. Importing this compatibility module
 * never inherits R2's dated slots or executes SSH/authentication. */
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_AUTH_EXPORT_NOT_BEFORE=null;
export const V51_AUTH_EXPORT_SLOTS=Object.freeze({});
export function v51AuthExportConfig(){check(false,'v51_r3_auth_export_not_issued');}
export function v51AuthExportRemote(){check(false,'v51_r3_auth_export_not_issued');}
export async function exportV51FreshAuth(){check(false,'v51_r3_auth_export_not_issued');}
