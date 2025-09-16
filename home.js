/* Pay On - script.js
- Dynamic 3-dot menu (fixed bubbling/stopping)
- Big search hero (debounced)
- Floating add customer FAB
- Fullscreen detail overlay with transactions
*/

let customers = [];
let filteredCustomers = [];
let currentCustomerId = null;
let menuCloseHandler = null;

/* -------------------------
Utilities
------------------------- */
const $ = (id) => document.getElementById(id);
const formatCurrency = (n) => '₹' + (Number(n) || 0).toFixed(2);

/* -------------------------
Render customers (DOM nodes)
Build nodes (no raw innerHTML for interactive parts)
------------------------- */
function renderCustomers(list = customers) {
const grid = $('customersGrid');
const noResults = $('noResults');
grid.innerHTML = '';

if (!list || list.length === 0) {
 noResults.hidden = false;
 return;
} else {
 noResults.hidden = true;
}

// pinned first if you later add pinned property
const sorted = [...list].sort((a, b) => {
 if ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) !== 0) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
 return a.name.localeCompare(b.name);
});

sorted.forEach(c => {
 const card = document.createElement('div');
 card.className = 'customer-card';
 card.tabIndex = 0;
 card.addEventListener('click', () => openDetail(c.id));

 // avatar
 const avatar = document.createElement('div');
 avatar.className = 'avatar';
 avatar.textContent = c.name ? c.name[0].toUpperCase() : '?';

 // info
 const info = document.createElement('div');
 info.className = 'info';
 info.innerHTML = `<div class="name">${escapeHtml(c.name)}</div>
                   <div class="phone">${escapeHtml(c.phone)}</div>
                   <div class="balance ${c.balance > 0 ? 'positive' : c.balance < 0 ? 'negative' : 'zero'}">${formatCurrency(c.balance)}</div>`;

 // menu button
 const menuBtn = document.createElement('button');
 menuBtn.className = 'menu-btn';
 menuBtn.setAttribute('aria-label', 'Options');
 menuBtn.innerHTML = '⋯';
 menuBtn.addEventListener('click', (ev) => {
   ev.stopPropagation();
   openOptionsMenu(menuBtn, c);
 });

 // pinned badge (optional)
 if (c.pinned) {
   const pin = document.createElement('div');
   pin.className = 'pinned-badge';
   pin.textContent = 'PIN';
   card.appendChild(pin);
 }

 card.appendChild(avatar);
 card.appendChild(info);
 card.appendChild(menuBtn);
 grid.appendChild(card);
});
}

