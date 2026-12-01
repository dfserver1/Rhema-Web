# Auditoría de Seguridad, Stack Tecnológico y Vulnerabilidades — Rhema-Web (PWA & Hosting)

**Fecha de evaluación:** 30 de noviembre de 2026  
**Auditor:** Gemini AI Engine  
**Repositorio / Ruta:** `C:\Proyectos\Rhema-Web`  
**Objetivo:** Registro integral de estado, arquitectura estática, auditoría de seguridad web/PWA, remediaciones técnicas listas para aplicar mediante OpenCode/Harness y checklist de verificación para re-auditoría.

---

## 1. Resumen de Stack Tecnológico y Despliegue

- **Tipo de Repositorio:** Distribución pública de artefactos estáticos compilados (Flutter Web Release).
- **Plataforma de Alojamiento:** **GitHub Pages** (`https://dfserver1.github.io/Rhema-Web/`)
- **Motor Web de Ejecución:** Flutter Web Engine (CanvasKit / HTML Renderer + `main.dart.js` optimizado)
- **Service Worker / Caché PWA:** `pwa-worker.js` + manifiesto de recursos `pwa-assets.js` con huella criptográfica SHA-256 (generado por `scripts/prepare_web_preview.py`).
- **Páginas de Soporte Legal:** HTML5 nativo semántico (`eliminar-cuenta.html`, `normas-comunidad.html`, `privacidad.html`).
- **Control de Caché del Servidor:** Archivo `_headers` (inactivo bajo GitHub Pages).

---

## 2. Hallazgos y Vulnerabilidades Identificadas

