import express from 'express';
import cors from 'cors';
import fileUpload from 'express-fileupload';
import {router as userRoutes} from '../routes/user-routes.js';
import {router as uploadsRoutes} from '../routes/uploads-routes.js';

class Server {

    constructor() {
        this.app = express();
        this.usuariosPath = '/api/usuarios';
        this.uploadsPath  = '/api/uploads';

        //Middlewares
        this.middlewares();

        this.routes();
        
    }

    middlewares() {
        this.app.use(cors());
        this.app.use(express.json());

        // Fileupload - Carga de archivos.
        this.app.use( fileUpload({
            useTempFiles : true,
            tempFileDir : '/tmp/',
            createParentPath: true  //Con esta opción si la carpeta de destino no existe, la crea.
        }));

        // console.log("Middleware fileUpload configurado");

        this.app.use(express.static('public'));
    }

    routes(){
        this.app.use(this.usuariosPath , userRoutes);
        this.app.use(this.uploadsPath, uploadsRoutes);
    }

    listen() {
        this.app.listen(process.env.PORT, () => {
            console.log(`Servidor escuchando en: ${process.env.PORT}`);
        })
    }
}

export {Server};