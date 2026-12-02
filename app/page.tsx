import { redirect } from "next/navigation";

import { routes } from "@/lib/routes";

/**
 * Operational host `/` → admin (middleware sends unauthenticated users to login).
 * On cleaf.co.il, middleware rewrites `/` to `/shop` before this page runs.
 */
export default function Home() {
  redirect(routes.admin.index());
}
