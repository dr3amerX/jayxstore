document.addEventListener('DOMContentLoaded', async () => {
  const productsContainer = document.getElementById('products');
  const addForm = document.getElementById('addProductForm');
  const cartCount = document.getElementById('cartCount');
  const cartModal = document.getElementById('cartModal');
  const cartList = document.getElementById('cartList');
  const cartTotal = document.getElementById('cartTotal');
  const closeCart = document.getElementById('closeCart');
  const checkout = document.getElementById('checkout');
  const refreshOrders = document.getElementById('refreshOrders');
  const orderSearchInput = document.getElementById('orderSearchInput');
  const receiptList = document.getElementById('receiptList');
  const orderCount = document.getElementById('orderCount');
  const navOrderCount = document.getElementById('navOrderCount');
  const allOrdersToggle = document.getElementById('allOrdersToggle');
  const verifiedOrdersToggle = document.getElementById('verifiedOrdersToggle');
  const refreshReviews = document.getElementById('refreshReviews');
  const reviewList = document.getElementById('reviewList');
  const reviewCount = document.getElementById('reviewCount');
  const navReviewCount = document.getElementById('navReviewCount');
  const orderNotificationButton = document.getElementById('orderNotificationButton');
  const notificationBadge = document.getElementById('notificationBadge');
  const notificationMessage = document.getElementById('notificationMessage');
  const formModeBadge = document.getElementById('formModeBadge');
  const catalogCount = document.getElementById('catalogCount');
  const inventoryStatus = document.getElementById('inventoryStatus');
  const cancelEdit = document.getElementById('cancelEdit');
  const statProducts = document.getElementById('statProducts');
  const statLowStock = document.getElementById('statLowStock');
  const statCategories = document.getElementById('statCategories');
  const statCartCount = document.getElementById('statCartCount');
  const sectionNavLinks = Array.from(document.querySelectorAll('.sidebar-nav .nav-link[href^="#"]'));
  const ORDER_KEY = 'jayx_orders';
  const ORDER_API_URL = 'http://localhost:3001/api/orders';
  const VERIFIED_ORDER_KEY = 'jayx_verified_orders';
  let lastKnownOrderCount = 0;
  let unreadOrderNotifications = 0;
  let currentOrderSearch = '';
  let currentOrderView = 'all';
  const pendingOrdersToggle = document.getElementById('pendingOrdersToggle');

  function loadAllReviews() {
    const reviews = [];
    const products = loadProducts();

    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key || !key.startsWith('reviews_')) continue;

      const productId = key.replace('reviews_', '');
      const product = products.find((item) => String(item.id) === String(productId));

      try {
        const storedReviews = JSON.parse(localStorage.getItem(key) || '[]');
        storedReviews.forEach((review) => {
          reviews.push({
            productId,
            productName: product?.name || `Product ${productId}`,
            rating: Number(review.rating) || 0,
            text: review.text || '',
            date: review.date || ''
          });
        });
      } catch (error) {
        console.warn(`Could not parse reviews for ${key}`, error);
      }
    }

    return reviews.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }

  function loadCart() {
    try {
      return JSON.parse(localStorage.getItem('jayx_cart') || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem('jayx_cart', JSON.stringify(items));
  }

  function loadOrders() {
    try {
      return JSON.parse(localStorage.getItem(ORDER_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveOrders(orders) {
    localStorage.setItem(ORDER_KEY, JSON.stringify(Array.isArray(orders) ? orders : []));
  }

  function getOrderSyncKey(order, index = 0) {
    if (order?.orderId) {
      return normalizeOrderId(order.orderId);
    }

    return normalizeOrderId([
      `legacy-${index}`,
      order?.date || '',
      order?.customer?.fullName || '',
      order?.total || ''
    ].join('|'));
  }

  function mergeOrders(primaryOrders, fallbackOrders) {
    const merged = new Map();

    [...(Array.isArray(primaryOrders) ? primaryOrders : []), ...(Array.isArray(fallbackOrders) ? fallbackOrders : [])]
      .forEach((order, index) => {
        const key = getOrderSyncKey(order, index);
        if (!key) {
          return;
        }

        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, { ...order });
          return;
        }

        if (typeof existing.verified !== 'boolean' && typeof order?.verified === 'boolean') {
          existing.verified = order.verified;
        }
      });

    return Array.from(merged.values());
  }

  async function fetchOrdersFromApi() {
    try {
      const response = await fetch(ORDER_API_URL, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Order API responded with ${response.status}`);
      }

      const orders = await response.json();
      return Array.isArray(orders) ? orders : null;
    } catch (error) {
      return null;
    }
  }

  async function loadOrdersFromRemote() {
    const remoteOrders = await fetchOrdersFromApi();
    if (remoteOrders) {
      const mergedOrders = mergeOrders(remoteOrders, loadOrders());
      saveOrders(mergedOrders);
      return mergedOrders;
    }

    return loadOrders();
  }

  function loadVerifiedOrders() {
    try {
      const stored = JSON.parse(localStorage.getItem(VERIFIED_ORDER_KEY) || '{}') || {};
      return Object.entries(stored).reduce((acc, [orderId, isVerified]) => {
        acc[normalizeOrderId(orderId)] = Boolean(isVerified);
        return acc;
      }, {});
    } catch (e) {
      return {};
    }
  }

  function saveVerifiedOrders(state) {
    localStorage.setItem(VERIFIED_ORDER_KEY, JSON.stringify(state));
  }

  function normalizeOrderId(orderId) {
    return String(orderId || '').trim().toLowerCase();
  }

  function isOrderVerified(order, orderId, verifiedOrders) {
    if (typeof order?.verified === 'boolean') {
      return order.verified;
    }

    return Boolean(verifiedOrders[normalizeOrderId(orderId)]);
  }

  async function updateOrderVerification(orderId, verified) {
    try {
      const response = await fetch(`${ORDER_API_URL}/${encodeURIComponent(orderId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ verified })
      });

      if (!response.ok) {
        throw new Error(`Order update failed with ${response.status}`);
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  const PROD_KEY = 'jayx_products';
  const PRODUCT_API_BASE = 'http://localhost:3001/api/products';
  let productCatalog = [];

  function readLocalProducts() {
    try {
      return JSON.parse(localStorage.getItem(PROD_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveProducts(items) {
    productCatalog = Array.isArray(items) ? items : [];
    localStorage.setItem(PROD_KEY, JSON.stringify(productCatalog));
  }

  function loadProducts() {
    return productCatalog.length ? productCatalog : readLocalProducts();
  }

  function getProductApiUrl(id = '') {
    return id ? `${PRODUCT_API_BASE}/${encodeURIComponent(id)}` : PRODUCT_API_BASE;
  }

  async function requestProducts(url, options = {}) {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json'
      },
      ...options
    });

    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }

    return response;
  }

  async function initializeProducts() {
    const localProducts = readLocalProducts();
    if (localProducts.length) {
      productCatalog = localProducts;
    }

    try {
      const response = await requestProducts(getProductApiUrl(), {
        method: 'GET',
        cache: 'no-store'
      });
      saveProducts(await response.json());
      if (inventoryStatus) {
        inventoryStatus.textContent = 'Connected to live product catalog';
      }
    } catch (error) {
      console.warn('Using local admin product fallback because the API is unavailable.', error);
      if (inventoryStatus) {
        inventoryStatus.textContent = 'Using local fallback catalog';
      }
    }
  }

  function createProductCard(prod) {
    const article = document.createElement('article');
    article.className = 'product';
    article.dataset.managed = 'true';
    if (prod.id) article.dataset.id = prod.id;
    if (prod.category) article.dataset.category = prod.category;
    if (prod.color) article.dataset.color = prod.color.toLowerCase();
    article.dataset.price = String(Number(prod.price) || 0);
    article.innerHTML = `
      ${prod.category ? `<p class="card-chip">${escapeHtml(prod.category)}</p>` : ''}
      <img src="${prod.image || 'https://via.placeholder.com/420x260?text=No+Image'}" alt="${escapeHtml(prod.name)}">
      <h3>${escapeHtml(prod.name)}</h3>
      <p class="desc">${escapeHtml(prod.description || '')}</p>
      <p class="price">${formatCurrency(prod.price)}</p>
      <p class="stock">Stock: ${Number(prod.stock || 0)}</p>
      <div class="product-actions">
        <button class="add">Add to cart</button>
        <button class="edit">Edit</button>
        <button class="remove">Remove</button>
      </div>
    `;
    return article;
  }

  function updateDashboardStats() {
    const products = loadProducts();
    const lowStock = products.filter((product) => Number(product.stock || 0) <= 5).length;
    const categories = new Set(
      products
        .map((product) => String(product.category || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const cartItems = loadCart().length;

    if (statProducts) statProducts.textContent = String(products.length);
    if (statLowStock) statLowStock.textContent = String(lowStock);
    if (statCategories) statCategories.textContent = String(categories.size);
    if (statCartCount) statCartCount.textContent = String(cartItems);
    if (catalogCount) {
      catalogCount.textContent = `${products.length} product${products.length === 1 ? '' : 's'}`;
    }
  }

  function resetFormMode() {
    delete addForm.dataset.editing;
    const primaryButton = addForm?.querySelector('.primary');
    if (primaryButton) {
      primaryButton.textContent = 'Add Product';
    }
    if (formModeBadge) {
      formModeBadge.textContent = 'Create Mode';
    }
  }

  function updateActiveSectionLink(sectionId) {
    sectionNavLinks.forEach((link) => {
      const isActive = link.getAttribute('href') === `#${sectionId}`;
      link.classList.toggle('active', isActive);
    });
  }

  function updateOrderNotificationUi() {
    if (notificationBadge) {
      notificationBadge.textContent = String(unreadOrderNotifications);
    }
    if (orderNotificationButton) {
      orderNotificationButton.classList.toggle('has-alert', unreadOrderNotifications > 0);
    }
    if (notificationMessage) {
      if (unreadOrderNotifications > 0) {
        notificationMessage.textContent = `${unreadOrderNotifications} new order notification${unreadOrderNotifications === 1 ? '' : 's'}.`;
      } else if (lastKnownOrderCount > 0) {
        notificationMessage.textContent = `${lastKnownOrderCount} total order${lastKnownOrderCount === 1 ? '' : 's'} in store checkout.`;
      } else {
        notificationMessage.textContent = 'No new orders yet.';
      }
    }
  }

  function clearOrderNotifications() {
    unreadOrderNotifications = 0;
    updateOrderNotificationUi();
  }

  function renderSavedProducts() {
    if (!productsContainer) return;

    productsContainer.querySelectorAll('.product[data-managed="true"]').forEach((el) => el.remove());
    loadProducts().forEach((product) => {
      productsContainer.appendChild(createProductCard(product));
    });
    updateDashboardStats();
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function formatCurrency(amount) {
    const value = Number(amount) || 0;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  }

  function renderCart() {
    const items = loadCart();
    cartList.innerHTML = '';
    let total = 0;
    items.forEach((it, idx) => {
      const li = document.createElement('li');
      li.textContent = `${it.name} - ${formatCurrency(it.price)}`;
      const rem = document.createElement('button');
      rem.textContent = 'Remove';
      rem.style.marginLeft = '8px';
      rem.addEventListener('click', () => {
        items.splice(idx, 1);
        saveCart(items);
        renderCart();
        updateCount();
      });
      li.appendChild(rem);
      cartList.appendChild(li);
      total += Number(it.price);
    });
    cartTotal.textContent = formatCurrency(total);
  }

  async function renderReceipts() {
    if (!receiptList) return;

    const orders = await loadOrdersFromRemote();
    const verifiedOrders = loadVerifiedOrders();
    const searchTerm = currentOrderSearch.trim().toLowerCase();
    const filteredOrders = orders
      .map((order, originalIndex) => ({ order, originalIndex }))
      .sort((a, b) => {
        const aTime = new Date(a.order.date || 0).getTime();
        const bTime = new Date(b.order.date || 0).getTime();

        if (aTime !== bTime) {
          return bTime - aTime;
        }

        return b.originalIndex - a.originalIndex;
      })
      .filter(({ order, originalIndex }) => {
        const rawOrderId = order.orderId || `JX-LEGACY-${String(originalIndex + 1).padStart(3, '0')}`;
        const orderId = normalizeOrderId(rawOrderId);
        const isVerified = isOrderVerified(order, orderId, verifiedOrders);
        const matchesSearch = searchTerm ? orderId.includes(searchTerm) : true;
        const matchesView =
          currentOrderView === 'verified'
            ? isVerified
            : currentOrderView === 'pending'
              ? !isVerified
              : true;
        return matchesSearch && matchesView;
      });

    lastKnownOrderCount = orders.length;
    if (orderCount) {
      orderCount.textContent = String(orders.length);
    }
    if (navOrderCount) {
      navOrderCount.textContent = String(orders.length);
    }

    if (!orders.length) {
      receiptList.innerHTML = '<p class="receipt-empty">No customer orders yet.</p>';
      updateOrderNotificationUi();
      return;
    }

    if (!filteredOrders.length) {
      receiptList.innerHTML =
        currentOrderView === 'verified'
          ? '<p class="receipt-empty">No verified orders yet.</p>'
          : currentOrderView === 'pending'
            ? '<p class="receipt-empty">No pending orders yet.</p>'
            : '<p class="receipt-empty">No orders match that Order ID.</p>';
      updateOrderNotificationUi();
      return;
    }

    receiptList.innerHTML = '';
    filteredOrders.slice(0, 8).forEach(({ order, originalIndex }) => {
      const orderItems = Array.isArray(order.items) ? order.items : [];
      const orderId = order.orderId || `JX-LEGACY-${String(originalIndex + 1).padStart(3, '0')}`;
      const normalizedOrderId = normalizeOrderId(orderId);
      const isVerified = isOrderVerified(order, orderId, verifiedOrders);
      const customerName = order.customer?.fullName || 'Customer';
      const customerPhone = order.customer?.phone || '';
      const deliveryAddress = [order.customer?.address, order.customer?.area, order.customer?.city, order.customer?.state].filter(Boolean).join(', ');
      const customerLocation = [order.customer?.city, order.customer?.area].filter(Boolean).join(', ');
      const payment = order.customer?.payment || 'Not specified';
      const dateLabel = order.date ? new Date(order.date).toLocaleString() : 'No date';
      const card = document.createElement('article');
      card.className = 'receipt-card';
      const itemsMarkup = orderItems.map((item) => `
        <li>
          <span>${escapeHtml(item.name)}</span>
          <span>${formatCurrency(item.price)}</span>
        </li>
      `).join('');

      card.innerHTML = `
        <div class="receipt-card-head">
          <div class="receipt-card-head-copy">
            <strong>Order ${originalIndex + 1}: ${escapeHtml(customerName)}</strong>
            <span class="receipt-order-id">Order ID: ${escapeHtml(orderId)}</span>
          </div>
          <button type="button" class="receipt-verify-btn receipt-verify-btn-top" data-verify-order="${escapeHtml(orderId)}" data-verified="${isVerified ? 'true' : 'false'}">${isVerified ? 'Unverify' : 'Verify'}</button>
        </div>
        <div class="receipt-card-actions">
          <span class="receipt-status ${isVerified ? 'is-verified' : ''}">${isVerified ? 'Verified' : 'Pending'}</span>
        </div>
        <p>${escapeHtml(dateLabel)}</p>
        <p>${escapeHtml(customerPhone)}${customerLocation ? ` - ${escapeHtml(customerLocation)}` : ''}</p>
        <p>Delivery Address: ${escapeHtml(deliveryAddress || 'Not provided')}</p>
        <p>Payment: ${escapeHtml(payment)}</p>
        <ul>${itemsMarkup}</ul>
        <div class="receipt-total">
          <span>Total</span>
          <span>${formatCurrency(order.total)}</span>
        </div>
      `;

      receiptList.appendChild(card);
    });

    updateOrderNotificationUi();
  }

  function renderReviews() {
    if (!reviewList) return;

    const reviews = loadAllReviews();
    if (reviewCount) {
      reviewCount.textContent = String(reviews.length);
    }
    if (navReviewCount) {
      navReviewCount.textContent = String(reviews.length);
    }

    if (!reviews.length) {
      reviewList.innerHTML = '<p class="receipt-empty">No customer reviews yet.</p>';
      return;
    }

    reviewList.innerHTML = '';
    reviews.slice(0, 20).forEach((review) => {
      const card = document.createElement('article');
      card.className = 'review-admin-card';
      const dateLabel = review.date ? new Date(review.date).toLocaleString() : 'No date';
      const stars = `${'★'.repeat(Math.max(0, Math.min(5, review.rating)))}${'☆'.repeat(Math.max(0, 5 - review.rating))}`;

      card.innerHTML = `
        <div class="review-admin-top">
          <div>
            <strong>${escapeHtml(review.productName)}</strong>
            <p class="review-admin-meta">${escapeHtml(dateLabel)}</p>
          </div>
          <span class="review-stars-badge">${escapeHtml(stars)} ${review.rating}/5</span>
        </div>
        <p class="review-admin-text">${escapeHtml(review.text)}</p>
      `;

      reviewList.appendChild(card);
    });
  }

  function updateCount() {
    const count = loadCart().length;
    if (cartCount) {
      cartCount.textContent = count;
    }
    if (statCartCount) statCartCount.textContent = String(count);
  }

  if (productsContainer) {
    productsContainer.addEventListener('click', async (e) => {
      const card = e.target.closest('.product');
      if (!card) return;

      if (e.target.classList.contains('add')) {
        const name = card.querySelector('h3').textContent;
        const price = Number(card.dataset.price) || 0;
        const items = loadCart();
        items.push({ name, price });
        saveCart(items);
        updateCount();
        cartModal.setAttribute('aria-hidden', 'false');
        renderCart();
        setTimeout(() => {
          cartModal.setAttribute('aria-hidden', 'true');
        }, 1200);
        return;
      }

      if (e.target.classList.contains('edit')) {
        const id = card.dataset.id;
        const prods = loadProducts();
        const p = prods.find((x) => String(x.id) === String(id));
        if (p) {
          document.getElementById('pName').value = p.name || '';
          document.getElementById('pDesc').value = p.description || '';
          document.getElementById('pCategory').value = p.category || '';
          document.getElementById('pStock').value = p.stock || 0;
          document.getElementById('pColor').value = p.color || '';
          document.getElementById('pPrice').value = p.price || 0;
          addForm.dataset.editing = id;
          addForm.querySelector('.primary').textContent = 'Update Product';
          if (formModeBadge) {
            formModeBadge.textContent = 'Edit Mode';
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          alert('Cannot find product to edit.');
        }
        return;
      }

      if (e.target.classList.contains('remove')) {
        const id = card.dataset.id;
        if (!confirm('Remove this product?')) return;

        let nextProducts = loadProducts().filter((x) => String(x.id) !== String(id));
        try {
          await requestProducts(getProductApiUrl(id), { method: 'DELETE' });
          saveProducts(nextProducts);
        } catch (error) {
          console.warn('Product delete API failed. Falling back to local save.', error);
          saveProducts(nextProducts);
        }

        renderSavedProducts();
        document.getElementById('search')?.dispatchEvent(new Event('input'));
      }
    });
  }

  if (refreshOrders) {
    refreshOrders.addEventListener('click', () => {
      renderReceipts();
    });
  }

  if (allOrdersToggle || verifiedOrdersToggle || pendingOrdersToggle) {
    const syncOrderViewButtons = () => {
      const isAllView = currentOrderView === 'all';
      const isVerifiedView = currentOrderView === 'verified';
      const isPendingView = currentOrderView === 'pending';

      if (allOrdersToggle) {
        allOrdersToggle.classList.toggle('is-active', isAllView);
      }

      if (verifiedOrdersToggle) {
        verifiedOrdersToggle.classList.toggle('is-active', isVerifiedView);
      }

      if (pendingOrdersToggle) {
        pendingOrdersToggle.classList.toggle('is-active', isPendingView);
      }
    };

    syncOrderViewButtons();
    allOrdersToggle?.addEventListener('click', () => {
      currentOrderView = 'all';
      syncOrderViewButtons();
      renderReceipts();
    });
    verifiedOrdersToggle?.addEventListener('click', () => {
      currentOrderView = 'verified';
      syncOrderViewButtons();
      renderReceipts();
    });
    pendingOrdersToggle?.addEventListener('click', () => {
      currentOrderView = 'pending';
      syncOrderViewButtons();
      renderReceipts();
    });
  }

  receiptList?.addEventListener('click', async (e) => {
    const verifyBtn = e.target.closest('[data-verify-order]');
    if (!verifyBtn) return;

    const orderId = normalizeOrderId(verifyBtn.dataset.verifyOrder);
    if (!orderId) return;

    const verifiedOrders = loadVerifiedOrders();
    const nextState = verifyBtn.dataset.verified === 'true'
      ? false
      : true;

    if (nextState) {
      verifiedOrders[orderId] = true;
    } else {
      delete verifiedOrders[orderId];
    }

    saveVerifiedOrders(verifiedOrders);

    const allOrders = await loadOrdersFromRemote();
    const updatedOrders = allOrders.map((order) => {
      const normalized = normalizeOrderId(order.orderId || '');
      if (normalized === orderId) {
        return Object.assign({}, order, { verified: nextState });
      }
      return order;
    });

    saveOrders(updatedOrders);
    await updateOrderVerification(verifyBtn.dataset.verifyOrder, nextState);
    renderReceipts();
  });

  orderSearchInput?.addEventListener('input', (e) => {
    currentOrderSearch = e.target.value || '';
    renderReceipts();
  });
  if (refreshReviews) {
    refreshReviews.addEventListener('click', () => {
      renderReviews();
    });
  }
  orderNotificationButton?.addEventListener('click', () => {
    document.getElementById('storeCheckout')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    updateActiveSectionLink('storeCheckout');
    clearOrderNotifications();
  });
  if (closeCart) closeCart.addEventListener('click', () => { cartModal.setAttribute('aria-hidden', 'true'); });
  if (checkout) {
    checkout.addEventListener('click', () => {
      alert('Admin cart checkout is only a demo. Real customer orders are shown from the main JayXstore checkout list.');
      localStorage.removeItem('jayx_cart');
      renderCart();
      updateCount();
      cartModal.setAttribute('aria-hidden', 'true');
    });
  }

  const search = document.getElementById('search');
  if (search) {
    search.addEventListener('input', () => {
      const q = search.value.toLowerCase().trim();
      document.querySelectorAll('.product').forEach((p) => {
        const name = (p.querySelector('h3')?.textContent || '').toLowerCase();
        const desc = (p.querySelector('.desc')?.textContent || '').toLowerCase();
        const color = (p.dataset.color || '').toLowerCase();
        const category = (p.dataset.category || '').toLowerCase();
        const matches = !q || name.includes(q) || desc.includes(q) || color.includes(q) || category.includes(q);
        p.style.display = matches ? '' : 'none';
      });
    });
  }

  function enhanceStatic() {
    document.querySelectorAll('.product').forEach((p) => {
      if (!p.querySelector('.product-actions')) {
        const wrap = document.createElement('div');
        wrap.className = 'product-actions';
        const add = document.createElement('button');
        add.className = 'add';
        add.textContent = 'Add to cart';
        const edit = document.createElement('button');
        edit.className = 'edit';
        edit.textContent = 'Edit';
        const rem = document.createElement('button');
        rem.className = 'remove';
        rem.textContent = 'Remove';
        wrap.appendChild(add);
        wrap.appendChild(edit);
        wrap.appendChild(rem);
        p.appendChild(wrap);
      }
      if (!p.dataset.id) {
        p.dataset.id = `static-${Math.floor(Math.random() * 1e9)}`;
      }
    });
  }

  if (addForm) {
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const idEditing = addForm.dataset.editing;
      const prod = {
        id: idEditing || `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
        name: document.getElementById('pName').value.trim(),
        description: document.getElementById('pDesc').value.trim(),
        category: document.getElementById('pCategory').value.trim(),
        stock: Number(document.getElementById('pStock').value) || 0,
        color: document.getElementById('pColor').value.trim(),
        price: Number(document.getElementById('pPrice').value) || 0,
        image: document.getElementById('pImage').value.trim() || ''
      };

      const fileInput = document.getElementById('pImageFile');
      if (fileInput && fileInput.files && fileInput.files[0]) {
        try {
          prod.image = await readFileAsDataURL(fileInput.files[0]);
        } catch (err) {
          console.warn('Image read failed', err);
        }
      }

      if (!prod.name || !prod.price) {
        alert('Please provide at least a name and price');
        return;
      }

      const items = loadProducts();
      let nextProducts;

      if (idEditing) {
        const idx = items.findIndex((x) => String(x.id) === String(idEditing));
        if (idx === -1) {
          alert('Cannot find product to update.');
          return;
        }
        nextProducts = items.map((item) => String(item.id) === String(idEditing) ? { ...item, ...prod } : item);
      } else {
        nextProducts = [...items, prod];
      }

      try {
        if (idEditing) {
          const response = await requestProducts(getProductApiUrl(idEditing), {
            method: 'PUT',
            body: JSON.stringify(prod)
          });
          const updatedProduct = await response.json();
          nextProducts = items.map((item) => String(item.id) === String(idEditing) ? updatedProduct : item);
        } else {
          const response = await requestProducts(getProductApiUrl(), {
            method: 'POST',
            body: JSON.stringify(prod)
          });
          const createdProduct = await response.json();
          nextProducts = [...items, createdProduct];
        }
      } catch (error) {
        console.warn('Product save API failed. Falling back to local save.', error);
      }

      saveProducts(nextProducts);
      renderSavedProducts();

      if (idEditing) {
        resetFormMode();
      }

      addForm.reset();
      document.getElementById('search')?.dispatchEvent(new Event('input'));
    });
  }

  cancelEdit?.addEventListener('click', () => {
    addForm?.reset();
    resetFormMode();
  });

  sectionNavLinks.forEach((link) => {
    link.addEventListener('click', () => {
      const targetId = link.getAttribute('href')?.slice(1);
      if (targetId) {
        updateActiveSectionLink(targetId);
        if (targetId === 'storeCheckout') {
          clearOrderNotifications();
        }
      }
    });
  });

  function readFileAsDataURL(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(file);
    });
  }

  await initializeProducts();
  renderSavedProducts();
  enhanceStatic();
  updateCount();
  updateDashboardStats();
  resetFormMode();
  renderReceipts();
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      renderReceipts();
    }
  }, 10000);
  renderReviews();
  const trackedSections = sectionNavLinks
    .map((link) => document.getElementById(link.getAttribute('href')?.slice(1)))
    .filter(Boolean);

  if (trackedSections.length) {
    const observer = new IntersectionObserver((entries) => {
      const visibleEntries = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (visibleEntries.length) {
        updateActiveSectionLink(visibleEntries[0].target.id);
        if (visibleEntries[0].target.id === 'storeCheckout') {
          clearOrderNotifications();
        }
      }
    }, {
      root: null,
      threshold: [0.2, 0.35, 0.5, 0.7],
      rootMargin: '-12% 0px -45% 0px'
    });

    trackedSections.forEach((section) => observer.observe(section));
    updateActiveSectionLink(trackedSections[0].id);
  }

  window.addEventListener('storage', (event) => {
    if (event.key === ORDER_KEY) {
      const incomingOrders = loadOrders();
      const incomingCount = incomingOrders.length;
      if (incomingCount > lastKnownOrderCount) {
        unreadOrderNotifications += incomingCount - lastKnownOrderCount;
      }
      renderReceipts();
    }
    if (event.key && event.key.startsWith('reviews_')) {
      renderReviews();
    }
  });
});
