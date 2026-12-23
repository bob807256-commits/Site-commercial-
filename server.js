const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const path = require('path');
const cfg = require('./config');
const { pool, initDb } = require('./db');
const storage = require('./storage');
const meta = require('./meta');
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: (req,file,cb) => cb(null, /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/.test(file.mimetype)) });
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc:["'self'"], scriptSrc:["'self'","'unsafe-inline'"], styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"], fontSrc:["'self'","https://fonts.gstatic.com","data:"], imgSrc:["'self'","data:","https:"], mediaSrc:["'self'","https:"], connectSrc:["'self'","https:"], frameAncestors:["'self'",...cfg.frameOrigins] } }, frameguard:false, crossOriginEmbedderPolicy:false }));
app.use(express.json({limit:'1mb',verify:(req,res,buf)=>{req.rawBody=Buffer.from(buf);}}));
app.use(express.urlencoded({extended:false}));
app.use(session({ store:new PgSession({pool,createTableIfMissing:true,tableName:'user_sessions'}), secret:cfg.sessionSecret || 'development-only-change-this-secret', resave:false, saveUninitialized:false, cookie:{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',maxAge:8*60*60*1000} }));
const loginLimiter = rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:true,legacyHeaders:false});
const admin = (req,res,next) => req.session?.adminId ? next() : res.status(401).json({error:'Connexion administrateur requise.'});
const safePost = (r) => ({...r,views:Number(r.views||0)});
app.use(express.static(path.join(__dirname,'public'),{extensions:['html']}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');res.set('Pragma','no-cache');res.set('Expires','0');next();});
app.get('/api/config', (req,res)=>res.json({businessName:cfg.businessName,address:cfg.businessAddress,hours:cfg.businessHours,whatsapp:cfg.whatsapp}));
app.get('/api/posts', async (req,res)=>{ try { const q=await pool.query('SELECT * FROM posts WHERE published=true ORDER BY pinned DESC,created_at DESC LIMIT 100'); res.json(q.rows.map(safePost)); } catch(e){res.status(500).json({error:'Impossible de charger les publications.'});} });
app.get('/api/posts/:id', async(req,res)=>{ try { const q=await pool.query('UPDATE posts SET views=views+1 WHERE id=$1 AND published=true RETURNING *',[req.params.id]); if(!q.rowCount)return res.status(404).json({error:'Publication introuvable.'}); res.json(safePost(q.rows[0])); }catch(e){res.status(500).json({error:'Erreur serveur.'});} });
app.get('/api/products',async(req,res)=>{try{const q=await pool.query('SELECT * FROM products WHERE active=true ORDER BY created_at DESC');res.json(q.rows);}catch(e){res.status(500).json({error:'Impossible de charger les produits.'});}});
app.post('/api/comments',rateLimit({windowMs:60*60*1000,limit:5}),async(req,res)=>{const {postId,visitorName,visitorContact,message}=req.body||{};if(!visitorName||!message||String(message).length>3000)return res.status(400).json({error:'Nom et message requis (3 000 caractères maximum).'});const token=crypto.randomBytes(32).toString('hex');const hash=crypto.createHash('sha256').update(token).digest('hex');try{await pool.query('INSERT INTO private_comments(post_id,visitor_name,visitor_contact,message,visitor_token_hash) VALUES($1,$2,$3,$4,$5)',[postId||null,String(visitorName).slice(0,120),String(visitorContact||'').slice(0,160),String(message),hash]);res.status(201).json({message:'Commentaire privé envoyé.',receipt:token});}catch(e){res.status(500).json({error:'Envoi impossible.'});}});
app.get('/api/my-comments/:receipt',async(req,res)=>{const hash=crypto.createHash('sha256').update(req.params.receipt).digest('hex');try{const q=await pool.query('SELECT id,visitor_name,message,status,created_at FROM private_comments WHERE visitor_token_hash=$1 ORDER BY created_at DESC',[hash]);res.json(q.rows);}catch(e){res.status(500).json({error:'Lecture impossible.'});}});
app.post('/api/admin/login',loginLimiter,async(req,res)=>{const email=String(req.body.email||'').toLowerCase();const password=String(req.body.password||'');try{const q=await pool.query('SELECT id,email,password_hash FROM admins WHERE email=$1',[email]);if(!q.rowCount||!(await bcrypt.compare(password,q.rows[0].password_hash)))return res.status(401).json({error:'Identifiants incorrects.'});req.session.adminId=q.rows[0].id;req.session.adminEmail=q.rows[0].email;res.json({ok:true,email:q.rows[0].email});}catch(e){res.status(500).json({error:'Connexion indisponible.'});}});
app.post('/api/admin/logout',admin,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/me',(req,res)=>res.json({authenticated:!!req.session?.adminId,email:req.session?.adminEmail||null}));
app.get('/api/admin/posts',admin,async(req,res)=>{const q=await pool.query('SELECT * FROM posts ORDER BY created_at DESC LIMIT 200');res.json(q.rows);});
app.post('/api/admin/posts',admin,async(req,res)=>{
  const {title,body,category,linkUrl,published,pinned,mediaUrl,mediaType,productIds,publishToFacebook}=req.body||{};
  if(!title)return res.status(400).json({error:'Titre requis.'});
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    const q=await c.query('INSERT INTO posts(title,body,category,link_url,published,pinned,media_url,media_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [title,body||'',category||'Actualités',linkUrl||null,published!==false,!!pinned,mediaUrl||null,mediaType||null]);
    for(const id of (Array.isArray(productIds)?productIds:[]))
      await c.query('INSERT INTO post_products(post_id,product_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[q.rows[0].id,id]);
    await c.query('COMMIT');
    let facebook={status:'not_requested'};
    if(publishToFacebook){
      try{
        const facebookId=await meta.publishPost(q.rows[0]);
        facebook=facebookId?{status:'sent',id:facebookId}:{status:'skipped',message:'Synchronisation Meta désactivée ou identifiants manquants. Vérifiez META_SYNC_ENABLED et les variables META_* dans Render.'};
      }catch(error){facebook={status:'failed',message:error.message};}
    }
    res.status(201).json({...q.rows[0],facebook});
  }catch(e){
    await c.query('ROLLBACK');
    res.status(500).json({error:'Création impossible.'});
  }finally{c.release();}
});
app.put('/api/admin/posts/:id',admin,async(req,res)=>{
  const {title,body,category,linkUrl,mediaUrl,mediaType,published,pinned,publishToFacebook}=req.body||{};
  try{
    const q=await pool.query('UPDATE posts SET title=COALESCE($1,title),body=COALESCE($2,body),category=COALESCE($3,category),link_url=$4,media_url=$5,media_type=$6,published=COALESCE($7,published),pinned=COALESCE($8,pinned),updated_at=NOW() WHERE id=$9 RETURNING *',
      [title,body,category,linkUrl||null,mediaUrl||null,mediaType||null,published,pinned,req.params.id]);
    if(!q.rowCount)return res.status(404).json({error:'Introuvable.'});
    let facebook={status:'not_requested'};
    if(publishToFacebook){
      try{
        const facebookId=await meta.updatePost(q.rows[0]);
        facebook=facebookId?{status:'sent',id:facebookId}:{status:'skipped',message:'Synchronisation Meta désactivée ou identifiants manquants. Vérifiez META_SYNC_ENABLED et les variables META_* dans Render.'};
      }catch(error){facebook={status:'failed',message:error.message};}
    }
    res.json({...q.rows[0],facebook});
  }catch(e){res.status(500).json({error:'Modification impossible.'});}
});
app.delete('/api/admin/posts/:id',admin,async(req,res)=>{await pool.query('DELETE FROM posts WHERE id=$1',[req.params.id]);res.json({ok:true});});
app.post('/api/admin/products',admin,async(req,res)=>{const {name,description,priceLabel,imageUrl,category}=req.body||{};if(!name)return res.status(400).json({error:'Nom requis.'});const q=await pool.query('INSERT INTO products(name,description,price_label,image_url,category) VALUES($1,$2,$3,$4,$5) RETURNING *',[name,description||'',priceLabel||'',imageUrl||null,category||'Produits']);res.status(201).json(q.rows[0]);});
app.put('/api/admin/products/:id',admin,async(req,res)=>{const {name,description,priceLabel,imageUrl,category,active}=req.body||{};const q=await pool.query('UPDATE products SET name=COALESCE($1,name),description=COALESCE($2,description),price_label=COALESCE($3,price_label),image_url=$4,category=COALESCE($5,category),active=COALESCE($6,active),updated_at=NOW() WHERE id=$7 RETURNING *',[name,description,priceLabel,imageUrl||null,category,active,req.params.id]);res.json(q.rows[0]||null);});
app.delete('/api/admin/products/:id',admin,async(req,res)=>{await pool.query('DELETE FROM products WHERE id=$1',[req.params.id]);res.json({ok:true});});
app.get('/api/admin/comments',admin,async(req,res)=>{const q=await pool.query('SELECT id,post_id,visitor_name,visitor_contact,message,status,created_at FROM private_comments ORDER BY created_at DESC LIMIT 300');res.json(q.rows);});
app.patch('/api/admin/comments/:id',admin,async(req,res)=>{const status=['new','read','answered','archived'].includes(req.body.status)?req.body.status:'new';const q=await pool.query('UPDATE private_comments SET status=$1 WHERE id=$2 RETURNING id,status',[status,req.params.id]);res.json(q.rows[0]||null);});
app.post('/api/admin/upload',admin,upload.single('file'),async(req,res)=>{if(!req.file)return res.status(400).json({error:'Fichier image ou vidéo requis.'});try{const result=await storage.upload(req.file.buffer,req.file.originalname,req.file.mimetype);res.status(201).json({...result,type:req.file.mimetype.startsWith('video/')?'video':'image'});}catch(e){res.status(503).json({error:e.message});}});
app.get('/api/admin/sync-logs',admin,async(req,res)=>{const q=await pool.query('SELECT * FROM sync_logs ORDER BY created_at DESC LIMIT 100');res.json(q.rows);});
app.post('/api/admin/posts/:id/facebook',admin,async(req,res)=>{try{const q=await pool.query('SELECT * FROM posts WHERE id=$1',[req.params.id]);if(!q.rowCount)return res.status(404).json({error:'Publication introuvable.'});const id=await meta.publishPost(q.rows[0]);res.json({ok:!!id,id});}catch(e){res.status(502).json({error:e.message});}});
app.get('/webhooks/meta',(req,res)=>{const mode=req.query['hub.mode'],token=req.query['hub.verify_token'],challenge=req.query['hub.challenge'];if(mode==='subscribe'&&token&&token===cfg.meta.verifyToken)return res.status(200).send(challenge);res.sendStatus(403);});
app.post('/webhooks/meta',async(req,res)=>{
  const signature=req.get('x-hub-signature-256');
  if(cfg.meta.appSecret){
    const expected='sha256='+crypto.createHmac('sha256',cfg.meta.appSecret).update(req.rawBody||Buffer.from('')).digest('hex');
    if(!signature||signature.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(signature),Buffer.from(expected))){
      await meta.log('from_facebook','failed',null,null,'Signature refusée : vérifiez META_APP_SECRET.');
      return res.sendStatus(401);
    }
  }
  res.sendStatus(200);
  try{
    if(req.body?.object!=='page') return;
    for(const entry of req.body.entry||[]){
      for(const change of entry.changes||[]){
        const value=change.value||{};
        if(change.field!=='feed'||!['status','post','photo','video','share'].includes(value.item)) continue;
        if(String(value.from?.id)!==String(cfg.meta.pageId)||!value.post_id) continue;
        const externalId=value.post_id;
        if(value.verb==='remove'){
          const removed=await pool.query('DELETE FROM posts WHERE facebook_post_id=$1 RETURNING id',[externalId]);
          await meta.log('from_facebook',removed.rowCount?'success':'skipped',removed.rows[0]?.id||null,externalId,
            removed.rowCount?'Publication supprimée sur Facebook : copie locale supprimée.':'Suppression Facebook reçue, aucune copie locale trouvée.');
          continue;
        }
        if(value.verb==='add'||value.verb==='edit'){
          let pagePost={id:externalId,message:value.message||''};
          if(cfg.meta.pageToken){
            const response=await fetch(`https://graph.facebook.com/${cfg.meta.version}/${externalId}?fields=id,message&access_token=${cfg.meta.pageToken}`);
            const data=await response.json();
            if(!response.ok||data.error) throw new Error(data.error?.message||'Lecture de la publication Facebook impossible.');
            pagePost=data;
          }
          const message=pagePost.message||value.message||'';
          if(value.verb==='add'){
            await meta.ingestFacebookPost({id:externalId,message});
          }else{
            const title=(message.split('\n')[0]||'Publication Facebook').slice(0,180);
            const updated=await pool.query('UPDATE posts SET title=$1,body=$2,updated_at=NOW() WHERE facebook_post_id=$3 RETURNING id',[title,message,externalId]);
            await meta.log('from_facebook',updated.rowCount?'success':'skipped',updated.rows[0]?.id||null,externalId,
              updated.rowCount?'Modification Facebook répercutée sur le site.':'Modification Facebook reçue, aucune copie locale trouvée.');
          }
        }
      }
    }
  }catch(e){
    console.error('Meta webhook:',e.message);
    await meta.log('from_facebook','failed',null,null,e.message);
  }
});
app.get('/health',async(req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,database:'connected'});}catch(e){res.status(503).json({ok:false,database:'disconnected'});}});
app.get('/admin',(req,res)=>res.sendFile(path.join(__dirname,'public/admin.html')));
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public/index.html')));
(async()=>{try{if(!cfg.databaseUrl)throw new Error('DATABASE_URL manquante');if(!cfg.sessionSecret||cfg.sessionSecret.includes('CHANGE-ME'))console.warn('ATTENTION : SESSION_SECRET doit être remplacé avant mise en production.');await initDb();app.listen(cfg.port,'0.0.0.0',()=>console.log(`Site lancé sur le port ${cfg.port}`));}catch(e){console.error('Démarrage impossible :',e.message);process.exit(1);}})();
