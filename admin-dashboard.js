const content = document.querySelector('#adminContent');
const title = document.querySelector('#pageTitle');
const toast = document.querySelector('#adminToast');
const nav = document.querySelector('#adminNav');
let products = [];
let categories = [];
let orders = [];

function notify(message, isError=false){ toast.textContent=message; toast.style.background=isError?'#b44b45':'#263c32'; toast.classList.remove('hidden'); setTimeout(()=>toast.classList.add('hidden'),2600); }
async function api(path, options={}){ const r=await fetch(path,options); const data=await r.json().catch(()=>({})); if(!r.ok) throw new Error(data.error||'Request failed'); return data; }
async function init(){ try{ const me=await api('/api/admin/me'); document.querySelector('#adminName').textContent=me.username; await loadBase(); showPage('overview'); }catch(e){ location.href='/admin'; } }
async function loadBase(){ [products,categories,orders]=await Promise.all([api('/api/admin/products'),api('/api/admin/categories'),api('/api/admin/orders')]); }

function escapeHtml(v){ return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function money(v){ return 'KSh '+Number(v||0).toLocaleString('en-KE'); }
function productImage(p) {
  if (!p.image) return `<span class="thumb"></span>`;
  const src = (p.image.startsWith('/') || p.image.startsWith('http')) ? p.image : `/images/${p.image}`;
  return `<img class="thumb" src="${escapeHtml(src)}" alt="">`;
}

async function showPage(page){
  title.textContent=page==='overview'?'Dashboard Overview':{products:'Products',inventory:'Inventory Management',categories:'Categories',featured:'Featured Picks',collection:'Find Your New Favourite', 'category-images':'Shop by Category Images',orders:'Orders Management',analytics:'Sales Analytics',settings:'Website Settings',profile:'Admin Profile'}[page];
  nav.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  if(page==='overview') return overview();
  if(page==='products') return productsPage();
  if(page==='inventory') return inventoryPage();
  if(page==='categories'||page==='category-images') return categoriesPage(page==='category-images');
  if(page==='featured'||page==='collection') return sectionPage(page);
  if(page==='orders') return ordersPage();
  if(page==='analytics') return analyticsPage();
  if(page==='settings') return settingsPage();
  if(page==='profile') return profilePage();
}

async function overview(){
  let a=await api('/api/admin/analytics');
  content.innerHTML=`<div class="summary-grid">
    <div class="summary-card"><span>Total products</span><strong>${a.totalProducts}</strong></div>
    <div class="summary-card"><span>Total available stock</span><strong>${a.totalStock}</strong></div>
    <div class="summary-card"><span>Low-stock products</span><strong>${a.lowStock}</strong></div>
    <div class="summary-card"><span>Recorded revenue</span><strong>${money(a.revenue)}</strong></div>
  </div>`;
}

function productsPage(){
  content.innerHTML=`<div class="data-toolbar"><input id="productSearch" placeholder="Search products..."><button class="primary-button" id="addProduct">Add New Product</button></div>
  <div class="table-wrap"><table class="data-table"><thead><tr><th>Image</th><th>Name</th><th>Category</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead><tbody id="productRows"></tbody></table></div>`;
  const rows=document.querySelector('#productRows');
  const render=()=>{const q=document.querySelector('#productSearch').value.toLowerCase();rows.innerHTML=products.filter(p=>p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q)).map(p=>`<tr><td>${productImage(p)}</td><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.category)}</td><td>${money(p.price)}</td><td>${escapeHtml(p.status)}</td><td class="page-actions"><button class="secondary-button" data-edit="${p.id}">Edit</button><button class="danger-button" data-delete="${p.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="6">No products found</td></tr>';};
  render(); document.querySelector('#productSearch').addEventListener('input',render); document.querySelector('#addProduct').addEventListener('click',()=>productForm());
  rows.addEventListener('click',async e=>{ if(e.target.dataset.edit) productForm(products.find(p=>p.id===e.target.dataset.edit)); if(e.target.dataset.delete&&confirm('Delete this product?')){await api('/api/admin/products/'+encodeURIComponent(e.target.dataset.delete),{method:'DELETE'});await loadBase();render();notify('Product deleted');}});
}

function productForm(product=null){
  content.innerHTML=`<form class="admin-form" id="productForm"><h2>${product?'Edit Product':'Add New Product'}</h2><div class="form-grid">
    <label>Product name<input name="name" value="${escapeHtml(product?.name||'')}" required></label>
    <label>Category<select name="category">${categories.map(c=>`<option ${product?.category===c.name?'selected':''}>${escapeHtml(c.name)}</option>`).join('')}</select></label>
    <label>Price (KSh)<input name="price" type="number" min="0" value="${product?.price??''}" required></label>
    <label>Sizes<input name="sizes" value="${(product?.sizes||[]).join(',')}"></label>
    <label>Status<select name="status"><option ${product?.status==='available'?'selected':''}>available</option><option ${product?.status==='out of stock'?'selected':''}>out of stock</option></select></label>
    <label>Section<select name="section"><option value="collection">Find Your New Favourite</option><option value="featured">Featured Picks</option><option value="both">Both</option></select></label>
  </div><label>Description<textarea name="description" rows="4">${escapeHtml(product?.description||'')}</textarea></label><label>Product images<input name="images" type="file" accept="image/*" multiple></label><div class="page-actions"><button class="primary-button" type="submit">Save Product</button><button type="button" class="secondary-button" id="cancelProduct">Cancel</button></div></form>`;
  document.querySelector('#cancelProduct').onclick=productsPage;
  document.querySelector('#productForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const sizes=f.get('sizes').split(',').map(x=>x.trim()).filter(Boolean);f.set('sizes',JSON.stringify(sizes));f.set('availableSizes',JSON.stringify(sizes));f.set('colors',JSON.stringify(product?.colors||[]));f.set('stock',JSON.stringify(product?.stock||{}));const section=f.get('section');f.set('featured',section==='featured'||section==='both'? 'true':'false');f.set('collection',section==='collection'||section==='both'? 'true':'false');const path=product?'/api/admin/products/'+encodeURIComponent(product.id):'/api/admin/products';try{await api(path,{method:product?'PUT':'POST',body:f});await loadBase();productsPage();notify(product?'Product updated':'Product added');}catch(err){notify(err.message,true)}});
}

function inventoryPage(){
  content.innerHTML=`<div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Size</th><th>Stock</th><th>Actions</th></tr></thead><tbody>${products.flatMap(p=>((p.sizes||[]).length?p.sizes:['All']).map(size=>{const stock=p.stock?.[size]||0;return `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(size)}</td><td>${stock}</td><td class="page-actions"><button class="secondary-button" data-stock="1|${p.id}|${size}">+1</button><button class="secondary-button" data-stock="-1|${p.id}|${size}">-1</button></td></tr>`})).join('')}</tbody></table></div>`;
  content.querySelector('tbody').addEventListener('click',async e=>{const raw=e.target.dataset.stock;if(!raw)return;const[change,id,size]=raw.split('|');try{await api('/api/admin/products/'+encodeURIComponent(id)+'/inventory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({change:Number(change),size,reason:'Admin inventory update'})});await loadBase();inventoryPage();notify('Stock updated');}catch(err){notify(err.message,true)}});
}

function categoriesPage(imageOnly=false){
  content.innerHTML=`<div class="data-toolbar"><b>${imageOnly?'Category Images':'Categories'}</b><button class="primary-button" id="addCategory">Add Category</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Image</th><th>Actions</th></tr></thead><tbody>${categories.map(c=>`<tr><td>${escapeHtml(c.name)}</td><td>${c.image?`<img class="thumb" src="${escapeHtml(c.image)}">`:''}</td><td class="page-actions"><button class="secondary-button" data-edit-category="${c.id}">Edit</button><button class="danger-button" data-delete-category="${c.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`;
  document.querySelector('#addCategory').onclick=()=>categoryForm();
  content.querySelector('tbody').onclick=async e=>{if(e.target.dataset.editCategory)categoryForm(categories.find(c=>String(c.id)==e.target.dataset.editCategory));if(e.target.dataset.deleteCategory&&confirm('Delete this category?')){await api('/api/admin/categories/'+e.target.dataset.deleteCategory,{method:'DELETE'});await loadBase();categoriesPage(imageOnly);notify('Category deleted')}};
}
function categoryForm(category=null){
  content.innerHTML=`<form class="admin-form" id="categoryForm"><h2>${category?'Edit Category':'Add Category'}</h2><label>Category name<input name="name" value="${escapeHtml(category?.name||'')}" required></label><label>Category image<input name="image" type="file" accept="image/*"></label><div class="page-actions"><button class="primary-button" type="submit">Save</button><button type="button" class="secondary-button" id="cancelCategory">Cancel</button></div></form>`;
  document.querySelector('#cancelCategory').onclick=()=>categoriesPage(); document.querySelector('#categoryForm').onsubmit=async e=>{e.preventDefault();try{await api(category?'/api/admin/categories/'+category.id:'/api/admin/categories',{method:category?'PUT':'POST',body:new FormData(e.currentTarget)});await loadBase();categoriesPage();notify('Category saved')}catch(err){notify(err.message,true)}};
}

function sectionPage(page){
  const featured=page==='featured';content.innerHTML=`<div class="data-toolbar"><input id="sectionSearch" placeholder="Search products..."><b>${featured?'Featured Picks':'Find Your New Favourite'}</b></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Image</th><th>Product</th><th>Price</th><th>Section</th><th>Actions</th></tr></thead><tbody id="sectionRows"></tbody></table></div>`;
  const rows=document.querySelector('#sectionRows');const render=()=>{const q=document.querySelector('#sectionSearch').value.toLowerCase();rows.innerHTML=products.filter(p=>(featured?p.featured:p.collection)&&p.name.toLowerCase().includes(q)).map(p=>`<tr><td>${productImage(p)}</td><td>${escapeHtml(p.name)}</td><td>${money(p.price)}</td><td>${featured?'Featured Picks':'Find Your New Favourite'}</td><td><button class="secondary-button" data-toggle="${p.id}">${featured?'Remove from Featured':'Remove from Collection'}</button></td></tr>`).join('')||'<tr><td colspan="5">No products in this section</td></tr>';};render();document.querySelector('#sectionSearch').oninput=render;rows.onclick=async e=>{if(!e.target.dataset.toggle)return;const p=products.find(x=>x.id===e.target.dataset.toggle);try{await api('/api/admin/products/'+encodeURIComponent(p.id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(featured?{featured:false}:{collection:false})});await loadBase();render();notify('Section updated')}catch(err){notify(err.message,true)}};
}

function ordersPage(){ content.innerHTML=`<div class="data-toolbar"><input id="orderSearch" placeholder="Search orders..."><button class="primary-button" id="addOrder">Create Order</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Reference</th><th>Customer</th><th>Total</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead><tbody>${orders.map(o=>`<tr><td>${escapeHtml(o.reference)}</td><td>${escapeHtml(o.customer_name||o.customerName||'')}</td><td>${money(o.total)}</td><td>${escapeHtml(o.status)}</td><td>${escapeHtml(o.created_at||'')}</td><td><select data-order-status="${o.reference}"><option>${o.status}</option>${['Pending','Confirmed','Processing','Ready for Collection','Dispatched','Completed','Cancelled'].filter(s=>s!==o.status).map(s=>`<option>${s}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`; document.querySelector('#addOrder').onclick=orderForm; content.querySelector('tbody').onchange=async e=>{if(!e.target.dataset.orderStatus)return;const o=orders.find(x=>x.reference===e.target.dataset.orderStatus);await api('/api/admin/orders/'+encodeURIComponent(o.reference),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...o,customerName:o.customer_name,status:e.target.value})});await loadBase();ordersPage();notify('Order status updated')}; }
function orderForm(){ content.innerHTML=`<form class="admin-form" id="orderForm"><h2>Create Order</h2><div class="form-grid"><label>Customer name<input name="customerName" required></label><label>Phone<input name="customerPhone" required></label><label>Delivery location<input name="deliveryLocation"></label><label>Status<select name="status"><option>Pending</option><option>Confirmed</option><option>Processing</option><option>Ready for Collection</option><option>Dispatched</option><option>Completed</option><option>Cancelled</option></select></label></div><label>Order items (JSON)<textarea name="items" rows="5" placeholder='[{&quot;name&quot;:&quot;Shoes&quot;,&quot;size&quot;:&quot;40&quot;,&quot;quantity&quot;:1,&quot;price&quot;:1500}]'></textarea></label><label>Total (KSh)<input name="total" type="number" min="0" required></label><div class="page-actions"><button class="primary-button" type="submit">Save Order</button><button type="button" class="secondary-button" id="cancelOrder">Cancel</button></div></form>`;document.querySelector('#cancelOrder').onclick=ordersPage;document.querySelector('#orderForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);let items=[];try{items=JSON.parse(f.get('items')||'[]')}catch{notify('Invalid order items JSON',true);return}try{await api('/api/admin/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerName:f.get('customerName'),customerPhone:f.get('customerPhone'),deliveryLocation:f.get('deliveryLocation'),status:f.get('status'),items,total:Number(f.get('total'))})});await loadBase();ordersPage();notify('Order created')}catch(err){notify(err.message,true)}}; }

