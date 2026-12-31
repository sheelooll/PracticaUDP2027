-- Esquema de CodeQuest para PostgreSQL 14 o superior.
-- Los nombres de columna siguen a frontend/data/*.json; servidor.py los traduce a camelCase.

CREATE TABLE IF NOT EXISTS profesores (
  id           text PRIMARY KEY,
  nombre       text NOT NULL,
  correo       text NOT NULL UNIQUE,
  departamento text NOT NULL DEFAULT '',
  oficina      text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS secciones (
  id          text PRIMARY KEY,
  nombre      text NOT NULL,
  horario     text NOT NULL DEFAULT '',
  sala        text NOT NULL DEFAULT '',
  profesor_id text NOT NULL REFERENCES profesores (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS secciones_nombre ON secciones (lower(nombre));

CREATE TABLE IF NOT EXISTS estudiantes (
  id         text PRIMARY KEY,
  nombre     text NOT NULL,
  seccion_id text REFERENCES secciones (id),   -- RESTRICT: una sección con estudiantes no se borra
  elo        integer NOT NULL DEFAULT 1000
);

CREATE TABLE IF NOT EXISTS notas (
  id            bigserial PRIMARY KEY,
  estudiante_id text NOT NULL REFERENCES estudiantes (id) ON DELETE CASCADE,
  evaluacion    text NOT NULL,
  fecha         date NOT NULL,
  nota          numeric(2, 1) NOT NULL CHECK (nota BETWEEN 1.0 AND 7.0)
);
CREATE INDEX IF NOT EXISTS notas_estudiante ON notas (estudiante_id, fecha);

CREATE TABLE IF NOT EXISTS historial_elo (
  estudiante_id text NOT NULL REFERENCES estudiantes (id) ON DELETE CASCADE,
  fecha         date NOT NULL,
  elo           integer NOT NULL,
  PRIMARY KEY (estudiante_id, fecha)
);

-- Cuentas para entrar. Un usuario es un profesor o un estudiante con el mismo id.
CREATE TABLE IF NOT EXISTS usuarios (
  id        text PRIMARY KEY,
  correo    text NOT NULL UNIQUE,
  clave     text NOT NULL,                     -- pbkdf2_sha256$iteraciones$sal$hash
  rol       text NOT NULL CHECK (rol IN ('profesor', 'estudiante')),
  nombre    text NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash text PRIMARY KEY,                 -- sha256 del token de la cookie
  usuario_id text NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  creada     timestamptz NOT NULL DEFAULT now(),
  expira     timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS ontologia (
  id          text PRIMARY KEY,
  nombre      text NOT NULL,
  descripcion text NOT NULL DEFAULT '',
  subtemas    text[] NOT NULL DEFAULT '{}',
  orden       integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ejercicios (
  id         text PRIMARY KEY,
  nombre     text NOT NULL,
  tema       text NOT NULL REFERENCES ontologia (id),
  subtema    text NOT NULL,
  tipo       text NOT NULL CHECK (tipo IN ('arrastre', 'explicacion', 'desde-cero')),
  uso        text NOT NULL CHECK (uso IN ('clase', 'control', 'solemne')),
  dificultad integer NOT NULL CHECK (dificultad BETWEEN 1 AND 3),
  elo        integer NOT NULL,
  enunciado  text NOT NULL,
  fecha      date NOT NULL DEFAULT current_date,
  autor_id   text REFERENCES profesores (id),
  contenido  jsonb NOT NULL,
  CHECK (tipo <> 'explicacion' OR uso = 'clase')
);
CREATE INDEX IF NOT EXISTS ejercicios_tema ON ejercicios (tema, tipo);

CREATE TABLE IF NOT EXISTS tests (
  id     text PRIMARY KEY,
  clave  text NOT NULL,                        -- el profesor la ve para compartirla; nunca sale hacia estudiantes
  nombre text NOT NULL,
  creado date NOT NULL DEFAULT current_date
);

CREATE TABLE IF NOT EXISTS test_ejercicios (
  test_id      text NOT NULL REFERENCES tests (id) ON DELETE CASCADE,
  ejercicio_id text NOT NULL REFERENCES ejercicios (id),   -- RESTRICT: un ejercicio en uso no se borra
  orden        integer NOT NULL,
  PRIMARY KEY (test_id, ejercicio_id)
);

CREATE TABLE IF NOT EXISTS entregas (
  id            text PRIMARY KEY,
  test_id       text NOT NULL REFERENCES tests (id) ON DELETE CASCADE,
  estudiante_id text NOT NULL REFERENCES estudiantes (id) ON DELETE CASCADE,
  nombre_test   text NOT NULL,
  unido         date NOT NULL DEFAULT current_date,
  entregado     date,
  resultados    jsonb NOT NULL DEFAULT '{}',   -- {ejercicioId: logro de 0 a 1}
  nota          numeric(2, 1),
  UNIQUE (test_id, estudiante_id)
);

CREATE TABLE IF NOT EXISTS intentos (
  id            text PRIMARY KEY,
  estudiante_id text NOT NULL REFERENCES estudiantes (id) ON DELETE CASCADE,
  ejercicio_id  text NOT NULL REFERENCES ejercicios (id) ON DELETE CASCADE,
  intentos      integer NOT NULL DEFAULT 0,
  segundos      integer NOT NULL DEFAULT 0,
  resuelto      boolean NOT NULL DEFAULT false,
  fecha         date NOT NULL DEFAULT current_date,
  UNIQUE (estudiante_id, ejercicio_id)
);

CREATE TABLE IF NOT EXISTS documentos (
  id        text PRIMARY KEY,
  titulo    text NOT NULL,
  archivo   text NOT NULL,
  tema      text REFERENCES ontologia (id),
  extension text NOT NULL,
  bytes     integer NOT NULL DEFAULT 0,
  fecha     date NOT NULL DEFAULT current_date,
  url       text,
  contenido bytea                               -- archivos subidos; los de ejemplo viven en frontend/data/docs
);
