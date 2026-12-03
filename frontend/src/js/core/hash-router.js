export class HashRouter {
  constructor(routes, onUnknown) {
    this.routes = routes;
    this.onUnknown = onUnknown;
    this.dispatch = this.dispatch.bind(this);
  }

  start() {
    window.addEventListener("popstate", this.dispatch);
    window.addEventListener("hashchange", this.dispatch);
    this.dispatch();
  }

  stop() {
    window.removeEventListener("popstate", this.dispatch);
    window.removeEventListener("hashchange", this.dispatch);
    this.lastUrl = undefined;
  }

  writeUrl(url, mode) {
    window.history[mode](null, "", url);
    this.lastUrl = window.location.href;
  }

  dispatch() {
    const { href, hash } = window.location;
    if (href === this.lastUrl) {
      return;
    }
    this.lastUrl = href;

    for (const [pattern, handler] of this.routes) {
      const match = hash.match(pattern);
      if (match) {
        let params;
        try {
          params = match.slice(1).map(decodeURIComponent);
        } catch {
          break;
        }
        handler(...params);
        return;
      }
    }
    this.onUnknown();
  }
}
