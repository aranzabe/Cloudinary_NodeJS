# Subida de archivos con Express, express-fileupload y Cloudinary

En este ejemplo se muestra cómo subir archivos (imágenes) desde un cliente HTML/JavaScript a un servidor Node.js con **Express** y **express-fileupload**, y cómo almacenarlos en **Cloudinary** en lugar de guardarlos en disco local. El servidor devuelve la URL segura (`secure_url`) que proporciona Cloudinary y el cliente la usa para mostrar la imagen.

## Idea general

El flujo es este:

1. El cliente selecciona un archivo y lo envía al servidor con `fetch` y un `FormData`.
2. El servidor recibe el archivo gracias a `express-fileupload` (se guarda temporalmente en disco), lo valida y lo sube a Cloudinary.
3. Cloudinary responde con los datos del recurso subido, entre ellos `secure_url` (URL pública de la imagen) y `public_id` (identificador del recurso).
4. El servidor devuelve esa información al cliente en formato JSON.
5. El cliente muestra el mensaje de respuesta y visualiza la imagen usando la `secure_url` devuelta por Cloudinary.

---

## Configuración de Cloudinary

### 1. Variables de entorno

Las credenciales de Cloudinary **no se escriben en el código**, se leen de variables de entorno. En el proyecto hay un archivo `.env.example` con la plantilla:

```env
PORT="9090"

DB_NAME=""
DB_USER=""
DB_PASSWORD=""

CLOUDINARY_API_KEY=xxxxxxxxxxxx
CLOUDINARY_API_SECRET=yyyyyyyyyyyyyyyyyyyyyyyyyyyyy
CLOUDINARY_CLOUD_NAME=zzzzzzzz
CLOUDINARY_URL=cloudinary://xxxxxxxxxxxx:yyyyyyyyyyyyyyyyyyyyyyyyyyyyy@zzzzzzzz
```

Para ejecutar el ejemplo:

1. Copia `.env.example` a `.env`.
2. Sustituye los valores `xxxxxxxxxxxx`, `yyyyyyyyyyyyyyyyyyyyyyyyyyyyy` y `zzzzzzzz` por los datos reales de tu cuenta de Cloudinary (los encontrarás en el *Dashboard* de Cloudinary).
3. No subas el archivo `.env` al repositorio (contiene secretos). El `.env.example` sí puede versionarse porque solo contiene valores de ejemplo.

### 2. Configuración del SDK

En `helpers/funciones-cloudinary.js` se configura el SDK de Cloudinary (v2) con las variables de entorno:

```js
import dotenv from 'dotenv';
dotenv.config();
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});
```

- `cloud_name`: nombre de tu cuenta/cloud en Cloudinary.
- `api_key` y `api_secret`: credenciales de la API (identifican y autorizan a tu aplicación).

Con esto, cualquier llamada a `cloudinary.uploader...` se hace contra tu cuenta.

---

## Parte servidor

### 1. Middleware de recepción de archivos

Se instala `express-fileupload` y se configura en la clase `Server` (`app/server.js`):

```js
import fileUpload from 'express-fileupload';

this.app.use(fileUpload({
    useTempFiles: true,
    tempFileDir: '/tmp/',
    createParentPath: true
}));
```

- `useTempFiles: true`: el archivo subido se guarda temporalmente en disco (no solo en memoria).
- `tempFileDir: '/tmp/'`: carpeta temporal donde se almacena mientras se procesa.
- `createParentPath: true`: si la carpeta de destino no existe, la crea automáticamente.

Esto es importante porque, para subirlo a Cloudinary, el helper usa la ruta temporal del archivo (`tempFilePath`).

Además, se sirve la carpeta `public` como estática para poder abrir el cliente desde el navegador:

```js
this.app.use(express.static('public')); // Cliente: http://localhost:9090/
```

### 2. Ruta de subida

En `routes/uploads-routes.js` se define la ruta y se aplica un middleware de validación antes del controlador:

