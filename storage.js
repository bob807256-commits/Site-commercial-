const crypto = require('crypto');
const path = require('path');
const { S3Client, PutObjectCommand, DeleteObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, ListPartsCommand, CompleteMultipartUploadCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const mime = require('mime-types');
const cfg = require('./config').storage;
const enabled = !!(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.region && cfg.bucket);
const client = enabled ? new S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED', endpoint: cfg.endpoint, region: cfg.region, forcePathStyle: cfg.forcePathStyle, credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } }) : null;
async function upload(buffer, originalName, contentType) {
  if (!enabled) throw new Error('Stockage non configuré : renseigne les 5 paramètres Storage dans les variables Render.');
  const ext = path.extname(originalName || '') || `.${mime.extension(contentType) || 'bin'}`;
  const key = `uploads/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}${ext.toLowerCase()}`;
  await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: buffer, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
  const url = cfg.publicBaseUrl ? `${cfg.publicBaseUrl.replace(/\/$/, '')}/${key}` : `${cfg.endpoint.replace(/\/$/, '')}/${cfg.bucket}/${key}`;
  return { key, url };
}
async function remove(key) { if (enabled && key) await client.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key })); }
// Envoi direct du navigateur vers le stockage, en morceaux : le fichier ne passe pas par Render.
const allowed = /^(image\/(jpeg|png|webp|gif|heic|heif)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/pdf)$/;
function publicUrl(key) { return cfg.publicBaseUrl ? `${cfg.publicBaseUrl.replace(/\/$/, '')}/${key}` : `${cfg.endpoint.replace(/\/$/, '')}/${cfg.bucket}/${key}`; }
async function start(name) {
  if (!enabled) throw new Error('Stockage non configuré : renseignez les variables STORAGE_ dans Render.');
  const type = mime.lookup(name || '') || '';
  if (!allowed.test(type)) throw new Error('Type de fichier non accepté.');
  const key = `uploads/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}${path.extname(name).toLowerCase()}`;
  const r = await client.send(new CreateMultipartUploadCommand({ Bucket: cfg.bucket, Key: key, ContentType: type }));
  return { key, uploadId: r.UploadId, type };
}
function signPart(key, uploadId, partNumber) { return getSignedUrl(client, new UploadPartCommand({ Bucket: cfg.bucket, Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn: 3600 }); }
async function complete(key, uploadId, count) {
  const parts = []; let marker;
  do {
    const r = await client.send(new ListPartsCommand({ Bucket: cfg.bucket, Key: key, UploadId: uploadId, PartNumberMarker: marker }));
    parts.push(...(r.Parts || []).map(p => ({ PartNumber: p.PartNumber, ETag: p.ETag })));
    marker = r.IsTruncated ? r.NextPartNumberMarker : undefined;
  } while (marker);
  if (parts.length !== count) throw new Error('Envoi incomplet, recommencez.');
  await client.send(new CompleteMultipartUploadCommand({ Bucket: cfg.bucket, Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts } }));
  return publicUrl(key);
}
module.exports = { upload, remove, enabled, start, signPart, complete };