### [VULN-WEB-01] [SEVERIDAD MEDIA] Ineficacia del archivo `_headers` en GitHub Pages y falta de cabeceras HTTP de seguridad
- **Archivo afectado:** `_headers`
- **Diagnóstico:** El archivo `_headers` solo es interpretado por plataformas como Cloudflare Pages o Netlify. GitHub Pages **ignora por completo** este archivo y sirve todas las respuestas HTTP sin cabeceras de seguridad fundamentales (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`).
- **Impacto:** 
  1. La aplicación puede ser embebida en iframes externos maliciosos, abriendo vectores de *clickjacking*.
  2. No hay protección a nivel de cabecera contra inyección o carga de recursos externos no autorizados.
- **Remediación Correctiva:**
  - **Opción A (Inmediata, sin cambio de hosting):** Inyectar políticas defensivas mediante `<meta>` tags en todos los archivos `.html` (ver [VULN-WEB-02]).
  - **Opción B (Recomendada para producción con dominio propio):** Apuntar el DNS del dominio personalizado a **Cloudflare** (con proxy activo) y configurar *Transform Rules / Response Headers* para inyectar las cabeceras HTTP de seguridad, o migrar el repositorio de distribución a **Cloudflare Pages** (donde el archivo `_headers` sí tiene efecto nativo directo).

---

### [VULN-WEB-02] [SEVERIDAD MEDIA] Ausencia de meta-etiquetas de `Content-Security-Policy` (CSP) en `index.html` y páginas legales
- **Archivos afectados:** `index.html`, `eliminar-cuenta.html`, `privacidad.html`, `normas-comunidad.html`
- **Diagnóstico:** Ningún documento HTML del paquete web incluye directivas CSP mediante `<meta http-equiv="Content-Security-Policy">`.
- **Impacto:** Si un script malicioso lograse inyectarse en el DOM mediante manipulación de URLs o extensiones del navegador, no existiría barrera que impida conexiones a servidores remotos no autorizados.
- **Remediación Correctiva:**
  Agregar dentro de la etiqueta `<head>` de `index.html`, `eliminar-cuenta.html`, `privacidad.html` y `normas-comunidad.html` las siguientes directivas:

```html
<!-- En <head> de index.html y páginas legales -->
<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: gap: https://*.supabase.co; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none';">
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<meta name="referrer" content="strict-origin-when-cross-origin">
```

---

### [VULN-WEB-03] [SEVERIDAD MEDIA] Persistencia de diario íntimo en `localStorage` no aislado
- **Componente:** `main.dart.js` (generado a partir de `local_storage_service.dart`)
- **Diagnóstico:** Al ejecutarse en navegador, `FlutterSecureStorage` almacena las entradas del diario de oración íntimo en `window.localStorage` (`rhema_intimate_prayers`).
- **Impacto:** Cualquier persona con acceso físico temporal al navegador o cualquier extensión instalada con permiso de lectura de pestañas puede leer el diario íntimo en texto plano.
- **Remediación Correctiva:**
  En `eliminar-cuenta.html` y `privacidad.html` se debe destacar claramente:
  > *Nota de privacidad en versión Web:* La versión web guarda el diario íntimo en el almacenamiento local del navegador. Si utilizas un equipo público o compartido, recuerda borrar los datos del navegador o el almacenamiento del sitio al finalizar la sesión.

---

### [VULN-WEB-04] [SEVERIDAD BAJA] Invalidez de sesión en navegador tras eliminar cuenta
- **Archivos afectados:** `pwa-worker.js`, `index.html`
- **Diagnóstico:** Cuando se solicita la eliminación de la cuenta a través de la función serverless o la página `eliminar-cuenta.html`, los datos cacheados por el Service Worker (`rhema-STATIC_ASSETS`) permanecen intactos en el dispositivo cliente.
- **Impacto:** Aunque las llamadas al backend quedan revocadas al borrarse el usuario de Supabase Auth, la UI local del navegador puede seguir mostrando datos en caché si no se limpia el `IndexedDB` y `localStorage`.
- **Remediación Correctiva:**
  En el flujo de cierre o eliminación de cuenta en web, disparar una rutina explícita de limpieza:
  ```javascript
  // Limpieza total de almacenamiento del cliente
  localStorage.clear();
  sessionStorage.clear();
  if ('caches' in window) {
    caches.keys().then(keys => keys.forEach(key => caches.delete(key)));
  }
  ```

---

## 3. Verificaciones de Seguridad del Binario Compilado

- [x] **Inspección de `main.dart.js`:** Se verificó mediante análisis de patrones regex que el archivo JS de producción **no** contiene variables privadas como `SUPABASE_SERVICE_ROLE_KEY` ni tokens JWT con permisos administrativos.
- [x] **Modo Offline Validado:** La compilación web actual opera en modo seguro offline, sin credenciales de base de datos expuestas en el binario estático.
- [x] **Exclusión de Sourcemaps:** Los archivos `.map` y `.symbols` fueron eliminados exitosamente antes de publicar en GitHub Pages, protegiendo los nombres de métodos internos.

---

## 4. Checklist de Remediación y Re-Auditoría (Rhema-Web)

Marca cada casilla a medida que se completen las mejoras correctivas desde el harness:

- [ ] **[ ] W-01:** Incorporadas las meta-etiquetas de CSP (`Content-Security-Policy`), `X-Content-Type-Options` y `referrer` en `index.html`.
- [ ] **[ ] W-02:** Incorporadas las meta-etiquetas de seguridad en `eliminar-cuenta.html`, `privacidad.html` y `normas-comunidad.html`.
- [ ] **[ ] W-03:** Añadida la advertencia sobre `localStorage` en entornos de navegador compartido en `privacidad.html`.
- [ ] **[ ] W-04:** Añadido el script de purga de caché y `localStorage` al confirmar eliminación de cuenta en `eliminar-cuenta.html`.
- [ ] **[ ] W-05:** Verificación de carga correcta de fuentes y CanvasKit sin bloqueos provocados por la directiva CSP.
- [ ] **[ ] W-06:** Re-verificación de que ningún archivo de configuración privado (`.env`, `build-env.json`, etc.) sea copiado a este repositorio en futuras ejecuciones de `PUBLICAR-RHEMA-WEB.bat`.

*Una vez marcados todos los puntos anteriores, solicitar la ejecución de la re-auditoría automatizada de Gemini.*
