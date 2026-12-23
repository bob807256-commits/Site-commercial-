const cfg = require('./config').meta;
const { pool } = require('./db');
const graph = () => `https://graph.facebook.com/${cfg.version}`;
async function log(direction, status, postId, externalId, details) {
  await pool.query('INSERT INTO sync_logs(direction,status,post_id,external_id,details) VALUES($1,$2,$3,$4,$5)', [direction,status,postId || null,externalId || null,String(details || '').slice(0,1500)]).catch(()=>{});
}
async function publishPost(post) {
  if (!cfg.syncEnabled || !cfg.pageId || !cfg.pageToken) { await log('to_facebook','skipped',post.id,null,'Synchronisation Meta désactivée ou identifiants manquants.'); return null; }
  try {
    const url = `${graph()}/${cfg.pageId}/feed`;
    const params = new URLSearchParams({ message: `${post.title}\n\n${post.body}`, access_token: cfg.pageToken });
    if (post.link_url) params.set('link', post.link_url);
    const response = await fetch(url,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:params});
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error?.message || 'Erreur Graph API');
    await pool.query('UPDATE posts SET facebook_post_id=$1 WHERE id=$2',[data.id,post.id]);
    await log('to_facebook','success',post.id,data.id,'Publication envoyée sur la Page Facebook.');
    return data.id;
  } catch (e) { await log('to_facebook','failed',post.id,null,e.message); throw e; }
}
async function updatePost(post) {
  if (!cfg.syncEnabled || !cfg.pageId || !cfg.pageToken) {
    await log('to_facebook','skipped',post.id,post.facebook_post_id,'Synchronisation Meta désactivée ou identifiants manquants.');
    return null;
  }
  if (!post.facebook_post_id) return publishPost(post);
  try {
    const params = new URLSearchParams({ message: `${post.title}\n\n${post.body}`, access_token: cfg.pageToken });
    if (post.link_url) params.set('link', post.link_url);
    const response = await fetch(`${graph()}/${post.facebook_post_id}`, {
      method:'POST',
      headers:{'content-type':'application/x-www-form-urlencoded'},
      body:params
    });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error?.message || 'Erreur Graph API lors de la modification.');
    await log('to_facebook','success',post.id,post.facebook_post_id,'Publication Facebook modifiée.');
    return post.facebook_post_id;
  } catch (e) {
    await log('to_facebook','failed',post.id,post.facebook_post_id,e.message);
    throw e;
  }
}
async function ingestFacebookPost(item) {
  const externalId = item.id;
  if (!externalId || !item.message) return;
  const existing = await pool.query('SELECT id FROM posts WHERE facebook_post_id=$1',[externalId]);
  if (existing.rowCount) return;
  const result = await pool.query(`INSERT INTO posts(title,body,category,published,facebook_post_id,source) VALUES($1,$2,'Facebook',true,$3,'facebook') RETURNING id`, [(item.message.split('\n')[0] || 'Publication Facebook').slice(0,180),item.message,externalId]);
  await log('from_facebook','success',result.rows[0].id,externalId,'Publication Facebook importée.');
}
module.exports = { publishPost, updatePost, ingestFacebookPost, log };
