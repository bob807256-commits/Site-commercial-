const crypto = require('crypto');
const path = require('path');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const mime = require('mime-types');
const cfg = require('./config').storage;
const enabled = !!(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.region && cfg.bucket);
const client = enabled ? new S3Client({ endpoint: cfg.endpoint, region: cfg.region, forcePathStyle: cfg.forcePathStyle, credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } }) : null;
async function upload(buffer, originalName, contentType) {
  if (!enabled) throw new Error('Stockage non configuré : renseigne les 5 paramètres Storage dans les variables Render.');
  const ext = path.extname(originalName || '') || `.${mime.extension(contentType) || 'bin'}`;
  const key = `uploads/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}${ext.toLowerCase()}`;
  await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: buffer, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
  const url = cfg.publicBaseUrl ? `${cfg.publicBaseUrl.replace(/\/$/, '')}/${key}` : `${cfg.endpoint.replace(/\/$/, '')}/${cfg.bucket}/${key}`;
  return { key, url };
}
async function remove(key) { if (enabled && key) await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key })); }
module.exports = { upload, remove, enabled };
