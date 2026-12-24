/** Map an API link ("/assignments/x") onto this role's screens, if the app has one. */
export function mobileHref(segment: string, link: string | null) {
  if (!link || !link.startsWith("/")) return null;
  let path = link.replace(/^\/assignments\/([^/]+)\/submissions$/, "/assignments/$1");
  if (segment === "teacher") path = path.replace(/^\/live-classes\/([^/]+)$/, "/classes/$1");
  const known = segment === "student" ? /^\/(assignments|courses|lessons)\/[^/]+$|^\/(grades|attendance|progress|achievements|calendar|planner)$/ : segment === "teacher" ? /^\/(assignments|classes)\/[^/]+$/ : /^\/(users|courses)\/[^/]+$/;
  if (/^\/messages(\/[^/]+)?$/.test(path)) return `/${segment}${path}`;
  return known.test(path) ? `/${segment}${path}` : null;
}
