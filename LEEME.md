# MICA · Gestión de proyectos

App web para manejar las finanzas de cada proyecto de MICA (Minería Integral Catamarca), separando la plata de cada obra de la plata propia de Magna Desarrollos SRL. Funciona en computadora y en celular, se instala como app y la usan los cuatro socios con su cuenta de Google.

Esta carpeta es la app completa, con las seis etapas del plan. Se publica una sola vez siguiendo la **Puesta en marcha**.

---

## Qué hace

**Base (etapa 1)**
- Login con Google para los cuatro socios. El control lo hace la app y también la base de datos.
- Bolsillos dentro de la cuenta de Magna: Magna · Julio, Magna · Reserva fiscal, MICA · Estructura y uno por proyecto. La suma de los bolsillos es el saldo del banco.
- Carga de gastos, ingresos y pases entre bolsillos en pesos, congelados al dólar MEP de la fecha.
- Tablero por proyecto, vista MICA y vista Magna. Movimientos con filtros, papelera, exportación a Excel y respaldo.

**Contrato y presupuesto (etapa 2)**
- Ítems por rubro con precio de venta y costo directo cotizado (materiales, mano de obra, equipos, subcontratos), gastos generales y margen.
- **Importación de la planilla de cotización desde Excel**, dentro de la app.
- Ventana de ejecución por ítem, avance físico mensual, línea base, curva S, proyección de cierre y desvío por ítem.

**Certificados y cobranza (etapa 3)**
- Certificado mensual con cantidades propuestas desde el avance, amortización del anticipo y fondo de reparo.
- Factura, vencimiento, cobros con retenciones y tipo de cambio de pago, estados y facturas vencidas.
- Diferencia de cambio entre el dólar de la factura y el MEP del cobro.

**Socios (etapa 4)**
- Cuenta de cada socio por proyecto y en MICA: aportes, préstamos con interés, honorarios, parte del resultado y lo distribuido.
- Préstamos con tasa anual en dólares, devengada día a día. Acuerdos de honorarios por socio.
- Reparto de la estructura de MICA y de los gastos de Magna entre proyectos.

**Impuestos e IA (etapa 5)**
- **Impuestos** (menú lateral; en el celular, en «Más»):
  - En un proyecto: IVA mes a mes, Ingresos Brutos, impuesto al cheque, Ganancias estimada, retenciones sufridas y cuánto falta reservar. Un botón arma el pase a la reserva.
  - En MICA y en Magna: IVA de toda la cuenta, lo reservado y lo pagado por impuesto.
  - El tablero muestra el resultado antes y después de impuestos, y Socios reparte el resultado neto.
- **Comprobante de cada gasto**: Factura A (IVA recuperable), B o C, **Sueldo o tasa** (deducible, sin IVA) y Sin factura (no deducible).
- **Asistente con IA**:
  - **Cargar con IA**, arriba del formulario de carga: leer una foto o PDF de una factura (propone un gasto por renglón, con el IVA prorrateado), o escribir o dictar el gasto en palabras.
  - **Cierre de mes** (menú Proyecto): lista de control del mes y un informe escrito para los socios.
  - **Preguntar**: preguntas en lenguaje natural sobre los datos cargados.

**Cierre de proyecto y base de costos (etapa 6)**
- **Cierre de proyecto** (menú Proyecto; en el celular, en «Más»):
  - Lista de control antes de cerrar: avance completo, todo facturado y cobrado, anticipo amortizado, fondo de reparo devuelto, gastos completos y caja suficiente.
  - Resultado final: neto de impuestos, menos la parte de estructura y de Magna, más la diferencia de cambio de la liquidación.
  - **Liquidación en el orden acordado**: 1) reservar los impuestos, 2) devolver los préstamos con su interés, 3) devolver los aportes, 4) pagar los honorarios, 5) cubrir la parte de estructura y de Magna, 6) repartir el resto según la participación, o dejarlo en MICA · Estructura o reinvertirlo en otro proyecto como aporte de cada socio.
  - Cada paso propone los movimientos con sus montos en pesos al dólar de la liquidación. Se revisan, se corrigen si el banco debitó otro importe y se registran juntos.
  - Al cerrar se fijan la fecha (intereses y honorarios dejan de correr), la parte de estructura y la diferencia de cambio. Se puede reabrir.
  - Informe de cierre para los socios, armado con los números de la app, en pantalla y en PDF A4, con un análisis opcional de la IA.
- **Base de costos** (grupo MICA y Magna):
  - Una ficha por ítem de cada obra cerrada: costo real por unidad ejecutada en materiales, mano de obra, equipos, subcontratos e indirectos, gastos generales de la obra, costo cotizado, desvío y margen.
  - Búsqueda y filtros por rubro, unidad, tipo de obra y obra, con promedio, mínimo y máximo por unidad.
  - Carga manual y **importación desde Excel** de costos de obras anteriores (por ejemplo, Río Colorado).
  - **Exportación a Excel en el formato de la planilla de cotización**: se puede importar directo en el presupuesto de una obra nueva.
  - Al editar un ítem del presupuesto, la app muestra los costos reales de ítems parecidos que hay en la base.

---

## Puesta en marcha (una sola vez, unos 30 minutos)

Hace falta una computadora (no el celular) y dos cuentas: una de Google para Firebase y una de GitHub. Conviene que las dos sean de MICA o de Julio, y que quien las cree sea quien vaya a administrar la app.

Orden: primero Firebase (base de datos y login), después GitHub (donde queda publicada la app), y por último conectar las dos.

### Paso 1. Crear el proyecto en Firebase

