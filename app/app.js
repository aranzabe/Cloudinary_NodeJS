import dotenv from 'dotenv';
dotenv.config()

import { Server } from './server.js';
const server = new Server();

server.listen();


// console.log(`Datos de conexión: ${process.env.DB_NAME} ${process.env.DB_USER} ${process.env.DB_PASSWORD}`);

// npm install cloudinary@latest