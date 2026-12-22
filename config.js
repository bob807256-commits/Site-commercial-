require('dotenv').config();
const required = (name) => process.env[name] || '';
module.exports = {
  port: Number(process.env.PORT || 3000),
  baseUrl: required('APP_BASE_URL'),
  databaseUrl: required('DATABASE_URL'),
  pgSsl: process.env.PGSSL !== 'false',
  sessionSecret: required('SESSION_SECRET'),
  adminEmail: required('ADMIN_EMAIL').toLowerCase(),
  adminPasswordHash: required('ADMIN_PASSWORD_HASH'),
  frameOrigins: (required('GOOGLE_SITES_FRAME_ORIGINS') || 'https://sites.google.com https://*.googleusercontent.com').split(/\s+/).filter(Boolean),
  storage: {
    endpoint: required('STORAGE_ENDPOINT'), accessKeyId: required('STORAGE_ACCESS_KEY_ID'),
    secretAccessKey: required('STORAGE_SECRET_ACCESS_KEY'), region: required('STORAGE_REGION'),
    bucket: required('STORAGE_BUCKET'), publicBaseUrl: required('STORAGE_PUBLIC_BASE_URL'),
    forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE !== 'false'
  },
  whatsapp: required('WHATSAPP_NUMBER'),
  businessName: required('BUSINESS_NAME') || 'GUÉRISON SAGESSE DE DIEU',
  businessAddress: required('BUSINESS_ADDRESS'),
  businessHours: required('BUSINESS_HOURS'),
  meta: {
    appId: required('META_APP_ID'), appSecret: required('META_APP_SECRET'),
    verifyToken: required('META_VERIFY_TOKEN'), pageId: required('META_PAGE_ID'),
    pageToken: required('META_PAGE_ACCESS_TOKEN'), version: required('META_GRAPH_VERSION') || 'v23.0',
    syncEnabled: process.env.META_SYNC_ENABLED === 'true'
  }
};
