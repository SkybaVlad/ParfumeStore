const detailsPage = "src/pages/details.html";
const catalogPage = "src/pages/catalog.html";

// Accept the canonical app-local path, with exactly one unencoded Details ID.
export function resolveReviewReturnDestination(destination, basePath = import.meta.env?.BASE_URL ?? "/") {
  const localBase = typeof basePath === "string" && /^\/(?:[\w.~-]+\/)*$/.test(basePath) &&
    basePath.endsWith("/") && !basePath.split("/").some((part) => part === "." || part === "..")
    ? basePath : "/";
  const fallback = localBase + catalogPage;
  const detailsPath = localBase + detailsPage;
  if (typeof destination !== "string" || !destination.startsWith(detailsPath + "?")) {
    return fallback;
  }

  const id = new URLSearchParams(destination.slice(detailsPath.length + 1)).get("id");
  if (!id || id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return fallback;
  }

  const canonicalDestination = detailsPath + "?" + new URLSearchParams({ id });
  return destination === canonicalDestination ? canonicalDestination : fallback;
}
