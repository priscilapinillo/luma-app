# Guía: deploy de diciembre 2026 (promo + cuaderno de curso + cápsula del tiempo)

Todo está en la carpeta `C:\Users\prisc\luma-app-diciembre`, rama `diciembre-2026`, que parte de lo que hoy está deployado.
Tu carpeta `luma-app` no se tocó: sigue con tu trabajo sin deployar (cursos con suscripción) tal cual.
**Nada se deployó ni se subió a GitHub.**

## 1. SQL (cuando decidas deployar, antes del deploy)

1. Supabase → **SQL Editor** → pegá **todo** `SQL-diciembre-2026.sql` → **Run**.
2. La última consulta tiene que mostrar **true** en las 6 columnas:
   - `promo_cargada`, `promo_protegida`: la promo de diciembre (50 %, 1 al 31/12).
   - `cuaderno_listo`: la tabla del cuaderno con sus reglas.
   - `candado_premium_existe`: la función `tiene_luma_nivel` del SQL de la etapa 4 (la misma que usa el Documento).
     Si sale **false**, el cuaderno queda cerrado para todas (no se rompe nada), hasta correr ese SQL.
   - `capsula_lista`: la tabla de la cápsula SIN políticas (nadie la lee directo) y el bucket privado `capsulas`.
3. Se puede correr dos veces sin romper nada.

Mientras el SQL no esté aplicado, Luma funciona igual que hoy: sin promo, sin cuaderno, sin cápsula.

## 2. Probar en tu compu (antes de deployar)

En una terminal:

```
cd C:\Users\prisc\luma-app-diciembre
npm run dev -- -p 3001
```

Abrí http://localhost:3001 (el 3000 sigue siendo tu carpeta de siempre).

Tests (tienen que dar todo en verde):

```
npm run test:promo
npm run test:cuaderno
npm run test:capsula
```

### Promo de diciembre
- En `.env.local` de esta carpeta hay `PROMO_DEMO=1`: muestra la promo en pantalla aunque el SQL no esté (solo visual,
  solo en tu compu; el cobro real NUNCA la usa). Sacala cuando apliques el SQL.
- Landing (`/#precio`): reloj, precios tachados y «después $X por mes».
- `/suscripcion` con una cuenta que nunca pagó: reloj, precio promo y, al elegir tarjeta, el texto
  «$14.000 el primer mes, después $28.000 por mes». Con una cuenta que ya pagó: NO tiene que aparecer.
- `/promo-diciembre`: los términos. **Revisá el texto.**
- Simular el vencimiento: agregá `PROMO_FECHA_SIMULADA=2026-12-31T23:59:40-03:00` al `.env.local`, reiniciá el servidor,
  y mirá cómo el reloj llega a cero y vuelven los precios normales sin recargar. Sacala después.
  (En producción esa variable se ignora siempre.)
- **Prueba con plata real (con tu cuenta, después del SQL):** en Admin › Promo pausá «Diciembre 2026», creá en Supabase
  una promo de prueba del 90 % que dure una hora, pagá el Básico con tarjeta, esperá el cobro y fijate en Admin › Promo
  que pase a «En orden» (el cobro automático vuelve solo a $9.900). Después cancelá desde Ajustes, borrá la promo de
  prueba y reanudá «Diciembre 2026».
- **En Loops:** creá un mail para el evento `promo_segundo_cobro` (recibe `plan`, `monto` y `fecha`) para avisar unos días
  antes del segundo cobro. El aviso al celular sale igual aunque no lo crees.

### Cuaderno para crear un curso (Premium)
- Con una cuenta Premium (o en prueba): Altar → «Nueva» → **Crear un curso**.
- Recorré las 7 estaciones: idea con versiones, «Abrir pizarra libre», ideas rescatadas (tachar va al cajón),
  objetivo, forma (bajar de módulos con contenido pregunta), módulos con Documento o Pizarra, dudas y cierre.
- Mandá a la papelera el documento de un módulo desde el Altar y volvé al cuaderno: tiene que decir «En la papelera».
- Abrilo en dos pestañas, cambiá algo en las dos: tiene que preguntar con cuál te quedás.
- Con una cuenta Básico: «Crear un curso» con candado; el cuaderno no se abre.
- Celu, modo oscuro y «reducir movimiento».

### Cápsula del tiempo (dormida hasta el 1/01/2027)
- Hoy `/capsula` y `/api/capsula` responden **404** y el Inicio no muestra nada. Así tiene que quedar en producción.
- Para probarla en tu compu: agregá `CAPSULA_FECHA_SIMULADA=2027-01-05T12:00:00-03:00` al `.env.local` y reiniciá.
  Aparece la tarjeta en el Inicio y se puede armar en `/capsula`. Probá también:
  `2027-01-14T10:00:00-03:00` (aviso de 1 día), `2027-02-01T10:00:00-03:00` (guardada, sin contenido)
  y `2027-12-01T10:00:00-03:00` (se abre de a una). Sacala después. En producción se ignora siempre.
- Nota: con la fecha simulada, la cápsula que armes queda guardada en la base de verdad (es la misma base).
  Si querés empezar de cero, borrá tu fila de `luma_capsulas` desde Supabase.

## 3. Decisiones que quedaron tomadas (avisame si querés otra cosa)
- Promo: solo el cobro automático mensual con tarjeta (no pago de un mes, anual ni transferencia).
- Si una clienta vieja paga un precio anterior más bajo, NO se le sube solo: te llega un aviso.
- Cuaderno: Fases 1 y 2. «Armarlo en Luma Cursos» aparece como «Pronto». Tachado solo en el cuaderno.
- Topes del cuaderno: idea 200, cada parte del objetivo 140, idea rescatada 100 (máx. 100), nota de duda 300,
  20 cuadernos, 20 módulos, 30 versiones (se conserva la primera y las últimas).
- Cápsula: después del 15/01 quien no la armó no ve nada; una cerrada no se reabre; si se borra la cuenta,
  se borran la cápsula y sus fotos. Textos de ayuda de las 12 consignas: los de la maqueta (revisalos en `lib/capsula.ts`).

## 4. Archivos
- **SQL:** `SQL-diciembre-2026.sql`.
- **Promo:** `lib/promo.ts`, `lib/promoServidor.ts`, `app/api/promo/`, `app/api/admin/promo/`, `app/promo-diciembre/`,
  `components/promo/*`; tocados `lib/planLuma.ts`, `app/suscripcion/page.tsx`, `app/pasar-a-luma/page.tsx`,
  `app/page.tsx`, `app/admin/page.tsx`, `app/(app)/layout.tsx`, `app/api/admin/tareas-hora/route.ts`,
  `app/api/admin/control-diario/route.ts`.
- **Cuaderno:** `lib/cuaderno.ts`, `components/altar/CuadernoCurso.tsx`, `app/(app)/altar/curso/[id]/page.tsx`;
  tocados `app/(app)/altar/page.tsx`, `components/altar/useGuardado.ts`, `lib/funcionesPremium.ts`, `app/page.tsx`.
- **Cápsula:** `lib/capsula.ts`, `lib/capsulaServidor.ts`, `app/capsula/page.tsx`, `app/api/capsula/`,
  `app/api/temporada/`, `components/capsula/*`, `components/TarjetaTemporada.tsx`;
  tocados `app/(app)/dashboard/page.tsx`, `app/api/admin/tareas-hora/route.ts`.
- **Tests:** `lib/promo.test.mjs`, `lib/cuaderno.test.mjs`, `lib/capsula.test.mjs` (scripts en `package.json`).
