import { Store } from "../core/store.js";

export async function mountStarterList(root, itemService) {
  const { ownerDocument } = root;
  const store = new Store({ items: [], loading: true, error: null });

  function render() {
    const { items, loading, error } = store.get();
    const section = ownerDocument.createElement("section");
    section.className = "home";
    const heading = ownerDocument.createElement("h3");
    heading.className = "home__title";
    heading.textContent = "Starter List";
    section.append(heading);

    if (loading) {
      section.append("Loading...");
    } else if (error !== null) {
      section.append("Error: " + error);
    } else {
      const grid = ownerDocument.createElement("div");
      grid.className = "home__grid";
      for (const item of items) {
        const card = ownerDocument.createElement("article");
        card.className = "card";
        const title = ownerDocument.createElement("h3");
        title.textContent = item.title;
        const category = ownerDocument.createElement("p");
        category.textContent = `Category: ${item.category}`;
        const price = ownerDocument.createElement("p");
        price.textContent = `Price: ${item.price}`;
        card.append(title, category, price);
        grid.append(card);
      }
      section.append(grid);
    }

    root.replaceChildren(section);
  }

  store.subscribe(render);
  render();
  try {
    const items = await itemService.listStarterItems();
    store.set({ items, loading: false });
  } catch (error) {
    store.set({ error: error.message, loading: false });
  }
}