1. Entrá a <https://console.firebase.google.com> y tocá **Crear un proyecto**. Nombre sugerido: `mica-gestion`. Google Analytics no hace falta; se puede desactivar.
2. En la página del proyecto, tocá el ícono **`</>`** (agregar app web). Apodo: `MICA web`. **No** marques Firebase Hosting. Tocá **Registrar app**.
3. Firebase muestra un bloque como este. **Dejá esa pestaña abierta**: los valores se usan en el paso 5.

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "mica-gestion.firebaseapp.com",
     projectId: "mica-gestion",
     storageBucket: "mica-gestion.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
   ```

   Si se cierra, se vuelve a ver en el engranaje ⚙️ → **Configuración del proyecto** → **Tus apps**.

> La configuración web de Firebase no es secreta: identifica el proyecto, no da acceso. Lo que protege los datos son las reglas del paso 3.

### Paso 2. Activar el login con Google

1. Menú de la izquierda: **Compilación → Authentication → Comenzar**.
2. Pestaña **Método de acceso → Google → Habilitar**. Elegí el correo de asistencia y guardá.

El dominio de GitHub se agrega en el paso 6, cuando ya esté publicada la app.

### Paso 3. Crear la base de datos y publicar las reglas

1. Menú: **Compilación → Firestore Database → Crear base de datos**.
2. Si pregunta la edición, elegí **Standard**.
3. Ubicación: **southamerica-east1 (São Paulo)**, la más cercana. No se puede cambiar después.
4. Modo: **producción**. Tocá **Crear**.
5. Cuando termine, pestaña **Reglas**: borrá todo lo que hay, pegá el contenido completo del archivo **`firestore.rules`** de esta carpeta (se abre con el Bloc de notas o TextEdit) y tocá **Publicar**.

Las reglas dejan leer y escribir solo a los cuatro correos autorizados. El plan gratuito (Spark) alcanza de sobra para cuatro usuarios.

### Paso 4. Subir la app a GitHub

1. Descomprimí el zip en la computadora. Queda una carpeta con `index.html`, `LEEME.md`, `sw.js` y las carpetas `css`, `img` y `js`.
2. Entrá a <https://github.com> (creá una cuenta si no hay) y tocá **New** (o el **+** de arriba a la derecha → **New repository**).
   - Nombre: `mica-gestion`.
   - Visibilidad: **Public** (ver la nota de abajo).
   - No marques README, .gitignore ni licencia.
   - Tocá **Create repository**.
3. En la página del repositorio vacío, tocá el enlace **uploading an existing file**.
4. Abrí la carpeta descomprimida, **seleccioná todo lo que hay adentro** (no la carpeta en sí: su contenido) y arrastralo a la página de GitHub. Usá Chrome o Edge, que suben las subcarpetas.
5. Esperá a que termine la lista (son 45 o 46 archivos) y tocá **Commit changes**.
6. Revisá que en la portada del repositorio se vean `index.html` y las carpetas `css`, `img` y `js` en la raíz. Si quedó todo dentro de otra carpeta, la app no va a abrir: borrá el repositorio (Settings → al final, Delete) y repetí este paso arrastrando el contenido.

> El archivo `.nojekyll` es oculto y puede no subirse; no hace falta.

> GitHub Pages gratis publica repositorios **públicos**: el código queda visible, pero los datos no, porque viven en Firestore y solo los leen las cuatro cuentas autorizadas. La clave de IA tampoco está en el código. Si se prefiere el repositorio privado, hace falta un plan pago de GitHub.

### Paso 5. Pegar la configuración de Firebase

1. En GitHub, entrá a la carpeta **`js`** y abrí **`config.js`**.
2. Tocá el lápiz ✏️ (Edit this file).
3. Reemplazá las seis líneas vacías de `FIREBASE` por las de Firebase (paso 1), respetando comillas y comas. Tiene que quedar así:

   ```js
   export const FIREBASE = {
     apiKey: "AIza...",
     authDomain: "mica-gestion.firebaseapp.com",
     projectId: "mica-gestion",
     storageBucket: "mica-gestion.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
   ```

4. Revisá en el mismo archivo la lista `USUARIOS`: los cuatro correos de Google de los socios, en minúsculas. Si alguno cambia, cambialo también en `firestore.rules` y volvé a publicar las reglas (paso 3.5).
5. Tocá **Commit changes** (dos veces, la segunda en la ventana que aparece).

### Paso 6. Publicar con GitHub Pages y autorizar el dominio

1. En el repositorio: **Settings → Pages**.
2. En **Build and deployment**: Source **Deploy from a branch**, Branch **main**, carpeta **/ (root)**. Tocá **Save**.
3. En uno o dos minutos aparece arriba la dirección: `https://TU-USUARIO.github.io/mica-gestion/`. Esa es la dirección de la app para los cuatro socios.
4. Volvé a Firebase: **Authentication → Configuración → Dominios autorizados → Agregar dominio** y poné `TU-USUARIO.github.io` (sin `https://` y sin `/mica-gestion`).

### Paso 7. Primer ingreso

1. **Julio entra primero** con su cuenta de Google. La app crea la cuenta de Magna, los bolsillos, el proyecto Tres Cruces y las categorías. La pantalla de entrada tiene que mostrar el botón de Google y, ya adentro, junto al nombre tiene que decir «En la nube». Si en cambio pide elegir el socio o dice «Modo local», la configuración del paso 5 no quedó bien.
2. **Ajustes → Impuestos e IA**:
   - Cargar las alícuotas: **Ingresos Brutos** (viene en 0 y hay que completarla), Ganancias, impuesto al cheque y su parte computable. **Validarlas con la contadora.**
   - Cargar la **clave de IA** (ver más abajo) y tocar **Probar la clave**.
3. **Ajustes → Proyectos → Tres Cruces**: revisar fecha de inicio, plazo de pago, amortización del anticipo (en 3 certificados iguales, según la oferta), IVA, retenciones habituales del cliente y participación de cada socio.
4. **Contrato y presupuesto → Importar desde Excel**: subir la planilla de cotización de Tres Cruces, revisar qué columna es cada dato y confirmar. Después completar el costo cotizado, los gastos generales y la ventana de cada ítem, y **congelar la línea base**.
5. **Cargar → Ingreso → Saldo inicial**: lo que tenía la cuenta de Magna el día que se empieza a usar la app, en el bolsillo que corresponda (normalmente Magna · Julio).
6. Si la plata de Magna pagó gastos de Tres Cruces antes de que el proyecto cobrara, registrarlo como **Pase → Préstamo** de Magna · Julio al proyecto, con su tasa.
7. Mandarles la dirección a Jeremías, Jorge y José para que entren con su cuenta de Google.

### Paso 8. Instalar en el celular

- **Android (Chrome)**: abrir la dirección, menú ⋮ → **Instalar app** o **Agregar a la pantalla principal**.
- **iPhone (Safari)**: abrir la dirección, botón Compartir → **Agregar a inicio**.

### Si algo no anda

| Lo que se ve | Qué hacer |
|---|---|
| Página 404 de GitHub | Esperar unos minutos después del paso 6. Si sigue, revisar que `index.html` esté en la raíz del repositorio. |
| Pide elegir el socio en vez de entrar con Google, o dice «Modo local» | `js/config.js` quedó vacío o con un error de comillas o comas. Revisarlo contra el ejemplo del paso 5. |
| Error `auth/unauthorized-domain` al entrar | Falta el dominio `TU-USUARIO.github.io` en Firebase (paso 6.4). |
| «La cuenta … no está autorizada» | El correo no está en `USUARIOS` de `js/config.js`, o tiene mayúsculas o un error de tipeo. |
| Aviso rojo de que no se pueden leer o guardar datos | Las reglas no están publicadas o les falta un correo (paso 3.5). |
| La IA dice que la cuenta no tiene saldo | Cargar crédito en console.anthropic.com → Billing. |
| No se ve un cambio recién subido | Recargar la página. La app siempre busca primero la versión nueva. |
| «La API de Google Drive no está activada» al respaldar | Activar la Google Drive API en el proyecto de Google Cloud de Firebase (ver «Novedades de la versión 17»). |

---

## Asistente con IA

La IA usa la API de Anthropic (Claude) con una clave de MICA. Es opcional: sin clave, todo lo demás funciona igual.

1. Entrá a <https://console.anthropic.com> con la cuenta de MICA.
2. **Billing**: cargá crédito. El uso normal de cuatro socios debería ser de pocos dólares por mes. Ajustes muestra el costo estimado del mes en cada dispositivo.
3. **API Keys → Create Key**. Copiala (empieza con `sk-ant-`).
4. En la app: **Ajustes → Impuestos e IA → Clave de API de Anthropic**, pegarla, **Guardar** y **Probar la clave**.

La clave se guarda **solo en ese dispositivo**, nunca en la base compartida ni en GitHub. Cada socio que quiera usar la IA la carga en su celular o computadora. Si se pierde un celular, se borra la clave en console.anthropic.com y se crea otra.

Modelo: por defecto **Sonnet 5.5**, equilibrado entre precisión y costo para leer facturas. Se puede elegir **Haiku 4.5** (rápido y barato) u **Opus 5.5** (más preciso, más caro).

La IA **propone** y un socio **confirma**: nada se guarda sin revisar el formulario o la vista previa. Los datos que lee para responder salen del navegador directo a Anthropic.

---

## Uso diario

- **Cargar un gasto**: elegí arriba el proyecto y tocá **Cargar**. Con **Cargar con IA** se saca una foto a la factura o se dicta el gasto. A mano: fecha, monto en pesos (la cotización MEP se busca sola), ítem, tipo de costo y comprobante. Con Factura A el IVA se calcula solo y no cuenta como costo. Sueldos, cargas sociales y tasas van como **Sueldo o tasa**.
- **Gastos de Magna** (contadora de la SRL, CASEMICA): elegí **Magna Desarrollos** arriba y cargalos con el tilde **Gasto recuperable**. Quedan a favor de Julio hasta que se registre el **Pase → Reintegro**.
- **Gastos comunes de MICA**: elegí **MICA · vista general** arriba; el gasto va al bolsillo MICA · Estructura con su categoría.
- **Pases entre bolsillos**: no son ingreso ni gasto. Siempre se elige qué tipo de pase es (préstamo, devolución, aporte, reserva de impuestos, reintegro, honorarios o distribución).
- **Cada mes**, en este orden:
  1. Contrato y presupuesto → **Avance físico**: la cantidad ejecutada de cada ítem.
  2. **Certificados**: crear el certificado del mes, cargar la factura cuando se emita y el cobro cuando se acredite.
  3. **Impuestos**: tocar **Reservar** para pasar a la reserva fiscal lo que falta.
  4. **Cierre de mes**: revisar la lista de control y generar el informe para los socios.
- **Pago de impuestos**: egreso desde el bolsillo **Magna · Reserva fiscal**, con la categoría del impuesto.
- **Al terminar una obra**, en **Cierre de proyecto**:
  1. Resolver lo que marque la lista de control (avance, cobros, fondo de reparo, gastos completos).
  2. Elegir la fecha y el dólar de la liquidación, y qué se hace con el resultado.
  3. Hacer las transferencias en el banco y registrar cada paso (o «Registrar todo»).
  4. Tocar **Cerrar el proyecto**. Sus costos pasan a la base de costos.
  5. Si después aparece un gasto o un cobro, reabrir, cargarlo y volver a cerrar.
- **Al cotizar una obra nueva**: buscar en **Base de costos** los ítems parecidos, exportarlos a Excel y usarlos de punto de partida para el costo directo.
- **Respaldo**: cuando aparece arriba el aviso «Respaldo hace X días» (cada 7 días, se cambia en Ajustes), tocar **Respaldar**: la app guarda una copia completa en tu Google Drive, en la carpeta «MICA Gestión respaldos». También se puede bajar a mano en **Ajustes → Datos y respaldo → Descargar respaldo**.

## Actualizar la app más adelante

1. En el repositorio: **Add file → Upload files** y arrastrar el contenido de la carpeta nueva. GitHub reemplaza los archivos con el mismo nombre.
2. **No subir `js/config.js`** de la carpeta nueva: viene vacío y la app pasaría a modo local. Si se sube por error, volver a pegar la configuración (paso 5).
3. Si una actualización agrega colecciones, hay que volver a publicar `firestore.rules` (paso 3.5). Se avisa en cada entrega.
4. Los datos cargados no se tocan.

## Permisos y aprobaciones

- **Administrador:** el titular de Magna (`TITULAR_MAGNA` en `js/config.js`, hoy Julio). Carga, modifica y configura todo.
- **Operativo:** ve y exporta todo; propone gastos de obra (altas, cambios y bajas) y avance físico. Desde la versión 12, si se le habilita, también gastos de MICA · Estructura y de Magna (`config/permisos` → `usuarios.<socio>.bolsillos`). Lo propuesto queda en la colección `solicitudes` y no se aplica hasta que el administrador lo aprueba en **Aprobaciones**.
- **Veedor:** ve y exporta todo, no modifica.
- Los permisos se cambian en **Ajustes → Usuarios y permisos** y se guardan en `config/permisos`. Las reglas de Firestore los aplican en la base: aunque alguien manipule la pantalla, un operativo solo puede crear pedidos a su nombre y un veedor no puede escribir nada.

## Probar sin Firebase

Mientras `js/config.js` tenga la configuración vacía, la app funciona en **modo local**: se elige el socio en pantalla y los datos quedan solo en ese navegador. En **Ajustes → Datos y respaldo** se pueden cargar datos de ejemplo para recorrerla. Para abrirla en la computadora hace falta un servidor (los módulos de JavaScript no corren abriendo el archivo con doble clic), por ejemplo desde la carpeta: `python3 -m http.server 8000` y luego <http://localhost:8000>.

## Agregar o cambiar un socio

1. En `js/config.js`, editar `SOCIOS` (el `id` no se cambia nunca) y `USUARIOS` (correo en minúsculas y socio).
2. En `firestore.rules`, actualizar la lista `socios()` (correo en minúsculas y id del socio) y volver a **Publicar** las reglas en Firebase.
4. El permiso de la persona nueva (operativo o veedor) se elige en **Ajustes → Usuarios y permisos**. Por defecto entra como operativo.
3. Guardar `js/config.js` en GitHub.

## Cómo está armada la carpeta

```
index.html              página principal
manifest.webmanifest    datos para instalarla como app
sw.js                   permite abrirla sin señal (siempre busca primero la versión nueva)
firestore.rules         reglas de seguridad de la base de datos
css/mica.css            estilos con la marca MICA
img/                    logo e íconos
js/config.js            ⚙️ configuración de Firebase y usuarios autorizados
js/app.js               arranque, login y navegación
js/db.js                lectura y escritura de datos, respaldo y restauración
js/respaldoDrive.js     respaldo en Google Drive con aviso
js/facturaArca.js       lectura de facturas de ARCA en PDF (sin IA)
js/notaCredito.js       notas de crédito de compras: facturas para aplicar, nombres, signo
js/cerrado.js           proyectos cerrados: guardia de escritura (nada los toca)
js/modelo.js            cálculos: bolsillos, saldos, resultados, socios e impuestos
js/presupuesto.js       presupuesto, avance, línea base, proyección e importación de Excel
js/certificados.js      certificados, facturas, cobros, vencimientos y diferencia de cambio
js/impuestos.js         IVA y reserva fiscal
js/banco.js             lo que descuenta el banco de cada cobro (impuesto al crédito e Ingresos Brutos)
js/retenciones.js       retenciones y percepciones: líneas, control, libro y cómo se descuentan
js/cierreProyecto.js    liquidación del cierre y fichas de la base de costos
js/ia.js                conexión con la IA (la clave queda en el dispositivo)
js/contextoIA.js        resumen de datos que lee la IA
js/mep.js               cotización del dólar MEP
js/semilla.js           datos iniciales (Tres Cruces y categorías) y datos de ejemplo
js/vistas/              una pantalla por archivo
```

---

## Criterios de cálculo

**Moneda y resultado**
- Todo se carga en pesos y se congela al dólar MEP (bolsa, venta) de la fecha del movimiento. Fuente: api.argentinadatos.com y, como respaldo, dolarapi.com.
- La suma de los bolsillos es el saldo que tiene que mostrar el banco.
- Lo cobrado cuenta como venta neta de IVA, sumando las retenciones: no entran al banco, pero son parte de lo facturado. El saldo del bolsillo cuenta solo lo acreditado.
- Resultado del proyecto = cobrado − costos − honorarios − intereses + intereses ganados, en dólares, netos de IVA. El IVA no es resultado.
- Resultado después de impuestos = resultado − Ingresos Brutos − impuesto al cheque − Ganancias a cargo.

**Presupuesto y seguimiento**
- El presupuesto está en la moneda del contrato. Para contratos en dólares, lo real se compara en dólares MEP; para contratos en pesos, en pesos nominales.
- Avance físico global = suma de (cantidad ejecutada × precio unitario) ÷ venta total. El plan reparte la cantidad de cada ítem en partes iguales entre los meses de su ventana.
- Avance de gasto = costo real ÷ costo cotizado (directo más gastos generales).
- Proyección de cierre (igual que en Río Colorado): con al menos 5% de avance y costo cargado, costo final = costo real ÷ avance físico; si no, se toma lo cotizado. Los gastos generales se proyectan con el avance global.
- En Seguimiento, la diferencia es cotizado menos proyectado: en negro lo que queda a favor, en rojo el sobrecosto.

**Certificados y cobranza**
- Certificado: bruto = cantidades × precio unitario + ajustes; neto = bruto − amortización del anticipo − fondo de reparo; total = neto + IVA.
- Un cobro cancela de la factura (acreditado + retenciones) ÷ tipo de cambio de pago (en contratos en pesos, acreditado + retenciones). La factura queda cobrada cuando el saldo es menor al 0,5%.
- Diferencia de cambio = (cobro al dólar MEP − cobro al tipo de cambio de pago), sobre la parte neta de IVA.

**Socios**
- Interés de un préstamo = capital en dólares × ((1 + tasa anual)^(días/365) − 1), compuesto día a día. Las devoluciones pagan primero el interés y después el capital, empezando por el préstamo más viejo. Se devenga hasta hoy, o hasta la fecha de cierre si el proyecto está cerrado.
- Honorarios: se computan los meses cerrados (hasta el mes anterior al actual). Los de porcentaje usan la base del mes en dólares MEP netos de IVA.
- La estructura de MICA y los gastos recuperables de Magna se reparten entre proyectos en proporción a lo cobrado por cada uno, netos del efecto en Ganancias.
- Neto para repartir = resultado después de impuestos − parte de estructura y gastos de Magna.
- A favor de cada socio = aportes + préstamos con interés + honorarios pendientes + su parte del neto − lo distribuido (a Julio se le suman los reintegros pendientes).

**Impuestos** (estimaciones de gestión para reservar a tiempo; la liquidación la hace la contadora)
- IVA débito: el IVA de cada factura emitida, al tipo de cambio de la factura, en el mes de la factura; más el de los cobros cargados a mano sin certificado.
- IVA crédito: gastos con Factura A del proyecto (y, en la vista Magna, también los de Estructura y Magna).
- Saldo de IVA = débito − crédito − retenciones de IVA sufridas.
- Ingresos Brutos = alícuota × lo cobrado neto de IVA. Las retenciones de IIBB sufridas son pago a cuenta.
- Impuesto al cheque = alícuota de crédito o débito × cada ingreso o egreso de cuentas bancarias (los pases internos no pagan). La parte computable (33% por defecto) se toma a cuenta de Ganancias.
- Ganancias = alícuota × (cobrado − costos deducibles − Ingresos Brutos − cheque no computable). Son deducibles los gastos con Factura A, B o C y los de sueldo o tasa; los gastos sin factura no. Los honorarios y los intereses entre socios no se deducen (criterio prudente).
- Ganancias a cargo = Ganancias − cheque computable. Las retenciones de Ganancias sufridas son pago a cuenta: bajan lo que falta pagar, no el costo.
- A reservar = saldo de IVA + Ingresos Brutos a pagar + cheque + Ganancias a pagar (al último dólar MEP cargado) − lo ya pasado a Magna · Reserva fiscal.

**Cierre de proyecto**
- La liquidación se calcula al dólar MEP de la fecha elegida: lo que está en dólares (préstamos, aportes, honorarios, resultado) se pasa a pesos a ese dólar.
- La reserva del paso 1 anticipa el impuesto al cheque y el efecto en Ganancias de los propios pagos del cierre.
- A Julio se le dejan sus pagos en Magna · Julio (pase); a los demás socios se les transfiere (egreso de la cuenta).
- Parte de estructura del paso 5 = lo asignado al proyecto × (1 − alícuota de Ganancias), igual que en la cuenta de los socios.
- Diferencia de cambio = lo que queda en caja para el resultado (más el IVA ya reservado de facturas por cobrar) − el resultado pendiente según las cuentas. Es lo que se ganó o perdió por tener pesos y pagar en pesos más tarde. Se fija al cerrar y se reparte según la participación.
- Si hay facturas por cobrar al cerrar, se reparte lo que hay en caja y el resto queda a favor de cada socio hasta el cobro.
- Al cerrar, la parte de estructura del proyecto queda fija; lo que se gaste después en Estructura se reparte entre los proyectos abiertos.
- Resultado reinvertido: cuenta como distribuido en el proyecto que cierra y como aporte del socio en el destino. Lo que queda en Estructura se suma a la cuenta de cada socio en la vista MICA.

**Base de costos**
- Costo real del ítem = lo imputado al ítem + su parte de lo imputado a su rubro (según el peso de cada ítem del rubro en el costo directo cotizado; si no tiene costo cotizado, según la venta).
- Gastos generales del ítem = su parte de lo imputado a «General de obra», con el mismo criterio sobre todos los ítems.
- Costo por unidad = costo ÷ cantidad ejecutada (si no hay avance cargado, la cantidad cotizada).
- Desvío = costo real del ítem ÷ costo directo cotizado − 1. Margen = 1 − costo total ÷ precio de venta.
- Contratos en pesos: lo cotizado se pasa a dólares al promedio de los dólares de los gastos del proyecto.

## Guía de uso

La guía para los socios está en `ayuda.html` (también se abre desde el menú: **Guía de uso**). Se publica junto con el resto de los archivos.

## Íconos

La marca MICA se usa como ícono de la pestaña del navegador (`img/favicon.ico`) y como ícono de la app en el celular (`img/icon-192.png`, `img/icon-512.png`, `img/icon-maskable-512.png`, `img/apple-touch-icon.png`). Si la app ya estaba instalada en el celular, hay que desinstalarla y volver a instalarla para que tome el ícono nuevo.

## Novedades de la versión 8

- **Carga de gastos:** «Asignar costo a» en lugar de «Se paga desde», y «Monto total en pesos» (el total de la factura, con IVA y percepciones). Debajo se ve el desglose: neto, IVA, percepciones y total.
- **IVA «Varias»:** para facturas con renglones de distintas alícuotas; se carga el IVA total a mano.
- **Percepciones** de IIBB, IVA y Ganancias en las compras (carga manual y lectura de facturas con IA). No son costo: bajan lo que queda por pagar de cada impuesto.
- **Categoría y subcategoría** en cada gasto de obra, además de la imputación. Las categorías son fijas (alimentan la base de costos); las subcategorías se editan en Ajustes → Cuentas y categorías. Mano de obra trae Quincenas, Sueldo mensual, Honorarios (sin relación de dependencia), Aporte gremial y Formulario 931.
- **Gasto pagado por un socio:** al marcarlo, la app crea un préstamo vinculado del socio al proyecto (id del gasto + `__prest`), con la tasa de Ajustes → Impuestos e IA. Se edita y se borra junto con el gasto. Para los operativos, el préstamo nace al aprobar el pedido.
- **Planilla para la contadora** (Exportar y datos): en pesos, por mes o rango, con compras con factura, ventas, retenciones, sueldos y cargas, gastos sin factura aparte y un resumen mensual con fórmulas.
- **Excel con formato** en todas las exportaciones (ExcelJS desde cdnjs): encabezados con los colores de MICA, filtros, fila de títulos fija, montos y fechas con formato, totales con SUBTOTAL y hoja «Léeme».
- Las reglas de Firestore no cambian respecto de la versión 7.

## Novedades de la versión 9

- **Ganancias con tasa efectiva:** 20% por defecto (Ajustes → Impuestos e IA), editable por proyecto en Impuestos: % propio o monto fijo en pesos (`proyecto.gananciasEfectiva`). La alícuota legal queda solo como referencia.
- **Estimado, pagado a cuenta y falta pagar** por impuesto, en Impuestos del proyecto y en el Resultado final del cierre. Las retenciones y percepciones de Ganancias e IIBB bajan lo que falta pagar y la reserva.
- **Cierre del ejercicio** (Impuestos viendo Magna): reparte la Ganancias determinada entre los proyectos y permite liberar la reserva sobrante con un pase de Magna · Reserva fiscal al proyecto.
- **Ficha de préstamos por socio** (`#socio/<id>`, menú «Préstamos por socio»): todos sus préstamos con estado, devoluciones y saldo; se descarga en imagen o PDF (html2canvas y jsPDF desde cdnjs). Cada socio ve la suya.
- **Devolución detallada:** una operación (`operacion`) con un movimiento por bolsillo, cada uno con `aplica: [{ p: id del préstamo, usd }]`; el cálculo de préstamos aplica la devolución a esos préstamos (las devoluciones viejas siguen yendo a los más viejos). Comprobante descargable y anulación desde la ficha.
- Las reglas de Firestore no cambian.

## Novedades de la versión 10

- **Informe de cierre de proyecto** (`js/informeCierre.js`), en Cierre de proyecto → **Ver el informe** y **Descargar PDF**. Es solo para los socios. Las tablas las arma la app con los mismos cálculos de la pantalla (no hay números de la IA): resumen y márgenes, ingresos por factura o certificado, egresos por categoría y subcategoría, proveedores y comprobante, resultado en cascada, impuestos y reserva fiscal, préstamos, lo recibido por cada socio, liquidación paso a paso, reparto final y cotizado contra real por rubro. Sirve como simulación antes de cerrar y como informe después de cerrar.
- **PDF A4** con jsPDF 2.5.1 y jspdf-autotable 3.8.2 (cdnjs): portada con la marca, encabezado y pie con número de página en todas las hojas, y tablas que no se cortan entre páginas (si una tabla entra en una hoja, empieza en la siguiente; el título de cada sección va con su primera tabla).
- **Análisis de la IA opcional:** botón aparte («Agregar análisis»). Recibe las tablas del informe en texto y escribe solo el comentario (máximo unas 400 palabras, tope de 3000 tokens), que se suma al final del informe y del PDF.
- **Margen cotizado:** si el presupuesto no tiene costo cotizado, ya no muestra «100% cotizado» (`margenCotizadoPct` queda vacío) y la pantalla lo dice.
- **De dónde sale Ganancias:** tabla renglón por renglón (`baseGanancias(r)` en `js/impuestos.js`) en Impuestos del proyecto y en Cierre de proyecto («Cómo se calcula Ganancias»), con lo que no se deduce.
- **Paso 5 del cierre:** muestra la parte asignada, el ahorro de Ganancias y lo que falta pasar a Estructura.
- **Control del impuesto al cheque:** el Cierre de proyecto avisa si un gasto de la obra parece impuesto al cheque (la app ya lo calcula aparte; se carga como gasto de Magna · Reserva fiscal).
- El botón de arriba de Cierre de proyecto ahora se llama «Imprimir la pantalla», para no confundirlo con el PDF del informe.
- Las reglas de Firestore no cambian.

## Novedades de la versión 11

- **Magna · IVA y contadora** (`#magnaiva`, `js/vistas/magnaiva.js`, `js/magnaIva.js`). Solo la ve el administrador: en el menú «MICA y Magna» y en «Más». Junta el IVA de toda Magna Desarrollos SRL:
  - **Orígenes:** cada proyecto de MICA, MICA · Estructura, Magna (propio, con la Reserva fiscal) y Río Colorado.
  - **IVA mes a mes de Magna:** débito, crédito, retenciones y percepciones, lo que queda a pagar y lo que queda a favor (técnico y de libre disponibilidad), que pasa al mes siguiente.
  - **Por origen:** débito, crédito, saldo de IVA y pagos a cuenta de IIBB y Ganancias (percepciones de compras y retenciones de cobros).
  - **Compensación de IVA entre proyectos:** con el saldo acumulado hasta el mes elegido, el que tiene IVA a pagar le paga al que tiene crédito a favor, en proporción. Magna (propio) no participa. Al registrar, sale de Magna · Reserva fiscal: pase si cobra un bolsillo de MICA, egreso de la cuenta si cobra Río Colorado. La clase nueva es `compiva`, con `compiva: { de, a }`. `reservaProyecto` no cuenta estos pases como liberación de reserva.
  - **Planilla completa para la contadora:** la misma planilla de siempre más las compras de Río Colorado, la columna «Origen» y la hoja «IVA por origen».
- **Lectura de Río Colorado** (`js/rioColorado.js`): solo lectura de la base de Firebase `riocolorado-1561b` (`proyectos/rio-colorado`: gastos, proveedores e ivamov), con login de Google propio. Lo leído queda en el dispositivo (`mica_rc_v1`). Si no se puede conectar, se puede cargar el respaldo `.json` de esa app. En la vista previa hay datos de ejemplo.
- **Impuestos internos y otros tributos** (`otrosTribARS`) y **no gravado o exento** (`noGravadoARS`) en cada gasto: son costo, pero en la planilla van aparte del neto gravado (`netoGravadoArs`). El IVA se calcula sobre lo gravado.
- **Lectura de facturas con IA:** tiques factura A (código 081), CUIT del comprador (avisa si no es Magna), impuestos internos (impuesto a los combustibles), control de la suma (neto + IVA + internos + percepciones = total) y un ejemplo real de tique de combustible en las instrucciones. Si es combustible o un proveedor que suele ir a Magna, propone cargarlo en Magna · Julio.
- **«Lo pagué yo con mi plata, sin reintegro»** (`fueraDeCaja`): para compras de Magna que paga Julio. El IVA cuenta para Magna, pero no toca saldos de bolsillos ni de la cuenta, no paga impuesto al cheque y no queda a favor de Julio.
- **Proveedor habitual** (`proveedores[].habitual`): la app recuerda a qué bolsillo y categoría van las facturas de Magna de cada proveedor.
- **Categorías de Magna:** se suman «Combustible» y «Materiales de corralón» (una sola vez, `migracionV11`).
- **Río Colorado v6.5** (archivo aparte): Factura C, CUIT del proveedor en cada gasto, percepciones (IIBB, IVA, Ganancias) e impuestos internos, en la carga manual, en la lectura de facturas con IA y en la exportación a Excel.
- Las reglas de Firestore de MICA no cambian.

## Novedades de la versión 12

- **Los operativos pueden proponer gastos de MICA · Estructura y de Magna**, además de los de sus proyectos. Se habilita por persona en **Ajustes → Usuarios y permisos** («Además, gastos de»). Se guarda en `config/permisos` → `usuarios.<socio>.bolsillos` (`["ESTRUCTURA", "MAGNA"]`). Todo queda pendiente hasta que Julio lo aprueba. La Reserva fiscal sigue siendo solo del administrador. Funciones nuevas en `js/permisos.js`: `bolsilloPermitido`, `bolsillosPermitidos` y `BOLS_OPERATIVO`.
- **Si un socio paga con su plata:**
  - En Estructura, queda como préstamo suyo, igual que en las obras.
  - En Magna, es «Lo pagó un socio con su plata, sin reintegro» (`fueraDeCaja`) y se guarda quién pagó (`pagoSinReintegro`; los anteriores a la v12 cuentan como de Julio, `quienPagoSinReintegro`). Ya no es solo del administrador.
- **Quién aportó el crédito fiscal:** en Magna · IVA y contadora, una tabla con las compras de Magna por quién las pagó (`comprasMagnaPorQuien`). La planilla de la contadora dice «Jorge, con su plata (sin reintegro)», por ejemplo.
- **Reglas de Firestore actualizadas** (`bolsilloPermitido`): hay que publicarlas en Firebase.

## Novedades de la versión 13

- **Planilla para la contadora con una fila por comprobante** (`agruparComprobantes` en `js/contadora.js`). Los renglones de una misma factura (mismo tipo, CUIT o proveedor y número de comprobante, sin importar los ceros: «0053-00009410» = «53-9410») se suman en una fila, con la columna «Renglones» y una «Observación». Pasa con las facturas de Río Colorado (un renglón por rubro) y con las de MICA repartidas en varias imputaciones. El detalle por renglón va en la hoja «Compras · detalle». Las facturas sin número quedan sueltas, con un aviso. Vale para la planilla de siempre y para la completa de Magna.
- **CUIT siempre con guiones** en la planilla (`formatoCuit`), también el de Magna en el subtítulo.
- Las reglas de Firestore no cambian.

## Novedades de la versión 14

- **Gasto repartido entre varios destinos** (Cargar → «Repartir entre varios destinos»): proyecto, MICA · Estructura y Magna, en cualquier combinación, con un porcentaje y una imputación o categoría por destino (los porcentajes suman 100%).
  - Se guarda como **una parte por destino**, cada una un gasto común con `reparto: { id, parte, de, pct }` y el mismo comprobante. Saldos, resultados, IVA y planilla no cambian de lógica, y la planilla junta las partes en una fila por comprobante.
  - Monto, IVA, percepciones, impuestos internos y no gravado se reparten por porcentaje; la última parte se lleva el redondeo.
  - Pago de un socio con su plata: préstamo en las partes de proyecto o de Estructura; «sin reintegro» en la de Magna.
  - Los operativos reparten entre lo que tienen habilitado; cada parte llega como un pedido aparte.
  - Editar una parte cambia solo esa parte. «Borrar todo el reparto» manda todas las partes a la papelera.
  - En la lectura con IA, una factura de varios renglones se puede pasar al formulario como reparto («Repartir en el formulario»).
- Las reglas de Firestore no cambian.

## Novedades de la versión 23

### Lo que descuenta el banco, en cada cobro
- **Dos bloques en el cobro.** «Te retuvo el cliente» (IVA, Ingresos Brutos y Ganancias): lo descuenta antes de pagar y suma con lo acreditado hasta dar la factura. «Te descuenta el banco» (impuesto al crédito e Ingresos Brutos): lo saca después, de la plata acreditada, y **no entra en la suma de la factura**.
- **Se propone solo y se puede corregir** la alícuota o el importe: impuesto al crédito con la tasa de Ajustes (0,6 %) e Ingresos Brutos del banco con `impuestos.iibbBanco`, que viene en 0.
- **Datos:** el cobro guarda `banco: { cheque: { alicuota, importe }, iibb: { alicuota, importe } }` y `js/banco.js` (`sincronizar`) registra las salidas de Magna · Reserva fiscal, con la fecha del cobro y `cobroVinculado`:
  - `<cobro>__cheque`: gasto de la reserva, categoría «Impuesto al cheque»;
  - `<cobro>__iibbbanco`: retención del banco (`retsuelta`) con la obra en `origenRet`.
- **Sin contar dos veces:** el impuesto al crédito confirmado reemplaza a la estimación (`chequeDe`). Sigue siendo costo, con su parte computable en Ganancias. Sin el tilde, la app lo estima como siempre.
- **Ingresos Brutos del banco:** pago a cuenta, visible en el libro con la obra como origen. Como ya salió de la Reserva fiscal, la obra lo sigue aportando en «A reservar».
- **Las salidas siguen al cobro:** se corrigen, se borran y se restauran con él. En un proyecto cerrado tampoco se tocan.
- El impuesto al débito (0,6 % de los pagos) sigue estimado.
- **Datos existentes:** no se reescribe nada. En los cobros ya cargados el tilde arranca apagado.
- Las reglas de Firestore no cambian.

## Novedades de la versión 22

### Retenciones y percepciones al detalle
- **Cobro con una línea por retención** (`js/vistas/cobro.js`): impuesto (IVA, Ingresos Brutos, Ganancias, SUSS u otra), N° de certificado, importe, base, alícuota, fecha, provincia, régimen, quién retuvo y su CUIT. Además, N° de orden de pago y de transferencia. No se guardan archivos ni enlaces.
- **Datos:** el cobro guarda `retenciones: [{ id, imp, jurisdiccion, regimen, agente, cuit, certificado, fecha, base, alicuota, importe }]`, `aplicadoARS`, `ordenPago` y `transferencia`. `retGan`, `retIVA`, `retIIBB`, `retOtras` y `retencionesARS` salen de la suma de las líneas (`totalesDe`): el resto de los cálculos no cambia.
- **Control al guardar** (`controlar`): acreditado + retenciones = lo aplicado a la factura, y cada retención contra la esperada (`esperadas`, con las tasas del proyecto). **Avisa y no bloquea:** pide tocar «Guardar igual». Tolera $ 1 por redondeo.
- **Mínimo de Ganancias que no se retiene:** general en Ajustes → Impuestos e IA (`impuestos.minimoRetGan`, viene en $ 67.170) o propio de cada proyecto (`retenciones.ganMinimo`).
- **Leer con IA** en el cobro: se suben juntos la orden de pago, el comprobante y los certificados, y completa el formulario en amarillo.

### Libro de retenciones y percepciones (`#retenciones`)
- `js/retenciones.js` (`todas`) junta las retenciones de los cobros, las percepciones de las compras, las que descuenta el banco y las percepciones de Río Colorado (solo para el administrador y solo en Magna). Muestra lo del nivel elegido en «Viendo»: proyecto, MICA o Magna. Cada una tiene un solo origen: nada se cuenta dos veces.
- Filtros por período, impuesto, origen, tipo y estado, totales, aviso de certificados que faltan y Excel.
- **Estado, calculado por la app** (`conEstado`): «Ya descontada» (con el mes o el ejercicio), «Una parte a favor» o «Queda a favor». Cada retención se descuenta de su propio impuesto en Magna, empezando por la más vieja. SUSS y otras quedan a la vista, sin descontarse de nada.
- **Retención del banco:** movimiento clase `retsuelta` (egreso de Magna · Reserva fiscal, con `origenRet` MAGNA o ESTRUCTURA). No es gasto.
- **Percepción de IIBB:** se puede anotar la provincia (`percIIBBjur`). Es informativo: se siguen sumando todas.

### Impuestos
- Viendo Magna: **IVA por mes** con saldo técnico y de libre disponibilidad por separado, **Ingresos Brutos por mes** (sobre lo cobrado) y **Ganancias por ejercicio** (enero a diciembre), con la parte de cada proyecto, retenciones, percepciones, cheque computable y anticipos. El sobrante de un impuesto no compensa otro.
- Viendo un proyecto: Ingresos Brutos por mes. Viendo MICA: total de lo retenido y percibido.
- Los pagos de impuestos de la Reserva fiscal pueden decir qué mes pagan (`periodoImp`). Si no, se toma el mes anterior (en Ganancias, el año del pago).

### Anticipo en más de una factura
- El botón «Otra factura de anticipo» sigue hasta completar el anticipo del contrato, y cada una dice «1 de 2», «2 de 2».
- **Amortización:** la cuota sale del anticipo completo del contrato y no de lo facturado hasta ese día. En el último certificado previsto se descuenta todo lo que queda.

### Datos existentes
- **No se reescribe nada.** Los cobros que solo tienen totales se muestran con una línea por impuesto y el certificado «a completar», armada al leerlos (`lineasDe`). Recién se guardan con líneas si se editan. Saldos, cierres y liquidaciones no cambian.

### Otros
- La planilla de la contadora trae una fila por retención, con todos los datos y el estado.
- La guía de uso muestra siempre la versión actual.
- Las reglas de Firestore no cambian.

## Novedades de la versión 21

### Compraventa de IVA imputada a cada obra
- **Quién usó el crédito:** el cálculo mes a mes (`motor`) ahora también reparte, dentro de MICA, qué obra (o Estructura) usó el crédito de Magna o de Río Colorado: las que ese mes tenían IVA a pagar, en proporción (`paresO`). La tabla de compraventa lo muestra debajo de «MICA» («Usó: …»).
- **Registrar una compra de MICA:** la ventana muestra un renglón por obra, con el crédito propuesto (editable) y **de dónde paga**:
  - **Reserva de IVA de la obra** (la opción de siempre): el 50 % sale de Magna · Reserva fiscal hacia Magna (o al fondo de Río Colorado) a cuenta de la obra, y el otro 50 % —el ahorro— vuelve de la reserva al bolsillo de la obra (pase clase `ahorroiva`). Lo que falta reservar no cambia.
  - **Bolsillo de la obra:** el 50 % sale de la caja de la obra; su reserva de IVA queda con sobrante.
  - **MICA · Estructura:** paga Estructura; la obra ahorra todo el crédito.
  - **Magna · Reserva fiscal, sin imputar:** como en la v20. Es la única opción para Estructura (junto con «MICA · Estructura») y para las obras cerradas.
- **Datos:** `compiva` ahora lleva `origen`, `proyecto` (vacío si no se imputa) y `fuente`. Los movimientos de un mismo registro comparten `lote`. Lo registrado en la v20, sin `origen`, sigue contando para el total de cada par.
- **Efecto en la obra:**
  - `ivaProyecto` devuelve `comprado` y `aPagar` (saldo menos lo comprado). La reserva de IVA y la pantalla Impuestos usan `aPagar`; lo que la obra pagó de su reserva baja «Ya reservado».
  - `resumenProyecto` suma `ahorroIvaUsd` (crédito menos lo pagado, al MEP del día) en el resultado: aparece como «Ahorro por IVA comprado» en Impuestos, Liquidación e informe de cierre. No cambia la base de Ganancias.
- **Proyecto cerrado:** la guardia también mira `compiva.proyecto`.
- Las reglas de Firestore no cambian.

## Novedades de la versión 20

### Proyecto cerrado = totalmente cerrado
- **Qué queda bloqueado:** nada de un proyecto cerrado se puede cargar, cambiar ni borrar: movimientos (gastos, cobros, pases, préstamos, incluidos los que vienen de «Leer factura», «Interpretar» y repartos), certificados, facturas y cobros, avance, ítems, presupuesto y línea base, ni los datos del proyecto.
- **Dónde se controla:** la guardia está en `db.js` (`ponerGuardia`, la instala `js/cerrado.js`). Así ninguna pantalla se la saltea y avisa con un mensaje (evento `mica-bloqueado`).
- **Cómo se ve:**
  - las pantallas del proyecto muestran el aviso y quedan de solo lectura (se puede mirar y exportar);
  - en Cargar, el proyecto cerrado no aparece como destino. Si está elegido arriba («Viendo»), la app avisa y el destino arranca vacío;
  - los pedidos de los operativos para un proyecto cerrado no se pueden hacer ni aprobar (sí rechazar).
- **Reabrir:** solo desde **Ajustes → Proyectos → «Reabrir proyecto»** (o desde Cierre de proyecto), con doble confirmación: una ventana que explica qué pasa y después el botón «Reabrir» con doble toque. Queda registrado en `reaperturas` y `reabiertoPor`. El selector de estado no permite pasar de «Cerrado» a otro.

### IVA de Magna
- **IVA hoy:** cuánto se pagaría si el mes cerrara hoy, cuánto se puede facturar todavía sin pagar IVA (lo que queda a favor / 21 %) y cuánto queda a favor.
- **¿Me conviene facturar?:** simulador por proyecto, neto e IVA, para este mes y el que viene. Muestra:
  - el IVA de la factura y la retención del cliente;
  - cuánto lo cubre el crédito de MICA y cuánto el de Magna o Río Colorado (al 50 %);
  - cuánto va a ARCA y cuánto le cuesta al proyecto.

  No guarda nada.
- **Compraventa de IVA entre cuentas, siempre al 50 %** (reemplaza la compensación entre proyectos).
  - Cuentas: **MICA** (sus obras y Estructura, que comparten la Reserva fiscal), **Magna** y **Río Colorado**.
  - Cálculo mes a mes (`motor` en `magnaIva.js`): cada cuenta cubre su débito primero con su crédito y lo que le quedó a favor. Lo que le falta lo cubre el crédito que sobra en las otras, en proporción; lo que no alcanza va a ARCA. Un crédito cuenta como usado recién cuando bajó de verdad un pago.
  - «Registrar» guarda un movimiento `compiva` con `{ de, a, credito, pct: 50 }` por el 50 % del crédito: MICA paga desde Magna · Reserva fiscal y Magna desde su bolsillo; Río Colorado entra o sale de la cuenta.
  - Las compensaciones viejas (al 100 %, entre proyectos) se pasan a cuentas, y las que quedaban dentro de MICA no cuentan.
- **Crédito de Magna: cuánto puso cada uno:** crédito aportado por cada socio (compras sin reintegro) y por la cuenta de Magna. Lo vendido se reparte en proporción y a cada socio le toca el 50 %. «Pagar» registra un egreso de Magna (clase `pagoiva`, `socio`) y la fila queda «Saldado».
- Las reglas de Firestore no cambian.

## Novedades de la versión 19

- **Notas de crédito de compras.** En «Comprobante» hay dos tipos nuevos: **«Nota de crédito A»** y **«Nota de crédito B o C»**. Por dentro siguen siendo comprobantes A o B (`fiscal`), con `notaCredito: true` y **todos los importes en negativo**: total, IVA, percepciones, impuestos internos y no gravado. Si se tipean en positivo, la app los pasa a negativo y avisa. Si en una factura común se escribe un monto negativo, la app pide elegir «Nota de crédito».
- **Qué hace en las cuentas:**
  - resta del costo del proyecto (o de Estructura o Magna), en la imputación elegida;
  - resta del IVA crédito y de las percepciones (IVA, IVA por origen, Magna · IVA y contadora);
  - devuelve la plata al bolsillo, porque la factura se cargó completa: factura − nota de crédito = lo que se pagó.
- **«Aplicar sobre una factura»** (optativo):
  - lista las facturas ya cargadas con número de comprobante, una por comprobante (las repartidas van juntas), primero las del mismo proveedor;
  - al elegir una, propone el mismo destino, imputación y reparto, y quién la pagó;
  - se guarda en `ncFactura: { numero, fecha, ids }`.
- **Pagada por un socio:** si la nota de crédito es de algo que pagó un socio con su plata, su «préstamo» vinculado queda en negativo (`rebaja: true`, `aplicaA`: el préstamo de la factura). En el cálculo de préstamos es una **rebaja**: desde su fecha baja primero el capital del préstamo de esa factura y después su interés. No es una devolución ni mueve plata. Se ve en la ficha del socio («nota de crédito», «NC fecha») y en Socios. «Sin reintegro» también se puede usar.
- **«Leer factura» con IA:** reconoce las notas de crédito por el título o el código (003, 008, 013, 110, 112, 113 y 114). Muestra todo en negativo y, si trae impresa la factura que corrige y está cargada, la deja aplicada. La ventana de revisión tiene los tipos nuevos y «Aplicar sobre la factura». El modelo de ejemplo es la nota de crédito A 0053-00004478 de Prevedello.
- **Planilla de la contadora:** la nota de crédito va en su propia fila como «Nota de crédito A» (o «B o C»), en negativo, con la columna «Factura que corrige». Esa columna aparece también en la planilla común cuando hay notas de crédito. «Observación» avisa si no dice qué factura corrige o si esa factura no está en el período. La lista de movimientos y el Excel completo dicen «Nota de crédito».
- El bloque «Comprobante» del formulario pasa a ocupar su propio renglón (en el celular, en dos columnas).
- Las reglas de Firestore no cambian.

## Novedades de la versión 18

- **Importar la factura de ARCA (PDF)** en la factura de anticipo, en los certificados y en la devolución del fondo de reparo. La app lee el texto del PDF directamente (con pdf.js, sin IA y sin clave), de la primera hoja, y completa en el formulario: número (punto de venta y número), fecha de emisión, vencimiento del pago, IVA, tipo de cambio (facturas en dólares) y, en anticipo y fondo de reparo, el monto sin IVA. El CAE y su vencimiento van a las notas. Lo que completa queda marcado en amarillo. **No se guarda nada hasta tocar «Guardar»**, y se puede cambiar cualquier dato antes. El PDF no se guarda: solo los datos.
- **Vencimiento:** si en ARCA no se completó (figura el mismo día de la emisión), se calcula con el plazo de pago del contrato.
- **Período del certificado:** solo se toma si la factura trae un período facturado de verdad (desde distinto de hasta). La fecha de emisión del certificado no se toca.
- **Controles antes de guardar:**
  - que el emisor sea Magna y el receptor el cliente del proyecto (por CUIT);
  - que neto + IVA dé el total;
  - que la factura no esté ya cargada;
  - que la moneda coincida con la del contrato;
  - que no se pase del anticipo o del fondo retenido;
  - en certificados, que el neto coincida con el del certificado.

  También avisa si hay varias alícuotas de IVA. Las notas de crédito y débito, los PDF escaneados y los PDF que no son de ARCA se rechazan con un mensaje claro. Si es factura B, separa el IVA al 21 % y avisa.
- **IVA de certificados y facturas:** se redondea a centavos sobre el neto, como en ARCA, así el total en pesos coincide con el de la factura.
- Las reglas de Firestore no cambian.

## Novedades de la versión 17

- **Respaldo en Google Drive con aviso.** Si pasaron 7 días o más desde el último respaldo (o nunca se hizo), arriba aparece «Respaldo hace X días» (o «Sin respaldo en Drive») con el botón **Respaldar**. La ✕ lo esconde hasta la próxima vez que se abra la app. Solo lo ve Julio (administrador), con la app en la nube y con datos cargados.
- **Cómo respalda:** la primera vez Google pide permiso para Drive con el permiso `drive.file`: la app solo ve los archivos que ella misma crea. Sube el mismo `.json` que «Descargar respaldo» (todas las colecciones y la configuración) a la carpeta «MICA Gestión respaldos», con nombre `MICA_respaldo_AAAA-MM-DD_HHMM.json`. Deja las últimas 10 copias; las más viejas van a la papelera de Drive (no se borran del todo). Si la carpeta se borra o se manda a la papelera, la crea de nuevo. El permiso se guarda en memoria 50 minutos. Si el navegador bloquea la ventana de Google, usa redirección y, al volver, sigue solo con el respaldo.
- **El último respaldo queda en `config/backup`** (fecha, archivo, tamaño y carpeta): el aviso se actualiza en todos los dispositivos.
- **Ajustes → Datos y respaldo → Respaldo en Google Drive:** estado (verde si está al día, naranja si venció), último archivo, «Respaldar ahora en Drive», «Abrir carpeta», cada cuántos días avisar (0 = sin aviso) y cuántas copias conservar.
- **Restaurar desde respaldo** (sirve el de Drive o el descargado): muestra por colección cuántos registros tiene el archivo, cuántos hay ahora y cuántos faltan, y **agrega solo los que faltan**, sin pisar ni borrar nada. Lo que se borró después del respaldo (está en la papelera) no se vuelve a agregar. «Reemplazar todo» queda como opción de emergencia.
- **Paso único:** activar la **Google Drive API** en el proyecto de Google Cloud de Firebase: entrar a console.cloud.google.com con la cuenta dueña de Firebase, elegir el proyecto de la app, ☰ → **APIs y servicios → Biblioteca**, buscar **Google Drive API** y tocar **Habilitar**. No hace falta crear claves.
- Las reglas de Firestore no cambian (`config/backup` lo escribe solo el administrador, como el resto de `config`).

## Novedades de la versión 16

- **Río Colorado 7.7: facturas con descuento y notas de crédito.** La planilla completa para la contadora toma de cada gasto de Río Colorado el **total del comprobante** (`totalComprobanteARS`) y no lo pagado (`montoARS`). Si una factura se pagó con descuento (por ejemplo, 5 % en Mercatón), va la factura entera con todo su IVA y en «Observación» dice cuánto se pagó de verdad: el descuento no es fiscal.
- **Notas de crédito en su propia fila,** como «Nota de crédito A» (o B, C), con todo en negativo: restan del neto, del IVA crédito y de las percepciones en la planilla, en el resumen y en IVA por origen. Nueva columna «Factura que corrige» (`comprobantesAsociados`). «Observación» avisa si una nota de crédito no dice qué factura corrige o si esa factura no está en la planilla (puede ser de otro período). El panel de Río Colorado cuenta las notas de crédito y avisa las que no tienen factura asociada.
- **Gastos viejos de Río Colorado** (sin `totalComprobanteARS`): se leen como antes, el monto es el total.
- **La mano de obra sin factura de Río Colorado** («Sin IVA / sin factura») ya no aparece en la planilla de la contadora, tampoco en «Gastos sin factura».
- Las reglas de Firestore no cambian.

## Novedades de la versión 15

- **Versión y fecha a la vista:** «Versión 15 · 03/11/2026» abajo del menú en la computadora, en «Más» en el celular y en la pantalla de entrada. Sale de `js/version.js` (`VERSION = { numero, fecha }`), que se actualiza en cada entrega junto con la caché de `sw.js`.
- **Las actualizaciones se ven enseguida:** el service worker pide los archivos con `cache: "no-cache"`, así el navegador siempre pregunta al servidor si hay una versión nueva. Antes podía seguir usando, hasta 10 minutos, la copia que guarda GitHub Pages.
- Las reglas de Firestore no cambian.

