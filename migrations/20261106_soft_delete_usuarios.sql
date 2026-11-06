ALTER TABLE usuarios
    ADD COLUMN eliminado_en DATETIME NULL DEFAULT NULL,
    ADD INDEX idx_usuarios_eliminado_en (eliminado_en);