```js
import { Router } from 'express';
import { validarArchivoSubir } from '../middlewares/validar-archivo.js';
import { cargarArchivo, eliminarArchivo } from '../controllers/uploads-controller.js';

export const router = Router();

router.post('/', validarArchivoSubir, cargarArchivo);
router.delete('/:id', eliminarArchivo);
```

La ruta se monta en `app/server.js` con el prefijo `/api/uploads`:

```js
this.uploadsPath = '/api/uploads';
this.app.use(this.uploadsPath, uploadsRoutes);
```

Por tanto, la subida se hace con un `POST` a `http://127.0.0.1:9090/api/uploads`.

### 3. Validación del archivo recibido

En `middlewares/validar-archivo.js` se comprueba que llega un archivo con el nombre de campo `archivo`:

```js
export const validarArchivoSubir = (req, res, next) => {
    if (!req.files || Object.keys(req.files).length === 0 || !req.files.archivo) {
        return res.status(400).json({
            msg: 'No hay archivos que subir - validarArchivoSubir'
        });
    }
    next();
};
```

Es importante que el nombre del campo (`archivo`) coincida con el nombre que se usa en el cliente al hacer el `append` del `FormData`.

### 4. Controlador

En `controllers/uploads-controller.js` se llama al helper que sube el archivo a Cloudinary y se devuelve la URL:

```js
const cargarArchivo = async (req, res = response) => {
    try {
        // Se admiten imágenes (png, jpg, jpeg, gif por defecto) y se guardan en la carpeta 'imgs' de Cloudinary.
        const { secure_url, public_id } = await subirArchivo(req.files, undefined, 'imgs');

        console.log("secure url:", secure_url, '       public-id: ', public_id);
        res.json({ secure_url, public_id });
    } catch (msg) {
        res.status(400).json({ msg });
    }
};
```

- `req.files` contiene los archivos subidos (los inyecta `express-fileupload`).
- `undefined` hace que se usen las extensiones permitidas por defecto (`png`, `jpg`, `jpeg`, `gif`).
- `'imgs'` es la carpeta (folder) de destino dentro de tu cloud de Cloudinary.
- La respuesta al cliente incluye `secure_url` (URL HTTPS de la imagen) y `public_id`.

### 5. Helper que sube el archivo a Cloudinary

En `helpers/funciones-cloudinary.js` está la lógica de validación y subida:

```js
export const subirArchivo = async (files, extensionesValidas = ['png','jpg','jpeg','gif'], carpeta = 'imgs') => {
    return new Promise(async (resolve, reject) => {
        const { archivo } = files;
        const nombreCortado = archivo.name.split('.');
        const extension = nombreCortado[nombreCortado.length - 1];

        // Validar la extension
        if (!extensionesValidas.includes(extension)) {
            return reject(`La extensión ${extension} no es permitida - ${extensionesValidas}`);
        }

        const { tempFilePath } = archivo;

        try {
            const uploaded = await cloudinary.uploader.upload(tempFilePath, { folder: carpeta });
            const { secure_url, public_id } = uploaded;
            resolve({ secure_url, public_id });
        } catch (error) {
            reject(error);
        }
    });
};
```

Puntos clave:

- Se extrae `archivo` de `req.files` y se valida su extensión.
- Se toma `tempFilePath`, la ruta temporal donde `express-fileupload` dejó el archivo.
- Se sube con `cloudinary.uploader.upload(tempFilePath, { folder: carpeta })`. Cloudinary almacena el recurso y lo devuelve.
- De la respuesta de Cloudinary se obtienen `secure_url` y `public_id`, que se devuelven al controlador.
- A diferencia de guardarlo en local, aquí no se hace `archivo.mv()` a una carpeta propia: el almacenamiento lo gestiona Cloudinary.

También existe `borrarArchivo(idArchivo, carpeta)`, que elimina un recurso de Cloudinary mediante `cloudinary.uploader.destroy(...)`.

