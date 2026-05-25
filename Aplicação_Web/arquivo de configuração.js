// ============================================
// CONFIGURAÇÕES DO FIREBASE
// ============================================
// ⚠️ ATENÇÃO: Copie este arquivo para config.js
// e preencha com suas credenciais do Firebase
// ============================================

const FIREBASE_CONFIG = {
  // Substitua pelos valores do seu projeto Firebase
  apiKey: "SUA_API_KEY",
  authDomain: "seu-projeto.firebaseapp.com",
  databaseURL: "https://seu-projeto-default-rtdb.firebaseio.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.firebasestorage.app",
  messagingSenderId: "SEU_SENDER_ID",
  appId: "SEU_APP_ID"
};

const AUTH_CONFIG = {
  email: "seu-email@teste.com",
  password: "sua-senha"
};

const RESERVATORIO_CONFIG = {
  alturaTotal: 500, // 50 cm em mm
  nivelAlerta: 20   // porcentagem para alerta
};