// Carrello condiviso da tutte le pagine (solo front-end).
// Il contenuto è salvato in localStorage: resta dopo un aggiornamento della
// pagina, se si esce dal sito o se si torna più tardi, e viene ripristinato
// a ogni caricamento. Il pagamento avviene con i link Stripe di ogni prodotto.
(() => {
  const KEY = 'diana-cart';
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const BAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  // Ripristino dal localStorage (scarta dati illeggibili o malformati)
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (!Array.isArray(saved)) return [];
      return saved.filter((item) => item && item.id && item.name && item.price > 0 && item.qty > 0);
    } catch { return []; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {} }
  let cart = load();

  // Pannello del carrello e notifica, creati qui per non ripeterli in ogni pagina
  document.body.insertAdjacentHTML('beforeend', `
    <div class="toast" role="status" aria-live="polite"></div>
    <div class="cart-overlay" data-cart-close></div>
    <aside class="cart-panel" id="cart" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true">
      <div class="cart-head">
        <h2 id="cart-title">Il tuo carrello</h2>
        <button class="cart-close" type="button" aria-label="Chiudi il carrello" data-cart-close>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>
      </div>
      <ul class="cart-items"></ul>
      <div class="cart-foot">
        <p class="subtotal"><span>Subtotale</span><span class="subtotal-value">$0.00</span></p>
        <p class="note">Pagamento sicuro con Stripe. Spedizione calcolata alla cassa.</p>
        <button class="btn checkout" type="button">${LOCK}Vai alla cassa</button>
        <p class="checkout-message" role="status"></p>
      </div>
    </aside>`);

  const panel = document.getElementById('cart');
  const list = panel.querySelector('.cart-items');
  const foot = panel.querySelector('.cart-foot');
  const subtotal = panel.querySelector('.subtotal-value');
  const checkout = panel.querySelector('.checkout');
  const checkoutMessage = panel.querySelector('.checkout-message');
  const toast = document.querySelector('.toast');
  const toggle = document.querySelector('.cart-toggle');
  const badge = document.querySelector('.cart-badge');
  let lastFocus = null;
  let toastTimer = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https:\/\/buy\.stripe\.com\//.test(u) ? u : '');

  function render() {
    const count = cart.reduce((n, item) => n + item.qty, 0);
    const total = cart.reduce((n, item) => n + item.qty * item.price, 0);

    badge.textContent = count;
    badge.hidden = count === 0;
    toggle.setAttribute('aria-label', count ? `Carrello, ${count} ${count === 1 ? 'articolo' : 'articoli'}` : 'Carrello, vuoto');

    subtotal.textContent = money.format(total);
    checkoutMessage.textContent = '';
    foot.hidden = cart.length === 0;

    if (!cart.length) {
      list.innerHTML = `
        <li class="cart-empty">
          ${BAG}
          <p>Il tuo carrello è vuoto</p>
          <button class="btn browse" type="button">Sfoglia i prodotti</button>
        </li>`;
      return;
    }
    list.innerHTML = cart.map((item, i) => `
      <li class="cart-item">
        ${/^images\/[\w-]+\.jpg$/.test(item.image || '') ? `<img class="thumb" src="${item.image}" alt="" width="64" height="64">` : '<div class="thumb" aria-hidden="true"></div>'}
        <span class="name">${esc(item.name)}</span>
        <span class="unit">${money.format(item.price)}</span>
        ${item.size ? `<span class="size">Taglia: ${esc(item.size)}</span>` : ''}
        <div class="row">
          <div class="qty">
            <button type="button" data-step="-1" data-i="${i}" aria-label="Diminuisci la quantità di ${esc(item.name)}">−</button>
            <output aria-label="Quantità">${item.qty}</output>
            <button type="button" data-step="1" data-i="${i}" aria-label="Aumenta la quantità di ${esc(item.name)}">+</button>
          </div>
          <button class="remove" type="button" data-remove="${i}">Rimuovi</button>
          ${safeUrl(item.link) ? `<a class="pay" href="${esc(item.link)}" target="_blank" rel="noopener" aria-label="Paga ${esc(item.name)} (si apre in una nuova scheda)">${LOCK}Paga</a>` : ''}
        </div>
      </li>`).join('');
  }

  function open() {
    lastFocus = document.activeElement;
    document.documentElement.classList.add('cart-open');
    panel.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    panel.querySelector('.cart-close').focus({ preventScroll: true });
  }
  function close({ restoreFocus = true } = {}) {
    document.documentElement.classList.remove('cart-open');
    panel.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && lastFocus) lastFocus.focus({ preventScroll: true });
  }

  function showToast(text) {
    toast.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(text)}</span>`;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2000); // si chiude da sola dopo 2 secondi
  }

  function flashBadge() {
    badge.classList.remove('flash');
    void badge.offsetWidth; // riavvia l'animazione anche con clic ravvicinati
    badge.classList.add('flash');
  }

  function add({ id, name, price, size, link, image, added }) {
    const found = cart.find((item) => item.id === id && item.size === size);
    if (found) found.qty += 1;
    else cart.push({ id, name, price, size, link, image, qty: 1 });
    save();
    render();
    flashBadge();
    showToast(`${name} ${added} al carrello`);
  }

  toggle.setAttribute('aria-controls', 'cart');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', open);
  document.querySelectorAll('[data-cart-close]').forEach((el) => el.addEventListener('click', () => close()));

  list.addEventListener('click', (event) => {
    if (event.target.closest('.browse')) {
      // Chiude il carrello e porta alla griglia dei prodotti
      const grid = document.getElementById('prodotti');
      if (!grid) { location.href = 'merch.html#prodotti'; return; }
      close({ restoreFocus: false });
      grid.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const first = grid.querySelector('select, button, a');
      if (first) first.focus({ preventScroll: true });
      return;
    }
    const step = event.target.closest('[data-step]');
    const remove = event.target.closest('[data-remove]');
    if (step) {
      const item = cart[step.dataset.i];
      item.qty += Number(step.dataset.step);
      if (item.qty < 1) cart.splice(step.dataset.i, 1);
    } else if (remove) {
      cart.splice(remove.dataset.remove, 1);
    } else return;
    save();
    render();
    // Mantiene il focus nel pannello dopo il nuovo rendering
    const again = step && list.querySelector(`[data-step="${step.dataset.step}"][data-i="${step.dataset.i}"]`);
    (again || panel.querySelector('.cart-close')).focus({ preventScroll: true });
  });

  // Ogni link Stripe paga un solo prodotto: con un solo articolo la cassa lo apre,
  // con più articoli si paga ciascuno con il suo pulsante "Paga".
  checkout.addEventListener('click', () => {
    const link = cart.length === 1 && safeUrl(cart[0].link);
    if (link) {
      window.open(link, '_blank', 'noopener');
      checkoutMessage.textContent = cart[0].qty > 1 ? `Imposta la quantità (${cart[0].qty}) nella pagina di pagamento.` : '';
    } else {
      checkoutMessage.textContent = 'Paga ogni articolo con il pulsante «Paga» accanto al prodotto.';
    }
  });

  // Esc chiude; Tab resta dentro il pannello aperto
  document.addEventListener('keydown', (event) => {
    if (!document.documentElement.classList.contains('cart-open')) return;
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') {
      const focusable = [...panel.querySelectorAll('button:not(:disabled), a[href]')].filter((el) => el.offsetParent !== null);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  // Pulsanti "Aggiungi al carrello" (presenti in merch.html)
  document.querySelectorAll('[data-product]').forEach((card) => {
    const select = card.querySelector('select');
    card.querySelector('.add').addEventListener('click', () => {
      add({
        id: card.dataset.product,
        name: card.dataset.name,
        price: Number(card.dataset.price),
        size: select ? select.value : (card.dataset.size || ''),
        link: card.dataset.stripe || '',
        image: card.dataset.image || '',
        added: card.dataset.added || 'aggiunto',
      });
    });
  });

  // Se il carrello cambia in un'altra scheda, aggiorna anche questa
  addEventListener('storage', (event) => { if (event.key === KEY) { cart = load(); render(); } });

  render();
})();
