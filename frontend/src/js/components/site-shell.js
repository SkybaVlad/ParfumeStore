import "../../styles/main.scss";

const menuIcon = `${import.meta.env.BASE_URL}aroma/menu.svg`;
const closeIcon = `${import.meta.env.BASE_URL}aroma/close.svg`;
const header = document.querySelector("[data-site-header]");
if (header) {
  const toggle = header.querySelector("button");
  const icon = toggle.querySelector("img");
  const desktop = window.matchMedia("(min-width: 768px)");

  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? toggle.dataset.closeLabel : toggle.dataset.openLabel);
    toggle.setAttribute("data-i18n-aria-label", open ? "navigation.close" : "navigation.open");
    icon.src = open ? closeIcon : menuIcon;
  };

  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") === "false"));
  desktop.addEventListener("change", () => {
    setOpen(false);
    if (desktop.matches && document.activeElement === toggle) {
      header.querySelector(".site-header__logo").focus();
    }
  });
  header.addEventListener("keydown", (event) => {
    if (!desktop.matches && event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      toggle.focus();
    }
  });
}
