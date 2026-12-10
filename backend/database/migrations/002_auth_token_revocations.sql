CREATE TABLE auth_token_revocations (
  jti        CHAR(36)          NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (jti),
  KEY idx_auth_token_revocations_expires_at (expires_at)
) ENGINE=InnoDB;
