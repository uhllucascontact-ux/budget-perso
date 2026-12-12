/**
 * Version de l'application, lue dans package.json au build (Vite embarque la
 * valeur ; aucune requête réseau).
 */
import pkg from '../package.json';

export const VERSION_APPLI: string = pkg.version;
