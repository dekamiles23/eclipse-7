const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = require('./supabaseConnection');

async function request(path, method, token, body) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) throw new Error(data?.message || data?.details || data?.hint || `Supabase respondeu HTTP ${response.status}.`);
  return data;
}

async function getPosts(token) {
  return request('community_posts?select=id,author_id,author_name,text,image_urls,created_at&order=created_at.desc&limit=100', 'GET', token);
}

async function createPost(token, user, post) {
  const rows = await request('community_posts', 'POST', token, {
    author_id: user.id,
    author_name: post.authorName,
    text: post.text,
    image_urls: post.images || []
  });
  return rows?.[0];
}

async function deletePost(token, id) {
  return request(`community_posts?id=eq.${encodeURIComponent(id)}`, 'DELETE', token);
}

module.exports = { getPosts, createPost, deletePost };
