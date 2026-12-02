export function initFilters(root, fields, update) {
  const toggle = root.querySelector("[data-filter-toggle]");
  const panel = root.querySelector("[data-filter-panel]");
  const active = root.querySelector("[data-filter-active]");
  const compact = root.ownerDocument.defaultView?.matchMedia("(width < 1280px)");
  let values = fields.map((field) => field.value);

  function apply() {
    values = fields.map((field) => field.value);
    active.hidden = !values.some(Boolean);
    update();
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }

  function close() {
    setOpen(false);
    toggle.focus();
  }

  toggle.disabled = fields.every((field) => field.disabled);
  toggle.addEventListener("click", () => {
    if (panel.hidden) {
      setOpen(true);
    } else {
      fields.forEach((field, index) => { field.value = values[index]; });
      close();
    }
  });
  panel.addEventListener("keydown", (event) => {
    if (compact?.matches && event.key === "Escape") {
      event.preventDefault();
      fields.forEach((field, index) => { field.value = values[index]; });
      close();
    }
  });
  root.querySelector(".admin-filters__apply").addEventListener("click", () => {
    apply();
    close();
  });
  root.querySelector(".admin-filters__clear").addEventListener("click", () => {
    fields.forEach((field) => { field.value = ""; });
    apply();
    close();
  });
  for (const field of fields) {
    field.addEventListener("change", () => {
      if (!compact?.matches) {
        apply();
      }
    });
  }
  compact?.addEventListener("change", () => {
    if (!compact.matches && !panel.hidden) {
      // Desktop selects apply immediately. Keep the pending selections as the layout changes.
      if (fields.some((field, index) => field.value !== values[index])) {
        apply();
      }
      setOpen(false);
    }
  });

  return () => values;
}