---

## Parte cliente

El cliente está en `public/index.html` y se sirve desde el propio Express (`http://localhost:9090`).

### 1. Selección del archivo

Se usa un `input type="file"` oculto y un botón "Examinar..." que dispara el selector del sistema:

```html
<input type="file" id="fileInput" accept="image/png,image/jpeg,image/jpg,image/gif">
<button type="button" id="btnExaminar">Examinar...</button>
```

```js
const fileInput = document.getElementById('fileInput');
const btnExaminar = document.getElementById('btnExaminar');

btnExaminar.addEventListener('click', function () {
    fileInput.click();
});
```

Al cambiar el input, se guarda la referencia al archivo seleccionado y se muestra una vista previa local con `URL.createObjectURL(file)`.

### 2. Envío con FormData y fetch

Para enviar el archivo se construye un `FormData` y se envía por `POST` al endpoint del servidor:

```js
const formdata = new FormData();
formdata.append("archivo", fileInput.files[0], file.name);

const requestOptions = {
    method: "POST",
    body: formdata,
    redirect: "follow"
};

fetch("http://127.0.0.1:9090/api/uploads", requestOptions)
    .then((response) => response.text().then((result) => ({ ok: response.ok, status: response.status, result })))
    .then(({ ok, status, result }) => {
        console.log('Respuesta servidor:', status, result);
        const data = JSON.parse(result);
        // ... usar data.secure_url
    })
    .catch((error) => console.error(error));
```

Detalles importantes:

- El nombre `'archivo'` en `formdata.append('archivo', ...)` debe coincidir con el que espera el servidor (`req.files.archivo`).
- **No hay que fijar manualmente la cabecera `Content-Type`**. Cuando se envía un `FormData`, el navegador añade automáticamente `multipart/form-data` con el `boundary` correcto. Si se fuerza a mano, el `boundary` no coincide con el del cuerpo real y el servidor no parsea bien el archivo.
- La respuesta del servidor es JSON (`{ "secure_url": "...", "public_id": "..." }` o `{ "msg": "..." }` en caso de error).

### 3. Mostrar la imagen devuelta por Cloudinary

Si la subida va bien, el servidor responde con la `secure_url` de Cloudinary. El cliente la usa directamente para mostrar la imagen (no apunta a una carpeta local del servidor, sino a la URL de Cloudinary):

```js
const urlImagen = data.secure_url;

mostrarEstado('Archivo subido correctamente.', 'ok');
previewImg.src = urlImagen;   // muestra la imagen servida por Cloudinary
```

Además, la URL se añade a la galería de la página:

```js
if (imagenesHardcodeadas.indexOf(urlImagen) === -1) {
    imagenesHardcodeadas.unshift(urlImagen);
    renderGaleria(imagenesHardcodeadas);
}
```

La galería distingue entre URLs absolutas (`https://res.cloudinary.com/...`) y nombres locales, por lo que puede mostrar tanto las imágenes de ejemplo como las recién subidas:

```js
function resolverSrc(imagen) {
    if (/^https?:\/\//i.test(imagen)) return imagen;
    return '/uploads/imgs/' + encodeURIComponent(imagen);
}
```

En este ejemplo, al subir a Cloudinary, lo que se pinta en la galería es la `secure_url` devuelta por la API.

---

## Prueba rápida

1. Instalar dependencias: `npm install`
2. Crear el `.env` a partir de `.env.example` y rellenar tus credenciales de Cloudinary.
3. Arrancar el servidor: `node app/app.js` (o con nodemon).
4. Abrir en el navegador: `http://localhost:9090`
5. Pulsar **Examinar...**, elegir una imagen y pulsar **Subir archivo**.

Si la subida es correcta, el servidor devolverá la `secure_url` de Cloudinary y la imagen se mostrará en la vista previa y en la galería usando esa URL.
