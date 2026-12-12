const form = document.querySelector('#loginForm');
const error = document.querySelector('#loginError');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  error.textContent = '';
  try {
    const response = await fetch('/api/admin/login', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({username:data.get('username'), password:data.get('password')})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Login failed');
    location.href = '/admin/dashboard';
  } catch (err) {
    error.textContent = err.message;
  }
});
