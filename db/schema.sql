CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('ingreso','egreso')),
  budget_cents BIGINT CHECK (budget_cents IS NULL OR budget_cents > 0),
  is_savings BOOLEAN NOT NULL DEFAULT FALSE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (type, name)
);
CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('ingreso','egreso')),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  concept TEXT NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  note TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT 'planificado',
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','voz','texto','boleta','excel')),
  batch_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Las etiquetas ya no son fijas: el usuario puede crear las suyas (bases ya existentes)
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_tag_check;
CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions (date DESC, id DESC);
CREATE INDEX IF NOT EXISTS transactions_batch_idx ON transactions (batch_id);
CREATE TABLE IF NOT EXISTS goals (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  target_cents BIGINT NOT NULL CHECK (target_cents > 0),
  target_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE goals ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'ahorro' CHECK (kind IN ('ahorro','inversion','prestamo','otro'));
ALTER TABLE goals ALTER COLUMN target_cents DROP NOT NULL;
CREATE TABLE IF NOT EXISTS contributions (
  id SERIAL PRIMARY KEY,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents <> 0)
);
CREATE TABLE IF NOT EXISTS recurring (
  id SERIAL PRIMARY KEY,
  concept TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS login_failures (
  ip TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Categorías iniciales (solo si la tabla está vacía)
INSERT INTO categories (name, type, is_savings)
SELECT v.name, v.type, v.name = 'Ahorro'
FROM (VALUES
  ('Sueldo','ingreso'),('Negocio','ingreso'),('Otros','ingreso'),
  ('Servicios','egreso'),('Tecnologia','egreso'),('Comida','egreso'),('Ropa','egreso'),
  ('Look','egreso'),('Cosas Casa','egreso'),('Gastos','egreso'),('Ahorro','egreso'),
  ('Limpieza','egreso'),('Desarrollo Personal','egreso'),('Musica','egreso'),('Deportes','egreso'),
  ('Trabajo','egreso'),('Pasajes','egreso'),('Emergencias','egreso'),('Salud','egreso'),
  ('Desarrollo Laboral','egreso'),('Deudas','egreso')
) AS v(name, type)
WHERE NOT EXISTS (SELECT 1 FROM categories);

INSERT INTO categories (name, type, is_savings)
SELECT 'Retiro de Ahorro', 'ingreso', TRUE
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Retiro de Ahorro' AND type = 'ingreso');
