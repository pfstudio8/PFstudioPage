import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { hashPassword } from './crypto.mjs';
import { getEnvConfig } from './env.mjs';

// Parse PostgreSQL BIGINT (OID 20, e.g. COUNT(*)) and NUMERIC (OID 1700) as JS numbers
pg.types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
pg.types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS perfiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  es_sistema INTEGER NOT NULL DEFAULT 0 CHECK (es_sistema IN (0, 1)),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS modulos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  ruta TEXT NOT NULL UNIQUE,
  icono TEXT NOT NULL DEFAULT 'layout-dashboard',
  orden INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS perfil_modulos (
  perfil_id INTEGER NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
  modulo_id INTEGER NOT NULL REFERENCES modulos(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (perfil_id, modulo_id)
);

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  whatsapp TEXT,
  password_hash TEXT NOT NULL,
  perfil_id INTEGER NOT NULL REFERENCES perfiles(id),
  email_verificado INTEGER NOT NULL DEFAULT 0 CHECK (email_verificado IN (0, 1)),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sesiones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  ip TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('verificacion', 'recuperacion')),
  token_hash TEXT NOT NULL UNIQUE,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  para_email TEXT NOT NULL,
  asunto TEXT NOT NULL,
  cuerpo_texto TEXT NOT NULL,
  cuerpo_html TEXT NOT NULL,
  enlace_accion TEXT,
  tipo TEXT NOT NULL CHECK (tipo IN ('verificacion', 'recuperacion', 'notificacion')),
  estado TEXT NOT NULL CHECK (estado IN ('enviado_smtp', 'simulado_local', 'error')),
  error_detalle TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  detalle TEXT NOT NULL DEFAULT '',
  spec TEXT NOT NULL DEFAULT '',
  precio_base REAL NOT NULL CHECK (precio_base >= 0),
  descuento_pct REAL NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 99),
  badge TEXT,
  imagen TEXT NOT NULL DEFAULT '/images/product-taza.jpg',
  alt TEXT NOT NULL DEFAULT '',
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS producto_variantes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  label TEXT NOT NULL,
  extra_price REAL NOT NULL DEFAULT 0 CHECK (extra_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  UNIQUE (producto_id, codigo)
);

CREATE TABLE IF NOT EXISTS metodos_pago (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL DEFAULT '',
  descuento_pct REAL NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 100),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS estados_pedido (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#4F5567',
  orden INTEGER NOT NULL DEFAULT 0,
  es_final INTEGER NOT NULL DEFAULT 0 CHECK (es_final IN (0, 1)),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  numero_pedido TEXT NOT NULL UNIQUE,
  usuario_id INTEGER REFERENCES usuarios(id),
  cliente_nombre TEXT NOT NULL,
  cliente_email TEXT NOT NULL,
  cliente_telefono TEXT,
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id),
  estado_id INTEGER NOT NULL REFERENCES estados_pedido(id),
  design_status TEXT NOT NULL DEFAULT 'ready' CHECK (design_status IN ('ready', 'need-help')),
  nota TEXT NOT NULL DEFAULT '',
  subtotal REAL NOT NULL DEFAULT 0,
  descuento_mayorista_pct REAL NOT NULL DEFAULT 0,
  descuento_mayorista_monto REAL NOT NULL DEFAULT 0,
  descuento_pago_pct REAL NOT NULL DEFAULT 0,
  descuento_pago_monto REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  stock_confirmado INTEGER NOT NULL DEFAULT 1 CHECK (stock_confirmado IN (0, 1)),
  revertido INTEGER NOT NULL DEFAULT 0 CHECK (revertido IN (0, 1)),
  revertido_at TEXT,
  revertido_motivo TEXT,
  revertido_por_usuario_id INTEGER REFERENCES usuarios(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pedido_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  variante_id INTEGER NOT NULL REFERENCES producto_variantes(id),
  producto_nombre TEXT NOT NULL,
  variante_label TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario REAL NOT NULL CHECK (precio_unitario >= 0),
  subtotal REAL NOT NULL CHECK (subtotal >= 0)
);

CREATE TABLE IF NOT EXISTS transaccion_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  accion TEXT NOT NULL CHECK (accion IN ('CREACION_COMMIT', 'CREACION_ROLLBACK', 'CAMBIO_ESTADO', 'REVERSION_ROLLBACK')),
  detalle TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
