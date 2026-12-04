/** Sections that need a signed-in user. Everything else (Discover, projects, help) is public. */
const PRIVATE_PREFIXES = [
  "/saved",
  "/create",
  "/activity",
  "/profile",
  "/notifications",
  "/creator",
  "/admin",
  "/messages",
  "/combine",
];

export const isPrivatePath = (pathname: string) =>
  PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