/* Small HTML-escape helper */
function escapeHtml(s = '') {
return String(s).replace(/[&<>"'`]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]));
}

/* -------------------------
Dynamic Options Menu
(appended to body, positioned based on button rect)
------------------------- */
function openOptionsMenu(buttonEl, customer) {
closeOptionsMenu(); // ensure single menu

const rect = buttonEl.getBoundingClientRect();
const menu = document.createElement('div');
menu.className = 'options-menu';
menu.setAttribute('role', 'menu');

// rename
const renameBtn = document.createElement('button');
renameBtn.textContent = 'Rename Customer';
renameBtn.addEventListener('click', (ev) => {
 ev.stopPropagation();
 renameCustomer(customer.id);
 closeOptionsMenu();
});
menu.appendChild(renameBtn);

// pin/unpin
const pinBtn = document.createElement('button');
pinBtn.textContent = customer.pinned ? 'Unpin Customer' : 'Pin Customer';
pinBtn.addEventListener('click', (ev) => {
 ev.stopPropagation();
 togglePin(customer.id);
 closeOptionsMenu();
});
menu.appendChild(pinBtn);

// delete
const delBtn = document.createElement('button');
delBtn.textContent = 'Delete Customer';
delBtn.className = 'danger';
delBtn.addEventListener('click', (ev) => {
 ev.stopPropagation();
 deleteCustomer(customer.id);
 closeOptionsMenu();
});
menu.appendChild(delBtn);

document.body.appendChild(menu);

// position after append (to measure)
const menuRect = menu.getBoundingClientRect();
let top = rect.bottom + window.scrollY + 6;
let left = rect.right + window.scrollX - menuRect.width;
if (left < 8) left = rect.left + window.scrollX;
menu.style.top = `${top}px`;
menu.style.left = `${left}px`;

// close when clicking elsewhere
menuCloseHandler = (e) => {
 if (!menu.contains(e.target) && e.target !== buttonEl) closeOptionsMenu();
};
setTimeout(() => window.addEventListener('click', menuCloseHandler), 0);
}

function closeOptionsMenu() {
document.querySelectorAll('.options-menu').forEach(m => m.remove());
if (menuCloseHandler) {
 window.removeEventListener('click', menuCloseHandler);
 menuCloseHandler = null;
}
}

/* -------------------------
Rename / Pin / Delete
------------------------- */
function renameCustomer(id) {
const c = customers.find(x => x.id === id);
if (!c) return;
const newName = prompt('Rename customer:', c.name);
if (newName && newName.trim()) {
 c.name = newName.trim();
 refreshAfterChange();
 if (currentCustomerId === id) populateDetail(c);
}
}

function togglePin(id) {
const c = customers.find(x => x.id === id);
if (!c) return;
c.pinned = !c.pinned;
refreshAfterChange();
}

function deleteCustomer(id) {
const c = customers.find(x => x.id === id);
if (!c) return;
if (!confirm(`Delete ${c.name}? This cannot be undone.`)) return;
customers = customers.filter(x => x.id !== id);
filteredCustomers = filteredCustomers.filter(x => x.id !== id);
if (currentCustomerId === id) closeDetail();
refreshAfterChange();
}

/* -------------------------
Detail overlay (fullscreen)
------------------------- */
function openDetail(id) {
const c = customers.find(x => x.id === id);
if (!c) return;
currentCustomerId = id;
populateDetail(c);
const overlay = $('detailOverlay');
overlay.style.display = 'flex';
overlay.setAttribute('aria-hidden', 'false');
}

function closeDetail() {
currentCustomerId = null;
const overlay = $('detailOverlay');
overlay.style.display = 'none';
overlay.setAttribute('aria-hidden', 'true');
hideTxnForm();
}

/* Fill detail fields and transactions */
function populateDetail(c) {
$('detailAvatar').textContent = c.name[0].toUpperCase();
$('detailName').textContent = c.name;
$('detailPhone').textContent = c.phone;
$('detailBalance').textContent = formatCurrency(c.balance);
$('detailBalance').className = 'big-balance ' + (c.balance > 0 ? 'tx-positive' : c.balance < 0 ? 'tx-negative' : '');
renderTransactionsTable(c.transactions || []);
}

/* -------------------------
Transactions - table & form
------------------------- */
function renderTransactionsTable(transactions) {
const tbody = $('transactionsTbody');
const noTx = $('noTransactions');
tbody.innerHTML = '';

if (!transactions || transactions.length === 0) {
 noTx.hidden = false;
 return;
} else {
 noTx.hidden = true;
}

const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
sorted.forEach(tx => {
 const tr = document.createElement('tr');
 const d = new Date(tx.date);
 const dateStr = d.toLocaleDateString('en-IN') + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

 const credit = tx.credit ? formatCurrency(tx.credit) : '-';
 const paid = tx.paid ? formatCurrency(tx.paid) : '-';

 tr.innerHTML = `
   <td>${escapeHtml(dateStr)}</td>
   <td class="${tx.credit > 0 ? 'tx-positive' : ''}">${credit}</td>
   <td class="${tx.paid > 0 ? 'tx-negative' : ''}">${paid}</td>
   <td>${escapeHtml(tx.description || '')}</td>
 `;
 tbody.appendChild(tr);
});
}

/* Transaction form show/hide */
function showTxnForm() {
$('transactionForm').classList.remove('hidden');
$('txnCredit').value = '';
$('txnPaid').value = '';
$('txnDescription').value = '';
$('txnCredit').focus();
$('transactionForm').setAttribute('aria-hidden', 'false');
}
function hideTxnForm() {
$('transactionForm').classList.add('hidden');
$('txnCredit').value = '';
$('txnPaid').value = '';
$('txnDescription').value = '';
$('transactionForm').setAttribute('aria-hidden', 'true');
}

function addTransactionForCurrent() {
const c = customers.find(x => x.id === currentCustomerId);
if (!c) return alert('No customer selected');
const credit = parseFloat($('txnCredit').value) || 0;
const paid = parseFloat($('txnPaid').value) || 0;
let desc = $('txnDescription').value.trim();
if (!credit && !paid) {
 return alert('Enter a credit or paid amount.');
}
if (!desc) desc = credit ? 'Credit' : 'Paid';

const txn = {
 id: Date.now(),
 credit,
 paid,
 description: desc,
 date: new Date().toISOString()
};

c.transactions = c.transactions || [];
c.transactions.push(txn);
c.balance += (credit - paid);

populateDetail(c);
refreshAfterChange();
hideTxnForm();
}

/* -------------------------
Add Customer modal + handlers
------------------------- */
function openCustomerModal() {
$('customerModal').style.display = 'flex';
$('customerModal').setAttribute('aria-hidden', 'false');
$('customerName').focus();
}
function closeCustomerModal() {
$('customerModal').style.display = 'none';
$('customerModal').setAttribute('aria-hidden', 'true');
$('customerForm').reset();
}

function handleAddCustomerForm(e) {
e.preventDefault();
const name = $('customerName').value.trim();
const phone = $('customerPhone').value.trim();
const initial = parseFloat($('initialBalance').value) || 0;
if (!name || !phone) return alert('Please fill required fields.');

const newC = {
 id: 'c' + Date.now().toString().slice(-8),
 name, phone,
 balance: initial,
 pinned: false,
 transactions: initial ? [{ id: Date.now(), credit: initial, paid: 0, description: 'Initial balance', date: new Date().toISOString() }] : []
};
customers.push(newC);
filteredCustomers = [...customers];
refreshAfterChange();
closeCustomerModal();
}

/* -------------------------
Helpers: search & refresh
------------------------- */
let searchTimer = null;
function performSearch() {
const q = $('searchInput').value.toLowerCase().trim();
if (!q) {
 filteredCustomers = [...customers];
} else {
 filteredCustomers = customers.filter(c => (c.name + ' ' + c.phone).toLowerCase().includes(q));
}
renderCustomers(filteredCustomers);
}

function refreshAfterChange() {
// keep current filter
const q = $('searchInput').value.trim();
if (q) performSearch();
else {
 filteredCustomers = [...customers];
 renderCustomers(filteredCustomers);
}
}

/* -------------------------
Init: wire events and sample data
------------------------- */
document.addEventListener('DOMContentLoaded', () => {
// wire UI
$('addButton').addEventListener('click', openCustomerModal);
$('closeCustomerModal').addEventListener('click', closeCustomerModal);
$('cancelAddCustomer').addEventListener('click', closeCustomerModal);
$('customerForm').addEventListener('submit', handleAddCustomerForm);

$('closeDetail').addEventListener('click', closeDetail);

$('toggleTransactionForm').addEventListener('click', () => {
 const form = $('transactionForm');
 if (form.classList.contains('hidden')) showTxnForm();
 else hideTxnForm();
});
$('cancelTxn').addEventListener('click', hideTxnForm);
$('addTxnBtn').addEventListener('click', (ev) => { ev.preventDefault(); addTransactionForCurrent(); });

// close modals with Escape
document.addEventListener('keydown', (ev) => {
 if (ev.key === 'Escape') {
   if ($('customerModal').style.display === 'flex') closeCustomerModal();
   if ($('detailOverlay').style.display === 'flex') closeDetail();
   closeOptionsMenu();
 }
});

// click outside modal => close
$('customerModal').addEventListener('click', (e) => { if (e.target === $('customerModal')) closeCustomerModal(); });
$('detailOverlay').addEventListener('click', (e) => { if (e.target === $('detailOverlay')) closeDetail(); });

// search debounce
$('searchInput').addEventListener('input', () => {
 clearTimeout(searchTimer);
 searchTimer = setTimeout(performSearch, 240);
});

// sample data
customers = [
 { id: 'c1', name: 'Rajesh Kumar', phone: '9876543210', pinned: false, balance: 2500.5, transactions: [
   { id: 1, credit: 3000, paid: 0, description: 'Initial deposit', date: '2024-09-01T10:30:00' },
   { id: 2, credit: 0, paid: 500.5, description: 'Groceries', date: '2024-09-05T15:20:00' }
 ]},
 { id: 'c2', name: 'Priya Sharma', phone: '9123456789', pinned: false, balance: -150.25, transactions: [
   { id: 1, credit: 1500, paid: 0, description: 'Initial deposit', date: '2024-08-15T11:00:00' },
   { id: 2, credit: 0, paid: 1650.25, description: 'Clothing', date: '2024-09-08T16:30:00' }
 ]}
];

filteredCustomers = [...customers];
renderCustomers(filteredCustomers);
});

function openOptionsMenu(buttonEl, customer) {
const existingMenu = document.querySelector('.options-menu');

// If already open → close it
if (existingMenu) {
 existingMenu.remove();
 return;
}

// Create menu
const menu = document.createElement('div');
menu.className = 'options-menu';
menu.innerHTML = `
 <button onclick="renameCustomer('${customer.id}')">Rename</button>
 <button onclick="togglePin('${customer.id}')">${customer.pinned ? 'Unpin' : 'Pin'}</button>
 <button class="danger" onclick="deleteCustomer('${customer.id}')">Delete</button>
`;

document.body.appendChild(menu);

// Position menu AFTER it's in the DOM (so width is known)
const rect = buttonEl.getBoundingClientRect();
const menuRect = menu.getBoundingClientRect();

menu.style.position = 'absolute';
menu.style.top = rect.bottom + window.scrollY + 6 + 'px';
menu.style.left = rect.right + window.scrollX - menuRect.width + 'px';
}