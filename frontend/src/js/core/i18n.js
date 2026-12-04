import english from "../../i18n/en.json";

export function t(key, values = {}) {
  return english[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}
