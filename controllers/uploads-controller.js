import  { response } from 'express';
import { subirArchivo, borrarArchivo } from '../helpers/funciones-cloudinary.js';



const cargarArchivo = async(req, res = response) => {

    try {
        //Comentando/descomentando lo siguiente se admiten textos/imágenes.
        //const {secure_url, public_id} = await subirArchivo( req.files, ['txt','md'], 'textos' );
        const {secure_url, public_id} = await subirArchivo( req.files, undefined, 'imgs' );
        
        console.log("secure url:",secure_url, '       public-id: ',public_id);
        res.json({ secure_url, public_id });


    } catch (msg) {
        res.status(400).json({ msg });
    }

}


const eliminarArchivo = async(req, res = response ) => {
    const  idborrado = req.params.id;

    console.log(idborrado);
    try {
        const resultado = await borrarArchivo(idborrado);
        res.json({msg: resultado});
    } catch (error) {
        res.status(400).json({ msg: error});
    }
}






export {
    cargarArchivo,
    eliminarArchivo
}
