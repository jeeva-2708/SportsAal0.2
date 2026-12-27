import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import {
  ADMIN_DEFAULTS,
  AUCTION_OWNER_PASSWORD,
  DEFAULT_UPLOADS_DIR,
  GALLERY_UPLOADS_DIR,
  UPLOADS_DIR,
} from './config.js';
import { ensureDatabaseExists, initSchema, pool, query } from './db.js';
import {
  buildInitialSections,
  buildInitialServices,
  DEFAULT_MEDIA_ASSETS,
} from './seedData.js';
import { ensureScoreSeed } from './services/scoreService.js';
import { encryptPassword, decryptPassword } from './services/cryptoVault.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ASSETS_DIR = path.resolve(__dirname, '..', 'src', 'assets');

function ensureDirectories() {
  for (const dir of [UPLOADS_DIR, GALLERY_UPLOADS_DIR, DEFAULT_UPLOADS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function getMimeFromExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function syncDefaultFilesToUploads() {
  ensureDirectories();
  const assetFiles = {};

  for (const asset of DEFAULT_MEDIA_ASSETS) {
    const srcPath = path.join(SRC_ASSETS_DIR, asset.srcRel);
    const destPath = path.join(DEFAULT_UPLOADS_DIR, asset.destName);
    let sizeBytes = 0;

    if (fs.existsSync(srcPath)) {
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(srcPath, destPath);
      }
      sizeBytes = fs.statSync(destPath).size;
    }

    assetFiles[asset.key] = {
      ...asset,
      fileUrl: `/uploads/defaults/${asset.destName}`,
      mimeType: getMimeFromExt(asset.destName),
      sizeBytes,
    };
  }

  return assetFiles;
}

export async function seedDatabaseIfNeeded() {
  for (const tbl of ['admin_users', 'auc_owner', 'auc_accounts', 'score_accounts']) {
    try {
      const col = await query(`SHOW COLUMNS FROM ${tbl} LIKE 'pass_enc'`);
      if (col.rowCount === 0) {
        await query(`ALTER TABLE ${tbl} ADD COLUMN pass_enc TEXT NULL`);
      }
      const plainCol = await query(`SHOW COLUMNS FROM ${tbl} LIKE 'pass_plain'`);
      if (plainCol.rowCount === 0) {
        await query(`ALTER TABLE ${tbl} ADD COLUMN pass_plain VARCHAR(255) NULL`);
      }
      const pk = tbl === 'auc_accounts' ? 'league_id' : 'id';
      const missing = await query(
        `SELECT ${pk} AS pk, pass_enc FROM ${tbl} WHERE pass_plain IS NULL AND pass_enc IS NOT NULL`
      );
      for (const row of missing.rows) {
        const plain = decryptPassword(row.pass_enc);
        if (plain) {
          await query(`UPDATE ${tbl} SET pass_plain = ? WHERE ${pk} = ?`, [plain, row.pk]);
        }
      }
    } catch (err) {
      console.warn(`Column migration note (${tbl}.pass_enc/pass_plain):`, err.message);
    }
  }

  const assetFiles = syncDefaultFilesToUploads();

  // 1. Admin user
  const adminCount = await query('SELECT COUNT(*) AS cnt FROM admin_users');
  if (adminCount.rows[0].cnt === 0) {
    const passwordHash = await bcrypt.hash(ADMIN_DEFAULTS.password, 10);
    const passEnc = encryptPassword(ADMIN_DEFAULTS.password);
    await query(
      `INSERT INTO admin_users (email, name, password_hash, pass_enc, pass_plain)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email = email`,
      [ADMIN_DEFAULTS.email.toLowerCase(), ADMIN_DEFAULTS.name, passwordHash, passEnc, ADMIN_DEFAULTS.password]
    );
    console.log(`Seeded default admin user (${ADMIN_DEFAULTS.email}).`);
  }

  // 2. Media gallery
  const mediaMap = {};
  const existingMedia = await query('SELECT id, title, file_url, section_tag FROM media_gallery');
  if (existingMedia.rowCount === 0) {
    for (const asset of DEFAULT_MEDIA_ASSETS) {
      const info = assetFiles[asset.key];
      const res = await query(
        `INSERT INTO media_gallery (title, alt_text, section_tag, file_url, original_filename, mime_type, size_bytes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          asset.title,
          asset.alt,
          asset.tag,
          info.fileUrl,
          asset.destName,
          info.mimeType,
          info.sizeBytes,
        ]
      );
      mediaMap[asset.key] = { id: res.insertId, file_url: info.fileUrl };
    }
    console.log(`Seeded ${DEFAULT_MEDIA_ASSETS.length} initial gallery items.`);
  } else {
    for (const asset of DEFAULT_MEDIA_ASSETS) {
      const info = assetFiles[asset.key];
      const found = existingMedia.rows.find((row) => row.file_url === info.fileUrl);
      mediaMap[asset.key] = found || { id: null, file_url: info.fileUrl };
    }
  }

  // 3. Site sections (insert missing keys safely without overwriting edited sections)
  const initialSections = buildInitialSections(mediaMap);
  for (const [key, content] of Object.entries(initialSections)) {
    await query(
      `INSERT INTO site_sections (section_key, content)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE section_key = section_key`,
      [key, JSON.stringify(content)]
    );
  }

  // Replace the original placeholder contact details on databases seeded before the real ones were known.
  // Anything edited in the Admin portal no longer matches and is left alone.
  for (const [field, placeholder] of [
    ['phone', '+91 98765 43210'],
    ['email', 'info@sportsaal.com'],
  ]) {
    await query(
      `UPDATE site_sections SET content = JSON_SET(content, '$.${field}', ?)
       WHERE section_key = 'contact' AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.${field}')) = ?`,
      [initialSections.contact[field], placeholder]
    );
  }

  // 4. Services & 2 sample items per service
  const svcCount = await query('SELECT COUNT(*) AS cnt FROM services');
  if (svcCount.rows[0].cnt === 0) {
    const initialServices = buildInitialServices(mediaMap);
    for (const svc of initialServices) {
      const svcRes = await query(
        `INSERT INTO services
          (slug, title, tagline, category, short_description, card_image, card_media_id, hero_image, hero_media_id, is_featured_home, is_active, sort_order, display_config)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          svc.slug,
          svc.title,
          svc.tagline,
          svc.category,
          svc.short_description,
          svc.card_image,
          svc.card_media_id,
          svc.hero_image,
          svc.hero_media_id,
          svc.is_featured_home,
          true,
          svc.sort_order,
          JSON.stringify(svc.display_config),
        ]
      );

      const serviceId = svcRes.insertId;
      for (const item of svc.items) {
        await query(
          `INSERT INTO service_items
            (service_id, title, tag, price_label, description, highlights, image_url, media_id, cta_text, is_active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            serviceId,
            item.title,
            item.tag,
            item.price_label,
            item.description,
            JSON.stringify(item.highlights),
            item.image_url,
            item.media_id,
            item.cta_text,
            true,
            item.sort_order,
          ]
        );
      }
    }
    console.log(`Seeded ${initialServices.length} services with sample items.`);
  } else {
    const initialServices = buildInitialServices(mediaMap);
    for (const extraSlug of ['auction-service-management', 'sportsaal-score']) {
      const extraSvc = initialServices.find((s) => s.slug === extraSlug);
      if (extraSvc) {
        const exists = await query('SELECT id FROM services WHERE slug = ?', [extraSvc.slug]);
        if (exists.rowCount === 0) {
          await query(
            `INSERT INTO services
              (slug, title, tagline, category, short_description, card_image, card_media_id, hero_image, hero_media_id, is_featured_home, is_active, sort_order, display_config)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              extraSvc.slug,
              extraSvc.title,
              extraSvc.tagline,
              extraSvc.category,
              extraSvc.short_description,
              extraSvc.card_image,
              extraSvc.card_media_id,
              extraSvc.hero_image,
              extraSvc.hero_media_id,
              extraSvc.is_featured_home,
              true,
              extraSvc.sort_order,
              JSON.stringify(extraSvc.display_config),
            ]
          );
          console.log(`Seeded ${extraSvc.title} into services.`);
        }
      }
    }
  }

  // 5. Ensure auc_leagues.slug column exists & backfill any legacy rows
  try {
    const colCheck = await query("SHOW COLUMNS FROM auc_leagues LIKE 'slug'");
    if (colCheck.rowCount === 0) {
      await query('ALTER TABLE auc_leagues ADD COLUMN slug VARCHAR(80) NULL UNIQUE AFTER id');
    }
    const missingSlugs = await query('SELECT id, name FROM auc_leagues WHERE slug IS NULL OR slug = ""');
    for (const row of missingSlugs.rows) {
      const baseSlug =
        String(row.name || '')
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
          .slice(0, 68) || 'league';
      let candidate = baseSlug;
      let n = 2;
      while (true) {
        const dup = await query('SELECT id FROM auc_leagues WHERE slug = ? AND id <> ?', [
          candidate,
          row.id,
        ]);
        if (dup.rowCount === 0) break;
        candidate = `${baseSlug.slice(0, 64)}-${n++}`;
      }
      await query('UPDATE auc_leagues SET slug = ? WHERE id = ?', [candidate, row.id]);
    }
  } catch (err) {
    console.warn('Auction slug migration note:', err.message);
  }

  // 6. Auction owner password (from env if auc_owner has not been configured yet)
  if (AUCTION_OWNER_PASSWORD && AUCTION_OWNER_PASSWORD.length >= 8) {
    const ownerRes = await query('SELECT id FROM auc_owner WHERE id = 1');
    if (ownerRes.rowCount === 0) {
      const hash = await bcrypt.hash(AUCTION_OWNER_PASSWORD, 10);
      const passEnc = encryptPassword(AUCTION_OWNER_PASSWORD);
      await query('INSERT INTO auc_owner (id, pass_hash, pass_enc, pass_plain) VALUES (1, ?, ?, ?)', [
        hash,
        passEnc,
        AUCTION_OWNER_PASSWORD,
      ]);
      console.log('Seeded auction owner password from AUCTION_OWNER_PASSWORD.');
    }
  }

  // 7. Sportsaal Score initial admin & main stream
  await ensureScoreSeed();
}

export async function bootstrapDatabase() {
  await ensureDatabaseExists();
  await initSchema();
  await seedDatabaseIfNeeded();
}

// Allow running directly via `node server/seed.js`
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  bootstrapDatabase()
    .then(() => {
      console.log('MySQL database initialized & seeded successfully.');
      return pool.end();
    })
    .catch((err) => {
      console.error('Database bootstrap failed:', err.message);
      process.exit(1);
    });
}

