-- Sportsaal 3.0 MySQL / MariaDB Schema
-- Designed for MySQL 8.0+ / MariaDB 10.4+ / Hostinger phpMyAdmin

CREATE TABLE IF NOT EXISTS admin_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  pass_enc TEXT NULL,
  pass_plain VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_gallery (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  alt_text VARCHAR(255) NOT NULL DEFAULT '',
  section_tag VARCHAR(100) NOT NULL DEFAULT 'general',
  file_url TEXT NOT NULL,
  original_filename VARCHAR(255) DEFAULT '',
  mime_type VARCHAR(80) DEFAULT 'image/webp',
  width INT DEFAULT 0,
  height INT DEFAULT 0,
  size_bytes INT DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_media_gallery_tag (section_tag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_sections (
  section_key VARCHAR(64) PRIMARY KEY,
  content JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) UNIQUE NOT NULL,
  title VARCHAR(180) NOT NULL,
  tagline VARCHAR(255) NOT NULL DEFAULT '',
  category VARCHAR(160) NOT NULL DEFAULT '',
  short_description TEXT NULL,
  card_image TEXT NULL,
  card_media_id INT NULL,
  hero_image TEXT NULL,
  hero_media_id INT NULL,
  is_featured_home BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  display_config JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_services_sort (sort_order, id),
  CONSTRAINT fk_services_card_media FOREIGN KEY (card_media_id) REFERENCES media_gallery(id) ON DELETE SET NULL,
  CONSTRAINT fk_services_hero_media FOREIGN KEY (hero_media_id) REFERENCES media_gallery(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  service_id INT NOT NULL,
  title VARCHAR(180) NOT NULL,
  tag VARCHAR(100) NOT NULL DEFAULT '',
  price_label VARCHAR(100) NOT NULL DEFAULT '',
  description TEXT NULL,
  highlights JSON NULL,
  image_url TEXT NULL,
  media_id INT NULL,
  cta_text VARCHAR(80) NOT NULL DEFAULT 'Inquire Now',
  display_config JSON NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_service_items_service (service_id, sort_order, id),
  CONSTRAINT fk_items_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_media FOREIGN KEY (media_id) REFERENCES media_gallery(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(60) NOT NULL DEFAULT '',
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'new',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_contact_inquiries_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================================
-- SportsaalBid Auction Service Management Tables
-- ==========================================================================

CREATE TABLE IF NOT EXISTS auc_leagues (
  id CHAR(36) PRIMARY KEY,
  slug VARCHAR(80) NULL UNIQUE,
  name VARCHAR(60) NOT NULL,
  settings JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_league_keys (
  league_id CHAR(36) PRIMARY KEY,
  admin_key CHAR(36) NOT NULL,
  org_key CHAR(36) NOT NULL,
  CONSTRAINT fk_auc_keys_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_teams (
  id CHAR(36) PRIMARY KEY,
  league_id CHAR(36) NOT NULL,
  name VARCHAR(40) NOT NULL,
  short VARCHAR(4) NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#c6f36b',
  shortcut_key VARCHAR(1) NULL,
  logo LONGTEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_auc_teams_key (league_id, shortcut_key),
  INDEX idx_auc_teams_league (league_id),
  CONSTRAINT fk_auc_teams_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_players (
  id CHAR(36) PRIMARY KEY,
  league_id CHAR(36) NOT NULL,
  no INT NOT NULL,
  name VARCHAR(60) NOT NULL,
  role VARCHAR(40) NOT NULL DEFAULT 'Batsman',
  bat VARCHAR(40) NULL,
  bowl VARCHAR(40) NULL,
  base INT NOT NULL DEFAULT 0,
  photo LONGTEXT NULL,
  stats JSON NOT NULL,
  history JSON NOT NULL,
  status ENUM('available','live','sold','unsold') NOT NULL DEFAULT 'available',
  price INT NOT NULL DEFAULT 0,
  team_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_auc_players_no (league_id, no),
  INDEX idx_auc_players_league (league_id),
  INDEX idx_auc_players_team (team_id),
  CONSTRAINT fk_auc_players_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE,
  CONSTRAINT fk_auc_players_team FOREIGN KEY (team_id) REFERENCES auc_teams(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_player_private (
  player_id CHAR(36) PRIMARY KEY,
  league_id CHAR(36) NOT NULL,
  phone VARCHAR(20) NULL,
  cricheroes TEXT NULL,
  UNIQUE KEY uq_auc_private_phone (league_id, phone),
  CONSTRAINT fk_auc_priv_player FOREIGN KEY (player_id) REFERENCES auc_players(id) ON DELETE CASCADE,
  CONSTRAINT fk_auc_priv_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_live (
  league_id CHAR(36) PRIMARY KEY,
  player_id CHAR(36) NULL,
  bid INT NOT NULL DEFAULT 0,
  log JSON NOT NULL,
  phase ENUM('idle','bidding','hammer','sold','unsold') NOT NULL DEFAULT 'idle',
  screen ENUM('live','balances','results') NOT NULL DEFAULT 'live',
  ends_at DATETIME(3) NULL,
  paused TINYINT(1) NOT NULL DEFAULT 0,
  remaining_ms INT NOT NULL DEFAULT 0,
  result JSON NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_auc_live_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE,
  CONSTRAINT fk_auc_live_player FOREIGN KEY (player_id) REFERENCES auc_players(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_owner (
  id INT PRIMARY KEY DEFAULT 1,
  pass_hash VARCHAR(255) NOT NULL,
  pass_enc TEXT NULL,
  pass_plain VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_owner_sessions (
  token CHAR(36) PRIMARY KEY,
  expires_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_accounts (
  league_id CHAR(36) PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  pass_hash VARCHAR(255) NOT NULL,
  pass_enc TEXT NULL,
  pass_plain VARCHAR(255) NULL,
  customer VARCHAR(80) NULL,
  phone VARCHAR(30) NULL,
  blocked TINYINT(1) NOT NULL DEFAULT 0,
  started_at DATETIME(3) NULL,
  first_ended_at DATETIME(3) NULL,
  extra_minutes INT NOT NULL DEFAULT 0,
  fails INT NOT NULL DEFAULT 0,
  locked_until DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_auc_acc_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auc_bid_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  league_id CHAR(36) NOT NULL,
  player_id CHAR(36) NOT NULL,
  action ENUM('bid','lower','sold','unsold','undo') NOT NULL DEFAULT 'bid',
  amount INT NOT NULL DEFAULT 0,
  team_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_auc_bid_hist_league_player (league_id, player_id, id),
  CONSTRAINT fk_auc_bh_league FOREIGN KEY (league_id) REFERENCES auc_leagues(id) ON DELETE CASCADE,
  CONSTRAINT fk_auc_bh_player FOREIGN KEY (player_id) REFERENCES auc_players(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================================================
-- Sportsaal Score (Live Cricket Scoring & OBS Overlays) Tables
-- ==========================================================================

CREATE TABLE IF NOT EXISTS score_accounts (
  id VARCHAR(32) PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  contact VARCHAR(80) NOT NULL DEFAULT '',
  is_admin TINYINT(1) NOT NULL DEFAULT 0,
  pass_hash VARCHAR(128) NOT NULL,
  pass_enc TEXT NULL,
  pass_plain VARCHAR(255) NULL,
  salt VARCHAR(64) NOT NULL,
  session_hash VARCHAR(128) NULL,
  session_at BIGINT NULL,
  first_login_at BIGINT NOT NULL DEFAULT 0,
  expires_at BIGINT NOT NULL DEFAULT 0,
  disabled TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  INDEX idx_score_acc_session (session_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS score_streams (
  k VARCHAR(32) PRIMARY KEY,
  owner_id VARCHAR(32) NOT NULL,
  name VARCHAR(40) NOT NULL DEFAULT 'Stream 1',
  is_first TINYINT(1) NOT NULL DEFAULT 0,
  match_ref VARCHAR(40) NOT NULL DEFAULT '',
  theme VARCHAR(24) NOT NULL DEFAULT 'sportsaal',
  layout VARCHAR(24) NOT NULL DEFAULT 'classic',
  secs INT NOT NULL DEFAULT 3,
  auto_fx TINYINT(1) NOT NULL DEFAULT 1,
  title VARCHAR(80) NOT NULL DEFAULT '',
  teams_json JSON NOT NULL,
  logo_a LONGTEXT NULL,
  logo_b LONGTEXT NULL,
  logo_brand LONGTEXT NULL,
  under_json JSON NOT NULL,
  panel VARCHAR(24) NOT NULL DEFAULT '',
  panel_seq INT NOT NULL DEFAULT 0,
  fx_json JSON NOT NULL,
  rev INT NOT NULL DEFAULT 0,
  soon TINYINT(1) NOT NULL DEFAULT 0,
  viewer_id VARCHAR(16) NULL UNIQUE,
  yt VARCHAR(16) NOT NULL DEFAULT '',
  delay_secs INT NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL DEFAULT 0,
  INDEX idx_score_streams_owner (owner_id),
  CONSTRAINT fk_score_stream_owner FOREIGN KEY (owner_id) REFERENCES score_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tournaments (T + 5 digits) a Score login makes. Public: anyone with the id can open its page.
CREATE TABLE IF NOT EXISTS score_tournaments (
  id VARCHAR(8) PRIMARY KEY,
  owner_id VARCHAR(32) NOT NULL,
  name VARCHAR(80) NOT NULL,
  place VARCHAR(80) NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  INDEX idx_score_tours_owner (owner_id),
  CONSTRAINT fk_score_tour_owner FOREIGN KEY (owner_id) REFERENCES score_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every match a Score login loads gets a public match id (M + 6 digits). src is the CricHeroes match
-- number or own:<id>. last_json keeps the last score read, for the tournament and search lists.
CREATE TABLE IF NOT EXISTS score_event_matches (
  id VARCHAR(8) PRIMARY KEY,
  owner_id VARCHAR(32) NOT NULL,
  src VARCHAR(40) NOT NULL,
  tid VARCHAR(8) NULL,
  yt VARCHAR(16) NOT NULL DEFAULT '',
  title VARCHAR(80) NOT NULL DEFAULT '',
  teams_json JSON NOT NULL,
  last_json JSON NULL,
  created_at BIGINT NOT NULL,
  UNIQUE KEY uq_score_event_owner_src (owner_id, src),
  INDEX idx_score_event_tid (tid),
  CONSTRAINT fk_score_event_owner FOREIGN KEY (owner_id) REFERENCES score_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_score_event_tour FOREIGN KEY (tid) REFERENCES score_tournaments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS score_own_matches (
  id VARCHAR(32) PRIMARY KEY,
  match_json LONGTEXT NOT NULL,
  updated_at BIGINT NOT NULL,
  INDEX idx_score_own_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