`;

const POSTGRES_SCHEMA_SQL = `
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
  descuento_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 99),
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
`;

const SEED_MODULES = [
  {
    codigo: 'dashboard',
    nombre: 'Panel General',
    descripcion: 'Resumen operativo, métricas del catálogo y actividad reciente.',
    ruta: '/panel',
    icono: 'layout-dashboard',
    orden: 1,
  },
  {
    codigo: 'usuarios',
    nombre: 'ABM de Usuarios',
    descripcion: 'Alta, modificación, asignación de perfiles y baja lógica de usuarios.',
    ruta: '/panel/usuarios',
    icono: 'users',
    orden: 2,
  },
  {
    codigo: 'perfiles',
    nombre: 'Perfiles y Módulos',
    descripcion: 'Gestión de perfiles de acceso y asignación de módulos permitidos.',
    ruta: '/panel/perfiles',
    icono: 'shield-check',
    orden: 3,
  },
  {
    codigo: 'tablas_maestras',
    nombre: 'Tablas Maestras',
    descripcion: 'ABM de categorías, productos, variantes con stock, métodos de pago y estados.',
    ruta: '/panel/maestros',
    icono: 'database',
    orden: 4,
  },
  {
    codigo: 'transacciones',
    nombre: 'Transacciones y Rollback',
    descripcion: 'Gestión integral de pedidos con control transaccional de stock y reversión.',
    ruta: '/panel/transacciones',
    icono: 'receipt',
    orden: 5,
  },
  {
    codigo: 'mis_pedidos',
    nombre: 'Mis Pedidos',
    descripcion: 'Historial personal de pedidos, creación y cancelación con rollback.',
    ruta: '/panel/mis-pedidos',
    icono: 'shopping-bag',
    orden: 6,
  },
];

const SEED_PROFILES = [
  {
    codigo: 'admin',
    nombre: 'Administrador',
    descripcion: 'Acceso total y exclusivo del único administrador del sistema.',
    es_sistema: true,
    modulos: ['dashboard', 'usuarios', 'perfiles', 'tablas_maestras', 'transacciones', 'mis_pedidos'],
  },
  {
    codigo: 'cliente',
    nombre: 'Cliente',
    descripcion: 'Cuenta estándar de cliente en la tienda pública (sin acceso al panel administrativo).',
    es_sistema: true,
    modulos: [],
  },
];

const SEED_CATEGORIES = [
  { codigo: 'polimero', nombre: 'Polímero', descripcion: 'Tazas, mates, platos y piezas de polímero irrompible sublimables.' },
  { codigo: 'vinilo', nombre: 'Vinilo', descripcion: 'Stickers, vinilos decorativos, calcos y rótulos impresos a medida.' },
  { codigo: 'vasos-tazas', nombre: 'Vasos & Tazas', descripcion: 'Tazas cerámicas AAA, chopps esmerilados, vasos térmicos y mates.' },
  { codigo: 'textil', nombre: 'Textil', descripcion: 'Remeras, buzos de frisa, camisetas Dry-Fit, gorras y tote bags.' },
  { codigo: 'aluminio', nombre: 'Aluminio', descripcion: 'Botellas térmicas, cantimploras, chapas y piezas de aluminio.' },
  { codigo: 'carton', nombre: 'Cartón', descripcion: 'Cajas personalizadas, packaging para regalos, tarjetas y kits.' },
  { codigo: 'friselina', nombre: 'Friselina', descripcion: 'Bolsas ecológicas de friselina personalizadas para marcas y eventos.' },
];

const SEED_PRODUCTS = [
  {
    codigo: 'taza',
    nombre: 'Taza cerámica AAA',
    categoria: 'vasos-tazas',
    detalle: 'Brillo espejo y colores vibrantes. Ideal para regalos o escritorios.',
    spec: '325 ml · Apta microondas',
    precioBase: 8500,
    badge: 'Más pedido',
    imagen: '/images/product-taza.jpg',
    alt: 'Taza de cerámica blanca AAA sublimada con diseño geométrico CMYK a todo color',
    variantes: [
      { codigo: 'comun', label: 'Blanca', extraPrice: 0, stock: 60 },
      { codigo: 'interior-color', label: 'Interior color', extraPrice: 900, stock: 40 },
      { codigo: 'magica', label: 'Mágica negra', extraPrice: 2000, stock: 25 },
    ],
  },
  {
    codigo: 'botella',
    nombre: 'Botella térmica 500ml',
    categoria: 'aluminio',
    detalle: 'Acero inoxidable doble pared que mantiene frío y calor por horas.',
    spec: 'Acero 304 · Doble pared',
    precioBase: 14500,
    badge: 'Nuevo',
    imagen: '/images/product-botella.jpg',
    alt: 'Botella térmica blanca mate sublimada con ilustración minimalista',
    variantes: [
      { codigo: 'blanca', label: 'Blanca mate', extraPrice: 0, stock: 35 },
      { codigo: 'plateada', label: 'Plateada', extraPrice: 0, stock: 30 },
      { codigo: 'deportiva', label: 'Tapa deportiva', extraPrice: 1200, stock: 20 },
    ],
  },
  {
    codigo: 'mousepad',
    nombre: 'Mouse pad HD',
    categoria: 'polimero',
    detalle: 'Superficie de tela microtejida de alta precisión y base antideslizante.',
    spec: 'Neoprene 3 mm · Full color',
    precioBase: 7200,
    badge: null,
    imagen: '/images/product-mousepad.jpg',
    alt: 'Mouse pad rectangular sublimado con ondas cyan, magenta y amarillo',
    variantes: [
      { codigo: 'clasico', label: 'Clásico 22×18 cm', extraPrice: 0, stock: 50 },
      { codigo: 'gamer-xl', label: 'Gamer XL 70×30 cm', extraPrice: 5500, stock: 20 },
    ],
  },
  {
    codigo: 'remera',
    nombre: 'Remera unisex premium',
    categoria: 'textil',
    detalle: 'Tacto suave que no se cuartea ni destiñe con los lavados.',
    spec: 'Modal / Spun · Tintas HD',
    precioBase: 18900,
    badge: 'Top ventas',
    imagen: '/images/product-remera.jpg',
    alt: 'Remera blanca sublimada con estampa gráfica moderna CMYK',
    variantes: [
      { codigo: 'talle-s', label: 'Talle S', extraPrice: 0, stock: 30 },
      { codigo: 'talle-m', label: 'Talle M', extraPrice: 0, stock: 45 },
      { codigo: 'talle-l', label: 'Talle L', extraPrice: 0, stock: 45 },
      { codigo: 'talle-xl', label: 'Talle XL', extraPrice: 0, stock: 30 },
      { codigo: 'talle-xxl', label: 'Talle XXL', extraPrice: 0, stock: 20 },
    ],
  },
  {
    codigo: 'buzo',
    nombre: 'Buzo canguro frisa',
    categoria: 'textil',
    detalle: 'Abrigo cómodo con estampa de gran formato en frente o espalda.',
    spec: 'Frisa invisible · Unisex',
    precioBase: 36500,
    badge: null,
    imagen: '/images/product-buzo.jpg',
    alt: 'Buzo canguro gris melange sublimado con arte tipográfico moderno',
    variantes: [
      { codigo: 'talle-s', label: 'Talle S', extraPrice: 0, stock: 15 },
      { codigo: 'talle-m', label: 'Talle M', extraPrice: 0, stock: 25 },
      { codigo: 'talle-l', label: 'Talle L', extraPrice: 0, stock: 25 },
      { codigo: 'talle-xl', label: 'Talle XL', extraPrice: 0, stock: 15 },
    ],
  },
  {
    codigo: 'deportiva',
    nombre: 'Camiseta deportiva Dry-Fit',
    categoria: 'textil',
    detalle: 'Tela respirable de secado rápido ideal para equipos, clubes y maratones.',
    spec: 'Set deportivo · Full print',
    precioBase: 21500,
    badge: 'Equipos',
    imagen: '/images/product-deportiva.jpg',
    alt: 'Camiseta deportiva Dry-Fit sublimada full print con trazos dinámicos',
    variantes: [
      { codigo: 'talle-s', label: 'Talle S', extraPrice: 0, stock: 30 },
      { codigo: 'talle-m', label: 'Talle M', extraPrice: 0, stock: 40 },
      { codigo: 'talle-l', label: 'Talle L', extraPrice: 0, stock: 40 },
      { codigo: 'talle-xl', label: 'Talle XL', extraPrice: 0, stock: 30 },
    ],
  },
  {
    codigo: 'gorra',
    nombre: 'Gorra trucker personalizada',
    categoria: 'textil',
    detalle: 'Frente blanco de alta definición con red trasera y ajuste regulable.',
    spec: 'Talle único · Regulable',
    precioBase: 9800,
    badge: null,
    imagen: '/images/product-gorra.jpg',
    alt: 'Gorra trucker negra y blanca con logo geométrico sublimado',
    variantes: [
      { codigo: 'negra', label: 'Negra / Blanca', extraPrice: 0, stock: 50 },
      { codigo: 'azul', label: 'Azul / Blanca', extraPrice: 0, stock: 35 },
      { codigo: 'roja', label: 'Roja / Blanca', extraPrice: 0, stock: 30 },
    ],
  },
  {
    codigo: 'totebag',
    nombre: 'Tote bag lienzo',
    categoria: 'textil',
    detalle: 'Bolsa reutilizable resistente con manijas reforzadas. Ideal eventos y ferias.',
    spec: '38×42 cm · Lienzo grueso',
    precioBase: 11200,
    badge: 'Eco',
    imagen: '/images/product-totebag.jpg',
    alt: 'Tote bag de lienzo natural sublimada con ilustración botánica colorida',
    variantes: [
      { codigo: 'natural', label: 'Natural', extraPrice: 0, stock: 60 },
      { codigo: 'blanca', label: 'Blanca', extraPrice: 0, stock: 45 },
    ],
  },
  {
    codigo: 'chopp',
    nombre: 'Chopp cervecero esmerilado',
    categoria: 'vasos-tazas',
    detalle: 'Vidrio grueso de 500 ml con terminación mate translúcida ultra duradera.',
    spec: '500 ml · Vidrio grueso',
    precioBase: 13800,
    badge: 'Regalo',
    imagen: '/images/product-chopp.jpg',
    alt: 'Chopp cervecero de vidrio esmerilado sublimado con escudo personalizado',
    variantes: [
      { codigo: 'esmerilado', label: 'Esmerilado', extraPrice: 0, stock: 40 },
      { codigo: 'transparente', label: 'Transparente', extraPrice: 0, stock: 35 },
    ],
  },
];

const SEED_PAYMENT_METHODS = [
  {
    codigo: 'transferencia',
    nombre: 'Transferencia bancaria',
    descripcion: 'Acreditación inmediata por CBU o Alias.',
    descuento_pct: 0,
  },
  {
    codigo: 'mercadopago',
    nombre: 'Mercado Pago / Tarjetas',
    descripcion: 'Tarjetas de débito, crédito y dinero en cuenta.',
    descuento_pct: 0,
  },
  {
    codigo: 'efectivo',
    nombre: 'Efectivo al retirar',
    descripcion: 'Pago presencial en el taller al retirar el pedido.',
    descuento_pct: 0,
  },
  { codigo: 'a_coordinar', nombre: 'A coordinar por WhatsApp', descripcion: 'Pago a convenir con el taller.', descuento_pct: 0 },
];

const SEED_ORDER_STATUSES = [
  { codigo: 'pendiente', nombre: 'Pendiente', color: '#D97706', orden: 1, es_final: false },
  { codigo: 'en_produccion', nombre: 'En producción', color: '#0284C7', orden: 2, es_final: false },
  { codigo: 'listo_retiro', nombre: 'Listo para entregar', color: '#7C3AED', orden: 3, es_final: false },
  { codigo: 'entregado', nombre: 'Entregado', color: '#15803D', orden: 4, es_final: true },
  { codigo: 'revertido', nombre: 'Revertido (Rollback)', color: '#BA1A1A', orden: 99, es_final: true },
];

// ============================================================================
// SQL Dialect Translator (SQLite-style ? -> PostgreSQL $1, NOW(), ON CONFLICT)
// ============================================================================

export function translateSqlForPg(sql, { returningId = false } = {}) {
  let out = '';
  let inSingleQuote = false;
  let paramIndex = 1;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += sql[i + 1];
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${paramIndex++}`;
    } else {
      out += ch;
    }
  }

  // datetime('now') -> NOW()
  out = out.replace(/datetime\s*\(\s*'now'\s*\)/gi, 'NOW()');

  // INSERT OR IGNORE INTO ... -> INSERT INTO ... ON CONFLICT DO NOTHING
  const isInsertOrIgnore = /^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(out);
  if (isInsertOrIgnore) {
    out = out.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i, 'INSERT INTO');
    if (!/\bON\s+CONFLICT\b/i.test(out)) {
      out = `${out.replace(/;\s*$/, '')} ON CONFLICT DO NOTHING`;
    }
  }

  // Append RETURNING id on standard INSERT INTO statements when requested
  if (
    returningId &&
    /^\s*INSERT\s+INTO\b/i.test(out) &&
    !/\bON\s+CONFLICT\b/i.test(out) &&
    !/\bRETURNING\b/i.test(out) &&
    !/^\s*INSERT\s+INTO\s+perfil_modulos\b/i.test(out)
  ) {
    out = `${out.replace(/;\s*$/, '')} RETURNING id`;
  }

  return out;
}

