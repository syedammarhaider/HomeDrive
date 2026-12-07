import { initializeApp } from 'firebase/app';

const firebaseConfig = {
  apiKey: 'AIzaSyAgGbTQDFkyWgodq0rrbGJ79cTpYeMbwbk',
  authDomain: 'homedrive-50192.firebaseapp.com',
  projectId: 'homedrive-50192',
  storageBucket: 'homedrive-50192.firebasestorage.app',
  messagingSenderId: '1045851386909',
  appId: '1:1045851386909:web:f22ee5bce9df8bf34442f4',
  measurementId: 'G-21KDQ5JRY9',
};

export const app = initializeApp(firebaseConfig);
export default app;