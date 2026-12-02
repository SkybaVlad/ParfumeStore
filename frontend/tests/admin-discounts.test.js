import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, URL } from "node:url";
import ejs from "ejs";
import { initDiscounts } from "../src/js/pages/admin/discounts.js";

const source = fileURLToPath(new URL("../src/", import.meta.url));
const dictionary = JSON.parse(readFileSync(join(source, "i18n/en.json"), "utf8"));
const filename = join(source, "pages/admin/discounts.html");

test("renders exactly two approved defaults on each layout with the new route active", () => {
  const html = ejs.render(readFileSync(filename, "utf8"), {
    t: (key, values = {}) => dictionary[key].replace(/\{(\w+)\}/g, (_, field) => values[field]),
  }, { filename, views: [join(source, "templates/partials")] });
  assert.match(html, /discounts\.html" aria-current="page"/);
  assert.match(html, /href="%BASE_URL%src\/pages\/admin\/reports\.html">Reports/);
  assert.match(html, /Preview defaults/);
  const strategies = [...html.matchAll(/data-discount-edit="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(strategies, ["vip_customer", "large_order", "vip_customer", "large_order"]);
  assert.equal([...html.matchAll(/<th scope="row">/g)].length, 2);
  assert.equal([...html.matchAll(/<article class="admin-discounts__card">/g)].length, 2);
  assert.match(html, /discount-vip_customer-rate" name="rate" value="10">/);
  assert.match(html, /discount-large_order-rate" name="rate" value="5">/);
  assert.match(html, /discount-large_order-threshold" name="threshold" value="15 000">/);
  assert.doesNotMatch(html, /discount-vip_customer-threshold|Create Discount|Delete Discount/);
  assert.equal([...html.matchAll(/<select[^>]*name="status">/g)].length, 2);
  assert.equal([...html.matchAll(/<option value="disabled">Disabled/g)].length, 2);
  assert.equal([...html.matchAll(/aria-live="polite" data-error-message=/g)].length, 3);
  assert.doesNotMatch(html, /<form[^>]*action=/);
  assert.equal([...html.matchAll(/<button type="button"[^>]*disabled>Save Changes/g)].length, 2);
  assert.deepEqual([...html.matchAll(/<form[^>]*method="([^"]+)"/g)].map((match) => match[1]), ["dialog", "dialog"]);
});

test("validates draft fields, blocks submission, resets defaults and restores focus", (t) => {
  function control(visible) {
    const button = new globalThis.EventTarget();
    button.setAttribute = (name, value) => { button[name] = value; };
    button.getClientRects = () => visible ? [{}] : [];
    button.focus = () => { button.focused = true; };
    return {
      dataset: { discountEdit: "large_order", editLabel: "Edit Large Order Discount" },
      querySelector: () => button,
      button,
    };
  }
  const desktop = control(false);
  const mobile = control(true);
  const dialog = new globalThis.EventTarget();
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => {
    dialog.open = false;
    dialog.dispatchEvent(new globalThis.Event("close"));
  };
  const form = new globalThis.EventTarget();
  const cancel = new globalThis.EventTarget();
  const status = { value: "enabled" };
  const fields = [["rate", "5"], ["threshold", "15 000"]].map(([name, value]) => {
    const field = Object.assign(new globalThis.EventTarget(), { name, value, id: name, defaultValue: value });
    field.attributes = new Map();
    field.setAttribute = (key, value) => field.attributes.set(key, value);
    field.removeAttribute = (key) => field.attributes.delete(key);
    return field;
  });
  const errors = new Map(fields.map(({ id }) => [
    "#" + id + "-error", { id: id + "-error", dataset: { errorMessage: id + " error" }, textContent: "" },
  ]));
  dialog.querySelector = () => form;
  form.querySelectorAll = () => fields;
  form.querySelector = (selector) => selector === ".discount-edit__cancel" ? cancel : errors.get(selector);
  form.reset = () => {
    for (const field of fields) {
      field.value = field.defaultValue;
    }
    status.value = "enabled";
  };
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Preview sent a network request"));
  initDiscounts({
    querySelectorAll: (selector) => selector === ".discount-edit" ? [dialog] : [desktop, mobile],
    querySelector: (selector) => {
      assert.equal(selector, "#discount-large_order");
      return dialog;
    },
  });
  assert.equal(mobile.button["aria-label"], "Edit Large Order Discount");
  assert.equal(mobile.button["aria-haspopup"], "dialog");
  mobile.button.dispatchEvent(new globalThis.Event("click"));
  assert.equal(dialog.open, true);
  const [rate, threshold] = fields;
  function check(field, values, invalid) {
    for (const value of values) {
      field.value = value;
      field.dispatchEvent(new globalThis.Event("input"));
      const error = errors.get("#" + field.id + "-error");
      assert.equal(field.attributes.has("aria-invalid"), invalid, value);
      assert.equal(field.attributes.get("aria-describedby"), invalid ? error.id : undefined);
      assert.equal(error.textContent, invalid ? error.dataset.errorMessage : "");
    }
  }
  check(rate, ["0", "12.5", "100"], false);
  check(rate, ["", "-1", "100.01", "abc"], true);
  check(threshold, ["0", "15 000.50", "15000"], false);
  check(threshold, ["", "-1", "1 50", "12.345", "Infinity"], true);
  status.value = "disabled";
  const submit = new globalThis.Event("submit", { cancelable: true });
  form.dispatchEvent(submit);
  assert.equal(submit.defaultPrevented, true);
  assert.equal(dialog.open, true);
  cancel.dispatchEvent(new globalThis.Event("click"));
  assert.equal(mobile.button.focused, true);
  assert.equal(desktop.button.focused, undefined);
  mobile.button.dispatchEvent(new globalThis.Event("click"));
  assert.deepEqual(fields.map((field) => field.value), ["5", "15 000"]);
  assert.equal(status.value, "enabled");
  assert(fields.every((field) => !field.attributes.has("aria-invalid")));
  assert([...errors.values()].every((error) => error.textContent === ""));
  assert.equal(fetch.mock.callCount(), 0);
});
