// Dados do projeto Firebase da FC TECH Gestão.
// Cole aqui os valores que o Firebase mostra em Configurações do projeto → Seus apps → app Web (veja o LEIAME.md).
// É normal estes dados ficarem visíveis no site: quem protege os dados são as regras (firestore.rules).
export const firebaseConfig = {
  apiKey: "AIzaSyDJCwkdw15MM3VSEj2fEnnCDYCtBTjsO7A",
  authDomain: "fc-tech-gestao.firebaseapp.com",
  projectId: "fc-tech-gestao",
  storageBucket: "fc-tech-gestao.firebasestorage.app",
  messagingSenderId: "630969006550",
  appId: "1:630969006550:web:a6013e260dcb406d7a4c77"
};

// Empresa desta instalação. Os dados ficam em empresas/{EMPRESA}/... no Firestore.
export const EMPRESA = "fctech";

// Contas Google que podem entrar (copie as mesmas em firestore.rules).
export const DONOS = ["flsc98@gmail.com"];
