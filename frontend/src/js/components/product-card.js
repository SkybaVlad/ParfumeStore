export function createPrice(current, original) {
  const price = document.createElement("p");
  price.className = "price";
  const currentPrice = document.createElement("span");
  currentPrice.textContent = current;
  price.append(currentPrice);

  if (original !== undefined && original !== null) {
    const originalPrice = document.createElement("s");
    originalPrice.className = "price__original";
    originalPrice.textContent = original;
    originalPrice.setAttribute("aria-label", `Original price: ${original}`);
    currentPrice.setAttribute("aria-label", `Sale price: ${current}`);
    price.append(originalPrice);
  }

  return price;
}

export function createProductCard({ image, imageAlt, brand, rating, name, volumes, price, originalPrice, detailsUrl }) {
  const card = document.createElement("article");
  card.className = "product-card";
  card.innerHTML = `
    <img class="product-card__image" width="300" height="300" alt="">
    <div class="product-card__info">
      <div class="product-card__meta">
        <span class="product-card__brand"></span>
        <span class="product-card__rating"></span>
      </div>
      <h3 class="product-card__name"></h3>
      <p class="product-card__volumes"></p>
    </div>
    <a class="product-card__action button button--secondary">View details</a>`;

  const productImage = card.querySelector("img");
  productImage.src = image;
  productImage.alt = imageAlt;

  card.querySelector(".product-card__brand").textContent = brand;
  const ratingLabel = card.querySelector(".product-card__rating");
  ratingLabel.textContent = `★ ${rating}`;
  ratingLabel.setAttribute("aria-label", `Rating: ${rating} out of 5`);
  card.querySelector(".product-card__name").textContent = name;
  card.querySelector(".product-card__volumes").textContent = volumes;
  card.querySelector(".product-card__info").append(createPrice(price, originalPrice));

  const link = card.querySelector("a");
  link.href = detailsUrl;
  link.setAttribute("aria-label", `View details for ${name}`);
  return card;
}