function normalizeSqliteParams(params) {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p === undefined) return null;
    return p;
  });
}

function normalizePgParams(params) {
  return params.map((p) => (p === undefined ? null : p));
}

// ============================================================================
// Engine Wrappers (Unified Async Interface)
// ============================================================================

let savepointSeq = 0;

function wrapSqliteDb(rawDb) {
  let txQueue = Promise.resolve();

  const adapter = {
    engine: 'sqlite',
    raw: rawDb,
    _isSqliteTx: false,
    _acquireTxLock() {
      let release;
      const next = new Promise((resolve) => {
        release = resolve;
      });
      const prev = txQueue;
      txQueue = txQueue.then(() => next);
      return prev.then(() => release);
    },
    prepare(sql) {
      return rawDb.prepare(sql);
    },
    async get(sql, params = []) {
      return rawDb.prepare(sql).get(...normalizeSqliteParams(params));
    },
    async all(sql, params = []) {
      return rawDb.prepare(sql).all(...normalizeSqliteParams(params));
    },
    async run(sql, params = []) {
      const info = rawDb.prepare(sql).run(...normalizeSqliteParams(params));
      return {
        lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : null,
        changes: Number(info.changes ?? 0),
      };
    },
    async close() {
      rawDb.close();
    },
  };
  return adapter;
}

