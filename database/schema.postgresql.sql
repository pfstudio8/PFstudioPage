-- ==============================================================================
-- PFstudio E-commerce — Esquema relacional para PostgreSQL 15+
-- Equivalente de producción del esquema SQLite utilizado localmente en server/db.mjs
-- Incluye las 16 tablas intervinientes con integridad referencial y soporte ACID.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS perfiles (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  es_sistema BOOLEAN NOT NULL DEFAULT FALSE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS modulos (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  ruta VARCHAR(120) NOT NULL UNIQUE,
  icono VARCHAR(60) NOT NULL DEFAULT 'layout-dashboard',
  orden INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS perfil_modulos (
  perfil_id INTEGER NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
  modulo_id INTEGER NOT NULL REFERENCES modulos(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (perfil_id, modulo_id)
);

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  whatsapp VARCHAR(30),
  password_hash TEXT NOT NULL,
  perfil_id INTEGER NOT NULL REFERENCES perfiles(id),
  email_verificado BOOLEAN NOT NULL DEFAULT FALSE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sesiones (
  id SERIAL PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  ip VARCHAR(64),
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_tokens (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('verificacion', 'recuperacion')),
  token_hash CHAR(64) NOT NULL UNIQUE,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id SERIAL PRIMARY KEY,
  para_email VARCHAR(160) NOT NULL,
  asunto VARCHAR(200) NOT NULL,
  cuerpo_texto TEXT NOT NULL,
  cuerpo_html TEXT NOT NULL,
  enlace_accion TEXT,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('verificacion', 'recuperacion', 'notificacion')),
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('enviado_smtp', 'simulado_local', 'error')),
  error_detalle TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS productos (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(160) NOT NULL UNIQUE,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  detalle TEXT NOT NULL DEFAULT '',
  spec VARCHAR(160) NOT NULL DEFAULT '',
  precio_base NUMERIC(12, 2) NOT NULL CHECK (precio_base >= 0),
  badge VARCHAR(60),
  imagen TEXT NOT NULL DEFAULT '/images/product-taza.jpg',
  alt TEXT NOT NULL DEFAULT '',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS producto_variantes (
  id SERIAL PRIMARY KEY,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  codigo VARCHAR(40) NOT NULL,
  label VARCHAR(120) NOT NULL,
  extra_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (producto_id, codigo)
);

CREATE TABLE IF NOT EXISTS metodos_pago (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  descuento_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 100),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS estados_pedido (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL UNIQUE,
  color CHAR(7) NOT NULL DEFAULT '#4F5567',
  orden INTEGER NOT NULL DEFAULT 0,
  es_final BOOLEAN NOT NULL DEFAULT FALSE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS pedidos (
  id SERIAL PRIMARY KEY,
  numero_pedido VARCHAR(40) NOT NULL UNIQUE,
  usuario_id INTEGER REFERENCES usuarios(id),
  cliente_nombre VARCHAR(120) NOT NULL,
  cliente_email VARCHAR(160) NOT NULL,
  cliente_telefono VARCHAR(30),
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id),
  estado_id INTEGER NOT NULL REFERENCES estados_pedido(id),
  design_status VARCHAR(20) NOT NULL DEFAULT 'ready' CHECK (design_status IN ('ready', 'need-help')),
  nota TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  descuento_mayorista_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  descuento_mayorista_monto NUMERIC(12, 2) NOT NULL DEFAULT 0,
  descuento_pago_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  descuento_pago_monto NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  stock_confirmado BOOLEAN NOT NULL DEFAULT TRUE,
  revertido BOOLEAN NOT NULL DEFAULT FALSE,
  revertido_at TIMESTAMPTZ,
  revertido_motivo TEXT,
  revertido_por_usuario_id INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pedido_items (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  variante_id INTEGER NOT NULL REFERENCES producto_variantes(id),
  producto_nombre VARCHAR(160) NOT NULL,
  variante_label VARCHAR(120) NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(12, 2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0)
);

CREATE TABLE IF NOT EXISTS transaccion_logs (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  accion VARCHAR(30) NOT NULL CHECK (accion IN ('CREACION_COMMIT', 'CREACION_ROLLBACK', 'CAMBIO_ESTADO', 'REVERSION_ROLLBACK')),
  detalle TEXT NOT NULL,
  metadata_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auditoria_usuarios (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  usuario_nombre VARCHAR(120),
  usuario_email VARCHAR(160),
  evento VARCHAR(40) NOT NULL,
  detalle TEXT NOT NULL,
  ip VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_perfil ON usuarios(perfil_id);
CREATE INDEX IF NOT EXISTS idx_usuarios_activo ON usuarios(activo);
CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sesiones_expires ON sesiones(expires_at);
CREATE INDEX IF NOT EXISTS idx_email_tokens_usuario ON email_tokens(usuario_id);
CREATE INDEX IF NOT EXISTS idx_email_tokens_expires ON email_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_productos_categoria ON productos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_variantes_producto ON producto_variantes(producto_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_usuario ON pedidos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_estado ON pedidos(estado_id);
CREATE INDEX IF NOT EXISTS idx_pedido_items_pedido ON pedido_items(pedido_id);
CREATE INDEX IF NOT EXISTS idx_transaccion_logs_pedido ON transaccion_logs(pedido_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuarios_created ON auditoria_usuarios(created_at);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuarios_evento ON auditoria_usuarios(evento);

COMMIT;
