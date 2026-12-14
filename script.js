(() => {
  const config = window.SHOP_CONFIG;
  const originalProducts = window.PRODUCTS;
  const STORAGE_KEY = "trins-static-cart-v1";
  const CATEGORIES = ["All", "Sneakers", "Sports Shoes", "Casual Shoes", "Sandals", "Clogs", "Formal Shoes"];
  const CATEGORY_PHOTOS = {
    "Sneakers":"photo-1542291026-7eec264c27ff",
    "Sports Shoes":"photo-1460353581641-37baddab0fa2",
    "Casual Shoes":"photo-1495555961986-6d4c1ecb7be3",
    "Sandals":"photo-1543163521-1bf539c55dd2",
    "Clogs":"images/categories/clogs-pinterest.jpg",
    "Formal Shoes":"photo-1614252369475-531eba835eb1"
  };

  const state = {
    products: loadProducts(),
    cart: loadCart(),
    query:"",
    category:"All",
    price:"",
    size:"",
    color:"",
    sort:"featured",
    selected:null,
    selectedSize:"",
    selectedColor:"",
    quantity:1,
    slideIndex:0,
    touchStartX:0,
    draggingSlide:false
  };

  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
  const money = amount => `${config.currency} ${Number(amount || 0).toLocaleString("en-KE")}`;
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

  function loadProducts(){
    try {
      const stored = JSON.parse(localStorage.getItem("trins-static-products-v1"));
      if(Array.isArray(stored) && stored.length) {
        const storedById = new Map(stored.map(p => [p.id, p]));
        return originalProducts.map(p => {
          const saved = storedById.get(p.id);
          return saved ? {
            ...p,
            ...saved,
            colors:[...p.colors],
            sizes:[...p.sizes],
            availableSizes:[...saved.availableSizes],
            images:p.images?.length ? p.images : (saved.images?.length ? saved.images : [p.image])
          } : {
            ...p,
            colors:[...p.colors],
            sizes:[...p.sizes],
            availableSizes:[...p.availableSizes],
            images:p.images?.length ? p.images : [p.image]
          };
        });
      }
    } catch {}
    return originalProducts.map(p => ({
      ...p,
      colors:[...p.colors],
      sizes:[...p.sizes],
      availableSizes:[...p.availableSizes],
      images:p.images?.length ? p.images : [p.image]
    }));
  }

  function loadCart(){
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function save(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cart));
    localStorage.setItem("trins-static-products-v1", JSON.stringify(state.products));
  }

  function notify(message){
    const el = $("#toast");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function productPhoto(product, className=""){
    return `<div class="product-image ${className}" data-open-product="${escapeHtml(product.id)}">
      <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy"
        onerror="this.outerHTML='<div class=&quot;photo-missing&quot;>PHOTO NEEDED</div>'">
    </div>`;
  }

  function productCard(product){
    const available = product.availableSizes.length;
    return `<article class="product-card">
      ${productPhoto(product)}
      <div class="product-copy">
        <div class="product-meta"><span>${escapeHtml(product.category)}</span><span>${available} sizes available</span></div>
        <h3>${escapeHtml(product.name)}</h3>
        <div class="product-buy">
          <strong>${product.price == null ? "Price to be configured" : money(product.price)}</strong>
          <button class="small-add" data-open-product="${escapeHtml(product.id)}" aria-label="View ${escapeHtml(product.name)}">+</button>
        </div>
      </div>
    </article>`;
  }

  async function setup(){
    try {
      const response = await fetch('/api/public/bootstrap');
      if(response.ok){
        const data = await response.json();
        if(Array.isArray(data.products) && data.products.length) state.products = data.products;
      }
    } catch {}

    $("#year").textContent = new Date().getFullYear();
    $("#locationText").textContent = config.location;
    $("#phoneText").textContent = config.phone || "Phone number to be added";

    [$("#contactWhatsApp"), $("#floatingWhatsApp")].forEach(link => {
      link.addEventListener("click", event => {
        if(!validWhatsApp()){
          event.preventDefault();
          notify("Add the shop WhatsApp number in config.js first.");
        } else {
          link.href = `https://wa.me/${digits(config.whatsapp)}`;
        }
      });
    });

    const socials = [
      ["instagram", config.instagram],
      ["facebook", config.facebook],
      ["tiktok", config.tiktok]
    ].filter(([, url]) => url);

    $("#socialLinks").innerHTML = socials.map(([name, url]) =>
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`
    ).join("");

    fillFilters();
    renderCategories();
    renderFeatured();
    renderProducts();
    renderCart();
    bindEvents();
  }

  function fillFilters(){
    $("#categoryFilter").innerHTML = CATEGORIES.map(x => `<option>${escapeHtml(x)}</option>`).join("");

    $("#sizeFilter").innerHTML = '<option value="">Any size</option>' +
      [...new Set(state.products.flatMap(p => p.sizes))]
        .sort((a, b) => Number(a) - Number(b))
        .map(x => `<option>${escapeHtml(x)}</option>`).join("");

    $("#colorFilter").innerHTML = '<option value="">Any colour</option>' +
      [...new Set(state.products.flatMap(p => p.colors))]
        .sort()
        .map(x => `<option>${escapeHtml(x)}</option>`).join("");
  }

  function renderCategories(){
    $("#categoryTiles").innerHTML = CATEGORIES.slice(1).map(category => {
      const image = CATEGORY_PHOTOS[category];
      const imageUrl = image.startsWith("images/")
        ? image
        : `https://images.unsplash.com/${image}?auto=format&fit=crop&w=650&q=78`;
      return `<button class="category-tile" data-category="${escapeHtml(category)}">
        <img src="${imageUrl}" alt="${escapeHtml(category)}">
        <span>${escapeHtml(category)} ↗</span>
      </button>`;
    }).join("");
  }

  function renderFeatured(){
    $("#featuredGrid").innerHTML = state.products.filter(p => p.featured).slice(0, 4).map(productCard).join("");
  }

  function matchingProducts(){
    let products = state.products.filter(p =>
      p.collection !== false &&
      (!state.query || p.name.toLowerCase().includes(state.query.toLowerCase())) &&
      (state.category === "All" || p.category === state.category) &&
      (!state.price || (p.price !== null && p.price <= Number(state.price))) &&
      (!state.size || p.availableSizes.includes(state.size)) &&
      (!state.color || p.colors.includes(state.color))
    );

    if(state.sort === "low") products.sort((a,b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if(state.sort === "high") products.sort((a,b) => (b.price ?? -1) - (a.price ?? -1));
    if(state.sort === "featured") products.sort((a,b) => Number(b.featured) - Number(a.featured));
    return products;
  }

  function renderProducts(){
    const products = matchingProducts();
    $("#productGrid").innerHTML = products.map(productCard).join("");
    $("#resultCount").textContent = `${products.length} styles to make your own`;
    $("#emptyState").classList.toggle("hidden", products.length > 0);
  }

  function renderCart(){
    const count = state.cart.reduce((n, item) => n + item.quantity, 0);
    $("#cartCount").textContent = count;
    $("#drawerTitle").textContent = `Your bag (${count})`;
    $("#cartTotal").textContent = money(cartTotal());
    $("#checkoutTotal").textContent = money(cartTotal());

    $("#cartItems").innerHTML = state.cart.map(item => {
      const product = state.products.find(p => p.id === item.id);
      return `<div class="cart-line">
        <img src="${escapeHtml(product?.image || "")}" alt="${escapeHtml(item.name)}"
          onerror="this.outerHTML='<div class=&quot;photo-missing&quot;>PHOTO</div>'">
        <div class="cart-line-copy">
          <div class="cart-line-title">
            <b>${escapeHtml(item.name)}</b>
            <button class="remove-line" data-remove="${escapeHtml(item.key)}" aria-label="Remove ${escapeHtml(item.name)}">×</button>
          </div>
          <p>Size ${escapeHtml(item.size)} · ${escapeHtml(item.color)}</p>
          <strong>${money(item.price)}</strong>
          <div class="line-controls">
            <button data-quantity="-1" data-key="${escapeHtml(item.key)}" aria-label="Decrease quantity">−</button>
            <span>${item.quantity}</span>
            <button data-quantity="1" data-key="${escapeHtml(item.key)}" aria-label="Increase quantity">+</button>
            <small>Subtotal ${money(item.price * item.quantity)}</small>
          </div>
        </div>
      </div>`;
    }).join("");

    const empty = state.cart.length === 0;
    $("#cartEmpty").classList.toggle("hidden", !empty);
    $("#cartItems").classList.toggle("hidden", empty);
    $("#drawerBottom").classList.toggle("hidden", empty);
  }

  function cartTotal(){
    return state.cart.reduce((n, item) => n + item.price * item.quantity, 0);
  }

  function showProductSlide(){
    if(!state.selected) return;
    const images = state.selected.images?.length ? state.selected.images : [state.selected.image];
    state.slideIndex = (state.slideIndex + images.length) % images.length;
    $("#detailImage").src = images[state.slideIndex];
    $("#detailImage").alt = `${state.selected.name} - view ${state.slideIndex + 1}`;
  }

  function openProduct(id){
    const product = state.products.find(item => item.id === id);
    if(!product) return;

    state.selected = product;
    state.selectedSize = "";
    state.selectedColor = product.colors[0] || "";
    state.quantity = 1;
    state.slideIndex = 0;

    showProductSlide();

    $("#detailName").textContent = product.name;
    $("#detailCategory").textContent = product.category;
    $("#detailPrice").textContent = product.price == null ? "Price to be configured" : money(product.price);
    $("#detailDescription").textContent = product.description;
    $("#detailQty").textContent = "1";

    $("#sizeOptions").innerHTML = product.availableSizes.map(size =>
      `<button data-size="${escapeHtml(size)}">${escapeHtml(size)}</button>`
    ).join("");

    $("#colorOptions").innerHTML = product.colors.map(color =>
      `<button data-color="${escapeHtml(color)}" class="${color === state.selectedColor ? "selected" : ""}">${escapeHtml(color)}</button>`
    ).join("");

    $("#selectedColor").textContent = state.selectedColor;
    $("#addToCart").textContent = product.price == null ? "Price to be configured" : `Add to bag · ${money(product.price)}`;
    $("#addToCart").disabled = product.price == null;
    $("#productDialog").showModal();
  }

  function addSelected(){
    const product = state.selected;
    if(!product) return;
    if(!state.selectedSize){notify("Please select an available size.");return}
    if(!product.availableSizes.includes(state.selectedSize)){notify("That size is currently unavailable.");return}

    const key = [product.id, state.selectedSize, state.selectedColor].join("|");
    const existing = state.cart.find(item => item.key === key);

    if(existing) existing.quantity += state.quantity;
    else state.cart.push({
      key,
      id:product.id,
      name:product.name,
      price:product.price,
      image: Array.isArray(product.image) ? product.image[0] : product.image,
      size:state.selectedSize,
      color:state.selectedColor,
      quantity:state.quantity
    });

    save();
    renderCart();
    $("#productDialog").close();
    openCart();
    notify("Added to your bag.");
  }

  function openCart(){
    $("#scrim").classList.remove("hidden");
    $("#cartDrawer").classList.add("open");
    $("#cartDrawer").setAttribute("aria-hidden", "false");
  }

  function closeCart(){
    $("#scrim").classList.add("hidden");
    $("#cartDrawer").classList.remove("open");
    $("#cartDrawer").setAttribute("aria-hidden", "true");
  }

  function showCheckout(){
    if(!state.cart.length) return;
    closeCart();
    $("#checkoutDialog").showModal();
    $("#checkoutTotal").textContent = money(cartTotal());
  }

  function validWhatsApp(){
    return digits(config.whatsapp).length >= 10 && !/X/i.test(config.whatsapp);
  }

  function digits(value){
    return String(value || "").replace(/\D/g, "");
  }

  function checkout(event){
    event.preventDefault();
    if(!state.cart.length) return;
    if(!validWhatsApp()){
      notify("Set the shop WhatsApp number in config.js before checkout.");
      return;
    }

    const data = new FormData(event.currentTarget);
    const name = data.get("name");
    const phone = data.get("phone");
    const location = data.get("location");
    const notes = data.get("notes") || "None";

    const details = state.cart.map((item, i) =>
      `Product ${i+1}:\nName: ${item.name}\nSize: ${item.size}\nColour: ${item.color}\nQuantity: ${item.quantity}\nUnit Price: ${money(item.price)}\nSubtotal: ${money(item.price * item.quantity)}`
    ).join("\n\n");

    const message = `${config.businessName} ORDER\n\nCustomer Name: ${name}\nPhone Number: ${phone}\nDelivery Location: ${location}\n\nORDER DETAILS:\n\n${details}\n\nTOTAL ORDER: ${money(cartTotal())}\n\nAdditional Instructions: ${notes}\n\nThank you for shopping with TRI-NS!`;

    window.open(
      `https://wa.me/${digits(config.whatsapp)}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer"
    );

    $("#checkoutDialog").close();
    notify("WhatsApp opened. Press Send there to place the order.");
  }

  function resetFilters(){
    state.query="";state.category="All";state.price="";state.size="";state.color="";state.sort="featured";
    $("#searchInput").value="";
    $("#categoryFilter").value="All";
    $("#priceFilter").value="";
    $("#sizeFilter").value="";
    $("#colorFilter").value="";
    $("#sortFilter").value="featured";
    renderProducts();
  }

  function bindEvents(){
    $("#searchInput").addEventListener("input", event => {
      state.query = event.target.value;
      renderProducts();
    });

    [["categoryFilter","category"],["priceFilter","price"],["sizeFilter","size"],["colorFilter","color"],["sortFilter","sort"]]
      .forEach(([id,key]) => $("#"+id).addEventListener("change", event => {
        state[key] = event.target.value;
        renderProducts();
      }));

    $("#clearFilters").addEventListener("click", resetFilters);
    $("#emptyClear").addEventListener("click", resetFilters);

    document.addEventListener("click", event => {
      const productTarget = event.target.closest("[data-open-product]");
      if(productTarget){
        openProduct(productTarget.dataset.openProduct);
        return;
      }

      const category = event.target.closest("[data-category]");
      if(category){
        state.category = category.dataset.category;
        $("#categoryFilter").value = state.category;
        renderProducts();
        location.hash = "#shop";
      }

      const size = event.target.closest("[data-size]");
      if(size && !size.disabled){
        state.selectedSize = size.dataset.size;
        $$("#sizeOptions button").forEach(button => button.classList.toggle("selected", button === size));
      }

      const color = event.target.closest("[data-color]");
      if(color){
        state.selectedColor = color.dataset.color;
        $("#selectedColor").textContent = state.selectedColor;
        $$("#colorOptions button").forEach(button => button.classList.toggle("selected", button === color));
      }

      const change = event.target.closest("[data-quantity]");
      if(change){
        const item = state.cart.find(x => x.key === change.dataset.key);
        if(item) item.quantity += Number(change.dataset.quantity);
        state.cart = state.cart.filter(x => x.quantity > 0);
        save();
        renderCart();
      }

      const remove = event.target.closest("[data-remove]");
      if(remove){
        state.cart = state.cart.filter(x => x.key !== remove.dataset.remove);
        save();
        renderCart();
      }
    });

    $("#qtyMinus").addEventListener("click", () => {
      state.quantity = Math.max(1, state.quantity - 1);
      $("#detailQty").textContent = state.quantity;
    });

    $("#qtyPlus").addEventListener("click", () => {
      state.quantity++;
      $("#detailQty").textContent = state.quantity;
    });

    $("#addToCart").addEventListener("click", addSelected);
    $("#openCart").addEventListener("click", openCart);
    $("#closeCart").addEventListener("click", closeCart);
    $("#scrim").addEventListener("click", closeCart);
    $("#backToShop").addEventListener("click", closeCart);
    $("#continueShopping").addEventListener("click", closeCart);

    $("#clearCart").addEventListener("click", () => {
      state.cart = [];
      save();
      renderCart();
    });

    $("#checkoutButton").addEventListener("click", showCheckout);
    $("#checkoutForm").addEventListener("submit", checkout);

    $$("[data-close]").forEach(button =>
      button.addEventListener("click", () => $("#" + button.dataset.close).close())
    );

    [$("#productDialog"), $("#checkoutDialog")].forEach(dialog =>
      dialog.addEventListener("click", event => {
        if(event.target === dialog) dialog.close();
      })
    );

    $("#menuToggle").addEventListener("click", () => {
      const open = $("#navLinks").classList.toggle("open");
      $("#menuToggle").setAttribute("aria-expanded", String(open));
      $("#menuToggle").textContent = open ? "×" : "☰";
    });

    $$("#navLinks a").forEach(link => link.addEventListener("click", () => {
      $("#navLinks").classList.remove("open");
      $("#menuToggle").setAttribute("aria-expanded", "false");
      $("#menuToggle").textContent = "☰";
    }));

    $("#detailImage").addEventListener("touchstart", event => {
      state.touchStartX = event.changedTouches[0].clientX;
    }, {passive:true});

    $("#detailImage").addEventListener("touchend", event => {
      const distance = event.changedTouches[0].clientX - state.touchStartX;
      if(Math.abs(distance) < 45) return;
      state.slideIndex += distance < 0 ? 1 : -1;
      showProductSlide();
    }, {passive:true});

    $("#detailImage").addEventListener("mousedown", event => {
      state.touchStartX = event.clientX;
      state.draggingSlide = true;
    });

    $("#detailImage").addEventListener("mouseup", event => {
      if(!state.draggingSlide) return;
      const distance = event.clientX - state.touchStartX;
      state.draggingSlide = false;
      if(Math.abs(distance) < 45) return;
      state.slideIndex += distance < 0 ? 1 : -1;
      showProductSlide();
    });
  }

  setup();
})();