function createPgExecutor(queryable, pool, txDepth = 0) {
  return {
    engine: 'postgresql',
    pool,
    _client: txDepth > 0 ? queryable : null,
    _txDepth: txDepth,
    async get(sql, params = []) {
      const pgSql = translateSqlForPg(sql);
      const res = await queryable.query(pgSql, normalizePgParams(params));
      return res.rows[0];
    },
    async all(sql, params = []) {
      const pgSql = translateSqlForPg(sql);
      const res = await queryable.query(pgSql, normalizePgParams(params));
      return res.rows;
    },
    async run(sql, params = []) {
      const pgSql = translateSqlForPg(sql, { returningId: true });
      const res = await queryable.query(pgSql, normalizePgParams(params));
      return {
        lastInsertRowid: res.rows?.[0]?.id !== undefined ? Number(res.rows[0].id) : null,
        changes: Number(res.rowCount ?? 0),
      };
    },
    async exec(sql) {
      await queryable.query(sql);
    },
    async close() {
      if (txDepth === 0 && pool) {
        await pool.end();
      }
    },
  };
}

export async function runInTransaction(db, fn) {
  if (db.engine === 'postgresql') {
    if (db._txDepth > 0 && db._client) {
      const sp = `sp_${++savepointSeq}`;
      await db._client.query(`SAVEPOINT ${sp}`);
      try {
        const result = await fn(db);
        await db._client.query(`RELEASE SAVEPOINT ${sp}`);
        return result;
      } catch (err) {
        try {
          await db._client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
        } catch {
          // Ignore rollback failure
        }
        throw err;
      }
    }

    const client = await db.pool.connect();
    const tx = createPgExecutor(client, db.pool, 1);
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Already rolled back
      }
      throw err;
    } finally {
      client.release();
    }
  }

  // SQLite path: genuine nested calls receive a tx-scoped handle (_isSqliteTx: true);
  // concurrent top-level calls serialize through an async FIFO mutex so independent
  // requests never collide into shared SAVEPOINTs.
  if (db._isSqliteTx) {
    const sp = `sp_${++savepointSeq}`;
    db.raw.exec(`SAVEPOINT ${sp}`);
    try {
      const result = await fn(db);
      db.raw.exec(`RELEASE SAVEPOINT ${sp}`);
      return result;
    } catch (err) {
      try {
        db.raw.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
        db.raw.exec(`RELEASE SAVEPOINT ${sp}`);
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  const releaseLock = await db._acquireTxLock();
  const tx = Object.create(db);
  tx._isSqliteTx = true;
  db.raw.exec('BEGIN IMMEDIATE');
  try {
    const result = await fn(tx);
    db.raw.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.raw.exec('ROLLBACK');
    } catch {
      // Already rolled back
    }
    throw err;
  } finally {
    releaseLock();
  }
}

// ============================================================================
// Database Seeding (Engine-Agnostic)
// ============================================================================

async function seedDatabase(db, config) {
  const initialAdminPasswordHash = await hashPassword(config.adminSeed.password);
  await runInTransaction(db, async (tx) => {
    // 1. Modules
    for (const m of SEED_MODULES) {
      await tx.run(
        `INSERT OR IGNORE INTO modulos (codigo, nombre, descripcion, ruta, icono, orden)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [m.codigo, m.nombre, m.descripcion, m.ruta, m.icono, m.orden],
      );
    }

    // 2. Profiles & profile_modules (strict two-role system: admin + cliente)
    for (const p of SEED_PROFILES) {
      await tx.run(
        `INSERT OR IGNORE INTO perfiles (codigo, nombre, descripcion, es_sistema)
         VALUES (?, ?, ?, ?)`,
        [p.codigo, p.nombre, p.descripcion, p.es_sistema],
      );
      await tx.run(
        'UPDATE perfiles SET es_sistema = TRUE, activo = TRUE, deleted_at = NULL WHERE codigo = ?',
        [p.codigo],
      );
      const profileRow = await tx.get('SELECT id FROM perfiles WHERE codigo = ?', [p.codigo]);
      const countRow = profileRow
        ? await tx.get('SELECT COUNT(*) AS c FROM perfil_modulos WHERE perfil_id = ?', [profileRow.id])
        : null;
      if (profileRow && (p.codigo === 'admin' || Number(countRow?.c || 0) === 0)) {
        for (const modCode of p.modulos) {
          const modRow = await tx.get('SELECT id FROM modulos WHERE codigo = ?', [modCode]);
          if (modRow) {
            await tx.run(
              'INSERT OR IGNORE INTO perfil_modulos (perfil_id, modulo_id) VALUES (?, ?)',
              [profileRow.id, modRow.id],
            );
          }
        }
      }
    }

    // Deactivate any legacy profiles outside the strict model ('admin', 'cliente')
    await tx.run(
      "UPDATE perfiles SET activo = FALSE, deleted_at = COALESCE(deleted_at, datetime('now')) WHERE codigo NOT IN ('admin', 'cliente') AND activo = TRUE",
    );

    // Customers are NOT a panel role: always strip any legacy panel modules from 'cliente'
    const clientProfile = await tx.get('SELECT id FROM perfiles WHERE codigo = ?', ['cliente']);
    if (clientProfile) {
      await tx.run('DELETE FROM perfil_modulos WHERE perfil_id = ?', [clientProfile.id]);
    }

    // 3. Initial Admin user (seeded ONLY when usuarios table is empty, bound to SOLE_ADMIN_EMAIL)
    const adminProfile = await tx.get('SELECT id FROM perfiles WHERE codigo = ?', ['admin']);
    const userCount = Number((await tx.get('SELECT COUNT(*) AS c FROM usuarios'))?.c || 0);
    if (userCount === 0 && adminProfile) {
      await tx.run(
        `INSERT INTO usuarios (nombre, email, whatsapp, password_hash, perfil_id, email_verificado, activo)
         VALUES (?, ?, ?, ?, ?, TRUE, TRUE)`,
        [
          config.adminSeed.name,
          config.adminSeed.email,
          '+54 9 11 4567-8900',
          initialAdminPasswordHash,
          adminProfile.id,
        ],
      );
    } else if (adminProfile) {
      const soleAdminLower = config.soleAdminEmail.toLowerCase();
      // Ensure the sole admin account always holds the admin profile on migrated databases
      await tx.run(
        `UPDATE usuarios
         SET perfil_id = ?, activo = TRUE, deleted_at = NULL, updated_at = datetime('now')
         WHERE lower(email) = ? AND (perfil_id <> ? OR activo = FALSE OR deleted_at IS NOT NULL)`,
        [adminProfile.id, soleAdminLower, adminProfile.id],
      );
      // Demote any legacy admin accounts outside SOLE_ADMIN_EMAIL to cliente
      if (clientProfile) {
        await tx.run(
          `UPDATE usuarios
           SET perfil_id = ?, updated_at = datetime('now')
           WHERE perfil_id = ? AND lower(email) <> ?`,
          [clientProfile.id, adminProfile.id, soleAdminLower],
        );
      }
    }

    // 4. Master table: Categories (7 material lines)
    for (const c of SEED_CATEGORIES) {
      await tx.run(
        `INSERT OR IGNORE INTO categorias (codigo, nombre, descripcion)
         VALUES (?, ?, ?)`,
        [c.codigo, c.nombre, c.descripcion],
      );
    }

    // Reassign legacy seeded products from old 3-category seed to the 7 material categories
    const legacyCategoryCodes = ['hogar', 'indumentaria', 'accesorios'];
    const legacyRows = await tx.all(
      "SELECT id, codigo FROM categorias WHERE codigo IN ('hogar', 'indumentaria', 'accesorios')",
    );
    if (legacyRows.length > 0) {
      const legacyIds = new Set(legacyRows.map((r) => Number(r.id)));
      for (const p of SEED_PRODUCTS) {
        const targetCat = await tx.get('SELECT id FROM categorias WHERE codigo = ?', [p.categoria]);
        const existingProd = await tx.get(
          'SELECT id, categoria_id FROM productos WHERE codigo = ?',
          [p.codigo],
        );
        if (targetCat && existingProd && legacyIds.has(Number(existingProd.categoria_id))) {
          await tx.run(
            "UPDATE productos SET categoria_id = ?, updated_at = datetime('now') WHERE id = ?",
            [targetCat.id, existingProd.id],
          );
        }
      }
      // Soft-deactivate old legacy categories only if no active product still uses them
      for (const legacyCode of legacyCategoryCodes) {
        const legacyCat = legacyRows.find((r) => r.codigo === legacyCode);
        if (!legacyCat) continue;
        const usedRow = await tx.get(
          'SELECT COUNT(*) AS c FROM productos WHERE categoria_id = ? AND activo = TRUE AND deleted_at IS NULL',
          [legacyCat.id],
        );
        if (Number(usedRow?.c || 0) === 0) {
          await tx.run(
            "UPDATE categorias SET activo = FALSE, deleted_at = COALESCE(deleted_at, datetime('now')) WHERE id = ? AND activo = TRUE",
            [legacyCat.id],
          );
        }
      }
    }

    // 5. Master table: Products & Variants (only if productos is empty)
    const prodCount = Number((await tx.get('SELECT COUNT(*) AS c FROM productos'))?.c || 0);
    if (prodCount === 0) {
      for (const p of SEED_PRODUCTS) {
        const cat = await tx.get('SELECT id FROM categorias WHERE codigo = ?', [p.categoria]);
        const res = await tx.run(
          `INSERT INTO productos (codigo, nombre, categoria_id, detalle, spec, precio_base, badge, imagen, alt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [p.codigo, p.nombre, cat.id, p.detalle, p.spec, p.precioBase, p.badge, p.imagen, p.alt],
        );
        const prodId = Number(res.lastInsertRowid);
        for (const v of p.variantes) {
          await tx.run(
            `INSERT INTO producto_variantes (producto_id, codigo, label, extra_price, stock)
             VALUES (?, ?, ?, ?, ?)`,
            [prodId, v.codigo, v.label, v.extraPrice, v.stock],
          );
        }
      }
    }

    // 6. Master table: Payment methods
    for (const pm of SEED_PAYMENT_METHODS) {
      await tx.run(
        `INSERT OR IGNORE INTO metodos_pago (codigo, nombre, descripcion, descuento_pct)
         VALUES (?, ?, ?, ?)`,
        [pm.codigo, pm.nombre, pm.descripcion, pm.descuento_pct],
      );
    }

    // 7. Master table: Order statuses
    for (const st of SEED_ORDER_STATUSES) {
      await tx.run(
        `INSERT OR IGNORE INTO estados_pedido (codigo, nombre, color, orden, es_final)
         VALUES (?, ?, ?, ?, ?)`,
        [st.codigo, st.nombre, st.color, st.orden, st.es_final],
      );
    }
  });
}

// ============================================================================
// Database Factory & Shared Pool Cache
// ============================================================================

export async function createDatabase(databasePath, envOverrides = {}) {
  const config = getEnvConfig(envOverrides);
  const resolvedPath =
    databasePath === ':memory:'
      ? ':memory:'
      : path.resolve(process.cwd(), databasePath || config.databasePath);

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const rawDb = new DatabaseSync(resolvedPath);
  rawDb.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    rawDb.exec('PRAGMA journal_mode = WAL;');
    rawDb.exec('PRAGMA busy_timeout = 5000;');
  }
  rawDb.exec(SQLITE_SCHEMA_SQL);
  // Safe additive migration for existing SQLite databases missing failed_attempts
  const tokenCols = rawDb.prepare('PRAGMA table_info(email_tokens)').all();
  if (!tokenCols.some((c) => c.name === 'failed_attempts')) {
    rawDb.exec('ALTER TABLE email_tokens ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;');
  }
  const productCols = rawDb.prepare('PRAGMA table_info(productos)').all();
  if (!productCols.some((c) => c.name === 'descuento_pct')) {
    rawDb.exec(
      'ALTER TABLE productos ADD COLUMN descuento_pct REAL NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 99);',
    );
  }

  if (!rawDb.prepare('PRAGMA table_info(pedidos)').all().some(c => c.name === 'stock_confirmado')) {
    rawDb.exec('ALTER TABLE pedidos ADD COLUMN stock_confirmado INTEGER NOT NULL DEFAULT 1 CHECK (stock_confirmado IN (0, 1));');
  }
  const db = wrapSqliteDb(rawDb);
  await seedDatabase(db, config);
  return db;
}