async function analyticsPage(){const a=await api('/api/admin/analytics');content.innerHTML=`<div class="summary-grid"><div class="summary-card"><span>Total recorded orders</span><strong>${a.totalOrders}</strong></div><div class="summary-card"><span>Pending orders</span><strong>${a.pendingOrders}</strong></div><div class="summary-card"><span>Completed orders</span><strong>${a.completedOrders}</strong></div><div class="summary-card"><span>Recorded revenue</span><strong>${money(a.revenue)}</strong></div></div><p style="margin-top:20px">Revenue and order charts use actual manually recorded orders only.</p>`}
async function settingsPage(){const s=await api('/api/admin/settings');content.innerHTML=`<form class="admin-form" id="settingsForm"><h2>Website Settings</h2><div class="form-grid"><label>Shop name<input name="shopName" value="${escapeHtml(s.shopName||'')}"></label><label>Business contact<input name="phone" value="${escapeHtml(s.phone||'')}"></label><label>WhatsApp number<input name="whatsapp" value="${escapeHtml(s.whatsapp||'')}"></label><label>Location<input name="location" value="${escapeHtml(s.location||'')}"></label><label>Instagram<input name="instagram" value="${escapeHtml(s.instagram||'')}"></label><label>Facebook<input name="facebook" value="${escapeHtml(s.facebook||'')}"></label></div><label>Business description<textarea name="description" rows="4">${escapeHtml(s.description||'')}</textarea></label><button class="primary-button" type="submit">Save Settings</button></form>`;document.querySelector('#settingsForm').onsubmit=async e=>{e.preventDefault();await api('/api/admin/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});notify('Settings saved')};}
function profilePage(){content.innerHTML=`<form class="admin-form" id="profileForm"><h2>Change Administrator Password</h2><label>New password<input name="password" type="password" minlength="10" required></label><button class="primary-button" type="submit">Update Password</button></form>`;document.querySelector('#profileForm').onsubmit=async e=>{e.preventDefault();try{await api('/api/admin/change-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:new FormData(e.currentTarget).get('password')})});notify('Password updated')}catch(err){notify(err.message,true)}}}

nav.addEventListener('click',e=>{if(e.target.dataset.page)showPage(e.target.dataset.page)});
document.querySelector('#logoutButton').onclick=async()=>{await api('/api/admin/logout',{method:'POST'});location.href='/admin'};
init();
