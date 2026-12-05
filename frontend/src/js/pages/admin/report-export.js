import { t } from "../../core/i18n.js";
import { exportFilename, reportPagePeriod, resolveExportPeriod } from "../../services/admin/report-period.js";

const copy = (key) => t("admin.reports.exportDialog." + key);

function downloadWorkbook(document, contents, filename) {
  const blob = new Blob([contents], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = filename;
    link.hidden = true;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function bindReportExport(root, service, pageToday) {
  const trigger = root.querySelector(".admin-reports__export button");
  const pagePeriod = root.querySelector("#admin-reports-period");
  const dialog = root.querySelector(".admin-report-export");
  const form = dialog.querySelector("form");
  const { period, from, to } = form.elements;
  const dates = form.querySelector(".admin-report-export__dates");
  const validation = form.querySelector("#report-export-validation");
  const error = form.querySelector("[data-export-error]");
  const progress = form.querySelector("[data-export-progress]");
  const cancel = form.querySelector('button[type="button"]');
  const download = form.querySelector('button[type="submit"]');
  let busy = false;
  trigger.setAttribute("aria-haspopup", "dialog");

  function showValidation(invalid) {
    validation.textContent = invalid ? copy("invalidDates") : "";
    for (const input of [from, to]) {
      if (invalid) {input.setAttribute("aria-invalid", "true");}
      else {input.removeAttribute("aria-invalid");}
    }
  }

  function resolve(now) {
    return resolveExportPeriod(period.value, { from: from.value, to: to.value }, now);
  }

  function updateDraft() {
    dates.hidden = period.value !== "custom";
    error.textContent = "";
    showValidation(false);
  }

  function setBusy(value) {
    busy = value;
    for (const control of [period, from, to, cancel, download]) {control.disabled = value;}
    download.textContent = copy(value ? "generating" : "download");
    progress.hidden = !value;
    progress.textContent = value ? copy("generating") : "";
    if (value) {progress.focus();}
  }

  trigger.addEventListener("click", () => {
    const draft = reportPagePeriod(pagePeriod.value, pageToday);
    period.value = draft.id;
    from.value = draft.from ?? "";
    to.value = draft.to ?? "";
    updateDraft();
    dialog.showModal();
  });
  dialog.addEventListener("cancel", event => {
    if (busy) {event.preventDefault();}
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) {trigger.focus();}
  });
  cancel.addEventListener("click", () => dialog.close());
  period.addEventListener("change", updateDraft);
  dates.addEventListener("input", () => {
    error.textContent = "";
    if (validation.textContent) {
      try {
        resolve(Date.now());
        showValidation(false);
      } catch {
        // Keep the validation message until both dates are valid.
      }
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) {return;}
    error.textContent = "";
    const now = Date.now();
    let selected;
    try {
      selected = resolve(now);
    } catch {
      showValidation(true);
      (from.value ? to : from).focus();
      return;
    }

    const label = period.selectedOptions[0].textContent;
    setBusy(true);
    try {
      const orders = await service.listOrders().catch(() => {
        error.textContent = copy("apiError");
      });
      if (!orders) {return;}
      const { generateReportWorkbook } = await import("../../services/admin/report-workbook.js");
      const contents = await generateReportWorkbook(orders, selected, label, now);
      downloadWorkbook(root.ownerDocument, contents, exportFilename(selected));
      dialog.close();
    } catch {
      error.textContent = copy("downloadError");
    } finally {
      setBusy(false);
      if (dialog.open) {download.focus();}
    }
  });
}