async function createPostgresDatabase(databaseUrl, envOverrides = {}) {
  const config = getEnvConfig(envOverrides);
  const url = (databaseUrl || config.databaseUrl || '').trim();
  if (!url) {
    throw new Error('DATABASE_URL no está configurado para PostgreSQL.');
  }

  const needsCloudSsl =
    config.databaseSsl ||
    /supabase\.(co|com)|neon\.tech|sslmode=require/i.test(url);

  const poolOptions = {
    connectionString: url,
    max: needsCloudSsl ? 10 : 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  };
  if (needsCloudSsl) {
    poolOptions.ssl = { rejectUnauthorized: config.databaseRejectUnauthorized };
  }

  const pool = new pg.Pool(poolOptions);
  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err);
  });

  const db = createPgExecutor(pool, pool, 0);
  try {
    await db.exec(POSTGRES_SCHEMA_SQL);
    await db.exec(
      'ALTER TABLE email_tokens ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0;',
    );
    await db.exec(
      'ALTER TABLE productos ADD COLUMN IF NOT EXISTS descuento_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (descuento_pct >= 0 AND descuento_pct <= 99);',
    );
    await db.exec('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS stock_confirmado BOOLEAN NOT NULL DEFAULT TRUE;');
    await seedDatabase(db, config);
    return db;
  } catch (err) {
    await pool.end().catch(() => {});
    throw err;
  }
}

const sharedPromises = new Map();

export function getSharedDatabase(envOverrides = {}) {
  const config = getEnvConfig(envOverrides);
  const usePostgres = Boolean(config.databaseUrl);
  const key = usePostgres
    ? `pg:${config.databaseUrl}:${config.databaseSsl}`
    : `sqlite:${path.resolve(process.cwd(), config.databasePath)}`;

  if (!sharedPromises.has(key)) {
    const initPromise = usePostgres
      ? createPostgresDatabase(config.databaseUrl, envOverrides)
      : createDatabase(config.databasePath, envOverrides);

    sharedPromises.set(
      key,
      initPromise.catch((err) => {
        sharedPromises.delete(key);
        throw err;
      }),
    );
  }

  return sharedPromises.get(key);
}
