
const LOCAL_BACKEND_URL =  'http://localhost:5000';

const PRODUCTION_BACKEND_URL =
  'https://reelsapp-backend-ihyg.onrender.com';


  // switch between local and production backend url based on the environment

  const USE_PRODUCTION = true; // set to true for production, false for local development

export const BACKEND_URL = __DEV__
  ? LOCAL_BACKEND_URL
  : PRODUCTION_BACKEND_URL;
