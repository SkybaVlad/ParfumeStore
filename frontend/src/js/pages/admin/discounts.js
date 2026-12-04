import { validPolicy } from "../../services/admin/mock-admin-data.js";
import { MockAdminService } from "../../services/admin/mock-admin-service.js";

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("uk-UA", { style: "currency", currency: "UAH", currencyDisplay: "narrowSymbol", minimumFractionDigits: 0 });

export async function initDiscounts(root, service = new MockAdminService()) {
  const notice = root.querySelector("[data-discount-notice]");
  const controls = [...root.querySelectorAll("[data-discount-edit]")];
  let policies;
  function display() {
    for (const policy of policies) {
      for (const area of root.querySelectorAll('[data-policy="' + policy.id + '"]')) {
        area.querySelector("[data-rate]").textContent = number.format(policy.rate) + "%";
        area.querySelector("[data-policy-status]").textContent = policy.active ? "Active" : "Disabled";
        const threshold = area.querySelector("[data-threshold]");
        if (threshold && policy.threshold !== null) {
          const amount = money.format(policy.threshold);
          threshold.textContent = area.tagName === "ARTICLE" ? "Orders from " + amount : amount;
        }
      }
    }
  }
  try {
    policies = await service.listPolicies();
    display();
    notice.textContent = "";
    for (const area of root.querySelectorAll("[data-policy]")) {area.hidden = false;}
  } catch {
    notice.textContent = "Could not load discount policies.";
    return;
  }

  const dialogs = new Map();
  for (const { id } of policies) {
    const dialog = root.querySelector("#discount-" + id);
    const form = dialog.querySelector("form");
    const rate = form.elements.namedItem("rate");
    const threshold = form.elements.namedItem("threshold");
    const active = form.elements.namedItem("status");
    const save = form.querySelector("[type=submit]");
    const cancel = form.querySelector(".discount-edit__cancel");
    const feedback = form.querySelector("[data-save-discount]");
    let trigger;
    let saving = false;
    const read = () => ({ id, rate: rate.value.trim(), threshold: threshold?.value.trim() ?? null, active: active.value === "enabled" });
    function validate() {
      const valid = validPolicy(read());
      save.disabled = saving || !valid;
      feedback.textContent = valid ? "" : "Enter a rate greater than 0 and at most 100, and a positive threshold where required. Use up to two decimal places.";
      return valid;
    }
    form.addEventListener("input", validate);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (saving || !validate()) {return;}
      saving = save.disabled = cancel.disabled = true;
      feedback.textContent = "Saving changes?";
      try {
        policies = await service.updatePolicy(read());
        display();
        notice.textContent = "Discount policy saved.";
        dialog.close();
      } catch {
        feedback.textContent = "Could not save the discount policy.";
      } finally {
        saving = save.disabled = cancel.disabled = false;
      }
    });
    dialog.addEventListener("cancel", event => { if (saving) {event.preventDefault();} });
    dialog.addEventListener("close", () => trigger?.focus());
    cancel.addEventListener("click", () => dialog.close());
    dialogs.set(id, button => {
      trigger = button;
      const policy = policies.find(item => item.id === id);
      rate.value = policy.rate;
      if (threshold) {threshold.value = policy.threshold;}
      active.value = policy.active ? "enabled" : "disabled";
      dialog.querySelector(".discount-edit__mobile-copy").textContent = number.format(policy.rate) + "%" +
        (threshold ? " for merchandise orders from " + money.format(policy.threshold) : " for VIP customers");
      validate();
      dialog.showModal();
    });
  }
  for (const control of controls) {
    const button = control.querySelector("button");
    button.setAttribute("aria-label", control.dataset.editLabel);
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => dialogs.get(control.dataset.discountEdit)(button));
  }
}

const root = document.querySelector("[data-admin-discounts]");
if (root) {void initDiscounts(root);}
