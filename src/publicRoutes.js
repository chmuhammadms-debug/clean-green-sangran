export function readPublicRoute(location = window.location) {
  const match = location.hash.match(/^#\/(project|mosque)\/([^/?#]+)$/);
  if (match) {
    try { return { project: decodeURIComponent(match[2]), records: false }; }
    catch { return { project: null, records: false }; }
  }
  if (location.hash === "#/directory") return { project: "service-directory", records: false };
  if (location.hash === "#/records") return { project: null, records: true };
  const project = new URLSearchParams(location.search).get("project");
  return { project: location.hash ? null : project || (location.pathname === "/central-fund" ? "central-fund" : null), records: false };
}

export function writePublicRoute({ project = null, records = false }) {
  const url = new URL(window.location.href);
  if (url.pathname === "/central-fund") url.pathname = "/";
  url.searchParams.delete("project");
  url.searchParams.delete("event");
  url.hash = records ? "/records" : project === "service-directory" ? "/directory"
    : project ? `/${project.startsWith("mosque-") ? "mosque" : "project"}/${encodeURIComponent(project)}` : "";
  if (url.href !== window.location.href) window.history.pushState(null, "", url);
}
