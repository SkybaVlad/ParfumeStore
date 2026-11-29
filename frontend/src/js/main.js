import { mountStarterList } from "./components/starter-list.js";
import { ItemService } from "./services/item-service.js";

const demo = document.querySelector("[data-starter-demo]");

function loadDemo() {
  if (demo.open) {
    demo.removeEventListener("toggle", loadDemo);
    mountStarterList(document.getElementById("app"), new ItemService());
  }
}

demo.addEventListener("toggle", loadDemo);
loadDemo();
