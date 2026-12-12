# Mis Finanzas

App de finanzas personales en Next.js + PostgreSQL con IA de Gemini. Un solo usuario, protegida con contraseña.

## Probar en tu PC (Node 20.9 o superior)

```bash
npm install
cp .env.example .env.local     # completa las variables
npm run db:setup               # crea tablas y tus categorías
npm run dev                    # http://localhost:3000
```

## Desplegar en Vercel

1. Crea una base PostgreSQL (Neon o Supabase, desde el Marketplace de Vercel o por separado) y copia la URL *pooled*.
2. Crea tu API key en https://aistudio.google.com
3. Sube esta carpeta a un repositorio **privado** de GitHub e impórtalo en Vercel.
4. En *Settings → Environment Variables* agrega las variables de la tabla.
5. Despliega. Las tablas se crean solas durante el build (`vercel-build`).

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | sí | Conexión PostgreSQL |
| `APP_PASSWORD` | sí | Tu contraseña de acceso |
| `AUTH_SECRET` | sí | Firma de sesión (32+ caracteres: `openssl rand -base64 32`) |
| `GEMINI_API_KEY` | para la IA | Voz, texto, boletas y asistente |
| `GEMINI_MODEL` | no | Por defecto `gemini-3.5-flash-lite` |
<<<<<<< HEAD
| `GEMINI_FALLBACK_MODELS` | no | Modelos de respaldo separados por coma si Google está saturado. Por defecto `gemini-2.5-flash,gemini-2.5-flash-lite` |
=======
| `GEMINI_FALLBACK_MODELS` | no | Modelos de respaldo separados por coma si Google está saturado. Por defecto `gemini-3.8-flash,gemini-3.1-flash-lite` |
>>>>>>> 9763dea (Se agregan funcionalidades de modificacion de movimientos por ia)
| `APP_TIMEZONE` | no | Por defecto `America/Lima` |

## Primeros pasos

1. **Importar**: sube tu .xlsx. Así la IA conoce tus conceptos desde el inicio.
2. **Ajustes**: usa *Cuadrar saldo* con tu saldo **libre** real de hoy (el "Saldo" de tu Excel). Une conceptos repetidos.
3. **Presupuestos**: pon límites mensuales y tus pagos fijos.
4. En el celular, abre la web y usa "Añadir a pantalla de inicio".

## Cómo funciona

- **Saldo total** = saldo inicial + ingresos − egresos (todo acumulado; los movimientos en categorías "es ahorro" no cuentan como gasto).
- **Fondos**: reparte tu saldo en ahorros, inversiones (ETFs), préstamos u otros. **Libre para gastar** = saldo total − lo asignado a fondos.
- Si el saldo libre no coincide con tu dinero real: Ajustes → *Cuadrar saldo*.
- **Retiro de Ahorro** (categoría de ingreso): mueve dinero del ahorro al saldo libre sin contar como ingreso.
- Al importar tu Excel se ignoran las filas de arrastre ("Sobrante Mes de…", "Sueldo Restante Acumulado", "Ingresos Sobrantes"); la app acumula sola.
- **Voz y texto** se guardan directo, con "Deshacer". Si hay una duda o un posible duplicado, primero revisas.
- **Boletas** siempre pasan por una tabla editable.
- **Conceptos**: la IA recibe los que ya usas y el servidor vuelve a compararlos (plurales, tildes, cantidades, errores de tipeo).
- Los patrones y la proyección se calculan en el código; Gemini solo se usa cuando registras con IA o preguntas.

## Privacidad

Al usar la IA se envían a Gemini el audio, texto o imagen, tus categorías y conceptos; el asistente envía además un resumen de tus montos.
Revisa las condiciones de tu plan de Gemini. No subas `.env.local` a GitHub.

## Comandos

`npm test` · `npm run typecheck` · `npm run build`
